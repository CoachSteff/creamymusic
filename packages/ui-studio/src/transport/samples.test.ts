import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { decodeBank, sampleHash, type Manifest } from '@creamymusic/audio-engine/bank'
import { DECODE_RATE, WORKER_ANSWER_FLOOR_MS, decodeTiming, loadBank, workerAnswerBound } from './samples.ts'

// B-145: a decode Worker that never answers and never errors is given up on after a bound derived from the bank's
// bytes; the page then decodes the bank itself, and the samples are the ones the Worker's path would have made.

const publicDir = fileURLToPath(new URL('../../public/', import.meta.url))

/** A Worker that takes the request and is never heard from again. */
class SilentWorker {
  static made: SilentWorker[] = []
  posted = 0
  terminated = false
  onmessage: unknown = null
  onerror: unknown = null
  onmessageerror: unknown = null
  constructor() { SilentWorker.made.push(this) }
  postMessage() { this.posted++ }
  terminate() { this.terminated = true }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  SilentWorker.made = []
})

describe('workerAnswerBound', () => {
  it('is the floor for an empty bank and grows with the bank', () => {
    expect(workerAnswerBound(0)).toBe(WORKER_ANSWER_FLOOR_MS)
    expect(workerAnswerBound(3e6)).toBeGreaterThan(workerAnswerBound(1e6))
  })
})

describe('loadBank with a Worker that never answers', () => {
  it('terminates it after the bound and decodes the same bank on the page', async () => {
    vi.stubGlobal('document', { baseURI: 'http://studio.test/' })
    vi.stubGlobal('fetch', async (url: URL) => {
      const path = decodeURIComponent(new URL(url).pathname.slice(1))
      try {
        return new Response(await readFile(publicDir + path))
      } catch {
        return new Response(null, { status: 404 })
      }
    })
    vi.stubGlobal('Worker', SilentWorker)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const loading = loadBank()
    // Not vi.waitFor: under fake timers it advances them itself.
    while (!SilentWorker.made[0]?.posted) await new Promise((r) => setImmediate(r))
    const [worker] = SilentWorker.made

    const manifest = JSON.parse(await readFile(publicDir + 'samples/manifest.json', 'utf8')) as Manifest
    const bytes = await Promise.all(manifest.sounds.map((s) => Promise.all(s.files.map(async (f) => {
      const b = await readFile(publicDir + 'samples/' + f.file)
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
    }))))
    const bound = workerAnswerBound(bytes.flat().reduce((n, b) => n + b.byteLength, 0))
    expect(bound).toBeGreaterThan(WORKER_ANSWER_FLOOR_MS)

    vi.advanceTimersByTime(bound - 1)
    expect(worker.terminated).toBe(false)
    vi.advanceTimersByTime(1)
    expect(worker.terminated).toBe(true)
    vi.useRealTimers()

    const loaded = await loading
    expect(decodeTiming.worker).toBe(false)
    expect(decodeTiming.timedOut).toBe(true)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('decode worker did not answer'))

    // What decode-worker.ts computes for the same bytes.
    const viaWorker = decodeBank(manifest, bytes, DECODE_RATE, () => {})
    const hashes = Object.fromEntries(Object.entries(viaWorker.samples).map(([k, s]) => [k, sampleHash(s)]))
    expect(Object.keys(hashes).length).toBeGreaterThan(0)
    expect(loaded.hashes).toEqual(hashes)
    expect(loaded.failed).toEqual(viaWorker.failed)
  })
})
