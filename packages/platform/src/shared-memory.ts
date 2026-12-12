import { browserEnv, type WebEnv } from './env.ts'
import type { Capability } from './types.ts'

// SharedArrayBuffer is only usable when the page is cross-origin isolated (COOP + COEP headers). Without it
// the constructor may exist but posting the buffer to a worker fails, so isolation is the deciding check.
export function sharedMemoryCapability(env: WebEnv = browserEnv()): Capability {
  if (env.crossOriginIsolated !== true) {
    return { status: 'unavailable', reason: 'Shared memory needs a cross-origin isolated page; using copied buffers instead' }
  }
  if (!env.SharedArrayBuffer) {
    return { status: 'unavailable', reason: 'SharedArrayBuffer unavailable in this browser; using copied buffers instead' }
  }
  return { status: 'available' }
}

export interface AudioBufferMemory {
  buffer: ArrayBuffer | SharedArrayBuffer
  shared: boolean
}

/** A SharedArrayBuffer when the page is cross-origin isolated, otherwise a plain ArrayBuffer. */
export function createBuffer(byteLength: number, env: WebEnv = browserEnv()): AudioBufferMemory {
  if (sharedMemoryCapability(env).status === 'available') {
    return { buffer: new env.SharedArrayBuffer!(byteLength), shared: true }
  }
  return { buffer: new ArrayBuffer(byteLength), shared: false }
}
