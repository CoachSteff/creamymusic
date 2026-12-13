import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-119: canvas views other than Code use the canvas's full width. B-231: Code does too, on the demo screen and below.

const radio = (page: Page, name: string) => page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true })
const VIEWS = ['Step grid', 'Piano roll', 'Arpeggiator', 'Keyboard']

async function fresh(page: Page) {
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: 'note("c3 e3 g3 b3").s("sawtooth"), "bd ~ sd ~, hh*4"' }] }))
  }, undefined)
  await reloadStudio(page)
}

// The canvas's content width: its slot, inside the panel body's padding.
const slotWidth = (page: Page) => page.getByTestId('panel-code').locator('[data-slot="editor"]').evaluate((e) => e.getBoundingClientRect().width)
const width = (page: Page, testId: string) => page.getByTestId(testId).evaluate((e) => e.getBoundingClientRect().width)

test('1. at 1440 px the grid, roll and arpeggiator fill the canvas, and so does Code', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await fresh(page)
  const section = page.getByRole('region', { name: 'Live code' })
  const code = await section.evaluate((e) => e.getBoundingClientRect().width)
  const canvas = await slotWidth(page)
  expect(Math.abs(canvas - code)).toBeLessThanOrEqual(24)

  for (const name of VIEWS) {
    await radio(page, name).click()
    await expect(page.getByTestId('canvas-view')).toBeVisible()
    const view = await width(page, 'canvas-view')
    expect(Math.abs(canvas - view), name).toBeLessThanOrEqual(24)
  }

  await radio(page, 'Code').click()
  await expect(page.locator('.cm-content')).toBeVisible()
  expect(await section.evaluate((e) => e.getBoundingClientRect().width)).toBe(code)
})

test('2. at 1024 px no canvas view gives the page a horizontal scrollbar', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await fresh(page)
  for (const name of ['Code', ...VIEWS]) {
    await radio(page, name).click()
    await expect(radio(page, name)).toHaveAttribute('aria-checked', 'true')
    const [scroll, inner] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    expect(scroll, name).toBeLessThanOrEqual(inner)
  }
})

// B-231: on the demo screen (1800 wide at devicePixelRatio 2, full screen and windowed) and at 1440x900, the Code
// view's editor and transport row span the canvas, the status line is not cut, and code reads at 16 px or more.
test.describe('B-231 Code on the demo screen', () => {
  test.use({ deviceScaleFactor: 2 })
  for (const [w, h] of [[1800, 1169], [1800, 1040], [1440, 900]]) {
    test(`3. at ${w}x${h} the editor and transport row span the canvas and the status line is whole`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h })
      await fresh(page)
      const canvas = await slotWidth(page)
      for (const id of ['code-editor', 'transport-row']) expect(Math.abs(canvas - (await width(page, id))), id).toBeLessThanOrEqual(24)
      const status = page.getByTestId('transport-status')
      await expect(status).toContainText('to stop')
      const [scroll, client] = await status.evaluate((e) => [e.scrollWidth, e.clientWidth])
      expect(scroll).toBeLessThanOrEqual(client)
    })
  }

  test('4. at 1800 wide the code is at least 16 px in every theme', async ({ page }) => {
    await page.setViewportSize({ width: 1800, height: 1040 })
    await fresh(page)
    const select = page.getByRole('combobox', { name: 'Theme' })
    for (const t of ['light', 'dark', 'stage']) {
      await select.selectOption(t)
      await expect(page.locator('html')).toHaveClass(`theme-${t}`)
      const size = await page.locator('.cm-content').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
      expect(size, t).toBeGreaterThanOrEqual(16)
    }
  })
})
