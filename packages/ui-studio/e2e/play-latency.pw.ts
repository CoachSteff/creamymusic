import { expect, test, type Page } from '@playwright/test'
import { openStudio, peak, waitForFirstEvent } from './studio-page.ts'

// B-089: Play sounds at once. The bank is fetched and decoded at page load, so Play never waits for it;
// while it is still loading, drums play synth stand-ins and the status says so.

const LIMIT_MS = 150

// The click is the first gesture, which warms the audio graph (context and worklet module). Play is pressed
// once that warm-up is done, as it is when a person types a pattern, so the latency is Play's alone: under
// machine load a fast test typist would otherwise also time the end of the worklet module load (B-100).
async function typeAndPlay(page: Page, code: string) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(code)
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.audioReady)).toBe(true)
  await page.keyboard.press('Control+Enter')
}

const latency = (page: Page) => page.evaluate(() => window.__creamDebug!.playLatency)

test('the bank is decoded before Play, and Play schedules its first event within 150 ms', async ({ page }) => {
  await openStudio(page)
  // Decoded with no gesture at all: nothing has been clicked or typed yet.
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  expect(await page.evaluate(() => window.__creamDebug!.audioState)).toBe('none')

  await typeAndPlay(page, '"bd hh sd hh"')
  await expect.poll(() => latency(page)).toBeDefined()
  expect(await latency(page)).toBeLessThan(LIMIT_MS)
  // The very first events already play samples.
  await expect.poll(async () => (await page.evaluate(() => window.__creamDebug!.worklet())).played['bd:0'] ?? 0)
    .toBeGreaterThan(0)
  await expect(page.getByTestId('transport-status')).not.toContainText('Loading samples')
  await page.keyboard.press('Control+.')
})

test('with the manifest held back, Play starts at once on synth drums and says samples are loading', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>((r) => (release = r))
  await page.route('**/samples/manifest.json', async (route) => {
    await held
    await route.continue()
  })
  await openStudio(page)
  await expect(page.getByTestId('transport-status')).toContainText('Loading samples')

  await typeAndPlay(page, '"bd hh sd hh"')
  await expect.poll(() => latency(page)).toBeDefined()
  expect(await latency(page)).toBeLessThan(LIMIT_MS)
  expect(await page.evaluate(() => window.__creamDebug!.samples)).toBe('loading')
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  // The synth stand-ins really sound while the bank is held back.
  await waitForFirstEvent(page)
  await expect.poll(() => peak(page)).toBeGreaterThan(0.01)
  expect(await page.evaluate(() => window.__creamDebug!.samples)).toBe('loading')

  // Once the bank arrives, the same playback switches to samples without a restart.
  release()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  await expect(page.getByTestId('transport-status')).not.toContainText('Loading samples')
  await expect.poll(async () => (await page.evaluate(() => window.__creamDebug!.worklet())).played['bd:0'] ?? 0)
    .toBeGreaterThan(0)
  expect(await page.evaluate(() => window.__creamDebug!.playing)).toBe(true)
  await page.keyboard.press('Control+.')
})
