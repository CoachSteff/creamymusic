import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { openStudio } from './studio-page.ts'
import type { Manifest } from '../src/transport/samples.ts'

// B-086: sample loading never raises an unhandled rejection, and a first visit downloads each sample file once
// (the page caches what it fetched for the service worker, which then skips it).

// The config blocks the service worker for every other spec (B-142); the first-visit download count and the worker's cache need the service worker.
test.use({ serviceWorkers: 'allow' })

const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '../public/samples/manifest.json'), 'utf8')) as Manifest
const files = manifest.sounds.flatMap((s) => s.files.map((f) => f.file)).sort()

declare global {
  interface Window {
    __rejections?: string[]
  }
}

async function listenForRejections(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.__rejections = []
    window.addEventListener('unhandledrejection', (e) => window.__rejections!.push(String(e.reason)))
  })
  return errors
}

for (const how of ['aborted', 'answered 404'] as const) {
  test(`a manifest fetch that is ${how} before the first Play raises no unhandled rejection`, async ({ page }) => {
    const errors = await listenForRejections(page)
    await page.route('**/samples/manifest.json', (route) =>
      how === 'aborted' ? route.abort() : route.fulfill({ status: 404, body: 'not found' }))
    await openStudio(page)
    await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('failed')
    expect(await page.evaluate(() => window.__creamDebug!.sampleFailures)).toEqual(['manifest.json'])
    await expect(page.getByTestId('transport-status')).not.toContainText('Loading samples')

    // Play still schedules (on the synth stand-ins), and nothing rejects on the way.
    await page.locator('.cm-content').click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('"bd hh sd hh"')
    await page.keyboard.press('Control+Enter')
    await expect.poll(() => page.evaluate(() => window.__creamDebug!.scheduled)).toBeGreaterThan(0)
    await page.keyboard.press('Control+.')
    // Let the service worker finish its own pass over the bank before reading the log.
    await expect.poll(() => page.evaluate(() => window.__creamOffline?.state), { timeout: 15_000 }).not.toBe('pending')
    expect(await page.evaluate(() => window.__rejections)).toEqual([])
    expect(errors).toEqual([])
  })
}

test('a first visit downloads each sample file once, page and service worker together', async ({ page, context, browserName }) => {
  // Counts downloads. If the worker takes control before the page fetches the bank, the page's requests go
  // through it. Chromium reports the worker's own network fetches too, so there a page response the worker
  // answered is not a download, its fetch is. Firefox and WebKit do not report the worker's fetches, so there each
  // page response counts once, whichever way it came: on a first visit the worker's cache starts empty.
  const counts: Record<string, number> = {}
  context.on('response', (r) => {
    const path = new URL(r.url()).pathname
    const i = path.indexOf('/samples/')
    if (i < 0 || !path.endsWith('.wav')) return
    if (browserName === 'chromium' && r.fromServiceWorker()) return
    const f = path.slice(i + '/samples/'.length)
    counts[f] = (counts[f] ?? 0) + 1
  })
  await openStudio(page)
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  await expect.poll(() => page.evaluate(() => window.__creamOffline?.state), { timeout: 15_000 }).toBe('ready')
  expect(Object.keys(counts).sort()).toEqual(files)
  for (const f of files) expect(counts[f], f).toBe(1)

  // The service worker's cache holds every file all the same, under the manifest-versioned name.
  const cached = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((n) => n.startsWith('creamymusic-'))
    const cache = await caches.open(names[0])
    return { names, keys: (await cache.keys()).map((r) => new URL(r.url).pathname) }
  })
  expect(cached.names).toHaveLength(1)
  expect(cached.names[0]).toMatch(/^creamymusic-[0-9a-f]{16}$/)
  for (const f of files) expect(cached.keys, f).toContain(`/samples/${f}`)
})
