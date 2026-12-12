// OSC 1.0 messages, written clean-room from the specification
// (https://opensoundcontrol.stanford.edu/spec-1_0.html): an address pattern, a type tag string starting
// with ",", then the arguments, every part big-endian and padded with zero bytes to a multiple of 4.
//
// Argument mapping: an integer number in int32 range is "i", any other number is "f" (float32), a string is
// "s", a Uint8Array is "b" (blob), and a boolean is "T" or "F", which carry no bytes.

import type { OscArgument, OscMessage } from '@creamymusic/platform'

const pad4 = (n: number) => (n + 3) & ~3

/** An OSC-string: the bytes, at least one zero byte, then zeros up to a multiple of 4. */
function oscString(s: string): Uint8Array {
  const bytes = new TextEncoder().encode(s)
  if (bytes.includes(0)) throw new Error('OSC strings cannot contain a zero byte')
  const out = new Uint8Array(pad4(bytes.length + 1))
  out.set(bytes)
  return out
}

function oscBlob(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + pad4(data.length))
  new DataView(out.buffer).setInt32(0, data.length)
  out.set(data, 4)
  return out
}

function int32(n: number): Uint8Array {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setInt32(0, n)
  return out
}

function float32(n: number): Uint8Array {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setFloat32(0, n)
  return out
}

const isInt32 = (n: number) => Number.isInteger(n) && n >= -0x80000000 && n <= 0x7fffffff

/** An address pattern starts with "/" and holds printable ASCII only, without spaces or "#". */
export function isValidAddress(address: string): boolean {
  return /^\/[\x21-\x22\x24-\x7e]*$/.test(address)
}

export function encodeOscMessage(message: OscMessage): Uint8Array {
  if (!isValidAddress(message.address)) throw new Error(`Invalid OSC address: ${JSON.stringify(message.address)}`)
  let tags = ','
  const parts: Uint8Array[] = []
  for (const arg of message.args) {
    if (typeof arg === 'number') {
      if (isInt32(arg)) {
        tags += 'i'
        parts.push(int32(arg))
      } else {
        tags += 'f'
        parts.push(float32(arg))
      }
    } else if (typeof arg === 'string') {
      tags += 's'
      parts.push(oscString(arg))
    } else if (typeof arg === 'boolean') {
      tags += arg ? 'T' : 'F'
    } else if (arg instanceof Uint8Array) {
      tags += 'b'
      parts.push(oscBlob(arg))
    } else {
      throw new Error(`Unsupported OSC argument: ${String(arg)}`)
    }
  }
  const chunks = [oscString(message.address), oscString(tags), ...parts]
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}

/** Decodes one OSC message (not a bundle). Throws on anything malformed. */
export function decodeOscMessage(packet: Uint8Array): OscMessage {
  if (packet.length % 4 !== 0) throw new Error('OSC packet size is not a multiple of 4')
  const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength)
  let offset = 0
  function readString(): string {
    const end = packet.indexOf(0, offset)
    if (end < 0) throw new Error('Unterminated OSC string')
    const s = new TextDecoder().decode(packet.subarray(offset, end))
    offset = pad4(end + 1)
    return s
  }
  function need(n: number) {
    if (offset + n > packet.length) throw new Error('OSC packet ends early')
  }
  const address = readString()
  if (!isValidAddress(address)) throw new Error(`Invalid OSC address: ${JSON.stringify(address)}`)
  const tags = offset < packet.length ? readString() : ','
  if (!tags.startsWith(',')) throw new Error('OSC type tag string must start with ","')
  const args: OscArgument[] = []
  for (const tag of tags.slice(1)) {
    if (tag === 'i') {
      need(4)
      args.push(view.getInt32(offset))
      offset += 4
    } else if (tag === 'f') {
      need(4)
      args.push(view.getFloat32(offset))
      offset += 4
    } else if (tag === 's') {
      args.push(readString())
    } else if (tag === 'b') {
      need(4)
      const size = view.getInt32(offset)
      offset += 4
      need(size)
      args.push(packet.slice(offset, offset + size))
      offset += pad4(size)
    } else if (tag === 'T' || tag === 'F') {
      args.push(tag === 'T')
    } else {
      throw new Error(`Unsupported OSC type tag: ${tag}`)
    }
  }
  if (offset > packet.length) throw new Error('OSC packet ends early')
  return { address, args }
}
