import { describe, expect, it, vi } from 'vitest'
import { createWebPlatform, UnavailableError, type WebEnv } from './index.ts'
import { FakeLocalStorage, FakeMidiPort, fakeMidiAccess, fakeSerialPort, plugInput, plugOutput } from './fakes.test-util.ts'

const permissions = (state: string) => ({ query: vi.fn(async () => ({ state })) })

describe('midi', () => {
  it('is unavailable when the browser has no Web MIDI (Safari)', async () => {
    const p = createWebPlatform({ navigator: {} })
    expect(await p.midi.capability()).toEqual({ status: 'unavailable', reason: 'MIDI unavailable in this browser' })
    await expect(p.midi.connect()).rejects.toBeInstanceOf(UnavailableError)
  })

  it('is available when the API exists and permission is granted', async () => {
    const p = createWebPlatform({ navigator: { requestMIDIAccess: vi.fn(), permissions: permissions('granted') } })
    expect(await p.midi.capability()).toEqual({ status: 'available' })
  })

  it('needs permission, not unavailable, when the API exists but access is not yet granted', async () => {
    for (const state of ['prompt', 'denied']) {
      const p = createWebPlatform({ navigator: { requestMIDIAccess: vi.fn(), permissions: permissions(state) } })
      expect((await p.midi.capability()).status).toBe('permission-needed')
    }
    const throwing = { query: vi.fn(async () => Promise.reject(new TypeError('midi is not a permission'))) }
    const p = createWebPlatform({ navigator: { requestMIDIAccess: vi.fn(), permissions: throwing } })
    expect((await p.midi.capability()).status).toBe('permission-needed')
    const noQuery = createWebPlatform({ navigator: { requestMIDIAccess: vi.fn() } })
    expect((await noQuery.midi.capability()).status).toBe('permission-needed')
  })

  it('lists ports, sends to an output and receives from an input', async () => {
    const input = new FakeMidiPort('in-1', 'Keys')
    const output = new FakeMidiPort('out-1', 'IAC Driver Bus 1', 'Apple')
    const requestMIDIAccess = vi.fn(async () => fakeMidiAccess([input], [output]))
    const p = createWebPlatform({ navigator: { requestMIDIAccess } })
    const midi = await p.midi.connect({ sysex: true })
    expect(requestMIDIAccess).toHaveBeenCalledWith({ sysex: true })
    expect(midi.outputs()).toEqual([{ id: 'out-1', name: 'IAC Driver Bus 1', manufacturer: 'Apple', direction: 'output' }])
    expect(midi.inputs()[0]?.direction).toBe('input')

    midi.send('out-1', [0x90, 60, 100], 5)
    expect(output.sent).toEqual([{ data: [0x90, 60, 100], timestamp: 5 }])
    expect(() => midi.send('nope', [0x80])).toThrow(/No MIDI output/)

    const got: number[][] = []
    const stop = midi.onMessage('in-1', (d) => got.push([...d]))
    input.receive([0x90, 64, 1])
    stop()
    input.receive([0x80, 64, 0])
    expect(got).toEqual([[0x90, 64, 1]])
  })

  it('reports inputs plugged in or removed after connect, from statechange', async () => {
    const keys = new FakeMidiPort('in-1', 'Keys')
    const access = fakeMidiAccess([keys], [])
    const p = createWebPlatform({ navigator: { requestMIDIAccess: vi.fn(async () => access) } })
    const midi = await p.midi.connect()
    const seen: string[][] = []
    const stop = midi.onInputsChange((inputs) => seen.push(inputs.map((i) => i.id)))

    const pads = new FakeMidiPort('in-2', 'Pads')
    plugInput(access, pads, true)
    expect(midi.inputs().map((i) => i.name)).toEqual(['Keys', 'Pads'])
    // A browser keeps an unplugged port in the map as 'disconnected'; it is no longer an input.
    plugInput(access, keys, false)
    expect(midi.inputs().map((i) => i.name)).toEqual(['Pads'])
    expect(seen).toEqual([['in-1', 'in-2'], ['in-2']])

    stop()
    plugInput(access, keys, true)
    expect(seen).toHaveLength(2)
    expect(midi.inputs()).toHaveLength(2)
  })

  it('reports outputs plugged in or removed after connect, and leaves out a disconnected one', async () => {
    const iac = new FakeMidiPort('out-1', 'IAC Driver Bus 1')
    const access = fakeMidiAccess([], [iac])
    const p = createWebPlatform({ navigator: { requestMIDIAccess: vi.fn(async () => access) } })
    const midi = await p.midi.connect()
    const seen: string[][] = []
    const stop = midi.onOutputsChange((outputs) => seen.push(outputs.map((o) => o.id)))

    const synth = new FakeMidiPort('out-2', 'Synth')
    plugOutput(access, synth, true)
    expect(midi.outputs().map((o) => o.name)).toEqual(['IAC Driver Bus 1', 'Synth'])
    plugOutput(access, iac, false)
    expect(midi.outputs().map((o) => o.name)).toEqual(['Synth'])
    expect(seen).toEqual([['out-1', 'out-2'], ['out-2']])
    // An input changing fires the same statechange; the outputs listener reports the outputs, unchanged.
    plugInput(access, new FakeMidiPort('in-1', 'Keys'), true)
    expect(seen.at(-1)).toEqual(['out-2'])
    expect(midi.inputs().map((i) => i.name)).toEqual(['Keys'])

    stop()
    plugOutput(access, iac, true)
    expect(seen).toHaveLength(3)
    expect(midi.outputs()).toHaveLength(2)
  })
  it('refuses to send to an unplugged output, as to an unknown id, and sends again once it is back', async () => {
    const iac = new FakeMidiPort('out-1', 'IAC Driver Bus 1')
    const access = fakeMidiAccess([], [iac])
    const p = createWebPlatform({ navigator: { requestMIDIAccess: vi.fn(async () => access) } })
    const midi = await p.midi.connect()
    const unknown = (() => {
      try {
        midi.send('never-known', [0x90, 60, 100])
      } catch (e) {
        return (e as Error).message
      }
    })()
    expect(unknown).toBe('No MIDI output with id never-known')

    // Chromium keeps the unplugged port in access.outputs, with state 'disconnected'.
    plugOutput(access, iac, false)
    expect(access.outputs.get('out-1')).toBe(iac)
    expect(() => midi.send('out-1', [0x90, 60, 100])).toThrow('No MIDI output with id out-1')
    expect(iac.sent).toEqual([])

    plugOutput(access, iac, true)
    midi.send('out-1', [0x90, 60, 100], 7)
    expect(iac.sent).toEqual([{ data: [0x90, 60, 100], timestamp: 7 }])
  })

  it('refuses to listen on an unplugged input, as on an unknown id, and listens again once it is back', async () => {
    const keys = new FakeMidiPort('in-1', 'Keys')
    const access = fakeMidiAccess([keys], [])
    const p = createWebPlatform({ navigator: { requestMIDIAccess: vi.fn(async () => access) } })
    const midi = await p.midi.connect()
    expect(() => midi.onMessage('never-known', () => {})).toThrow('No MIDI input with id never-known')

    // Chromium keeps the unplugged port in access.inputs, with state 'disconnected'.
    plugInput(access, keys, false)
    expect(access.inputs.get('in-1')).toBe(keys)
    expect(() => midi.onMessage('in-1', () => {})).toThrow('No MIDI input with id in-1')

    plugInput(access, keys, true)
    const got: number[][] = []
    const stop = midi.onMessage('in-1', (d) => got.push([...d]))
    keys.receive([0x90, 60, 100])
    stop()
    expect(got).toEqual([[0x90, 60, 100]])
  })

  it('fires a listener once per message after its input unplugs and replugs', async () => {
    const keys = new FakeMidiPort('in-1', 'Keys')
    const access = fakeMidiAccess([keys], [])
    const p = createWebPlatform({ navigator: { requestMIDIAccess: vi.fn(async () => access) } })
    const midi = await p.midi.connect()

    // A listener kept across the unplug stays attached to the same port, once.
    const kept: number[][] = []
    const stopKept = midi.onMessage('in-1', (d) => kept.push([...d]))
    plugInput(access, keys, false)
    plugInput(access, keys, true)
    keys.receive([0x90, 60, 100])
    expect(kept).toEqual([[0x90, 60, 100]])
    stopKept()

    // The studio's pattern: stop on unplug, listen again on replug, driven by statechange.
    const got: number[][] = []
    let stop: (() => void) | undefined = midi.onMessage('in-1', (d) => got.push([...d]))
    const unfollow = midi.onInputsChange((inputs) => {
      const there = inputs.some((i) => i.id === 'in-1')
      if (!there && stop) {
        stop()
        stop = undefined
      } else if (there && !stop) {
        stop = midi.onMessage('in-1', (d) => got.push([...d]))
      }
    })
    plugInput(access, keys, false)
    plugInput(access, keys, true)
    keys.receive([0x90, 62, 100])
    expect(got).toEqual([[0x90, 62, 100]])
    expect(kept).toHaveLength(1)
    unfollow()
    stop?.()
  })
})

describe('serial', () => {
  it('is unavailable without Web Serial', async () => {
    const p = createWebPlatform({ navigator: {} })
    expect(await p.serial.capability()).toEqual({ status: 'unavailable', reason: 'Serial unavailable in this browser' })
    await expect(p.serial.connect({ baudRate: 9600 })).rejects.toBeInstanceOf(UnavailableError)
  })

  it('opens the chosen port, writes, reads and closes', async () => {
    const fake = fakeSerialPort([new Uint8Array([1, 2]), new Uint8Array([3])])
    const requestPort = vi.fn(async () => fake.port)
    const p = createWebPlatform({ navigator: { serial: { requestPort } } })
    expect(await p.serial.capability()).toEqual({ status: 'available' })

    const conn = await p.serial.connect({ baudRate: 115200, filters: [{ usbVendorId: 0x2341 }] })
    expect(requestPort).toHaveBeenCalledWith({ filters: [{ usbVendorId: 0x2341 }] })
    expect(fake.opened()).toEqual({ baudRate: 115200 })

    await conn.write(new Uint8Array([9]))
    expect(fake.written).toEqual([new Uint8Array([9])])

    const got: number[] = []
    conn.onData((d) => got.push(...d))
    await vi.waitFor(() => expect(got).toEqual([1, 2, 3]))
    await conn.close()
    expect(fake.closed()).toBe(true)
  })
})

describe('osc', () => {
  it('reports OSC as unavailable on the web, with the reason, and refuses to send', async () => {
    const p = createWebPlatform({ navigator: {} })
    const c = await p.osc.capability()
    expect(c.status).toBe('unavailable')
    expect(c.status === 'unavailable' && c.reason).toMatch(/cannot send UDP/)
    await expect(p.osc.send({ host: '127.0.0.1', port: 57120 }, { address: '/play', args: [1] })).rejects.toBeInstanceOf(
      UnavailableError,
    )
  })
})

describe('storage', () => {
  it('stores values under its own prefix and lists them', async () => {
    const ls = new FakeLocalStorage()
    ls.setItem('other-app', 'x')
    const p = createWebPlatform({ localStorage: ls })
    expect(await p.storage.capability()).toEqual({ status: 'available' })
    await p.storage.set('project.b', '2')
    await p.storage.set('project.a', '1')
    await p.storage.set('settings', '{}')
    expect(ls.getItem('creamymusic.project.a')).toBe('1')
    expect(await p.storage.get('project.a')).toBe('1')
    expect(await p.storage.get('missing')).toBeUndefined()
    expect(await p.storage.keys('project.')).toEqual(['project.a', 'project.b'])
    await p.storage.remove('project.a')
    expect(await p.storage.keys()).toEqual(['project.b', 'settings'])
    expect(ls.getItem('other-app')).toBe('x')
  })

  it('is unavailable when storage is blocked or read-only', async () => {
    expect((await createWebPlatform({}).storage.capability()).status).toBe('unavailable')
    const ls = new FakeLocalStorage()
    ls.readOnly = true
    expect((await createWebPlatform({ localStorage: ls }).storage.capability()).status).toBe('unavailable')
  })
})

describe('llm', () => {
  const ok = (json: unknown) => new Response(JSON.stringify(json), { status: 200 })

  it('keeps the key on the device and can forget it', async () => {
    const ls = new FakeLocalStorage()
    const p = createWebPlatform({ localStorage: ls, fetch: vi.fn() })
    expect(await p.llm.hasKey('openai')).toBe(false)
    await p.llm.setKey('openai', 'sk-test')
    expect(await p.llm.hasKey('openai')).toBe(true)
    expect(ls.getItem('creamymusic.llm.key.openai')).toBe('sk-test')
    await p.llm.forgetKey('openai')
    expect(await p.llm.hasKey('openai')).toBe(false)
  })

  it('sends the key only to the chosen provider host', async () => {
    const fetch = vi.fn(async (..._args: Parameters<typeof globalThis.fetch>) => ok({ choices: [{ message: { content: 'hi' } }] }))
    const p = createWebPlatform({ localStorage: new FakeLocalStorage(), fetch })
    await p.llm.setKey('openai', 'sk-openai')
    await p.llm.setKey('anthropic', 'sk-ant')
    const text = await p.llm.complete({ provider: 'openai', model: 'm', messages: [{ role: 'user', content: 'hello' }] })
    expect(text).toBe('hi')
    const [url, init] = fetch.mock.calls[0]!
    expect(new URL(String(url)).host).toBe('api.openai.com')
    const headers = init!.headers as Record<string, string>
    expect(headers.authorization).toBe('Bearer sk-openai')
    expect(JSON.stringify(init)).not.toContain('sk-ant')
  })

  it('speaks the Anthropic message shape', async () => {
    const fetch = vi.fn(async (..._args: Parameters<typeof globalThis.fetch>) => ok({ content: [{ type: 'text', text: 'yo' }] }))
    const p = createWebPlatform({ localStorage: new FakeLocalStorage(), fetch })
    await p.llm.setKey('anthropic', 'sk-ant')
    const text = await p.llm.complete({
      provider: 'anthropic',
      model: 'm',
      messages: [
        { role: 'system', content: 'be brief' },
        { role: 'user', content: 'hello' },
      ],
    })
    expect(text).toBe('yo')
    const [url, init] = fetch.mock.calls[0]!
    expect(new URL(String(url)).host).toBe('api.anthropic.com')
    expect((init!.headers as Record<string, string>)['x-api-key']).toBe('sk-ant')
    expect(JSON.parse(String(init!.body))).toMatchObject({ system: 'be brief', messages: [{ role: 'user', content: 'hello' }] })
  })

  it('calls a local model without a key and refuses a keyed provider without one', async () => {
    const fetch = vi.fn(async (..._args: Parameters<typeof globalThis.fetch>) => ok({ choices: [{ message: { content: 'local' } }] }))
    const p = createWebPlatform({ localStorage: new FakeLocalStorage(), fetch })
    expect(await p.llm.complete({ provider: 'local', model: 'm', messages: [] })).toBe('local')
    expect(new URL(String(fetch.mock.calls[0]![0])).hostname).toBe('localhost')
    await expect(p.llm.complete({ provider: 'openai', model: 'm', messages: [] })).rejects.toThrow(/No API key/)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('sends a raw body for tool calling and returns the provider JSON (B-026)', async () => {
    const reply = { choices: [{ message: { role: 'assistant', content: null, tool_calls: [] } }] }
    const fetch = vi.fn(async (..._args: Parameters<typeof globalThis.fetch>) => ok(reply))
    const p = createWebPlatform({ localStorage: new FakeLocalStorage(), fetch })
    const body = { model: 'qwen3', messages: [{ role: 'user', content: 'hi' }], tools: [{ type: 'function', function: { name: 'play', parameters: { type: 'object' } } }] }
    expect(await p.llm.call({ provider: 'ollama', body })).toEqual(reply)
    expect(String(fetch.mock.calls[0]![0])).toBe('http://localhost:11434/v1/chat/completions')
    expect(JSON.parse(String(fetch.mock.calls[0]![1]!.body))).toEqual(body)
    await expect(p.llm.call({ provider: 'openai', body: {} })).rejects.toThrow(/needs a model/)
    await expect(p.llm.call({ provider: 'local', body: { model: 'm', stream: true } })).rejects.toThrow(/Streaming/)
    await p.llm.setKey('azure', 'az')
    await expect(p.llm.call({ provider: 'azure', body })).rejects.toThrow(/resource endpoint/)
    await expect(p.llm.call({ provider: 'azure', body, endpoint: 'http://res.openai.azure.com' })).rejects.toThrow(/Not an Azure/)
    await expect(p.llm.call({ provider: 'azure', body, endpoint: 'https://res.openai.azure.com.evil.example' })).rejects.toThrow(/Not an Azure/)
    await p.llm.call({ provider: 'azure', body, endpoint: 'https://res.openai.azure.com/' })
    expect(String(fetch.mock.calls[1]![0])).toBe('https://res.openai.azure.com/openai/v1/chat/completions')
    expect((fetch.mock.calls[1]![1]!.headers as Record<string, string>)['api-key']).toBe('az')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('reports provider errors and is unavailable without fetch or storage', async () => {
    const fetch = vi.fn(async () => new Response('no', { status: 401 }))
    const p = createWebPlatform({ localStorage: new FakeLocalStorage(), fetch })
    await p.llm.setKey('openai', 'bad')
    await expect(p.llm.complete({ provider: 'openai', model: 'm', messages: [] })).rejects.toThrow(/401/)
    expect((await createWebPlatform({ localStorage: new FakeLocalStorage() }).llm.capability()).status).toBe('unavailable')
    expect((await createWebPlatform({ fetch }).llm.capability()).status).toBe('unavailable')
  })
})

describe('detectCapabilities', () => {
  it('reports every capability for a Safari-like browser without failing', async () => {
    const env: WebEnv = { navigator: { permissions: permissions('prompt') }, localStorage: new FakeLocalStorage(), fetch: vi.fn() }
    const report = await createWebPlatform(env).detectCapabilities()
    expect(Object.keys(report).sort()).toEqual(['llm', 'midi', 'osc', 'serial', 'sharedMemory', 'storage'])
    expect(report.midi).toEqual({ status: 'unavailable', reason: 'MIDI unavailable in this browser' })
    expect(report.serial.status).toBe('unavailable')
    expect(report.osc.status).toBe('unavailable')
    expect(report.llm.status).toBe('available')
    expect(report.storage.status).toBe('available')
    expect(report.sharedMemory.status).toBe('unavailable')
  })

  it('never prompts: detection does not call requestMIDIAccess or requestPort', async () => {
    const requestMIDIAccess = vi.fn()
    const requestPort = vi.fn()
    await createWebPlatform({ navigator: { requestMIDIAccess, serial: { requestPort } } }).detectCapabilities()
    expect(requestMIDIAccess).not.toHaveBeenCalled()
    expect(requestPort).not.toHaveBeenCalled()
  })
})
