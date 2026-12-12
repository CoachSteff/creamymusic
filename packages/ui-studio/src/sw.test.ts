import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { sampleCacheName, serviceWorkerCacheName, stampServiceWorker } from './transport/sample-cache.ts'

// B-086: the service worker's cache name carries a hash of samples/manifest.json, and activating a worker for a
// new manifest drops the caches of older ones. public/sw.js runs here in a stand-in worker scope.

const pub = join(import.meta.dirname, '../public')
const sw = readFileSync(join(pub, 'sw.js'), 'utf8')
const manifest = readFileSync(join(pub, 'samples/manifest.json'))

type Listener = (e: { waitUntil: (p: Promise<unknown>) => void }) => void

/** Runs a sw.js source against an in-memory Cache Storage holding `names`; returns its activate step. */
function worker(source: string, names: string[]) {
  const store = new Set(names)
  const listeners: Record<string, Listener> = {}
  const self = {
    addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
    skipWaiting: () => {},
    clients: { claim: async () => {} },
    location: { href: 'http://localhost/sw.js' },
    registration: { scope: 'http://localhost/' },
  }
  const caches = {
    keys: async () => [...store],
    delete: async (name: string) => store.delete(name),
  }
  new Function('self', 'caches', source)(self, caches)
  return {
    store,
    activate: async () => {
      let done: Promise<unknown> = Promise.resolve()
      listeners.activate({ waitUntil: (p) => (done = p) })
      await done
    },
  }
}

describe('service worker cache versions', () => {
  it('names its cache after the current manifest (run `npm run gen:sw-cache -w @creamymusic/ui-studio`)', async () => {
    expect(serviceWorkerCacheName(sw)).toBe(await sampleCacheName(manifest))
  })

  it('gives a changed manifest a new name, and activating its worker deletes the older creamymusic-* caches', async () => {
    const v1 = await sampleCacheName(new TextEncoder().encode('{"version":1,"sounds":[]}'))
    const v2 = await sampleCacheName(new TextEncoder().encode('{"version":1,"sounds":[{"name":"bd"}]}'))
    expect(v1).toMatch(/^creamymusic-[0-9a-f]{16}$/)
    expect(v2).not.toBe(v1)

    const old = worker(stampServiceWorker(sw, v1), [])
    old.store.add(v1)
    await old.activate()
    expect([...old.store]).toEqual([v1])

    const next = worker(stampServiceWorker(sw, v2), [v1, 'creamymusic-v1', v2, 'someone-else'])
    await next.activate()
    expect([...next.store].sort()).toEqual([v2, 'someone-else'].sort())
  })

  it('refuses to stamp a worker without a cache line', () => {
    expect(() => stampServiceWorker('// nothing here', 'creamymusic-0')).toThrow(/const CACHE/)
  })
})
