// The service worker's cache name (B-086): 'creamymusic-' and the first 16 hex digits of manifest.json's
// SHA-256, so a changed bank gets a fresh cache and the worker's activate step drops the old one.
// public/sw.js carries the name as a literal, written by `npm run gen:sw-cache -w @creamymusic/ui-studio`;
// the page derives the same name from the manifest bytes it fetched, to put the samples in that cache itself.

export const CACHE_PREFIX = 'creamymusic-'

export async function sampleCacheName(manifest: ArrayBuffer | Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', manifest as BufferSource))
  return CACHE_PREFIX + Array.from(digest.subarray(0, 8), (b) => b.toString(16).padStart(2, '0')).join('')
}

const LINE = /^const CACHE = '[^']*'$/m

/** sw.js with its cache name replaced; throws if the `const CACHE = '…'` line is missing. */
export function stampServiceWorker(source: string, name: string): string {
  if (!LINE.test(source)) throw new Error("sw.js has no `const CACHE = '…'` line")
  return source.replace(LINE, `const CACHE = '${name}'`)
}

/** The cache name sw.js carries. */
export function serviceWorkerCacheName(source: string): string | undefined {
  return LINE.exec(source)?.[0].slice("const CACHE = '".length, -1)
}
