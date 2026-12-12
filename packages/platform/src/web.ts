import { browserEnv, type WebEnv, type WebSerialPort } from './env.ts'
import { sharedMemoryCapability } from './shared-memory.ts'
import {
  UnavailableError,
  type Capability,
  type CapabilityReport,
  type Llm,
  type LlmProviderId,
  type LlmRequest,
  type Midi,
  type MidiConnection,
  type MidiPortInfo,
  type Osc,
  type Platform,
  type PlatformStorage,
  type Serial,
  type SerialConnection,
} from './types.ts'

const available: Capability = { status: 'available' }

async function ensure(capability: keyof CapabilityReport, check: () => Promise<Capability>) {
  const c = await check()
  if (c.status === 'unavailable') throw new UnavailableError(capability, c.reason)
}

// MIDI

export function webMidi(env: WebEnv): Midi {
  const nav = env.navigator
  async function capability(): Promise<Capability> {
    if (typeof nav?.requestMIDIAccess !== 'function') {
      return { status: 'unavailable', reason: 'MIDI unavailable in this browser' }
    }
    // The API exists. Whether access is granted is a separate question, answered without prompting.
    const ask = 'MIDI needs your permission; the browser asks when you connect'
    if (typeof nav.permissions?.query !== 'function') return { status: 'permission-needed', reason: ask }
    try {
      const { state } = await nav.permissions.query({ name: 'midi' })
      if (state === 'granted') return available
      if (state === 'denied') {
        return { status: 'permission-needed', reason: 'MIDI permission was refused; allow it in the site settings' }
      }
      return { status: 'permission-needed', reason: ask }
    } catch {
      return { status: 'permission-needed', reason: ask }
    }
  }
  return {
    capability,
    async connect(options) {
      await ensure('midi', capability)
      const access = await nav!.requestMIDIAccess!({ sysex: options?.sysex ?? false })
      return wrapMidiAccess(access)
    },
  }
}

function portInfo(port: MIDIPort, direction: 'input' | 'output'): MidiPortInfo {
  return { id: port.id, name: port.name ?? '', manufacturer: port.manufacturer ?? '', direction }
}

function wrapMidiAccess(access: MIDIAccess): MidiConnection {
  return {
    inputs: () => [...access.inputs.values()].map((p) => portInfo(p, 'input')),
    outputs: () => [...access.outputs.values()].map((p) => portInfo(p, 'output')),
    send(outputId, data, timestamp) {
      const output = access.outputs.get(outputId)
      if (!output) throw new Error(`No MIDI output with id ${outputId}`)
      output.send(data, timestamp)
    },
    onMessage(inputId, listener) {
      const input = access.inputs.get(inputId)
      if (!input) throw new Error(`No MIDI input with id ${inputId}`)
      const handler = (e: Event) => {
        const m = e as MIDIMessageEvent
        if (m.data) listener(m.data, m.timeStamp)
      }
      input.addEventListener('midimessage', handler)
      return () => input.removeEventListener('midimessage', handler)
    },
  }
}

// Serial

export function webSerial(env: WebEnv): Serial {
  const nav = env.navigator
  async function capability(): Promise<Capability> {
    if (typeof nav?.serial?.requestPort !== 'function') {
      return { status: 'unavailable', reason: 'Serial unavailable in this browser' }
    }
    return available
  }
  return {
    capability,
    async connect({ baudRate, filters }) {
      await ensure('serial', capability)
      const port = await nav!.serial!.requestPort(filters ? { filters } : undefined)
      await port.open({ baudRate })
      return wrapSerialPort(port)
    },
  }
}

function wrapSerialPort(port: WebSerialPort): SerialConnection {
  const listeners = new Set<(data: Uint8Array) => void>()
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  async function readLoop(r: ReadableStreamDefaultReader<Uint8Array>) {
    for (;;) {
      const { value, done } = await r.read()
      if (done) break
      if (value) for (const l of listeners) l(value)
    }
  }
  return {
    async write(data) {
      if (!port.writable) throw new Error('Serial port is not writable')
      const writer = port.writable.getWriter()
      try {
        await writer.write(data)
      } finally {
        writer.releaseLock()
      }
    },
    onData(listener) {
      listeners.add(listener)
      if (!reader && port.readable) {
        reader = port.readable.getReader()
        void readLoop(reader).catch(() => {})
      }
      return () => listeners.delete(listener)
    },
    async close() {
      listeners.clear()
      if (reader) {
        await reader.cancel().catch(() => {})
        reader.releaseLock()
        reader = undefined
      }
      await port.close()
    },
  }
}

// OSC: web pages cannot open UDP sockets (ADR-005), so OSC needs the desktop app or a local bridge (B-044).

const oscReason = 'OSC unavailable in this browser: web pages cannot send UDP. Use the desktop app or a local OSC bridge'

export function webOsc(): Osc {
  return {
    capability: async () => ({ status: 'unavailable', reason: oscReason }),
    send: async () => {
      throw new UnavailableError('osc', oscReason)
    },
  }
}

// Storage: localStorage under one prefix, so Creamymusic's keys never mix with other data on the origin.

const PREFIX = 'creamymusic.'

export function webStorage(env: WebEnv): PlatformStorage {
  const ls = env.localStorage
  async function capability(): Promise<Capability> {
    if (!ls) return { status: 'unavailable', reason: 'Browser storage is blocked, so projects and keys cannot be saved' }
    try {
      ls.setItem(`${PREFIX}probe`, '1')
      ls.removeItem(`${PREFIX}probe`)
      return available
    } catch {
      return { status: 'unavailable', reason: 'Browser storage is full or read-only, so projects and keys cannot be saved' }
    }
  }
  const store = () => {
    if (!ls) throw new UnavailableError('storage', 'Browser storage is blocked')
    return ls
  }
  return {
    capability,
    get: async (key) => store().getItem(PREFIX + key) ?? undefined,
    set: async (key, value) => store().setItem(PREFIX + key, value),
    remove: async (key) => store().removeItem(PREFIX + key),
    async keys(prefix = '') {
      const s = store()
      const out: string[] = []
      for (let i = 0; i < s.length; i++) {
        const k = s.key(i)
        if (k?.startsWith(PREFIX + prefix)) out.push(k.slice(PREFIX.length))
      }
      return out.sort()
    },
  }
}

// LLM (ADR-003): the user's own key, kept in browser storage and sent only to the chosen provider's host.

interface ProviderSpec {
  url: string
  needsKey: boolean
  headers(key: string | undefined): Record<string, string>
  body(r: LlmRequest): unknown
  text(json: unknown): string
}

const openAiShape = {
  body: (r: LlmRequest) => ({ model: r.model, messages: r.messages, max_tokens: r.maxTokens }),
  text: (json: unknown) => (json as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content ?? '',
}

export const providers: Record<LlmProviderId, ProviderSpec> = {
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    needsKey: true,
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    ...openAiShape,
  },
  anthropic: {
    url: 'https://api.anthropic.com/v1/messages',
    needsKey: true,
    headers: (key) => ({
      'x-api-key': key ?? '',
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    }),
    body: (r) => ({
      model: r.model,
      max_tokens: r.maxTokens ?? 1024,
      system: r.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n') || undefined,
      messages: r.messages.filter((m) => m.role !== 'system'),
    }),
    text: (json) =>
      ((json as { content?: { type: string; text?: string }[] }).content ?? [])
        .filter((c) => c.type === 'text')
        .map((c) => c.text ?? '')
        .join(''),
  },
  // LM Studio's default local server; it needs `--cors` to accept calls from a page (ADR-003).
  local: { url: 'http://localhost:1234/v1/chat/completions', needsKey: false, headers: () => ({}), ...openAiShape },
}

export function webLlm(env: WebEnv, storage: PlatformStorage): Llm {
  const keyName = (p: LlmProviderId) => `llm.key.${p}`
  async function capability(): Promise<Capability> {
    if (!env.fetch) return { status: 'unavailable', reason: 'This browser cannot make network requests' }
    const s = await storage.capability()
    if (s.status === 'unavailable') return { status: 'unavailable', reason: `Your API key cannot be kept: ${s.reason}` }
    return available
  }
  return {
    capability,
    setKey: (p, key) => storage.set(keyName(p), key),
    hasKey: async (p) => (await storage.get(keyName(p))) !== undefined,
    forgetKey: (p) => storage.remove(keyName(p)),
    async complete(request) {
      await ensure('llm', capability)
      const spec = providers[request.provider]
      const key = await storage.get(keyName(request.provider))
      if (spec.needsKey && !key) throw new Error(`No API key stored for ${request.provider}`)
      const res = await env.fetch!(spec.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...spec.headers(key) },
        body: JSON.stringify(spec.body(request)),
      })
      if (!res.ok) throw new Error(`${request.provider} answered ${res.status}`)
      return spec.text(await res.json())
    },
  }
}

export function createWebPlatform(env: WebEnv = browserEnv()): Platform {
  const storage = webStorage(env)
  const platform: Platform = {
    kind: 'web',
    midi: webMidi(env),
    serial: webSerial(env),
    osc: webOsc(),
    llm: webLlm(env, storage),
    storage,
    async detectCapabilities() {
      const [midi, serial, osc, llm, storageCap] = await Promise.all([
        platform.midi.capability(),
        platform.serial.capability(),
        platform.osc.capability(),
        platform.llm.capability(),
        storage.capability(),
      ])
      return { midi, serial, osc, llm, storage: storageCap, sharedMemory: sharedMemoryCapability(env) }
    },
  }
  return platform
}
