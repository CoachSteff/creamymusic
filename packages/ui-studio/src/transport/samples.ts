// Loads the starter sample bank (B-013) from the studio's own origin: public/samples/manifest.json and the
// files it lists, by URLs relative to the page, so the same code works on http(s):// and on app://.
// Fetching and decoding both start with the page (B-089): an OfflineAudioContext decodes without a user
// gesture, so the first Play never waits for the bank. The worklet resamples from DECODE_RATE as needed.

import type { Sample } from '@creamymusic/audio-engine'
import { sampleCacheName } from './sample-cache.ts'
import { sampleKey, type BankIndex } from './voices.ts'

export type ManifestFile = { file: string; sha256: string; bytes: number; origin: string }
export type ManifestSound = { name: string; licence: string; pack: string; gain?: number; files: ManifestFile[] }
export type Manifest = {
  version: 1
  packs: Record<string, { name: string; licence: string; source: string; licenceUrl: string }>
  sounds: ManifestSound[]
}

export type LoadedBank = { index: BankIndex; samples: Record<string, Sample>; failed: string[] }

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

/** The rate the bank is decoded at, before any AudioContext exists. */
export const DECODE_RATE = 48000

/** Fetches and decodes the whole bank without an AudioContext. */
export async function loadBank(): Promise<LoadedBank> {
  const fetched = await fetchSamples()
  return decodeSamples(new OfflineAudioContext({ numberOfChannels: 1, length: 1, sampleRate: DECODE_RATE }), fetched)
}

export async function decodeSamples(ctx: BaseAudioContext, fetched: Awaited<ReturnType<typeof fetchSamples>>): Promise<LoadedBank> {
  const index: BankIndex = { counts: {}, gains: {} }
  const samples: Record<string, Sample> = {}
  const failed: string[] = []
  await Promise.all(fetched.manifest.sounds.map(async (sound, i) => {
    const decoded = await Promise.all(sound.files.map(async (f, j) => {
      const data = fetched.bytes[i][j]
      if (!data) { failed.push(f.file); return undefined }
      try {
        return await ctx.decodeAudioData(data)
      } catch {
        failed.push(f.file)
        return undefined
      }
    }))
    const ok = decoded.filter((b): b is AudioBuffer => b !== undefined)
    if (ok.length === 0) return
    index.counts[sound.name] = ok.length
    if (sound.gain !== undefined) index.gains[sound.name] = sound.gain
    ok.forEach((b, j) => {
      const channels = Array.from({ length: Math.min(b.numberOfChannels, 2) }, (_, c) => b.getChannelData(c).slice())
      samples[sampleKey(sound.name, j)] = { channels, sampleRate: b.sampleRate }
    })
  }))
  return { index, samples, failed }
}
