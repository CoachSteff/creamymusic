import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Message, Reply } from './worklet.ts'

// B-156: the worklet's bank merge keeps a sample named `__proto__` (or constructor, toString) as an ordinary
// entry instead of letting it replace the bank's prototype. The AudioWorkletGlobalScope is stubbed.

type Processor = { port: { onmessage: (m: { data: Message }) => void; postMessage: (r: Reply) => void } }

async function processor() {
  let ctor: (new () => Processor) | undefined
  vi.stubGlobal('sampleRate', 48000)
  vi.stubGlobal('currentFrame', 0)
  vi.stubGlobal('AudioWorkletProcessor', class { port = { onmessage: null, postMessage: () => {} } })
  vi.stubGlobal('registerProcessor', (_name: string, c: new () => Processor) => { ctor = c })
  vi.resetModules()
  await import('./worklet.ts')
  const p = new ctor!()
  const replies: Reply[] = []
  p.port.postMessage = (r) => replies.push(r)
  const send = (data: Message) => { p.port.onmessage({ data }); return replies.at(-1) }
  return { send }
}

afterEach(() => vi.unstubAllGlobals())

describe('worklet bank merge (B-156)', () => {
  it('stores Object.prototype names as own samples and counts them as played', async () => {
    const { send } = await processor()
    const sample = { channels: [new Float32Array(5)], sampleRate: 48000 }
    // JSON.parse, like a structured clone, makes `__proto__` an own key rather than a prototype.
    const samples = JSON.parse('{"__proto__": 0, "constructor": 0, "toString": 0, "bd:0": 0}')
    for (const k of Object.keys(samples)) samples[k] = sample
    expect(send({ type: 'samples', samples })).toEqual({
      type: 'samples', frames: { ['__proto__']: 5, constructor: 5, toString: 5, 'bd:0': 5 },
    })
    const events = ['__proto__', 'constructor', 'toString', 'valueOf'].map((s) => ({ time: 0, duration: 0.01, params: { s } }))
    send({ type: 'events', events })
    const report = send({ type: 'report' })
    expect(report?.type === 'report' && Object.entries(report.played)).toEqual([['__proto__', 1], ['constructor', 1], ['toString', 1]])
    expect(Object.getPrototypeOf({})).toBe(Object.prototype)
  })
})
