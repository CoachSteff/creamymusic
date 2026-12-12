// The studio's AudioWorkletProcessor: the audio-engine's Engine, fed live. Event times arrive on the
// AudioContext clock and are shifted to the engine's own clock, which starts at its first block.
// A 'stop' message drops everything pending and every sounding voice.

import { Engine } from '@creamymusic/audio-engine/engine'
import type { SoundEvent } from '@creamymusic/audio-engine'

declare const sampleRate: number
declare const currentFrame: number
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, ctor: new () => unknown): void

export type Message = { type: 'events'; events: SoundEvent[] } | { type: 'stop' }

class LiveProcessor extends AudioWorkletProcessor {
  private engine = new Engine({ sampleRate })
  private origin: number | undefined
  private queued: SoundEvent[] = []

  constructor() {
    super()
    this.port.onmessage = (m: MessageEvent<Message>) => {
      if (m.data.type === 'stop') {
        this.engine = new Engine({ sampleRate })
        this.origin = undefined
        this.queued = []
      } else if (this.origin === undefined) this.queued.push(...m.data.events)
      else this.add(m.data.events)
    }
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
    return true
  }
}

registerProcessor('creamymusic-live', LiveProcessor)
