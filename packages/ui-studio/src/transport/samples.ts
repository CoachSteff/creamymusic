// Loads the starter sample bank (B-013) from the studio's own origin: public/samples/manifest.json and the
// files it lists, by URLs relative to the page, so the same code works on http(s):// and on app://.
// Fetching and decoding both start with the page (B-089): an OfflineAudioContext decodes without a user
// gesture, so the first Play never waits for the bank. The worklet resamples from DECODE_RATE as needed.

import type { Sample } from '@creamymusic/audio-engine'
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

/** Fetches the manifest and every file's bytes; a file that fails is listed in `failed`, not thrown. */
export async function fetchSamples() {
  const manifest = (await (await fetch(new URL('manifest.json', base()))).json()) as Manifest
  const bytes = await Promise.all(manifest.sounds.map((s) => Promise.all(s.files.map(async (f) => {
    try {
      const res = await fetch(new URL(f.file, base()))
      return res.ok ? await res.arrayBuffer() : undefined
    } catch {
      return undefined
    }
  }))))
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
