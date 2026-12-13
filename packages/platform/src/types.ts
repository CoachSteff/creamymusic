// The platform contract (ADR-005). Code outside this package never checks for a browser or for Electron;
// it calls these interfaces and reads the capability report.

export type Capability =
  | { status: 'available' }
  | { status: 'permission-needed'; reason: string }
  | { status: 'unavailable'; reason: string }

export interface CapabilityReport {
  midi: Capability
  serial: Capability
  osc: Capability
  llm: Capability
  storage: Capability
  /** SharedArrayBuffer, which needs crossOriginIsolated. */
  sharedMemory: Capability
}

export class UnavailableError extends Error {
  constructor(
    readonly capability: keyof CapabilityReport,
    reason: string,
  ) {
    super(reason)
    this.name = 'UnavailableError'
  }
}

// MIDI

export interface MidiPortInfo {
  id: string
  name: string
  manufacturer: string
  direction: 'input' | 'output'
}

export interface MidiConnection {
  inputs(): MidiPortInfo[]
  outputs(): MidiPortInfo[]
  send(outputId: string, data: number[] | Uint8Array, timestamp?: number): void
  /** Returns a function that stops listening. */
  onMessage(inputId: string, listener: (data: Uint8Array, timestamp: number) => void): () => void
  /** Calls `listener` with the inputs present whenever a port is plugged in or removed. Returns a function that stops listening. */
  onInputsChange(listener: (inputs: MidiPortInfo[]) => void): () => void
  /** The same for outputs: called with the outputs present whenever a port is plugged in or removed. */
  onOutputsChange(listener: (outputs: MidiPortInfo[]) => void): () => void
}

export interface Midi {
  capability(): Promise<Capability>
  /** Asks the browser or OS for access; this is where a permission prompt appears. */
  connect(options?: { sysex?: boolean }): Promise<MidiConnection>
}

// Serial

export interface SerialConnection {
  write(data: Uint8Array): Promise<void>
  /** Returns a function that stops listening. */
  onData(listener: (data: Uint8Array) => void): () => void
  close(): Promise<void>
}

export interface Serial {
  capability(): Promise<Capability>
  /** Lets the user pick a port; on the web this must follow a user gesture. */
  connect(options: { baudRate: number; filters?: { usbVendorId?: number; usbProductId?: number }[] }): Promise<SerialConnection>
}

// OSC

export type OscArgument = number | string | boolean | Uint8Array

export interface OscMessage {
  address: string
  args: OscArgument[]
}

export interface Osc {
  capability(): Promise<Capability>
  send(target: { host: string; port: number }, message: OscMessage): Promise<void>
}

// LLM (ADR-003: the user's own key, stored on the device, sent only to the provider's host)

/** `local` is LM Studio's default server, `ollama` Ollama's; both speak the OpenAI Chat Completions shape. */
export type LlmProviderId = 'openai' | 'azure' | 'anthropic' | 'local' | 'ollama'

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LlmRequest {
  provider: LlmProviderId
  model: string
  messages: LlmMessage[]
  maxTokens?: number
  /** Azure OpenAI only: the resource endpoint, such as https://my-resource.openai.azure.com. */
  endpoint?: string
}

/**
 * A provider request whose body the caller builds (the agent's tool-calling adapters). The platform picks the
 * URL and adds the key, so the key never reaches the caller and goes only to the provider's own host.
 */
export interface LlmCall {
  provider: LlmProviderId
  /** The JSON request body, in the provider's own shape. It must name a `model` and must not ask to stream. */
  body: Record<string, unknown>
  /** Azure OpenAI only, as in LlmRequest. */
  endpoint?: string
}

export interface Llm {
  capability(): Promise<Capability>
  setKey(provider: LlmProviderId, key: string): Promise<void>
  hasKey(provider: LlmProviderId): Promise<boolean>
  forgetKey(provider: LlmProviderId): Promise<void>
  complete(request: LlmRequest): Promise<string>
  /** Sends a provider-shaped body and resolves to the provider's parsed JSON response. */
  call(request: LlmCall): Promise<unknown>
}

// Storage

export interface PlatformStorage {
  capability(): Promise<Capability>
  get(key: string): Promise<string | undefined>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
  keys(prefix?: string): Promise<string[]>
}

export interface Platform {
  kind: 'web' | 'desktop' | 'fake'
  detectCapabilities(): Promise<CapabilityReport>
  midi: Midi
  serial: Serial
  osc: Osc
  llm: Llm
  storage: PlatformStorage
}
