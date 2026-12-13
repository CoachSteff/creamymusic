import { expect, test, type Locator, type Page } from '@playwright/test'

// B-017: the docked layout, its splitters, persistence, themes and footer.
// B-210: no Agent column until the agent chat is built, and no Timeline panel (Arrange is the timeline).

const tools = [
  ['Piano roll', 'panel-piano-roll'],
  ['Mixer', 'panel-mixer'],
] as const
const panelIds = ['panel-code', 'panel-library', 'panel-piano-roll', 'panel-mixer']

async function box(l: Locator) {
  const b = await l.boundingBox()
  if (!b) throw new Error('not visible')
  return b
}

async function drag(page: Page, separator: Locator, dx: number, dy: number) {
  const b = await box(separator)
  const x = b.x + b.width / 2
  const y = b.y + b.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 })
  await page.mouse.move(x + dx, y + dy, { steps: 4 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
})

test('1. a first load shows only the code; the Panels control opens and hides each tool panel', async ({ page }) => {
  await expect(page.getByTestId('panel-code')).toBeVisible()
  await expect(page.getByTestId('panel-chat')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Code', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Agent', exact: true })).toHaveCount(0)
  for (const [, id] of tools) await expect(page.getByTestId(id)).toHaveCount(0)
  await expect(page.locator('.cm-panel')).toHaveCount(1)

  const view = page.getByRole('group', { name: 'Panels' })
  for (const [name, id] of tools) {
    const toggle = view.getByRole('button', { name })
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible()
    await expect(page.getByTestId(id)).toHaveClass(/\bdense\b/)
  }
  // Hide again: once from the Panels control, once from the panel's own Hide button.
  await view.getByRole('button', { name: 'Piano roll' }).click()
  await expect(page.getByTestId('panel-piano-roll')).toHaveCount(0)
  await page.getByRole('button', { name: 'Hide mixer' }).click()
  await expect(page.getByTestId('panel-mixer')).toHaveCount(0)
  await expect(view.getByRole('button', { name: 'Mixer' })).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.cm-panel')).toHaveCount(1)
  // Chrome stays comfort density; the code is not dense.
  await expect(page.getByTestId('panel-code')).not.toHaveClass(/\bdense\b/)
})

test('2. splitters are separators that resize with arrow keys and by dragging', async ({ page }) => {
  await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Mixer' }).click()
  await page.getByRole('button', { name: 'Show library' }).click()

  // The library's splitter sits after it, so ArrowRight grows it.
  const librarySep = page.getByRole('separator', { name: 'Resize library' })
  await expect(librarySep).toHaveAttribute('aria-orientation', 'vertical')
  await expect(librarySep).toHaveAttribute('aria-valuenow', '240')
  await librarySep.focus()
  await page.keyboard.press('ArrowRight')
  await expect(librarySep).toHaveAttribute('aria-valuenow', '256')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(librarySep).toHaveAttribute('aria-valuenow', '224')
  await page.keyboard.press('Home')
  await expect(librarySep).toHaveAttribute('aria-valuenow', '180')

  const mixerSep = page.getByRole('separator', { name: 'Resize mixer' })
  await expect(mixerSep).toHaveAttribute('aria-orientation', 'horizontal')
  const mixerBefore = (await box(page.getByTestId('panel-mixer'))).height
  await mixerSep.focus()
  await page.keyboard.press('ArrowUp')
  expect((await box(page.getByTestId('panel-mixer'))).height).toBeCloseTo(mixerBefore + 16, 0)

  const libraryBefore = (await box(page.getByTestId('panel-library'))).width
  await drag(page, librarySep, 120, 0)
  const libraryAfter = (await box(page.getByTestId('panel-library'))).width
  expect(libraryAfter - libraryBefore).toBeGreaterThanOrEqual(50)

  const mixerMid = (await box(page.getByTestId('panel-mixer'))).height
  await drag(page, mixerSep, 0, -80)
  expect((await box(page.getByTestId('panel-mixer'))).height - mixerMid).toBeGreaterThanOrEqual(50)
})

test('3. open panels and every size survive a reload', async ({ page }) => {
  const view = page.getByRole('group', { name: 'Panels' })
  await view.getByRole('button', { name: 'Piano roll' }).click()
  await page.getByRole('button', { name: 'Show library' }).click()
  await drag(page, page.getByRole('separator', { name: 'Resize library' }), 90, 0)
  await drag(page, page.getByRole('separator', { name: 'Resize piano roll' }), 0, -60)
  await view.getByRole('button', { name: 'Mixer' }).click()
  await drag(page, page.getByRole('separator', { name: 'Resize mixer' }), 0, 40)

  const measure = async () => {
    const out: Record<string, { width: number; height: number } | null> = {}
    for (const id of panelIds) {
      const l = page.getByTestId(id)
      out[id] = (await l.count()) ? await box(l) : null
    }
    return out
  }
  const before = await measure()
  await page.reload()
  await expect(page.getByTestId('panel-mixer')).toBeVisible()
  const after = await measure()

  expect(Object.keys(after).filter((k) => after[k])).toEqual(['panel-code', 'panel-library', 'panel-piano-roll', 'panel-mixer'])
  for (const id of panelIds) {
    if (!before[id]) {
      expect(after[id]).toBeNull()
      continue
    }
    expect(Math.abs(after[id]!.width - before[id]!.width), `${id} width`).toBeLessThanOrEqual(1)
    expect(Math.abs(after[id]!.height - before[id]!.height), `${id} height`).toBeLessThanOrEqual(1)
  }
})

test('4. the theme switches through the class on <html> and survives a reload', async ({ page }) => {
  const html = page.locator('html')
  await expect(html).toHaveClass('theme-light')
  const select = page.getByRole('combobox', { name: 'Theme' })
  const bg = () => page.evaluate(() => getComputedStyle(document.querySelector('.cm-studio')!).backgroundColor)
  const seen = new Set<string>()
  for (const t of ['dark', 'stage', 'light'] as const) {
    await select.selectOption(t)
    await expect(html).toHaveClass(`theme-${t}`)
    seen.add(await bg())
  }
  expect(seen.size).toBe(3)
  await select.selectOption('stage')
  await page.reload()
  await expect(html).toHaveClass('theme-stage')
  await expect(select).toHaveValue('stage')
})

test('5. the footer says who designed it and links to the source', async ({ page }) => {
  const footer = page.getByRole('contentinfo')
  await expect(footer).toContainText('Designed by CoachSteff')
  await expect(footer.getByRole('link')).toHaveAttribute('href', 'https://github.com/CoachSteff/creamymusic')
})
