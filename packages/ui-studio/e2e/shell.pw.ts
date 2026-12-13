import { expect, test, type Locator, type Page } from '@playwright/test'
import { openAbout, openStudio } from './studio-page.ts'

// B-215: the studio shell for a first-time audience, measured at the demo screen's sizes (Steff's 14-inch MacBook
// Pro: 1800x1169 full screen, 1800x1040 in a browser window, both at devicePixelRatio 2) and at 1440x900.

const sizes = [
  { width: 1800, height: 1169, scale: 2 },
  { width: 1800, height: 1040, scale: 2 },
  { width: 1440, height: 900, scale: 1 },
] as const

// B-249: the tool panels open from their rails on the right.
const panels = (page: Page) => page.locator('.rails')
const toggles = ['Step grid', 'Piano roll', 'Arpeggiator', 'Keyboard', 'Mixer'] as const

async function box(l: Locator) {
  const b = await l.boundingBox()
  if (!b) throw new Error('not visible')
  return b
}

/** The button can be clicked where it is: inside the viewport and not covered by anything. */
async function reachable(page: Page, l: Locator) {
  await expect(l).toBeVisible()
  const b = await box(l)
  const vp = page.viewportSize()!
  expect(b.height).toBeGreaterThan(16)
  expect(b.y).toBeGreaterThanOrEqual(0)
  expect(b.y + b.height).toBeLessThanOrEqual(vp.height)
  const hit = await l.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return !!at && (at === el || el.contains(at))
  })
  expect(hit).toBe(true)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await openStudio(page)
})

for (const { width, height, scale } of sizes) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: scale })

    test('1. About opens centred over a backdrop, whole within the window', async ({ page }) => {
      const dialog = await openAbout(page)
      await expect(dialog).toBeVisible()
      // Its "This browser" section mounts on opening; measure once it has.
      await expect(dialog.getByRole('heading', { name: 'This browser' })).toBeVisible()
      const b = await box(dialog)
      expect(Math.abs(b.x + b.width / 2 - width / 2)).toBeLessThanOrEqual(2)
      expect(Math.abs(b.y + b.height / 2 - height / 2)).toBeLessThanOrEqual(2)
      expect(b.y).toBeGreaterThanOrEqual(0)
      expect(b.y + b.height).toBeLessThanOrEqual(height)
      const backdrop = await dialog.evaluate((el) => getComputedStyle(el, '::backdrop').backgroundColor)
      expect(backdrop).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/)
      // The brand in the top bar is behind it, not beside it.
      const brand = await box(page.getByRole('heading', { level: 1 }))
      expect(brand.x + brand.width).toBeLessThan(b.x)
    })

    test('2. with every panel open, Play and Stop stay visible and no two panels overlap', async ({ page }) => {
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
      for (const name of toggles) await panels(page).getByRole('button', { name, exact: true }).click()
      for (const name of toggles) await expect(panels(page).getByRole('button', { name, exact: true, includeHidden: true })).toHaveAttribute('aria-expanded', 'true')

      await reachable(page, page.getByRole('button', { name: 'Play', exact: true }))
      await reachable(page, page.getByRole('button', { name: 'Stop', exact: true }))

      const ids = ['panel-library', 'panel-code', 'panel-step-grid', 'panel-piano-roll', 'panel-arp', 'panel-keys', 'panel-mixer']
      const boxes = await Promise.all(ids.map((id) => box(page.getByTestId(id))))
      const vp = page.viewportSize()!
      for (const [i, a] of boxes.entries()) {
        // Every panel shows its header: at least 40 px of it lies inside the window.
        expect(a.height, ids[i]).toBeGreaterThanOrEqual(40)
        expect(a.y + a.height, ids[i]).toBeLessThanOrEqual(vp.height)
        for (const [j, c] of boxes.entries()) {
          if (j <= i) continue
          const w = Math.min(a.x + a.width, c.x + c.width) - Math.max(a.x, c.x)
          const h = Math.min(a.y + a.height, c.y + c.height) - Math.max(a.y, c.y)
          expect(w > 0.5 && h > 0.5, `${ids[i]} overlaps ${ids[j]}`).toBe(false)
        }
      }
    })
  })
}

test('3. the tempo shows once: one Tempo label names both the field and the knob', async ({ page }) => {
  const group = page.getByRole('group', { name: 'Tempo' })
  const field = group.getByRole('spinbutton', { name: 'Tempo' })
  const knob = group.getByRole('slider', { name: 'Tempo' })
  await expect(field).toHaveValue('120')
  await expect(knob).toHaveAttribute('aria-valuetext', '120 BPM')
  // The field holds the number; nothing else in the group shows it, and "Tempo" is written once.
  const text = await group.evaluate((el) => (el as HTMLElement).innerText)
  expect(text).not.toMatch(/\d/)
  expect(text.match(/tempo/gi)).toHaveLength(1)
  const labelled = await knob.getAttribute('aria-labelledby')
  const fieldLabels = (await field.getAttribute('aria-labelledby'))?.split(' ') ?? []
  expect(labelled).toBeTruthy()
  expect(fieldLabels).toContain(labelled)
})

test('4. each tool panel has a rail with its icon; the view already in the canvas has no rail', async ({ page }) => {
  for (const name of toggles) {
    const rail = panels(page).getByRole('button', { name, exact: true })
    await expect(rail.locator('svg')).toHaveCount(1)
    await expect(rail).toHaveAttribute('aria-expanded', 'false')
  }
  // Open the step grid as a panel, then make it the main view: the panel and its rail go.
  const grid = panels(page).getByRole('button', { name: 'Step grid', exact: true })
  await grid.click()
  await expect(page.getByTestId('panel-step-grid')).toBeVisible()
  await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Step grid' }).click()
  await expect(page.getByTestId('panel-step-grid')).toHaveCount(0)
  await expect(panels(page).getByRole('button', { name: 'Step grid', exact: true, includeHidden: true })).toHaveCount(0)
  // Another rail still opens its panel.
  await panels(page).getByRole('button', { name: 'Piano roll', exact: true }).click()
  await expect(page.getByTestId('panel-piano-roll')).toBeVisible()
  // Back to Code: the step grid panel the user had open returns.
  await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Code' }).click()
  await expect(page.getByTestId('panel-step-grid')).toBeVisible()
})

test('5. the sidebar folds to its rail and back, by its button and by Cmd/Ctrl+B, and keeps its icons', async ({ page }) => {
  const shell = page.locator('.shell')
  await expect(shell).not.toHaveAttribute('data-sidebar', 'rail')
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(shell).toHaveAttribute('data-sidebar', 'rail')
  const nav = page.getByRole('navigation', { name: 'Main' })
  // Folded, each nav item shows only its icon; its title still names it.
  for (const title of ['Projects', 'Settings']) await expect(nav.locator(`.nav-item[title="${title}"] svg`).first()).toBeVisible()
  await expect(nav.locator('.nav-item--create svg')).toBeVisible()
  await expect(nav.locator('[role="radio"][aria-checked="true"] svg')).toBeVisible()
  await page.getByRole('link', { name: 'Expand sidebar' }).click()
  await expect(shell).not.toHaveAttribute('data-sidebar', 'rail')
  await page.keyboard.press('ControlOrMeta+b')
  await expect(shell).toHaveAttribute('data-sidebar', 'rail')
})

test.describe('6. at 1800x1040', () => {
  test.use({ viewport: { width: 1800, height: 1040 }, deviceScaleFactor: 2 })
  test('the Settings dialog wraps its text and does not scroll sideways', async ({ page }) => {
    const dialog = await openAbout(page)
    await expect(dialog).toBeVisible()
    // The package's sidebar and status bar keep their text on one line; the dialog must not inherit that.
    await expect(dialog).toHaveCSS('white-space', 'normal')
    const [scroll, client] = await dialog.evaluate((e) => [e.scrollWidth, e.clientWidth])
    expect(scroll).toBeLessThanOrEqual(client)
  })
})

test.describe('7. below 768 px', () => {
  test.use({ viewport: { width: 600, height: 900 } })
  test('the sidebar opens from the top bar menu and Cmd/Ctrl+B, and closes by Escape and the overlay', async ({ page }) => {
    const shell = page.locator('.shell')
    const nav = page.getByRole('navigation', { name: 'Main' })
    // Off screen until opened.
    await expect(shell).not.toHaveAttribute('data-nav', 'open')
    await expect.poll(async () => (await box(nav)).x + (await box(nav)).width).toBeLessThanOrEqual(0)
    await page.getByRole('banner').getByRole('button', { name: 'Open menu' }).click()
    await expect(shell).toHaveAttribute('data-nav', 'open')
    await expect.poll(async () => (await box(nav)).x).toBe(0)
    await expect(nav.getByRole('button', { name: 'Settings' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(shell).not.toHaveAttribute('data-nav', 'open')
    await page.keyboard.press('ControlOrMeta+b')
    await expect(shell).toHaveAttribute('data-nav', 'open')
    // The overlay covers the rest of the window; a click on it closes the menu.
    await page.mouse.click(580, 450)
    await expect(shell).not.toHaveAttribute('data-nav', 'open')
    // Cmd/Ctrl+B on a small screen opens the menu; it does not fold the sidebar.
    await expect(shell).not.toHaveAttribute('data-sidebar', 'rail')
  })
})
