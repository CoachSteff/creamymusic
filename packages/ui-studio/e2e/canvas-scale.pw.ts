import { expect, test, type Locator, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-214: on Steff's demo screen the canvas views fill the canvas. A 4-step grid and roll take at least half its
// width (their cells grow up to a maximum), the keyboard's keys grow with it, the Arrange timeline spans it, the
// code editor takes at least half its height, and the Play row sits within one comfort padding of the canvas header.

const code = '"c3 e3 g3 b3, c2 ~ g2 ~"'
const TABS = [
  { id: 't1', name: 'Melody', code },
  { id: 't2', name: 'Song', code: '^arrange(\n  ^track(^clip(t1,0,4))\n)' },
]

async function fresh(page: Page) {
  await openStudio(page)
  await page.evaluate((tabs) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs }))
  }, TABS)
  await reloadStudio(page)
}

const radio = (page: Page, name: string) => page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true })
async function show(page: Page, name: string) {
  await radio(page, name).click()
  await expect(radio(page, name)).toHaveAttribute('aria-checked', 'true')
}
const box = async (l: Locator) => (await l.boundingBox())!
/** The canvas: the code panel's body, inside its padding. */
const canvas = (page: Page) =>
  page.locator('#panel-code-body').evaluate((el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    const [l, rt, t, b] = [s.paddingLeft, s.paddingRight, s.paddingTop, s.paddingBottom].map(parseFloat)
    return { x: r.x + l, y: r.y + t, width: el.clientWidth - l - rt, height: el.clientHeight - t - b }
  })
/** The left and right edges of a set of boxes. */
const span = (l: Locator) =>
  l.evaluateAll((els) => {
    const rs = els.map((e) => e.getBoundingClientRect())
    return { left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)), widths: rs.map((r) => r.width) }
  })

async function expectNoPageScroll(page: Page) {
  const [sw, sh, w, h] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight])
  expect.soft(sw, 'page scroll width').toBeLessThanOrEqual(w)
  expect.soft(sh, 'page scroll height').toBeLessThanOrEqual(h)
}

/** Every box lies inside `outer`, so it is seen whole without scrolling. */
async function expectInside(parts: Locator, outer: { x: number; y: number; width: number; height: number }, what: string) {
  const n = await parts.count()
  expect(n, what).toBeGreaterThan(0)
  for (let i = 0; i < n; i++) {
    const b = await box(parts.nth(i))
    expect.soft(b.y, `${what} ${i} top`).toBeGreaterThanOrEqual(outer.y - 0.5)
    expect.soft(b.y + b.height, `${what} ${i} bottom`).toBeLessThanOrEqual(outer.y + outer.height + 0.5)
    expect.soft(b.x, `${what} ${i} left`).toBeGreaterThanOrEqual(outer.x - 0.5)
    expect.soft(b.x + b.width, `${what} ${i} right`).toBeLessThanOrEqual(outer.x + outer.width + 0.5)
  }
}

// Steff's 14-inch MacBook Pro (1800x1169 at 2x, and 1800x1040 with the browser's own bars), and 1440x900.
const sizes = [
  { width: 1800, height: 1169, scale: 2 },
  { width: 1800, height: 1040, scale: 2 },
  { width: 1440, height: 900, scale: 1 },
]
for (const { width, height, scale } of sizes) {
  test.describe(`at ${width}x${height}@${scale}x`, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: scale })

    test('1. the grid, roll, keyboard and Arrange fill the canvas width, and the editor half its height', async ({ page }) => {
      await fresh(page)

      await show(page, 'Step grid')
      const c = await canvas(page)
      const grid = page.getByTestId('step-grid')
      const cells = await span(grid.locator('.cm-cell'))
      const gridLeft = (await box(grid)).x
      expect(cells.right - gridLeft, 'grid width').toBeGreaterThanOrEqual(c.width / 2)
      for (const w of cells.widths) expect(w, 'grid cell width').toBeLessThanOrEqual(240)

      await show(page, 'Piano roll')
      const roll = page.getByTestId('piano-roll')
      const rollCells = await span(roll.locator('.cm-roll-cell'))
      expect(rollCells.right - (await box(roll)).x, 'roll width').toBeGreaterThanOrEqual(c.width / 2)
      for (const w of rollCells.widths) expect(w, 'roll cell width').toBeLessThanOrEqual(240)

      await show(page, 'Keyboard')
      const keys = await span(page.getByTestId('keys-panel').locator('.cm-key-white'))
      expect(keys.right - keys.left, 'keyboard width').toBeGreaterThanOrEqual(c.width / 2)
      await expectInside(page.getByTestId('keys-panel').locator('.cm-key'), c, 'canvas key')

      await show(page, 'Code')
      await page.getByRole('tab', { name: 'Song', exact: true }).click()
      await show(page, 'Arrange')
      const lanes = await box(page.getByTestId('arrange-ruler').locator('.cm-arrange-lane'))
      expect(Math.abs(c.x + c.width - (lanes.x + lanes.width)), 'timeline right edge').toBeLessThanOrEqual(24)
      expect(await page.locator('.cm-arrange-scroll').evaluate((el) => el.scrollWidth - el.clientWidth), 'timeline scroll').toBeLessThanOrEqual(0)

      await show(page, 'Code')
      const editor = await box(page.getByTestId('code-editor'))
      expect(editor.height, 'editor height').toBeGreaterThanOrEqual(c.height / 2)
      await expectNoPageScroll(page)
    })

    test('2. the roll opens showing every note, and the docked keyboard shows its keys whole', async ({ page }) => {
      await fresh(page)
      await show(page, 'Piano roll')
      const notes = page.getByTestId('piano-roll').locator('.cm-note')
      await expect(notes).toHaveCount(6)
      await expectInside(notes, await canvas(page), 'note')
      // Seen, not only laid out inside the canvas: no scroll box between the note and the canvas hides it.
      for (let i = 0; i < 6; i++) await expect(notes.nth(i)).toBeInViewport({ ratio: 1 })

      await show(page, 'Code')
      await page.locator('.rails').getByRole('button', { name: 'Keyboard', exact: true }).click()
      const body = page.locator('#panel-keys .cm-panel-body')
      await expect(body.locator('.cm-key').first()).toBeVisible()
      await expectInside(body.locator('.cm-key'), await box(body), 'docked key')
      expect(await body.evaluate((el) => el.scrollTop)).toBe(0)
      await expectNoPageScroll(page)
    })

    // B-249: the canvas has no header of its own; the top bar is the header above it.
    test('3. in every view the Play row starts within 16 px of the top bar', async ({ page }) => {
      await fresh(page)
      for (const name of ['Code', 'Arrange', 'Step grid', 'Piano roll', 'Arpeggiator', 'Keyboard']) {
        await show(page, name)
        const head = await box(page.locator('header.topbar'))
        const row = await box(page.getByRole('region', { name: 'Live code' }).getByRole('button', { name: 'Play', exact: true }).locator('..'))
        expect(row.y - (head.y + head.height), name).toBeLessThanOrEqual(16)
        await expectNoPageScroll(page)
      }
    })
  })
}
