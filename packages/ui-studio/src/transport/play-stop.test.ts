import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseMini } from '@creamymusic/mini'

// B-130: a Stop that arrives while Play is still awaiting audio start-up wins. The AudioContext is mocked, and
// its worklet module load is held until the test lets it go, so Stop can land before or after the worklet is ready.

const made = vi.hoisted(() => ({ schedulers: 0 }))
vi.mock('./scheduler.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./scheduler.ts')>()
  class Counted extends real.Scheduler {
    constructor(...args: ConstructorParameters<typeof real.Scheduler>) {
      super(...args)
      made.schedulers++
    }
  }
  return { ...real, Scheduler: Counted }
})

const { Transport } = await import('./transport.ts')

let releaseModule: () => void

/** Called when the transport wires the node's port, the last step of start-up, just before it resolves. */
let onWired: (() => void) | undefined

class FakeNode {
  port = {
    postMessage: vi.fn(),
    set onmessage(_: unknown) {
      onWired?.()
    },
  }
  connect() {}
}

class FakeAudioContext {
  state: AudioContextState = 'running'
  currentTime = 0
  destination = {}
  audioWorklet = {
    addModule: () => new Promise<void>((resolve) => (releaseModule = resolve)),
  }
  resume() {
    return Promise.resolve()
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  made.schedulers = 0
  onWired = undefined
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('AudioWorkletNode', FakeNode)
  vi.stubGlobal('AnalyserNode', class { fftSize = 2048 })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const pattern = parseMini('bd hh sd hh')

describe('Transport play and stop (B-130)', () => {
  it('a Stop before the worklet is ready leaves the transport stopped', async () => {
    const t = new Transport()
    const playing = t.play(pattern)
    t.stop()
    releaseModule()
    await playing
    await flush()
    expect(t.playing).toBe(false)
    expect(made.schedulers).toBe(0)
  })

  it('a Stop after the worklet is ready, but before play resumes, leaves it stopped', async () => {
    const t = new Transport()
    let readyAtStop: boolean | undefined
    // This microtask is queued before start-up resolves, so it runs after the node exists and before play goes on.
    onWired = () => queueMicrotask(() => {
      readyAtStop = (t as unknown as { node?: unknown }).node !== undefined
      t.stop()
    })
    const playing = t.play(pattern)
    releaseModule()
    await playing
    await flush()
    expect(readyAtStop).toBe(true)
    expect(t.playing).toBe(false)
    expect(made.schedulers).toBe(0)
  })

  it('a Stop once the worklet is warm, in the same tick as Play, leaves it stopped', async () => {
    const t = new Transport()
    const first = t.play(pattern)
    releaseModule()
    await first
    t.stop()
    expect(t.playing).toBe(false)
    const again = t.play(pattern)
    t.stop()
    await again
    await flush()
    expect(t.playing).toBe(false)
  })

  it('Play, Stop, Play in quick succession: the last Play wins, with one scheduler', async () => {
    const t = new Transport()
    const a = t.play(pattern)
    t.stop()
    const b = t.play(pattern)
    releaseModule()
    await Promise.all([a, b])
    await flush()
    expect(t.playing).toBe(true)
    expect(made.schedulers).toBe(1)
    t.stop()
    expect(t.playing).toBe(false)
  })

  it('a Play with no Stop still starts once start-up is done', async () => {
    const t = new Transport()
    const a = t.play(pattern)
    releaseModule()
    await a
    expect(t.playing).toBe(true)
    t.stop()
  })
})

// B-192: an edit (a mixer, grid or roll change) that comes in while Play is still starting the audio is what
// plays once it starts; it is not dropped for the pattern Play was handed.
describe('Transport edit while Play is starting (B-192)', () => {
  const sent = (t: InstanceType<typeof Transport>) => {
    const node = (t as unknown as { node: FakeNode }).node
    return node.port.postMessage.mock.calls.flatMap(([m]) =>
      m.type === 'events' ? m.events.map((e: { params: { s?: string } }) => e.params.s) : [],
    )
  }

  it('an edit before the worklet is ready is the pattern that starts', async () => {
    const t = new Transport()
    const playing = t.play(parseMini('aa bb'))
    expect(t.edit(parseMini('cc dd'))).toBe(true)
    releaseModule()
    await playing
    expect(t.playing).toBe(true)
    const names = sent(t)
    expect(names).toContain('cc')
    expect(names).not.toContain('aa')
    t.stop()
  })

  it('the last of several edits wins', async () => {
    const t = new Transport()
    const playing = t.play(parseMini('aa'))
    t.edit(parseMini('bb'))
    t.edit(parseMini('cc'))
    releaseModule()
    await playing
    expect(new Set(sent(t))).toEqual(new Set(['cc']))
    t.stop()
  })

  it('an edit with no Play, or after Stop, does nothing', async () => {
    const t = new Transport()
    expect(t.edit(parseMini('aa'))).toBe(false)
    const playing = t.play(parseMini('aa'))
    t.stop()
    expect(t.edit(parseMini('bb'))).toBe(false)
    releaseModule()
    await playing
    await flush()
    expect(t.playing).toBe(false)
    expect(sent(t)).toEqual([])
  })
})
