import { describe, expect, it } from 'vitest'
import { createBuffer, sharedMemoryCapability } from './index.ts'

describe('shared memory', () => {
  it('uses SharedArrayBuffer when the page is cross-origin isolated', () => {
    const env = { crossOriginIsolated: true, SharedArrayBuffer }
    expect(sharedMemoryCapability(env)).toEqual({ status: 'available' })
    const m = createBuffer(64, env)
    expect(m.shared).toBe(true)
    expect(m.buffer).toBeInstanceOf(SharedArrayBuffer)
    expect(m.buffer.byteLength).toBe(64)
  })

  it('falls back to a plain ArrayBuffer when the page is not isolated, even if the constructor exists', () => {
    for (const crossOriginIsolated of [false, undefined]) {
      const env = { crossOriginIsolated, SharedArrayBuffer }
      expect(sharedMemoryCapability(env).status).toBe('unavailable')
      const m = createBuffer(64, env)
      expect(m.shared).toBe(false)
      expect(m.buffer).toBeInstanceOf(ArrayBuffer)
      expect(m.buffer).not.toBeInstanceOf(SharedArrayBuffer)
      expect(m.buffer.byteLength).toBe(64)
    }
  })

  it('falls back when isolated but the browser has no SharedArrayBuffer', () => {
    const env = { crossOriginIsolated: true }
    expect(sharedMemoryCapability(env).status).toBe('unavailable')
    expect(createBuffer(8, env).shared).toBe(false)
  })
})
