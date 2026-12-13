// Fakes for the navigator APIs, used by the unit tests.

export class FakeLocalStorage implements Storage {
  private map = new Map<string, string>()
  readOnly = false
  get length() {
    return this.map.size
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null
  }
  getItem(k: string) {
    return this.map.get(k) ?? null
  }
  setItem(k: string, v: string) {
    if (this.readOnly) throw new DOMException('quota', 'QuotaExceededError')
    this.map.set(k, String(v))
  }
  removeItem(k: string) {
    this.map.delete(k)
  }
  clear() {
    this.map.clear()
  }
  [name: string]: unknown
}

export class FakeMidiPort extends EventTarget {
  state: 'connected' | 'disconnected' = 'connected'
  sent: { data: number[] | Uint8Array; timestamp?: number }[] = []
  constructor(
    readonly id: string,
    readonly name: string,
    readonly manufacturer = 'Fake',
  ) {
    super()
  }
  send(data: number[] | Uint8Array, timestamp?: number) {
    this.sent.push({ data, timestamp })
  }
  receive(bytes: number[]) {
    const e = new Event('midimessage') as Event & { data: Uint8Array }
    Object.defineProperty(e, 'data', { value: new Uint8Array(bytes) })
    this.dispatchEvent(e)
  }
}

export function fakeMidiAccess(inputs: FakeMidiPort[], outputs: FakeMidiPort[]) {
  return Object.assign(new EventTarget(), {
    inputs: new Map(inputs.map((p) => [p.id, p])),
    outputs: new Map(outputs.map((p) => [p.id, p])),
  }) as unknown as MIDIAccess
}

/** Plugs `port` into the fake access's inputs, or unplugs it, and dispatches `statechange` as a browser does. */
export function plugInput(access: MIDIAccess, port: FakeMidiPort, connected: boolean) {
  plug(access, 'inputs', port, connected)
}

/** The same for an output. */
export function plugOutput(access: MIDIAccess, port: FakeMidiPort, connected: boolean) {
  plug(access, 'outputs', port, connected)
}

function plug(access: MIDIAccess, map: 'inputs' | 'outputs', port: FakeMidiPort, connected: boolean) {
  port.state = connected ? 'connected' : 'disconnected'
  ;(access[map] as unknown as Map<string, FakeMidiPort>).set(port.id, port)
  const e = new Event('statechange')
  Object.defineProperty(e, 'port', { value: port })
  access.dispatchEvent(e)
}

export function fakeSerialPort(incoming: Uint8Array[]) {
  const written: Uint8Array[] = []
  let opened: { baudRate: number } | undefined
  let closed = false
  const port = {
    readable: new ReadableStream<Uint8Array>({
      start(c) {
        for (const chunk of incoming) c.enqueue(chunk)
      },
    }),
    writable: new WritableStream<Uint8Array>({ write: (chunk) => void written.push(chunk) }),
    async open(o: { baudRate: number }) {
      opened = o
    },
    async close() {
      closed = true
    },
  }
  return { port, written, opened: () => opened, closed: () => closed }
}
