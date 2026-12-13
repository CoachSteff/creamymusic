import { expect, test } from '@playwright/test'
import { openStudio, waitForFirstEvent } from './studio-page.ts'

// B-170: in a narrow window the transport status line keeps to one line, so the tab strip below it stays put
// when "Loading samples" goes away. The full text stays in the DOM (read by screen readers) and in a tooltip.

test.use({ viewport: { width: 900, height: 360 } })

// B-212: the hint names Cmd on macOS, Ctrl elsewhere; the browsers run on this machine.
const MOD = process.platform === 'darwin' ? 'Cmd' : 'Ctrl'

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

// B-182: the status line is a polite live region, so a screen reader hears Play, Stop and the samples arriving
// or failing. Its text changes only with those states: playing for a while adds nothing to announce.

async function recordStatus(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="transport-status"]')!
    const seen: string[] = [el.textContent!]
    ;(window as unknown as { __statusSeen: string[] }).__statusSeen = seen
    new MutationObserver(() => {
      if (el.textContent !== seen[seen.length - 1]) seen.push(el.textContent!)
    }).observe(el, { childList: true, characterData: true, subtree: true })
  })
}
const statusSeen = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { __statusSeen: string[] }).__statusSeen)

test('the status line is a polite live region that changes with Play, Stop and the samples, not per tick', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>((r) => (release = r))
  await page.route('**/samples/manifest.json', async (route) => {
    await held
    await route.continue()
  })
  await openStudio(page)
  const status = page.getByRole('status').filter({ has: page.getByText(`${MOD}+Enter to play`) })
  await expect(status).toHaveCount(1)
  await expect(status).toHaveAttribute('data-testid', 'transport-status')
  // role=status is polite by its definition; no attribute may make it assertive or switch it off.
  expect([null, 'polite']).toContain(await status.getAttribute('aria-live'))
  await expect(status).toContainText('Loading samples')
  await recordStatus(page)

  release()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(status).toContainText('Playing')
  await waitForFirstEvent(page)
  const whilePlaying = (await statusSeen(page)).length
  await page.waitForTimeout(1000)
  expect(await statusSeen(page), 'a second of playback changes nothing to announce').toHaveLength(whilePlaying)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(status).toContainText('Stopped')

  const seen = (await statusSeen(page)).map((s) => s.split(' · ').slice(0, -1).join(' · '))
  // The arrival is said, so a listener knows the drums are samples now; Play clears it (B-182, attempt 2).
  expect(seen).toEqual(['Stopped · Loading samples, drums play as synths', 'Stopped · Samples loaded', 'Playing', 'Stopped'])
})

test('the status line announces samples that failed to load', async ({ page }) => {
  await page.route('**/samples/manifest.json', (route) => route.abort())
  await openStudio(page)
  await expect(page.getByRole('status').filter({ hasText: 'Samples did not load' })).toHaveCount(1)
})

test('at 900x360 a keyboard user reaches the status line and reads its whole text, and the layout stays put', async ({ page }) => {
  await page.route('**/samples/manifest.json', (route) => route.abort())
  await openStudio(page)
  const status = page.getByTestId('transport-status')
  await expect(status).toContainText('Samples did not load')
  // The line is cut at this width: that is what needs the keyboard route.
  expect(await status.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  // Measured from the Play button: focusing may scroll the canvas, which is not a layout move.
  const tab = page.getByRole('tab').first()
  const play = page.getByRole('button', { name: 'Play', exact: true })
  const gap = async () => (await tab.boundingBox())!.y - (await play.boundingBox())!.y
  const before = await gap()

  await page.getByRole('button', { name: 'Stop', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(status).toBeFocused()
  // Focused, nothing of the text is cut, and it sits inside the window.
  const shown = await status.evaluate((el) => ({ cut: el.scrollWidth > el.clientWidth, right: el.getBoundingClientRect().right }))
  expect(shown.cut).toBe(false)
  expect(shown.right).toBeLessThanOrEqual(900)
  await expect(status).toBeInViewport({ ratio: 1 })
  expect(Math.abs((await gap()) - before)).toBeLessThanOrEqual(2)
  expect(await status.innerText()).toContain(`${MOD}+Enter to play, ${MOD}+. to stop`)
})
