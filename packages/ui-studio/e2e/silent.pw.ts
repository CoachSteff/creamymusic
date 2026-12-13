import { expect, test } from '@playwright/test'

// B-208: e2e runs must not sound on the Mac's speakers. The config sets VITE_CREAM_SILENT=1, so the studio
// routes its output through a zero-gain node, while the worklet keeps rendering (its peak stays above zero).
test('the studio plays silently under test, with the worklet still rendering', async ({ page }) => {
  await page.goto('/')
  await expect.poll(() => page.evaluate(() => window.__creamDebug?.silent)).toBe(true)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug?.audioReady), { timeout: 15_000 }).toBe(true)
  await expect
    .poll(async () => (await page.evaluate(() => window.__creamDebug!.worklet())).peak, { timeout: 15_000 })
    .toBeGreaterThan(0)
})
