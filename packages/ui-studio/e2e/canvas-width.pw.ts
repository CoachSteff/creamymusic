import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-119: canvas views other than Code use the canvas's full width; Code keeps its reading width.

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

test('1. at 1440 px the grid, roll and arpeggiator fill the canvas, while Code keeps max-w-3xl', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await fresh(page)
  const section = page.getByRole('region', { name: 'Live code' })
  const code = await section.evaluate((e) => e.getBoundingClientRect().width)
  // 48rem at the 16 px root size, or less when the canvas is narrower.
  expect(code).toBeLessThanOrEqual(768)
  const canvas = await slotWidth(page)
  expect(canvas).toBeGreaterThan(code + 24)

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
