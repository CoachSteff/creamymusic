// The browser globals the web implementation reads. Everything goes through this object, so tests can pass
// fakes and the detection never assumes an API exists.

export interface WebSerialPort {
  open(options: { baudRate: number }): Promise<void>
  close(): Promise<void>
  readable: ReadableStream<Uint8Array> | null
  writable: WritableStream<Uint8Array> | null
}

export interface WebSerial {
  requestPort(options?: { filters?: { usbVendorId?: number; usbProductId?: number }[] }): Promise<WebSerialPort>
}

export interface WebNavigator {
  requestMIDIAccess?: (options?: MIDIOptions) => Promise<MIDIAccess>
  serial?: WebSerial
  permissions?: { query(descriptor: { name: string }): Promise<{ state: string }> }
}

export interface WebEnv {
  navigator?: WebNavigator
  localStorage?: globalThis.Storage
  fetch?: typeof fetch
  crossOriginIsolated?: boolean
  SharedArrayBuffer?: SharedArrayBufferConstructor
}

export function browserEnv(): WebEnv {
  const g = globalThis as typeof globalThis & { crossOriginIsolated?: boolean }
  let localStorage: globalThis.Storage | undefined
  try {
    // Reading localStorage throws when the user blocks site data.
    localStorage = g.localStorage
  } catch {
    localStorage = undefined
  }
  return {
    navigator: g.navigator as WebNavigator | undefined,
    localStorage,
    fetch: typeof g.fetch === 'function' ? g.fetch.bind(g) : undefined,
    crossOriginIsolated: g.crossOriginIsolated,
    SharedArrayBuffer: typeof g.SharedArrayBuffer === 'function' ? g.SharedArrayBuffer : undefined,
  }
}
