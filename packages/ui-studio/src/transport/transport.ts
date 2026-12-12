// Owns the AudioContext, the live worklet and the scheduler. Made on the first Play, which is a user
// gesture, so the browser lets the context run.

import type { PatternNode } from '@creamymusic/core'
import workletUrl from './worklet.ts?worker&url'
import { Scheduler } from './scheduler.ts'
import { voice } from './voices.ts'
import type { Message } from './worklet.ts'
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
    })())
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
          this.post({ type: 'events', events: events.map(voice) })
        },
        cps: this.cps,
        mark: (marks) => this.sounding.add(marks),
      })
    }
    this.scheduler.play(pattern)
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
