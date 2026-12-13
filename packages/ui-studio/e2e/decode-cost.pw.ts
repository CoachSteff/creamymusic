import { expect, test, type Page } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-132: decoding the sample bank never holds the main thread for 50 ms or more at a time. The studio decodes in
// a Worker; on the page it only posts the bytes and takes the result. Chromium reports long tasks itself
// (PerformanceObserver `longtask`); Firefox and WebKit have no such entry, so there the studio times each of its
// synchronous blocks with performance.now() (`__creamDebug.decodeTiming`), and the test asserts on both.

declare global {
  interface Window {
    __longTasks?: { start: number; duration: number }[]
  }
}

const LIMIT = 50

async function decoded(page: Page) {
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples), { timeout: 20_000 }).toBe('ready')
  return page.evaluate(() => window.__creamDebug!.decodeTiming)
}

test('decoding the sample bank never blocks the main thread for 50 ms', async ({ page, browserName }) => {
  await page.addInitScript(() => {
    window.__longTasks = []
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) window.__longTasks!.push({ start: e.startTime, duration: e.duration })
      }).observe({ type: 'longtask', buffered: true })
    } catch { /* no longtask entries in this browser */ }
  })
  await openStudio(page)
  const timing = await decoded(page)
  // Long tasks are reported after they end; one more frame lets the observer deliver the last one.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50))))
  const longTasks = await page.evaluate(() => window.__longTasks!)
  const during = longTasks.filter((t) => t.start < timing.end && t.start + t.duration > timing.start)
  const longestBlock = Math.max(...timing.blocks)
  console.log(`B-132 ${browserName}: worker ${timing.worker}, ${timing.blocks.length} blocks, longest ${longestBlock.toFixed(1)} ms; longtasks during decode ${JSON.stringify(during.map((t) => Math.round(t.duration)))}`)
  expect(timing.worker).toBe(true)
  expect(timing.timedOut).toBe(false)
  expect(timing.blocks.length).toBeGreaterThan(0)
  expect(longestBlock).toBeLessThan(LIMIT)
  if (browserName === 'chromium') expect(Math.max(0, ...during.map((t) => t.duration))).toBeLessThan(LIMIT)
})

test('without a Worker the page decodes the same bank itself, a small piece per task', async ({ page, browserName }) => {
  await openStudio(page)
  await decoded(page)
  const viaWorker = await page.evaluate(() => window.__creamDebug!.sampleHashes)

  const bare = await page.context().newPage()
  await bare.addInitScript(() => { Object.defineProperty(window, 'Worker', { value: undefined }) })
  await openStudio(bare)
  const timing = await decoded(bare)
  expect(timing.worker).toBe(false)
  expect(await bare.evaluate(() => window.__creamDebug!.sampleFailures)).toEqual([])
  expect(await bare.evaluate(() => window.__creamDebug!.sampleHashes)).toEqual(viaWorker)
  // Each piece is about a millisecond of work; under machine load a piece's wall time can stretch far past that,
  // so the count of pieces is asserted here and the longest is only reported.
  expect(timing.blocks.length).toBeGreaterThan(100)
  console.log(`B-132 ${browserName} on the page: ${timing.blocks.length} blocks, longest ${Math.max(...timing.blocks).toFixed(1)} ms`)
})

// B-145: a Worker that takes the bytes and never answers nor errors. The page gives up on it after the bound for the
// bank's size (workerAnswerBound, at least WORKER_ANSWER_FLOOR_MS), terminates it, and decodes the bank itself.
test('a decode Worker that never answers is terminated and the page decodes the same bank', async ({ page, browserName }) => {
  // The bound for the 3.1 MB bank is about 16 s, then the page's own decode; the default 30 s leaves too little.
  test.setTimeout(90_000)
  await openStudio(page)
  await decoded(page)
  const viaWorker = await page.evaluate(() => window.__creamDebug!.sampleHashes)

  const hung = await page.context().newPage()
  await hung.addInitScript(() => {
    const w = window as unknown as { __silentWorkers: { posted: number; terminated: boolean }[] }
    w.__silentWorkers = []
    class SilentWorker extends EventTarget {
      state = { posted: 0, terminated: false }
      onmessage = null
      onerror = null
      onmessageerror = null
      constructor() { super(); w.__silentWorkers.push(this.state) }
      postMessage() { this.state.posted++ }
      terminate() { this.state.terminated = true }
    }
    Object.defineProperty(window, 'Worker', { value: SilentWorker })
  })
  await openStudio(hung)
  await expect.poll(() => hung.evaluate(() => window.__creamDebug!.samples), { timeout: 60_000 }).toBe('ready')
  const timing = await hung.evaluate(() => window.__creamDebug!.decodeTiming)
  const workers = await hung.evaluate(() => (window as unknown as { __silentWorkers: { posted: number; terminated: boolean }[] }).__silentWorkers)
  console.log(`B-145 ${browserName}: gave up after ${(timing.end - timing.start).toFixed(0)} ms incl. the page decode`)
  expect(workers).toEqual([{ posted: 1, terminated: true }])
  expect(timing.worker).toBe(false)
  expect(timing.timedOut).toBe(true)
  expect(await hung.evaluate(() => window.__creamDebug!.sampleFailures)).toEqual([])
  expect(await hung.evaluate(() => window.__creamDebug!.sampleHashes)).toEqual(viaWorker)
})
