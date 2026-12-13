import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-126: a first visit downloads each app file's body once, page and service worker together, and every load
// asks for samples/manifest.json once. Before the worker controls the page, the page loads index.html, its
// scripts and CSS itself; the worker then fills those gaps in its cache with cache: 'no-cache', which the browser
// sends as a conditional request (If-None-Match) answered 304 without a body.
//
// Chromium only: it is the one browser in which Playwright reports the worker's own fetches. It also folds a 304
// into the cached response, so response.status() reads 200; the raw headers it reports are the 304's, though,
// and the dev server sends Content-Length with every body, so a conditional request answered without
// Content-Length is a 304.

// The config blocks the service worker for every other spec (B-142); these count its requests.
test.use({ serviceWorkers: 'allow' })
test.skip(({ browserName }) => browserName !== 'chromium', "only Chromium reports the service worker's own requests")

type Fetch = { url: string; worker: boolean; conditional: boolean; bodyless: boolean }

/** Every request that went to the network, from the page or the worker; a page request the worker answered is not. */
function recordFetches(context: BrowserContext) {
  const pending: Promise<Fetch | undefined>[] = []
  context.on('requestfinished', (request) => pending.push((async () => {
    const response = await request.response()
    if (!response || response.fromServiceWorker()) return undefined
    const sent = await request.allHeaders()
    const received = await response.allHeaders()
    return {
      url: request.url(),
      worker: request.serviceWorker() !== null,
      conditional: 'if-none-match' in sent || 'if-modified-since' in sent,
      bodyless: !('content-length' in received),
    }
  })()))
  return async () => (await Promise.all(pending)).filter((f): f is Fetch => f !== undefined)
}

const offlineReady = (page: Page) =>
  expect.poll(() => page.evaluate(() => window.__creamOffline?.state), { timeout: 15_000 }).toBe('ready')

const isApp = (url: string) => !new URL(url).pathname.endsWith('.wav')

test('a first visit downloads no app file twice: every second request is conditional and answered without a body', async ({ page, context }) => {
  const fetches = recordFetches(context)
  await openStudio(page)
  await offlineReady(page)
  const byUrl = new Map<string, Fetch[]>()
  for (const f of (await fetches()).filter((f) => isApp(f.url))) byUrl.set(f.url, [...(byUrl.get(f.url) ?? []), f])

  // The worker did fill the cache from these: the files the page loaded before it took control.
  const twice = [...byUrl.values()].filter((fs) => fs.length > 1)
  expect(twice.length).toBeGreaterThan(10)
  const paths = [...byUrl.keys()].map((u) => new URL(u).pathname)
  for (const p of ['/', '/src/main.tsx', '/src/index.css', '/samples/manifest.json']) expect(paths, p).toContain(p)

  const downloadedAgain = twice.flatMap((fs) => fs.slice(1)).filter((f) => !(f.conditional && f.bodyless))
  expect(downloadedAgain.map((f) => `${f.worker ? 'worker' : 'page'} ${new URL(f.url).pathname}`)).toEqual([])
})

test('every load asks for samples/manifest.json once, the first visit and a reload under the worker', async ({ page, context }) => {
  const fetches = recordFetches(context)
  const manifest = async () => (await fetches()).filter((f) => new URL(f.url).pathname === '/samples/manifest.json')

  await openStudio(page)
  await offlineReady(page)
  expect((await manifest()).length).toBe(1)

  await reloadStudio(page)
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  await offlineReady(page)
  expect((await manifest()).length).toBe(2)
})
