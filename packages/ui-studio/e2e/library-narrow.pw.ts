import { expect, test } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-248: below 768 px the package's app.css slides its .sidebar off the screen until a .shell[data-nav="open"]
// brings it back. The studio has no such shell, so its library column and rail stay in the row: at 600 px wide the
// rail shows, and Show library and Cmd/Ctrl+B both bring the library into view.

test.use({ viewport: { width: 600, height: 900 } })

const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
const inView = (box: { x: number; width: number } | null) => !!box && box.x >= 0 && box.x + box.width <= 600

test('at 600 px wide the library rail and column stay on the screen', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => localStorage.clear())
  await openStudio(page)

  const rail = page.getByTestId('library-rail')
  const show = rail.getByRole('button', { name: 'Show library' })
  await expect(show).toBeVisible()
  expect(inView(await rail.boundingBox())).toBe(true)

  await show.click()
  const library = page.getByTestId('panel-library')
  await expect(library.getByRole('heading', { name: 'Library' })).toBeVisible()
  expect(inView(await library.boundingBox())).toBe(true)

  await library.getByRole('button', { name: 'Hide library' }).click()
  await expect(library).toHaveCount(0)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press(`${mod}+b`)
  await expect(library.getByRole('heading', { name: 'Library' })).toBeVisible()
  expect(inView(await library.boundingBox())).toBe(true)
})
