// Decodes the sample bank off the main thread (B-132): the same shared path as the page and Node (B-117), so the
// numbers are identical, but its allocations and their garbage collection stay out of the page's way. The page
// sends the manifest and file bytes; the worker answers with the bank, each sample's hash and any warnings, the
// sample buffers transferred rather than copied.

import { decodeBank, sampleHash, type Manifest } from '@creamymusic/audio-engine/bank'

export type DecodeRequest = { manifest: Manifest; bytes: (ArrayBuffer | undefined)[][]; rate: number }

self.onmessage = (e: MessageEvent<DecodeRequest>) => {
  const { manifest, bytes, rate } = e.data
  const warnings: string[] = []
  const bank = decodeBank(manifest, bytes, rate, (m) => warnings.push(m))
  const hashes = Object.fromEntries(Object.entries(bank.samples).map(([k, s]) => [k, sampleHash(s)]))
  const transfer = Object.values(bank.samples).flatMap((s) => s.channels.map((c) => c.buffer as ArrayBuffer))
  self.postMessage({ bank, hashes, warnings }, { transfer })
}
