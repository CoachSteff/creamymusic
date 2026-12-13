// Owns the AudioContext, the live worklet and the scheduler. The context is made on the first pointer or
// key press (or the first Play, whichever comes first), a user gesture, so the browser lets it run. The
// sample bank is fetched and decoded at page load, apart from the context, and handed to the worklet once
// both exist; Play never waits for it, and drums play synth stand-ins until it is in (B-089).

import type { PatternNode, QueryOptions } from '@creamymusic/core'
import workletUrl from './worklet.ts?worker&url'
import { Scheduler, validCps } from './scheduler.ts'
import { liveVoice, voice, type BankIndex } from './voices.ts'
import type { Message, Reply } from './worklet.ts'
import { decodeTiming, loadBank, type LoadedBank } from './samples.ts'
import { sampleList, type SampleEntry } from '@creamymusic/audio-engine/sample-list'
import { audibleTime, SoundingTimeline, type Mark } from './sounding.ts'

export type CreamDebug = {
  /** True when the output goes through a zero-gain node: the e2e builds set VITE_CREAM_SILENT=1 (B-208). */
  silent: boolean
  /** Events scheduled since the page loaded. */
  scheduled: number
  /** Audio-clock start times of the most recent scheduled events (up to 1000), oldest first. */
  eventTimes: number[]
  /** AudioContext.currentTime, 0 before the first Play. */
  audioTime: number
  playing: boolean
  audioState: AudioContextState | 'none'
  /** True once the first gesture's warm-up has loaded the worklet and built the audio graph. */
  audioReady: boolean
  cps: number
  /** Peak absolute sample of the output's last 2048 frames, 0 when silent or not started. */
  level: () => number
  /** Sets the tempo, as the agent's set_tempo does (tests). */
  setCps: (cps: number) => void
  /** The audible time: audioTime minus base and output latency, which the token highlight follows (B-019). */
  audibleTime: () => number
  /** Scheduled events with their pattern node ids, kept until two seconds after they end. */
  marks: () => Mark[]
  /** The simulated agent edit: replaces the active tab's code in one undoable transaction (B-018). */
  agentEdit?: (text: string) => void
  /** Operations the step grid (B-022), the piano roll (B-023) and the arpeggiator (B-077) applied, oldest first. */
  gridOps?: () => unknown[]
  /** The events of the pattern last handed to Play (or swapped in by a panel edit) over cycles 0..n, as "begin-end value". */
  playedEvents?: (cycles: number) => string[]
  /** Runs the agent on the live code against recorded model replies, with no network (B-102, tests only). */
  runAgent?: (input: {
    provider: 'openai' | 'anthropic'
    model: string
    prompt: string
    replies: unknown[]
    /** The model call for reply number `hold` (from 0) waits until releaseAgent() is called (B-107). */
    hold?: number
  }) => Promise<{
    status: string
    text: string
    steps: number
    error?: string
    requests: number
    results: { name: string; isError: boolean; content: string }[]
  }>
  /** Lets a held agent run (runAgent's `hold`) go on; set while one is waiting. */
  releaseAgent?: () => void
  /**
   * False until the studio's first commit, then true (set in App's mount effect, after every child's). The e2e helper openStudio
   * waits for it, so a test's first call (setCps, say) comes after every mount effect and is not overwritten (B-116).
   */
  mounted: boolean
  /** Asks the worklet what it holds: frames per sample key, and events received per sample key (B-013). */
  worklet: () => Promise<{ frames: Record<string, number>; played: Record<string, number>; peak: number }>
  /** Sample files that failed to load or decode, empty when the whole bank is in. */
  sampleFailures: string[]
  /** sampleHash of each decoded sample by key, taken before the buffers go to the worklet (B-117). */
  sampleHashes: Record<string, string>
  /**
   * Main-thread cost of decoding the bank (B-132): each synchronous block in ms, the window it ran in, whether a
   * Worker decoded, and whether one was given up on for not answering in time (B-145).
   */
  decodeTiming: { blocks: number[]; start: number; end: number; worker: boolean; timedOut: boolean }
  /** 'loading' until the bank is fetched and decoded, then 'ready', or 'failed' if no sample loaded (bankState). */
  samples: SamplesState
  /** Live notes played on the keyboard panel (B-078) since the last Stop (B-121), oldest first, up to 200. */
  liveNotes: () => LiveNote[]
  /** Milliseconds from the last Play that started playback to the scheduler's first slice; undefined before. */
  playLatency: number | undefined
}

export type SamplesState = 'loading' | 'ready' | 'failed'

/**
 * A bank that decoded nothing while files failed (every WAV a 404, say) did not load, so the status line never
 * says "Samples loaded" for it (B-182). One decoded sample is enough for 'ready'.
 */
export function bankState(loaded: { samples: Record<string, unknown>; failed: readonly string[] }): SamplesState {
  return Object.keys(loaded.samples).length === 0 && loaded.failed.length > 0 ? 'failed' : 'ready'
}

/** Where a live note came from: a pointer on a key, the computer keyboard, or a MIDI input. */
export type NoteSource = 'pointer' | 'key' | 'midi'
export type LiveNote = { type: 'on' | 'off'; note: number; instrument: string; source: NoteSource }

const SILENT = import.meta.env.VITE_CREAM_SILENT === '1'

declare global {
  interface Window {
    __creamDebug?: CreamDebug
  }
}

export class Transport {
  private ctx: AudioContext | undefined
  private node: AudioWorkletNode | undefined
  private analyser: AnalyserNode | undefined
  private scheduler: Scheduler | undefined
  private ready: Promise<void> | undefined
  private cps = 0.5
  /** Called when the tempo changes, so the open song can keep it (B-075). */
  onCps: ((cps: number) => void) | undefined
  private total = 0
  private readonly sounding = new SoundingTimeline()
  private eventTimes: number[] = []
  private readonly loading: Promise<LoadedBank | undefined> | undefined
  private bank: BankIndex = { counts: {}, gains: {} }
  private failures: string[] = []
  private hashes: Record<string, string> = {}
  private samplesState: SamplesState = 'loading'
  /** Called when the bank finishes loading or fails. */
  onSamples: ((state: SamplesState) => void) | undefined
  private playStarted: number | undefined
  /** Bumped by every play() and stop(); a play() that finds it moved on after an await gives way (B-130). */
  private generation = 0
  /**
   * The pattern a play() still starting the audio will play: the latest one handed over, by play() or by an edit
   * that came in meanwhile (B-192), so no edit is lost to the start-up. Undefined once it plays, and after Stop.
   */
  private pending: { pattern: PatternNode; options?: QueryOptions } | undefined
  private playLatency: number | undefined
  private readonly replies: ((r: Reply) => void)[] = []
  private readonly live: LiveNote[] = []
  /** The live notes held now, by id. */
  private readonly held = new Map<string, Omit<LiveNote, 'type'>>()
  /** Bumped by every stop(): a note-on still waiting for the audio to start when Stop comes is dropped (B-121). */
  private stops = 0
  private readonly stopListeners = new Set<() => void>()

  constructor() {
    if (typeof window !== 'undefined') {
      this.loading = loadBank().then(
        (loaded) => {
          this.failures = loaded.failed
          this.hashes = loaded.hashes
          this.setSamples(bankState(loaded))
          return loaded
        },
        (e: unknown) => {
          console.warn('Creamymusic: the sample bank did not load', e)
          this.failures = ['manifest.json']
          this.setSamples('failed')
          return undefined
        },
      )
      const warm = () => {
        window.removeEventListener('pointerdown', warm, true)
        window.removeEventListener('keydown', warm, true)
        this.start().catch(() => {}) // play() reports the error when it awaits the same promise
      }
      window.addEventListener('pointerdown', warm, true)
      window.addEventListener('keydown', warm, true)
      const t = this
      window.__creamDebug = {
        mounted: false,
        silent: SILENT,
        get scheduled() { return t.total + (t.scheduler?.scheduled ?? 0) },
        get eventTimes() { return [...t.eventTimes] },
        get audioTime() { return t.ctx?.currentTime ?? 0 },
        get playing() { return t.scheduler?.playing ?? false },
        get audioState() { return t.ctx?.state ?? 'none' },
        get audioReady() { return t.node !== undefined },
        get cps() { return t.cps },
        setCps: (cps: number) => t.setTempo(cps),
        level: () => t.level(),
        audibleTime: () => t.audibleTime(),
        marks: () => t.sounding.marks(),
        worklet: async () => {
          await t.ready
          if (!t.node) return { frames: {}, played: {}, peak: 0 }
          const r = await t.ask({ type: 'report' })
          return r.type === 'report' ? { frames: r.frames, played: r.played, peak: r.peak } : { frames: {}, played: {}, peak: 0 }
        },
        get sampleFailures() { return [...t.failures] },
        get sampleHashes() { return { ...t.hashes } },
        get samples() { return t.samplesState },
        get decodeTiming() { return { ...decodeTiming, blocks: [...decodeTiming.blocks] } },
        get playLatency() { return t.playLatency },
        liveNotes: () => [...t.live],
      }
    }
  }

  private start() {
    return (this.ready ??= (async () => {
      const ctx = new AudioContext({ latencyHint: 'interactive' })
      this.ctx = ctx
      await ctx.audioWorklet.addModule(workletUrl)
      const node = new AudioWorkletNode(ctx, 'creamymusic-live', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      })
      // B-208: test builds keep the whole graph running but send silence to the speakers.
      if (SILENT) {
        const mute = new GainNode(ctx, { gain: 0 })
        mute.connect(ctx.destination)
        node.connect(mute)
      } else {
        node.connect(ctx.destination)
      }
      this.analyser = new AnalyserNode(ctx, { fftSize: 2048 })
      node.connect(this.analyser)
      this.node = node
      node.port.onmessage = (m: MessageEvent<Reply>) => {
        this.replies.shift()?.(m.data)
      }
      void this.installBank()
    })())
  }

  get samples() {
    return this.samplesState
  }

  private setSamples(state: SamplesState) {
    this.samplesState = state
    this.onSamples?.(state)
  }

  // The worklet handles messages in order, so every event posted after the samples message finds them.
  private async installBank() {
    const loaded = await this.loading
    if (!loaded) return
    const transfer = Object.values(loaded.samples).flatMap((s) => s.channels.map((c) => c.buffer))
    void this.ask({ type: 'samples', samples: loaded.samples }, transfer)
    this.bank = loaded.index
  }

  /** Posts a message the worklet answers; replies come back in the order the messages were sent. */
  private ask(message: Message, transfer: Transferable[] = []) {
    return new Promise<Reply>((resolve) => {
      this.replies.push(resolve)
      this.node!.port.postMessage(message, transfer)
    })
  }

  /** Plays `pattern`, or swaps it in while playing; `options` resolve its clips (B-035). */
  async play(pattern: PatternNode, options?: QueryOptions) {
    const generation = ++this.generation
    this.pending = { pattern, options }
    if (!this.scheduler?.playing) this.playStarted ??= performance.now()
    const startup = this.start()
    if (this.ctx?.state === 'suspended') void this.ctx.resume()
    try {
      await startup
    } catch (e) {
      if (generation === this.generation) this.pending = undefined
      throw e
    }
    // A Stop, or a later Play, came in while the audio was starting: that one wins, so this one does nothing.
    if (generation !== this.generation) return
    const latest = this.pending!
    this.pending = undefined
    if (!this.scheduler || (!this.scheduler.playing && this.scheduler.cps !== this.cps)) {
      this.total += this.scheduler?.scheduled ?? 0
      this.scheduler = new Scheduler({
        now: () => this.ctx!.currentTime,
        send: (events) => {
          this.eventTimes.push(...events.map((e) => e.time))
          if (this.eventTimes.length > 1000) this.eventTimes.splice(0, this.eventTimes.length - 1000)
          this.post({ type: 'events', events: events.map((e) => voice(e, this.bank)) })
        },
        cps: this.cps,
        mark: (marks) => this.sounding.add(marks),
      })
    }
    this.scheduler.play(latest.pattern, latest.options) // its first slice is scheduled right here, synchronously
    if (this.playStarted !== undefined) {
      this.playLatency = performance.now() - this.playStarted
      this.playStarted = undefined
    }
  }

  get playing() {
    return this.scheduler?.playing ?? false
  }

  /** True while a play() is still starting the audio, before its pattern plays (B-202). */
  get starting() {
    return this.pending !== undefined
  }

  /**
   * An edit to what plays (B-192): swapped in while playing, and kept for the start while Play is still starting
   * the audio, so it is what the first cycle plays. Returns false, and does nothing, when neither is the case.
   */
  edit(pattern: PatternNode, options?: QueryOptions) {
    if (this.pending) {
      this.pending = { pattern, options }
      return true
    }
    if (!this.playing) return false
    void this.play(pattern, options)
    return true
  }

  /**
   * Sounds MIDI note `note` on `instrument` now and holds it until noteOff(id): the keyboard's live path (B-078).
   * It goes straight to the worklet, beside the scheduler, so a playing pattern is not touched.
   */
  noteOn(id: string, note: number, instrument: string, source: NoteSource, velocity = 1) {
    if (this.held.has(id)) this.noteOff(id)
    this.held.set(id, { note, instrument, source })
    this.log({ type: 'on', note, instrument, source })
    const stops = this.stops
    const startup = this.start()
    if (this.ctx?.state === 'suspended') void this.ctx.resume()
    startup.then(
      () => stops === this.stops && this.post({ type: 'note-on', id, params: liveVoice(note, instrument, velocity, this.bank) }),
      () => {},
    )
  }

  /** Releases the live note `id`; nothing happens if it is not held. */
  noteOff(id: string) {
    const note = this.held.get(id)
    if (!note) return
    this.held.delete(id)
    this.log({ type: 'off', ...note })
    // Chained on the same promise as its note-on, so the worklet always gets the two in order.
    this.ready?.then(() => this.post({ type: 'note-off', id }), () => {})
  }

  /** Calls `listener` on every stop(), which lets go of every held note; returns the unsubscribe. */
  onStop(listener: () => void) {
    this.stopListeners.add(listener)
    return () => void this.stopListeners.delete(listener)
  }

  private log(n: LiveNote) {
    this.live.push(n)
    if (this.live.length > 200) this.live.splice(0, this.live.length - 200)
  }

  /** Tempo in cycles per second. */
  get tempo() {
    return this.cps
  }

  /**
   * Sets the tempo; a playing pattern changes speed from the next slice on, without stopping. The change is
   * reported through onCps so the open song keeps it (B-075), unless `quiet`: loading a song's stored tempo.
   * Anything outside MIN_CPS..MAX_CPS is refused: it returns false and nothing changes (B-106, B-129).
   */
  setTempo(cps: number, quiet = false) {
    if (!validCps(cps)) return false
    this.cps = cps
    if (this.scheduler?.playing) this.scheduler.setCps(cps)
    if (!quiet) this.onCps?.(cps)
    return true
  }

  /** The sample names the bank holds and how many variants each has, once it has loaded; empty if it failed. */
  async sampleList(): Promise<SampleEntry[]> {
    const loaded = await this.loading
    if (!loaded) return []
    return sampleList(loaded.index)
  }

  stop() {
    this.generation++
    this.pending = undefined
    this.playStarted = undefined
    this.scheduler?.stop()
    this.post({ type: 'stop' })
    this.sounding.clear()
    // Stop is a panic (B-121): the worklet's new engine has no voices, so every held note is let go here too and
    // the live-note log starts again. A key still held down sounds again only when it is pressed again.
    this.stops++
    this.held.clear()
    this.live.length = 0
    for (const listener of this.stopListeners) listener()
  }

  audibleTime() {
    return this.ctx ? audibleTime(this.ctx) : 0
  }

  /** The ids of the pattern nodes heard right now; empty when stopped. */
  soundingNodes(): string[] {
    return this.ctx ? this.sounding.active(audibleTime(this.ctx)) : []
  }

  /** The cycle position heard right now (the piano roll's playhead, B-104); undefined when stopped or not yet started. */
  cycle(): number | undefined {
    if (!this.ctx || !this.scheduler?.playing) return undefined
    const at = this.scheduler.cycleAt(audibleTime(this.ctx))
    return at >= 0 ? at : undefined
  }

  /** The MIDI notes the playing pattern sounds right now, by audible time; empty when stopped. */
  soundingNotes(): number[] {
    return this.ctx ? this.sounding.notes(audibleTime(this.ctx)) : []
  }

  /**
   * Each mixer track's peak absolute sample since the last call (B-033), by track index; a track that sounded
   * nothing is left out. Empty before the audio has started.
   */
  async trackLevels(): Promise<Record<number, number>> {
    if (!this.node) return {}
    const r = await this.ask({ type: 'levels' })
    return r.type === 'levels' ? r.peaks : {}
  }

  level() {
    if (!this.analyser) return 0
    const buf = new Float32Array(this.analyser.fftSize)
    this.analyser.getFloatTimeDomainData(buf)
    return buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  }

  private post(message: Message) {
    this.node?.port.postMessage(message)
  }
}
