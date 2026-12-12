// node scripts/gen-sw-cache.ts: writes the cache name derived from public/samples/manifest.json into
// public/sw.js (B-086). Run it after every change to the manifest; src/sw.test.ts fails until you do.

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sampleCacheName, stampServiceWorker } from '../src/transport/sample-cache.ts'

const pub = join(import.meta.dirname, '../public')
const name = await sampleCacheName(readFileSync(join(pub, 'samples/manifest.json')))
const sw = join(pub, 'sw.js')
writeFileSync(sw, stampServiceWorker(readFileSync(sw, 'utf8'), name))
console.log(`public/sw.js: ${name}`)
