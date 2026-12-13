import { expect, test } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-248, B-249: below 768 px the package's app.css slides the .sidebar off the screen until .shell[data-nav="open"]
// brings it back. At 600 px the top bar's menu opens the sidebar, Projects opens the library in view and closes the
// menu, and Cmd/Ctrl+B opens the menu again. shell.pw.ts test 7 covers the menu's own keys and overlay.

test.use({ viewport: { width: 600, height: 900 } })

const inView = (box: { x: number; width: number } | null) => !!box && box.x >= 0 && box.x + box.width <= 600

test('at 600 px wide the menu reaches the library, and the library shows on the screen', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => localStorage.clear())
  await openStudio(page)
  const shell = page.locator('.shell')

  await page.getByRole('banner').getByRole('button', { name: 'Open menu' }).click()
  await expect(shell).toHaveAttribute('data-nav', 'open')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await expect(shell).not.toHaveAttribute('data-nav', 'open')
  const library = page.locator('#panel-library')
  await expect(library.getByRole('heading', { name: 'Projects' })).toBeVisible()
  await expect.poll(async () => inView(await library.boundingBox())).toBe(true)

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('ControlOrMeta+b')
  await expect(shell).toHaveAttribute('data-nav', 'open')
})
