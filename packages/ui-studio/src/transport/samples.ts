// Loads the starter sample bank (B-013) from the studio's own origin: public/samples/manifest.json and the
// files it lists, by URLs relative to the page, so the same code works on http(s):// and on app://.
// Fetching and decoding both start with the page (B-089) and need no AudioContext, so the first Play never waits
// for the bank. Decoding is pure TypeScript shared with the CLI (B-117), not the browser's decodeAudioData, whose
// resampler differs per browser.

import { decodeBank, type LoadedBank, type Manifest } from '@creamymusic/audio-engine/bank'
import { sampleCacheName } from './sample-cache.ts'

export type { LoadedBank, Manifest, ManifestFile, ManifestSound } from '@creamymusic/audio-engine/bank'

const base = () => new URL('samples/', document.baseURI)

/**
 * The cache the service worker serves samples from, when this page is not yet under its control (a first
 * visit): the page puts what it fetched there, so the worker need not download the bank a second time (B-086).
 */
async function workerCache(manifest: ArrayBuffer): Promise<Cache | undefined> {
  try {
    if (!/^https?:$/.test(location.protocol) || !('caches' in globalThis) || !('serviceWorker' in navigator)) return undefined
    if (navigator.serviceWorker.controller) return undefined // the worker caches what it serves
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
  const res = await fetch(new URL('manifest.json', base()))
  if (!res.ok) throw new Error(`samples/manifest.json answered ${res.status}`)
  const raw = await res.arrayBuffer()
  const manifest = JSON.parse(new TextDecoder().decode(raw)) as Manifest
  const cache = await workerCache(raw)
  const bytes = await Promise.all(manifest.sounds.map((s) => Promise.all(s.files.map((f) => fetchFile(new URL(f.file, base()), cache)))))
  return { manifest, bytes }
}

/** The rate the bank is decoded at, before any AudioContext exists; the worklet resamples from it as needed. */
export const DECODE_RATE = 48000

/** Fetches the whole bank and decodes it with audio-engine's shared WAV path, the one Node uses too (B-117). */
export async function loadBank(): Promise<LoadedBank> {
  const { manifest, bytes } = await fetchSamples()
  return decodeBank(manifest, bytes, DECODE_RATE, (m) => console.warn(`Creamymusic: ${m}`))
}
