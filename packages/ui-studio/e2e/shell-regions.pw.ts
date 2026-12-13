import { expect, test, type Locator, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-079, B-249: the studio shell measured against the design system's app framework (CoachSteff/designed-by-coachsteff
// v3.0.0, ai-context/APP_FRAMEWORK.md section 1): since B-249 the shell is the canvas-studio template's markup, so the
// regions sit where the template puts them. docs/design.md, "The shell map (B-249)", names each region's content.
// Sizes are in rem, read from the root font size, as the framework writes them.

const FRAMEWORK = { sidebar: 15, rail: 3.5, topbar: 3.25, panel: 20, statusbar: 2 } as const
const SIZES = [
  { width: 1800, height: 1040 },
  { width: 1440, height: 900 },
] as const
const THEMES = ['light', 'dark', 'stage'] as const

type Box = { x: number; y: number; width: number; height: number }

async function rect(l: Locator): Promise<Box> {
  const r = await l.evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect)
  return { x: r.x, y: r.y, width: r.width, height: r.height }
}
const right = (b: Box) => b.x + b.width
const bottom = (b: Box) => b.y + b.height
const near = (actual: number, expected: number, what: string) => expect.soft(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(0.5)

const topbar = (page: Page) => page.getByRole('banner')
const statusbar = (page: Page) => page.getByRole('contentinfo')
const view = (page: Page) => page.locator('main.shell__view')
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const rails = (page: Page) => page.locator('.rails')
const canvas = (page: Page) => page.getByTestId('panel-code')

async function rem(page: Page) {
  return page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
}

/** Every visible control and heading in `region` lies whole inside it and shows its text unclipped. */
async function whole(region: Locator, what: string) {
  const cut = await region.evaluate((root) => {
    const r = root.getBoundingClientRect()
    const out: string[] = []
    for (const el of root.querySelectorAll<HTMLElement>('h1, h2, button, a, label, select, span, [role="radio"], [role="tab"]')) {
      const s = getComputedStyle(el)
      if (s.display === 'none' || s.visibility === 'hidden' || el.closest('[hidden]')) continue
      const b = el.getBoundingClientRect()
      if (b.width === 0 && b.height === 0) continue
      const name = `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}"`
      if (b.top < r.top - 0.5 || b.bottom > r.bottom + 0.5 || b.left < r.left - 0.5 || b.right > r.right + 0.5) out.push(`${name} sticks out`)
      // An inline box has no scroll size of its own; a block that is narrower than its text cuts it.
      if (s.display !== 'inline' && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) && el.tagName !== 'SELECT')
        out.push(`${name} is cut (${el.scrollWidth}x${el.scrollHeight} in ${el.clientWidth}x${el.clientHeight})`)
    }
    return out
  })
  expect(cut, what).toEqual([])
}

for (const theme of THEMES) {
  for (const { width, height } of SIZES) {
    test.describe(`${theme}, ${width}x${height}`, () => {
      test.use({ viewport: { width, height }, deviceScaleFactor: 2 })

      test.beforeEach(async ({ page }) => {
        await openStudio(page)
        await page.evaluate((t) => {
          localStorage.clear()
          localStorage.setItem('creamymusic.theme.v1', t)
        }, theme)
        await reloadStudio(page)
        await expect(page.locator('html')).toHaveClass(`theme-${theme}`)
      })

      test('sidebar, top bar, view, rails and status bar: the framework sizes, the view taking the rest', async ({ page }) => {
        const unit = await rem(page)
        const side = await rect(sidebar(page))
        const bar = await rect(topbar(page))
        const foot = await rect(statusbar(page))
        const main = await rect(view(page))
        const rail = await rect(rails(page))

        // The sidebar, 15rem, from the top of the window down to the status bar.
        near(side.width, FRAMEWORK.sidebar * unit, 'sidebar width')
        near(side.x, 0, 'sidebar left')
        near(side.y, 0, 'sidebar top')
        near(bottom(side), foot.y, 'sidebar bottom')

        // The top bar, 3.25rem, beside the sidebar to the right edge.
        near(bar.height, FRAMEWORK.topbar * unit, 'top bar height')
        near(bar.y, 0, 'top bar top')
        near(bar.x, right(side), 'top bar left')
        near(right(bar), width, 'top bar right')

        // The status bar, 2rem, across the full width at the bottom.
        near(foot.height, FRAMEWORK.statusbar * unit, 'status bar height')
        near(bottom(foot), height, 'status bar bottom')
        near(foot.x, 0, 'status bar left')
        near(foot.width, width, 'status bar width')

        // The rails at the right edge; the view takes the rest, between the sidebar and the rails.
        near(right(rail), width, 'rails right')
        near(main.x, right(side), 'view left')
        near(main.y, bottom(bar), 'view top')
        near(right(main), rail.x, 'view right')
        near(bottom(main), foot.y, 'view bottom')

        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true)
        await whole(topbar(page), 'top bar')
        await whole(statusbar(page), 'status bar')
        await whole(sidebar(page), 'sidebar')
      })

      test('the status bar ends with the signature, bottom right', async ({ page }) => {
        const foot = statusbar(page)
        const last = foot.locator(':scope > *').last()
        await expect(last).toHaveText('Designed by CoachSteff')
        const f = await rect(foot)
        const sig = await rect(last)
        // Only the bar's own end padding, 1rem, lies between the signature and the right edge.
        expect(right(f) - right(sig)).toBeLessThanOrEqual((await rem(page)) + 0.5)
        expect(right(f) - right(sig)).toBeGreaterThanOrEqual(0)
      })

      test('sidebar: folded, it is the 3.5rem rail and the view starts beside it', async ({ page }) => {
        await page.getByRole('button', { name: 'Collapse sidebar' }).click()
        const unit = await rem(page)
        await expect.poll(async () => (await rect(sidebar(page))).width).toBeCloseTo(FRAMEWORK.rail * unit, 0)
        near((await rect(view(page))).x, right(await rect(sidebar(page))), 'view left')
      })

      test('panel: a tool panel opens between the view and the rails, the full height of the body', async ({ page }) => {
        await rails(page).getByRole('button', { name: 'Step grid' }).click()
        const grid = await rect(page.getByTestId('panel-step-grid'))
        const main = await rect(view(page))
        const rail = await rect(rails(page))
        expect(grid.x).toBeGreaterThanOrEqual(right(main))
        near(right(grid), rail.x, 'panel right')
        near(grid.y, main.y, 'panel top')
        near(bottom(grid), bottom(main), 'panel bottom')
        await whole(page.getByTestId('panel-step-grid').locator('.panel__head'), 'panel head')
      })
    })
  }
}

// A cold load on the demo screen: no region moves once it has shown (CLS below 0.1, from the layout-shift entries
// where the browser reports them, Chromium; in every browser the shell regions keep their boxes from mount until
// the starter song's samples have loaded), and nothing in the shell or the canvas head is cut.
test.describe('cold load at 1800x1040', () => {
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1800, height: 1040 }, deviceScaleFactor: 2 })

  test('the shell holds still and shows whole', async ({ page, browserName }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number | null }
      w.__cls = null
      if (!PerformanceObserver.supportedEntryTypes?.includes('layout-shift')) return
      w.__cls = 0
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
          if (!e.hadRecentInput) w.__cls! += e.value
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await openStudio(page)
    const regions = () =>
      Promise.all([topbar(page), statusbar(page), sidebar(page), rails(page), view(page)].map(rect))
    const first = await regions()
    await expect(page.getByTestId('transport-status')).toContainText('Samples loaded')
    expect(await regions()).toEqual(first)

    const cls = await page.evaluate(() => (window as unknown as { __cls: number | null }).__cls)
    if (browserName === 'chromium') expect(cls).not.toBeNull()
    if (cls !== null) expect(cls).toBeLessThan(0.1)

    await whole(topbar(page), 'top bar')
    await whole(statusbar(page), 'status bar')
    await whole(canvas(page).getByTestId('transport-row'), 'transport row')
  })
})
