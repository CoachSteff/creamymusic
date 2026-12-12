// Owns the AudioContext, the live worklet and the scheduler. Made on the first Play, which is a user
// gesture, so the browser lets the context run.

import type { PatternNode } from '@creamymusic/core'
import workletUrl from './worklet.ts?worker&url'
import { Scheduler } from './scheduler.ts'
import { voice, type BankIndex } from './voices.ts'
import type { Message, Reply } from './worklet.ts'
import { decodeSamples, fetchSamples } from './samples.ts'
import { audibleTime, SoundingTimeline, type Mark } from './sounding.ts'

export type CreamDebug = {
  /** Events scheduled since the page loaded. */
  scheduled: number
  /** Audio-clock start times of the most recent scheduled events (up to 1000), oldest first. */
  eventTimes: number[]
  /** AudioContext.currentTime, 0 before the first Play. */
  audioTime: number
  playing: boolean
  audioState: AudioContextState | 'none'
  cps: number
  /** Peak absolute sample of the output's last 2048 frames, 0 when silent or not started. */
  level: () => number
  /** Sets the tempo for the next Play (tests only; the tempo tool is B-026). */
  setCps: (cps: number) => void
  /** The audible time: audioTime minus base and output latency, which the token highlight follows (B-019). */
  audibleTime: () => number
  /** Scheduled events with their pattern node ids, kept until two seconds after they end. */
  marks: () => Mark[]
  /** The simulated agent edit: replaces the active tab's code in one undoable transaction (B-018). */
  agentEdit?: (text: string) => void
  /** Operations the step grid applied, oldest first (B-022). */
  gridOps?: () => unknown[]
  /** Asks the worklet what it holds: frames per sample key, and events received per sample key (B-013). */
  worklet: () => Promise<{ frames: Record<string, number>; played: Record<string, number> }>
  /** Sample files that failed to load or decode, empty when the whole bank is in. */
  sampleFailures: string[]
}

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
  private total = 0
  private readonly sounding = new SoundingTimeline()
  private eventTimes: number[] = []
  private readonly fetched = typeof window === 'undefined' ? undefined : fetchSamples()
  private bank: BankIndex = { counts: {}, gains: {} }
  private failures: string[] = []
  private readonly replies: ((r: Reply) => void)[] = []

  constructor() {
    if (typeof window !== 'undefined') {
      const t = this
      window.__creamDebug = {
        get scheduled() { return t.total + (t.scheduler?.scheduled ?? 0) },
        get eventTimes() { return [...t.eventTimes] },
        get audioTime() { return t.ctx?.currentTime ?? 0 },
        get playing() { return t.scheduler?.playing ?? false },
        get audioState() { return t.ctx?.state ?? 'none' },
        get cps() { return t.cps },
        setCps: (cps: number) => { t.cps = cps },
        level: () => t.level(),
        audibleTime: () => t.audibleTime(),
        marks: () => t.sounding.marks(),
        worklet: async () => {
          await t.ready
          if (!t.node) return { frames: {}, played: {} }
          const r = await t.ask({ type: 'report' })
          return r.type === 'report' ? { frames: r.frames, played: r.played } : { frames: {}, played: {} }
        },
        get sampleFailures() { return [...t.failures] },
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
      node.connect(ctx.destination)
      this.analyser = new AnalyserNode(ctx, { fftSize: 2048 })
      node.connect(this.analyser)
      this.node = node
      node.port.onmessage = (m: MessageEvent<Reply>) => {
        this.replies.shift()?.(m.data)
      }
      await this.loadSamples(ctx)
    })())
  }

  // The first Play waits for the bank, so bd, sd and hh sound as samples from the very first event.
  private async loadSamples(ctx: AudioContext) {
    let loaded
    try {
      loaded = await decodeSamples(ctx, await this.fetched!)
    } catch (e) {
      console.warn('Creamymusic: the sample bank did not load', e)
      this.failures = ['manifest.json']
      return
    }
    this.failures = loaded.failed
    const transfer = Object.values(loaded.samples).flatMap((s) => s.channels.map((c) => c.buffer))
    await this.ask({ type: 'samples', samples: loaded.samples }, transfer)
    this.bank = loaded.index
  }

  /** Posts a message the worklet answers; replies come back in the order the messages were sent. */
  private ask(message: Message, transfer: Transferable[] = []) {
    return new Promise<Reply>((resolve) => {
      this.replies.push(resolve)
      this.node!.port.postMessage(message, transfer)
    })
  }

  async play(pattern: PatternNode) {
    const startup = this.start()
    if (this.ctx?.state === 'suspended') void this.ctx.resume()
    await startup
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
    this.scheduler.play(pattern)
  }

  get playing() {
    return this.scheduler?.playing ?? false
  }

  stop() {
    this.scheduler?.stop()
    this.post({ type: 'stop' })
    this.sounding.clear()
  }

  audibleTime() {
    return this.ctx ? audibleTime(this.ctx) : 0
  }

  /** The ids of the pattern nodes heard right now; empty when stopped. */
  soundingNodes(): string[] {
    return this.ctx ? this.sounding.active(audibleTime(this.ctx)) : []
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
