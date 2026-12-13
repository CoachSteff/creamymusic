// Loads the starter sample bank (B-013) from the studio's own origin: public/samples/manifest.json and the
// files it lists, by URLs relative to the page, so the same code works on http(s):// and on app://.
// Fetching and decoding both start with the page (B-089) and need no AudioContext, so the first Play never waits
// for the bank. Decoding is pure TypeScript shared with the CLI (B-117), not the browser's decodeAudioData, whose
// resampler differs per browser.

import { decodeSteps, sampleHashSteps, type LoadedBank, type Manifest } from '@creamymusic/audio-engine/bank'
import { sampleCacheName } from './sample-cache.ts'
import type { DecodeRequest } from './decode-worker.ts'

export type { LoadedBank, Manifest, ManifestFile, ManifestSound } from '@creamymusic/audio-engine/bank'

const base = () => new URL('samples/', document.baseURI)

/**
 * The cache the service worker serves samples from, when this page is not yet under its control (a first
 * visit): the page puts what it fetched there, manifest included, so the worker need not download the bank a
 * second time (B-086, B-126).
 */
async function workerCache(manifest: ArrayBuffer): Promise<Cache | undefined> {
  try {
    if (!/^https?:$/.test(location.protocol) || !('caches' in globalThis) || !('serviceWorker' in navigator)) return undefined
    return await caches.open(await sampleCacheName(manifest))
  } catch {
    return undefined
  }
}

async function fetchFile(url: URL, cache: Cache | undefined): Promise<ArrayBuffer | undefined> {
  try {
    const res = await fetch(url)
    if (!res.ok) return undefined
    const copy = cache ? res.clone() : undefined // before the body is read: a read body cannot be cloned
    const [bytes] = await Promise.all([res.arrayBuffer(), copy && cache?.put(url, copy).catch(() => {})])
    return bytes
  } catch {
    return undefined
  }
}

let settle!: () => void
/**
 * Settles (never rejects) once the page's first fetch of the bank is over, cache writes included. offline.ts
 * waits for it before the worker caches the bank, so the two never download the same file at once.
 */
export const samplesFetched = new Promise<void>((resolve) => (settle = resolve))

/** Fetches the manifest and every file's bytes; a file that fails is listed in `failed`, not thrown. */
export async function fetchSamples() {
  try {
    return await fetchBank()
  } finally {
    settle()
  }
}

async function fetchBank() {
  const url = new URL('manifest.json', base())
  // Asked before the fetch: the worker can take control while the manifest is on its way, and then it has not
  // seen this response (B-126).
  const uncontrolled = !globalThis.navigator?.serviceWorker?.controller
  const res = await fetch(url)
  if (!res.ok) throw new Error(`samples/manifest.json answered ${res.status}`)
  const copy = res.clone()
  const raw = await res.arrayBuffer()
  const manifest = JSON.parse(new TextDecoder().decode(raw)) as Manifest
  const cache = uncontrolled ? await workerCache(raw) : undefined
  // The worker reads the bank's file list from this copy instead of fetching the manifest again (B-126).
  await cache?.put(url, copy).catch(() => {})
  // A file asked for once the worker controls the page goes through it, and the worker caches what it serves.
  const files = globalThis.navigator?.serviceWorker?.controller ? undefined : cache
  const bytes = await Promise.all(manifest.sounds.map((s) => Promise.all(s.files.map((f) => fetchFile(new URL(f.file, base()), files)))))
  return { manifest, bytes }
}

/** The rate the bank is decoded at, before any AudioContext exists; the worklet resamples from it as needed. */
export const DECODE_RATE = 48000

/**
 * A macrotask boundary: lets the browser handle input and paint before the next piece of work. A MessageChannel
 * rather than setTimeout, which is clamped to 4 ms once nested and to a second in a background tab.
 */
const nextTask = () => new Promise<void>((resolve) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = () => { port1.close(); resolve() }
  port2.postMessage(undefined)
})

/**
 * Main-thread cost of decoding the bank (B-132): each synchronous block's length in ms, when decoding began and
 * ended (performance.now()), and whether a Worker did the decoding.
 */
export const decodeTiming: { blocks: number[]; start: number; end: number; worker: boolean; timedOut: boolean } = {
  blocks: [], start: 0, end: 0, worker: false, timedOut: false,
}

/**
 * How long the decode Worker may take to answer before the page gives up on it and decodes on the page (B-145).
 * A healthy Worker answers for the 3.1 MB starter bank in 100-220 ms, start-up included; the floor covers starting
 * a module worker and fetching its imports on a loaded machine, the per-megabyte part a larger bank. A Worker
 * that is only slow loses nothing but time if it is cut off: the page's decode gives the same samples.
 */
export const WORKER_ANSWER_FLOOR_MS = 10_000
export const WORKER_ANSWER_MS_PER_MB = 2_000

/** The bound for a bank of `bytes` bytes: the floor plus WORKER_ANSWER_MS_PER_MB per megabyte. */
export const workerAnswerBound = (bytes: number) => WORKER_ANSWER_FLOOR_MS + (bytes / 1e6) * WORKER_ANSWER_MS_PER_MB

export type DecodedBank = LoadedBank & { hashes: Record<string, string> }

/** Output frames per piece of work; at 48 kHz a third of a second, about a millisecond to decode or hash. */
const CHUNK = 16384

/** The bank's decode, then each sample's hash, as one run of pieces. */
function* decodeWork(manifest: Manifest, bytes: (ArrayBuffer | undefined)[][]): Generator<void, DecodedBank, void> {
  const bank = yield* decodeSteps(manifest, bytes, DECODE_RATE, (m) => console.warn(`Creamymusic: ${m}`), CHUNK)
  const hashes: Record<string, string> = {}
  for (const [key, sample] of Object.entries(bank.samples)) {
    yield
    hashes[key] = yield* sampleHashSteps(sample, CHUNK)
  }
  return { ...bank, hashes }
}

/**
 * Decodes in a Worker (decode-worker.ts) and hands back the result; undefined when no worker can run here (no
 * Worker, a CSP or scheme that refuses it, or one that fails) or when it has not answered within
 * workerAnswerBound of the bank's bytes (B-145), so the caller decodes on the page instead.
 */
function decodeInWorker(manifest: Manifest, bytes: (ArrayBuffer | undefined)[][]): Promise<DecodedBank | undefined> {
  return new Promise((resolve) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('./decode-worker.ts', import.meta.url), { type: 'module' })
    } catch {
      resolve(undefined)
      return
    }
    let settled = false
    const done = (result: DecodedBank | undefined) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      worker.terminate()
      resolve(result)
    }
    const bankBytes = bytes.flat().reduce((n, b) => n + (b?.byteLength ?? 0), 0)
    const timer = setTimeout(() => {
      decodeTiming.timedOut = true
      console.warn('Creamymusic: the sample decode worker did not answer; decoding on the page instead')
      done(undefined)
    }, workerAnswerBound(bankBytes))
    worker.onerror = (e) => { e.preventDefault(); done(undefined) }
    worker.onmessageerror = () => done(undefined)
    worker.onmessage = (e: MessageEvent<{ bank: LoadedBank; hashes: Record<string, string>; warnings: string[] }>) => {
      const t0 = performance.now()
      for (const m of e.data.warnings) console.warn(`Creamymusic: ${m}`)
      const result = { ...e.data.bank, hashes: e.data.hashes }
      decodeTiming.blocks.push(performance.now() - t0)
      done(result)
    }
    const request: DecodeRequest = { manifest, bytes, rate: DECODE_RATE }
    const t0 = performance.now()
    worker.postMessage(request) // copied, not transferred: the page still holds the bytes if the worker fails
    decodeTiming.blocks.push(performance.now() - t0)
  })
}

/**
 * Fetches the whole bank and decodes it with audio-engine's shared WAV path, the one Node uses too (B-117), in a
 * Worker so the page never stalls on it (B-132). Where no worker runs, it decodes on the page, each piece of
 * decoding and hashing in a task of its own.
 */
export async function loadBank(): Promise<DecodedBank> {
  const { manifest, bytes } = await fetchSamples()
  decodeTiming.start = performance.now()
  const decoded = await decodeInWorker(manifest, bytes)
  if (decoded) {
    decodeTiming.worker = true
    decodeTiming.end = performance.now()
    return decoded
  }
  decodeTiming.blocks = []
  const work = decodeWork(manifest, bytes)
  for (;;) {
    const t0 = performance.now()
    const step = work.next()
    decodeTiming.blocks.push(performance.now() - t0)
    if (step.done) {
      decodeTiming.end = performance.now()
      return step.value
    }
    await nextTask()
  }
}
