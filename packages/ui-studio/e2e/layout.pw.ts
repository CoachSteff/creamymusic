import { expect, test, type Locator, type Page } from '@playwright/test'
import { chooseTheme } from './studio-page.ts'

// B-017: the docked layout, its splitters, persistence, themes and footer; since B-249 the template's shell, with
// the tool panels on the right and their rails.
// B-210: no Agent column until the agent chat is built, and no Timeline panel (Arrange is the timeline).

const tools = [
  ['Piano roll', 'panel-piano-roll'],
  ['Mixer', 'panel-mixer'],
] as const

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

test('1. a first load shows only the code; each tool panel opens from its rail and closes from its head (B-249)', async ({ page }) => {
  await expect(page.getByTestId('panel-code')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Code view', exact: true })).toBeVisible()
  for (const [, id] of tools) await expect(page.getByTestId(id)).toHaveCount(0)
  await expect(page.locator('.shell__body > .panel:not([hidden])')).toHaveCount(0)
  // The Assistant is the rightmost rail, closed (B-210: the chat itself is not built).
  await expect(page.locator('.rails > .rail:not([hidden])').last()).toHaveText('Assistant')

  for (const [name, id] of tools) {
    const rail = page.locator('.rails').getByRole('button', { name })
    await expect(rail).toHaveAttribute('aria-expanded', 'false')
    await rail.click()
    await expect(rail).toBeHidden()
    await expect(page.getByRole('region', { name: `${name} content`, exact: true })).toBeVisible()
    await expect(page.getByTestId(id)).toHaveClass(/\bdense\b/)
  }
  await page.getByRole('button', { name: 'Close piano roll' }).click()
  await expect(page.getByTestId('panel-piano-roll')).toHaveCount(0)
  await expect(page.locator('.rails').getByRole('button', { name: 'Piano roll' })).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Close mixer' }).click()
  await expect(page.getByTestId('panel-mixer')).toHaveCount(0)
  await expect(page.locator('.shell__body > .panel:not([hidden])')).toHaveCount(0)
  // Chrome stays comfort density; the canvas is not dense.
  await expect(page.getByTestId('panel-code')).not.toHaveClass(/\bdense\b/)
})

test('2. a panel splitter is a separator that resizes with arrow keys and by dragging', async ({ page }) => {
  // Wide enough that the mixer can take its full size beside the canvas; narrower, the panel gives way (B-249).
  await page.setViewportSize({ width: 1800, height: 1040 })
  await page.locator('.rails').getByRole('button', { name: 'Mixer' }).click()
  // The splitter sits before the panel, on its left: ArrowLeft grows it.
  const mixerSep = page.getByRole('separator', { name: 'Resize mixer' })
  await expect(mixerSep).toHaveAttribute('aria-orientation', 'vertical')
  await expect(mixerSep).toHaveAttribute('aria-valuenow', '720')
  const before = (await box(page.getByTestId('panel-mixer'))).width
  await mixerSep.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(mixerSep).toHaveAttribute('aria-valuenow', '736')
  expect((await box(page.getByTestId('panel-mixer'))).width).toBeCloseTo(before + 16, 0)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(mixerSep).toHaveAttribute('aria-valuenow', '704')
  await page.keyboard.press('Home')
  await expect(mixerSep).toHaveAttribute('aria-valuenow', '240')

  const mid = (await box(page.getByTestId('panel-mixer'))).width
  await drag(page, mixerSep, -120, 0)
  expect((await box(page.getByTestId('panel-mixer'))).width - mid).toBeGreaterThanOrEqual(50)
})

test('3. open panels, their sizes and the folded sidebar survive a reload', async ({ page }) => {
  await page.locator('.rails').getByRole('button', { name: 'Piano roll' }).click()
  await drag(page, page.getByRole('separator', { name: 'Resize piano roll' }), 60, 0)
  await page.locator('.rails').getByRole('button', { name: 'Mixer' }).click()
  await drag(page, page.getByRole('separator', { name: 'Resize mixer' }), -40, 0)
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(page.locator('.shell')).toHaveAttribute('data-sidebar', 'rail')
  // The fold is animated; measure once the sidebar is the whole rail (3.5rem), not on the animation's last frames.
  await expect.poll(async () => (await box(page.getByRole('navigation', { name: 'Main' }))).width).toBeLessThanOrEqual(56.5)

  const ids = ['panel-code', 'panel-piano-roll', 'panel-mixer']
  const measure = async () => Promise.all(ids.map((id) => box(page.getByTestId(id))))
  const before = await measure()
  await page.reload()
  await expect(page.getByTestId('panel-mixer')).toBeVisible()
  await expect(page.locator('.shell')).toHaveAttribute('data-sidebar', 'rail')
  const after = await measure()
  ids.forEach((id, i) => {
    expect(Math.abs(after[i]!.width - before[i]!.width), `${id} width`).toBeLessThanOrEqual(1)
    expect(Math.abs(after[i]!.height - before[i]!.height), `${id} height`).toBeLessThanOrEqual(1)
  })
})

test('4. the theme switches through the class on <html> and survives a reload', async ({ page }) => {
  const html = page.locator('html')
  await expect(html).toHaveClass('theme-light')
  const bg = () => page.evaluate(() => getComputedStyle(document.querySelector('.cm-studio')!).backgroundColor)
  const seen = new Set<string>()
  for (const t of ['dark', 'stage', 'light'] as const) {
    await chooseTheme(page, t)
    await expect(html).toHaveClass(`theme-${t}`)
    seen.add(await bg())
  }
  expect(seen.size).toBe(3)
  await chooseTheme(page, 'stage')
  await page.reload()
  await expect(html).toHaveClass('theme-stage')
  await expect(page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Stage' })).toHaveAttribute('aria-pressed', 'true')
})

test('5. the status bar signs it with the package snippet; Documentation links to the source', async ({ page }) => {
  const footer = page.getByRole('contentinfo')
  const signature = footer.getByRole('link', { name: 'Designed by CoachSteff' })
  await expect(signature).toHaveAttribute('href', 'https://coachsteff.live')
  await expect(signature.locator('svg')).toHaveCount(1)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', 'https://github.com/CoachSteff/creamymusic#readme')
})
