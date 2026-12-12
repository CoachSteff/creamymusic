import { describe, expect, it } from 'vitest'
import { decodeOscMessage, encodeOscMessage, isValidAddress } from './osc.ts'

const hex = (s: string) => Uint8Array.from(s.replace(/\s+/g, '').match(/../g)!.map((b) => parseInt(b, 16)))

// The OSC 1.0 specification's example messages, byte for byte. Its ",f 440.0" example is decoded below:
// a JS 440 is an integer, so this encoder sends it as "i".
describe('encodeOscMessage', () => {
  it('matches the spec example "/foo" 1000, -1, "hello", 1.234, 5.678', () => {
    const bytes = encodeOscMessage({ address: '/foo', args: [1000, -1, 'hello', 1.234, 5.678] })
    expect([...bytes]).toEqual([
      ...hex('2f666f6f 00000000 2c696973 66660000 000003e8 ffffffff 68656c6c 6f000000 3f9df3b6 40b5b22d'),
    ])
  })

  it('pads strings with one to four zero bytes', () => {
    expect([...encodeOscMessage({ address: '/abc', args: [] })]).toEqual([...hex('2f616263 00000000 2c000000')])
    expect([...encodeOscMessage({ address: '/ab', args: ['xyz'] })]).toEqual([...hex('2f616200 2c730000 78797a00')])
  })

  it('encodes blobs with a size and padding, and booleans as tags without bytes', () => {
    const bytes = encodeOscMessage({ address: '/b', args: [Uint8Array.from([1, 2, 3, 4, 5]), true, false] })
    expect([...bytes]).toEqual([...hex('2f620000 2c625446 00000000 00000005 01020304 05000000')])
  })

  it('uses float32 for non-integers and for integers outside int32', () => {
    const bytes = encodeOscMessage({ address: '/f', args: [0.5, 2 ** 31] })
    expect([...bytes]).toEqual([...hex('2f660000 2c666600 3f000000 4f000000')])
  })

  it('rejects addresses without a leading slash, with spaces or #, and strings with a zero byte', () => {
    expect(() => encodeOscMessage({ address: 'foo', args: [] })).toThrow(/Invalid OSC address/)
    expect(() => encodeOscMessage({ address: '/a b', args: [] })).toThrow(/Invalid OSC address/)
    expect(() => encodeOscMessage({ address: '#bundle', args: [] })).toThrow(/Invalid OSC address/)
    expect(() => encodeOscMessage({ address: '/a', args: ['x\0y'] })).toThrow(/zero byte/)
    expect(isValidAddress('/creamymusic/test')).toBe(true)
  })
})

describe('decodeOscMessage', () => {
  it('decodes the spec example ",f 440.0" for "/oscillator/4/frequency"', () => {
    const packet = hex('2f6f7363 696c6c61 746f722f 342f6672 65717565 6e637900 2c660000 43dc0000')
    expect(decodeOscMessage(packet)).toEqual({ address: '/oscillator/4/frequency', args: [440] })
  })

  it('round-trips every argument type', () => {
    const message = { address: '/creamymusic/test', args: [7, -2.5, 'snare', Uint8Array.from([9, 8, 7]), true, false] }
    expect(decodeOscMessage(encodeOscMessage(message))).toEqual(message)
  })

  it('throws on truncated or misaligned packets', () => {
    expect(() => decodeOscMessage(hex('2f6100'))).toThrow(/multiple of 4/)
    expect(() => decodeOscMessage(hex('2f610000 2c690000'))).toThrow(/ends early/)
    expect(() => decodeOscMessage(hex('2f610000 2c780000'))).toThrow(/Unsupported OSC type tag/)
  })
})
