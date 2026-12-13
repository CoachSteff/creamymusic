// The studio's service worker (B-013): keeps the studio and its sample bank playable offline after the
// first load. Samples are immutable (manifest.json pins their sha256), so they are served cache-first;
// everything else is network-first with the cache as the fallback, so online behaviour never changes.
// The page sends the URLs it loaded before this worker took control ({type: 'cache', urls}); the worker
// caches them and the whole sample bank, then answers {type: 'cached', failed}. On a first visit the page has
// already put the manifest and the sample files it fetched into this cache (src/transport/samples.ts), so they
// download once.
// The cache name carries a hash of samples/manifest.json (B-086), written by scripts/gen-sw-cache.ts; a new
// bank gets a new cache, and activating drops every older creamymusic-* cache.

const CACHE = 'creamymusic-2d2554c31f7feca7'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith('creamymusic-') && name !== CACHE) await caches.delete(name)
  }
  await self.clients.claim()
})()))

const sameOrigin = (url) => new URL(url, self.location.href).origin === self.location.origin
const isSample = (url) => new URL(url).pathname.startsWith(new URL('samples/', self.registration.scope).pathname)

async function put(cache, url) {
  try {
    const res = await fetch(url, { cache: 'no-cache' })
    if (!res.ok) return false
    await cache.put(url, res)
    return true
  } catch {
    return false
  }
}

self.addEventListener('message', (e) => {
  if (e.data?.type !== 'cache') return
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const manifestUrl = new URL('samples/manifest.json', self.registration.scope).href
    const failed = []
    const urls = new Set(e.data.urls.filter(sameOrigin))
    try {
      // The page's own fetch of the manifest has just put it in the cache: on a first visit the page did, after
      // that this worker's fetch handler did. Fetch it only if that copy is missing (B-126).
      if (!(await cache.match(manifestUrl)) && !(await put(cache, manifestUrl))) throw new Error('no manifest')
      const manifest = await (await cache.match(manifestUrl)).json()
      urls.add(manifestUrl)
      for (const s of manifest.sounds) for (const f of s.files) urls.add(new URL(f.file, manifestUrl).href)
    } catch {
      failed.push(manifestUrl)
    }
    for (const url of urls) {
      // Only fill gaps: the fetch handler already refreshes what a page loads, network-first, and fetching every
      // module again on each load, one by one, made a controlled page load about twice as slow (B-100). On a first
      // visit the gaps are the files the page loaded before this worker took control; asking for them with
      // cache: 'no-cache' revalidates the browser's copy (a 304 without a body), so none downloads twice (B-126).
      if (await cache.match(url)) continue
      if (!(await put(cache, url))) failed.push(url)
    }
    e.source?.postMessage({ type: 'cached', failed })
  })())
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || !sameOrigin(req.url)) return
  // Vite's dev client pings the server to decide when to reload; answering from the cache would loop.
  if (req.headers.get('accept')?.includes('text/x-vite-ping')) return
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    if (isSample(req.url) && !req.url.endsWith('manifest.json')) {
      const hit = await cache.match(req)
      if (hit) return hit
    }
    try {
      const res = await fetch(req)
      // Answer first and store in the background: awaiting the store held every response until the cache had
      // written it, which doubled the time a page takes to load (B-100).
      if (res.ok && res.type === 'basic') {
        const stored = cache.put(req, res.clone())
        e.waitUntil(stored)
        // The manifest is small, and the cache message reads it from the cache right after the page fetched it.
        if (req.url === new URL('samples/manifest.json', self.registration.scope).href) await stored.catch(() => {})
      }
      return res
    } catch (err) {
      const hit = await cache.match(req, { ignoreVary: true }) ?? (req.mode === 'navigate' ? await cache.match(new URL('./', self.registration.scope).href) : undefined)
      if (hit) return hit
      throw err
    }
  })())
})
