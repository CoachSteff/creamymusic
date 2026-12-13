// The studio's AudioWorkletProcessor: the audio-engine's Engine, fed live. Event times arrive on the
// AudioContext clock and are shifted to the engine's own clock, which starts at its first block.
// A 'stop' message drops everything pending and every sounding voice; the sample bank stays.
// 'samples' adds decoded samples to the bank and answers with their lengths; 'report' answers with how many
// events of each sample key the worklet has received, and the peak absolute output sample since the last 'stop'
// (the e2e tests read them through __creamDebug; the peak is kept on the audio thread, so no hit falls between
// two reads the way it can with the analyser's 2048-frame window, B-110).
// 'levels' answers with each mixer track's peak since the last 'levels' (B-033), which the mixer's meters show.
// 'note-on' starts a voice held open until its 'note-off' (the on-screen keyboard, B-078), beside the scheduled
// events and on the same engine, so both go through one master stage.

import { Engine } from '@creamymusic/audio-engine/engine'
import type { SampleBank, SoundEvent, SoundParams } from '@creamymusic/audio-engine'

declare const sampleRate: number
declare const currentFrame: number
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, ctor: new () => unknown): void

export type Message =
  | { type: 'events'; events: SoundEvent[] }
  | { type: 'stop' }
  | { type: 'samples'; samples: SampleBank }
  | { type: 'report' }
  | { type: 'note-on'; id: string; params: SoundParams }
  | { type: 'note-off'; id: string }
  | { type: 'levels' }

export type Reply =
  | { type: 'samples'; frames: Record<string, number> }
  | { type: 'report'; frames: Record<string, number>; played: Record<string, number>; peak: number }
  | { type: 'levels'; peaks: Record<number, number> }

class LiveProcessor extends AudioWorkletProcessor {
  // Null-prototype, so a sample named "__proto__" merges in as an ordinary key (B-156).
  private readonly bank: SampleBank = Object.create(null)
  private engine = new Engine({ sampleRate, samples: this.bank })
  private origin: number | undefined
  private queued: SoundEvent[] = []
  private readonly played: Record<string, number> = Object.create(null)
  private peak = 0

  constructor() {
    super()
    this.port.onmessage = (m: MessageEvent<Message>) => {
      const data = m.data
      if (data.type === 'stop') {
        this.engine = new Engine({ sampleRate, samples: this.bank })
        this.origin = undefined
        this.queued = []
        this.peak = 0
      } else if (data.type === 'samples') {
        Object.assign(this.bank, data.samples)
        this.reply({ type: 'samples', frames: this.frames() })
      } else if (data.type === 'report') {
        this.reply({ type: 'report', frames: this.frames(), played: { ...this.played }, peak: this.peak })
      } else if (data.type === 'note-on') {
        this.count(data.params.s)
        this.engine.hold(data.id, data.params)
      } else if (data.type === 'levels') {
        this.reply({ type: 'levels', peaks: this.engine.trackPeaks() })
      } else if (data.type === 'note-off') {
        this.engine.release(data.id)
      } else {
        for (const e of data.events) this.count(e.params.s)
        if (this.origin === undefined) this.queued.push(...data.events)
        else this.add(data.events)
      }
    }
  }

  private count(s: string | undefined) {
    if (s !== undefined && Object.hasOwn(this.bank, s)) this.played[s] = (this.played[s] ?? 0) + 1
  }

  private frames() {
    return Object.fromEntries(Object.entries(this.bank).map(([k, v]) => [k, v.channels[0].length]))
  }

  private reply(r: Reply) {
    this.port.postMessage(r)
  }

  private add(events: SoundEvent[]) {
    const shift = this.origin! / sampleRate
    this.engine.schedule(events.map((e) => ({ ...e, time: e.time - shift })))
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    if (this.origin === undefined) {
      this.origin = currentFrame
      this.add(this.queued)
      this.queued = []
    }
    const [left, right] = outputs[0]
    this.engine.process(left, right ?? new Float32Array(left.length))
    for (const channel of outputs[0]) {
      for (let i = 0; i < channel.length; i++) {
        const v = Math.abs(channel[i])
        if (v > this.peak) this.peak = v
      }
    }
    return true
  }
}

registerProcessor('creamymusic-live', LiveProcessor)
