import { expect, test } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-170: in a narrow window the transport status line keeps to one line, so the tab strip below it stays put
// when "Loading samples" goes away. The full text stays in the DOM (read by screen readers) and in a tooltip.

test.use({ viewport: { width: 900, height: 360 } })

test('at 900x360 the tab strip does not move when the samples finish loading', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>((r) => (release = r))
  await page.route('**/samples/manifest.json', async (route) => {
    await held
    await route.continue()
  })
  await openStudio(page)
  const status = page.getByTestId('transport-status')
  await expect(status).toContainText('Loading samples')
  const tab = page.getByRole('tab').first()
  const before = (await tab.boundingBox())!.y

  release()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  await expect(status).not.toContainText('Loading samples')
  const after = (await tab.boundingBox())!.y
  expect(Math.abs(after - before), `tab strip top ${before} -> ${after}`).toBeLessThanOrEqual(2)

  // Nothing is lost: the tooltip carries the whole line.
  await expect(status).toHaveAttribute('title', await status.innerText())
})
