import { expect, test, type Page } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-106: the transport's tempo while playing, set through __creamDebug.setCps (the path the agent's
// set_tempo takes). Times are read on the audio clock from __creamDebug.eventTimes (B-100).

const TOL = 0.005

async function playAt(page: Page, cps: number, code: string) {
  await openStudio(page)
  await page.evaluate((c) => window.__creamDebug!.setCps(c), cps)
  await page.locator('.cm-content').click() // the gesture that warms up the audio graph
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.audioReady)).toBe(true)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(code)
  await page.keyboard.press('Control+Enter')
}

/** Waits until the audio clock has passed the `n`th event, then sets the tempo; returns the audio time of the change. */
async function changeAfter(page: Page, n: number, cps: number) {
  await expect
    .poll(() => page.evaluate((k) => { const d = window.__creamDebug!; return d.eventTimes.length >= k && d.audioTime > d.eventTimes[k - 1] }, n), { timeout: 10_000 })
    .toBe(true)
  return page.evaluate((c) => {
    const d = window.__creamDebug!
    d.setCps(c)
    return { at: d.audioTime, cps: d.cps }
  }, cps)
}

async function playFor(page: Page, until: number) {
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.audioTime), { timeout: 15_000 }).toBeGreaterThan(until)
  await page.keyboard.press('Control+.')
  return page.evaluate(() => window.__creamDebug!.eventTimes)
}

for (const [from, to] of [
  [0.5, 0.8],
  [0.8, 0.375],
] as const) {
  test(`a tempo change from ${from} to ${to} cps while playing is seamless`, async ({ page }) => {
    // "bd*4": four onsets a cycle, so 1 / (4 cps) seconds apart.
    const oldGap = 1 / (4 * from)
    const newGap = 1 / (4 * to)
    await playAt(page, from, '"bd*4"')
    const change = await changeAfter(page, 4, to)
    expect(change.cps).toBe(to)
    const times = await playFor(page, change.at + 6 * newGap + 0.3)
    const gaps = times.slice(1).map((t, i) => ({ start: times[i], end: t, gap: t - times[i] }))

    // Before the change, the old spacing; once the next slice (lookahead 0.1 s, tick 25 ms) has gone, the new.
    const before = gaps.filter((g) => g.end <= change.at)
    const after = gaps.filter((g) => g.start >= change.at + 0.2)
    expect(before.length).toBeGreaterThanOrEqual(3)
    expect(after.length).toBeGreaterThanOrEqual(4)
    for (const g of before) expect(Math.abs(g.gap - oldGap)).toBeLessThan(TOL)
    for (const g of after) expect(Math.abs(g.gap - newGap)).toBeLessThan(TOL)
    // No overlap, no gap: every interval, the one across the change included, lies between the two.
    for (const g of gaps) {
      expect(g.gap).toBeGreaterThanOrEqual(Math.min(oldGap, newGap) - TOL)
      expect(g.gap).toBeLessThanOrEqual(Math.max(oldGap, newGap) + TOL)
    }
  })
}

test('invalid tempos while playing are refused and playback carries on unchanged', async ({ page }) => {
  const gap = 1 / (4 * 0.5)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await playAt(page, 0.5, '"bd*4"')
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.eventTimes.length), { timeout: 10_000 }).toBeGreaterThanOrEqual(2)
  const result = await page.evaluate(() => {
    const d = window.__creamDebug!
    const seen = [0, -1, NaN, Infinity, -Infinity].map((c) => {
      d.setCps(c)
      return d.cps
    })
    return { seen, at: d.audioTime }
  })
  expect(result.seen).toEqual([0.5, 0.5, 0.5, 0.5, 0.5])
  const times = await playFor(page, result.at + 1.5)
  expect(errors).toEqual([])
  expect(times.every((t) => Number.isFinite(t))).toBe(true)
  expect(times.filter((t) => t > result.at + 0.2).length).toBeGreaterThanOrEqual(2)
  const gaps = times.slice(1).map((t, i) => t - times[i])
  for (const g of gaps) expect(Math.abs(g - gap)).toBeLessThan(TOL)
})
