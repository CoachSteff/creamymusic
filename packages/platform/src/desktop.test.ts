import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDesktopPlatform, createPlatform, DESKTOP_BRIDGE_KEY, UnavailableError, type DesktopBridge } from './index.ts'
import { FakeLocalStorage, FakeMidiPort, fakeMidiAccess } from './fakes.test-util.ts'

function fakeBridge() {
  const keys = new Map<string, string>()
  const bridge = {
    versions: { electron: '45.7.0', chrome: 'test' },
    osc: { send: vi.fn(async () => {}) },
    llm: {
      complete: vi.fn(async () => 'from main'),
      call: vi.fn(async () => ({ from: 'main' })),
      setKey: vi.fn(async (p: string, k: string) => void keys.set(p, k)),
      hasKey: vi.fn(async (p: string) => keys.has(p)),
      forgetKey: vi.fn(async (p: string) => void keys.delete(p)),
    },
  } satisfies DesktopBridge
  return bridge
}

afterEach(() => {
  delete (globalThis as Record<string, unknown>)[DESKTOP_BRIDGE_KEY]
})

describe('desktop platform', () => {
  it('lists every MIDI output the app sees, through a stubbed requestMIDIAccess', async () => {
    const outputs = [new FakeMidiPort('o1', 'IAC Driver Bus 1', 'Apple Inc.'), new FakeMidiPort('o2', 'Synth', 'Acme')]
    const requestMIDIAccess = vi.fn(async () => fakeMidiAccess([], outputs))
    const p = createDesktopPlatform(fakeBridge(), { navigator: { requestMIDIAccess } })
    const midi = await p.midi.connect()
    expect(midi.outputs().map((o) => o.name)).toEqual(['IAC Driver Bus 1', 'Synth'])
    midi.send('o2', [0x90, 60, 100])
    expect(outputs[1]!.sent).toEqual([{ data: [0x90, 60, 100], timestamp: undefined }])
  })

  it('sends OSC and LLM calls across the bridge, never from the page', async () => {
    const bridge = fakeBridge()
    const fetch = vi.fn()
    const p = createDesktopPlatform(bridge, { fetch, localStorage: new FakeLocalStorage() })
    await p.osc.send({ host: '127.0.0.1', port: 57120 }, { address: '/creamymusic/test', args: [1] })
    expect(bridge.osc.send).toHaveBeenCalledWith({ host: '127.0.0.1', port: 57120 }, { address: '/creamymusic/test', args: [1] })
    await p.llm.setKey('anthropic', 'k')
    expect(await p.llm.hasKey('anthropic')).toBe(true)
    const request = { provider: 'anthropic' as const, model: 'm', messages: [{ role: 'user' as const, content: 'hi' }] }
    expect(await p.llm.complete(request)).toBe('from main')
    expect(bridge.llm.complete).toHaveBeenCalledWith(request)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('reports OSC and LLM available, and serial unavailable with a reason', async () => {
    const p = createDesktopPlatform(fakeBridge(), { navigator: { requestMIDIAccess: vi.fn(), permissions: { query: async () => ({ state: 'granted' }) } }, localStorage: new FakeLocalStorage() })
    const report = await p.detectCapabilities()
    expect(p.kind).toBe('desktop')
    expect(report.midi).toEqual({ status: 'available' })
    expect(report.osc).toEqual({ status: 'available' })
    expect(report.llm).toEqual({ status: 'available' })
    expect(report.serial.status).toBe('unavailable')
    await expect(p.serial.connect({ baudRate: 9600 })).rejects.toBeInstanceOf(UnavailableError)
  })

  it('createPlatform picks the desktop implementation only when the preload bridge exists', () => {
    expect(createPlatform().kind).toBe('web')
    ;(globalThis as Record<string, unknown>)[DESKTOP_BRIDGE_KEY] = fakeBridge()
    expect(createPlatform().kind).toBe('desktop')
  })
})
