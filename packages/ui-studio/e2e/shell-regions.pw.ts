import { expect, test, type Locator, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-079: the studio shell measured against the design system's app framework (CoachSteff/designed-by-coachsteff
// v2.0.0, commit 0ae066a, ai-context/APP_FRAMEWORK.md section 1). docs/design.md, "The app framework", maps each
// region onto the studio part that fills it and gives the reason for every difference; this spec checks both.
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
const view = (page: Page) => page.locator('main.cm-body')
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

      test('top bar, view and status bar: the framework sizes, the view taking the rest', async ({ page }) => {
        const unit = await rem(page)
        const bar = await rect(topbar(page))
        const foot = await rect(statusbar(page))
        const rail = await rect(page.getByTestId('library-rail'))
        const main = await rect(view(page))

        // Top bar 3.25rem. Recorded difference: it spans the window, above the library (docs/design.md).
        near(bar.height, FRAMEWORK.topbar * unit, 'top bar height')
        near(bar.y, 0, 'top bar top')
        near(bar.width, width, 'top bar width')

        // Status bar 2rem, across the full width at the bottom.
        near(foot.height, FRAMEWORK.statusbar * unit, 'status bar height')
        near(bottom(foot), height, 'status bar bottom')
        near(foot.x, 0, 'status bar left')
        near(foot.width, width, 'status bar width')

        // The library starts as its rail, 3.5rem, between the top bar and the status bar.
        near(rail.width, FRAMEWORK.rail * unit, 'rail width')
        near(rail.y, bottom(bar), 'rail top')
        near(bottom(rail), foot.y, 'rail bottom')

        // The view takes the rest: no panel beside it while the Agent column is hidden (B-210).
        near(main.x, right(rail), 'view left')
        near(main.y, bottom(bar), 'view top')
        near(right(main), width, 'view right')
        near(bottom(main), foot.y, 'view bottom')
        await expect(page.getByTestId('panel-chat')).toHaveCount(0)

        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true)
        await whole(topbar(page), 'top bar')
        await whole(statusbar(page), 'status bar')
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

      test('sidebar: the open library is 15rem and the view starts beside it', async ({ page }) => {
        await page.getByTestId('library-rail').getByRole('button', { name: 'Show library' }).click()
        const unit = await rem(page)
        const lib = await rect(page.getByTestId('panel-library'))
        const bar = await rect(topbar(page))
        const foot = await rect(statusbar(page))
        const main = await rect(view(page))
        near(lib.width, FRAMEWORK.sidebar * unit, 'sidebar width')
        near(lib.x, 0, 'sidebar left')
        near(lib.y, bottom(bar), 'sidebar top')
        near(bottom(lib), foot.y, 'sidebar bottom')
        near(main.x, right(lib), 'view left')
        near(right(main), width, 'view right')
        await whole(page.getByTestId('panel-library').locator('.cm-library-head'), 'library head')
      })

      test('drawer: a docked panel sits under the canvas, as wide as it, inside the view', async ({ page }) => {
        await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Step grid' }).click()
        const grid = await rect(page.getByTestId('panel-step-grid'))
        const code = await rect(canvas(page))
        const main = await rect(view(page))
        expect(grid.y).toBeGreaterThanOrEqual(bottom(code))
        near(grid.x, code.x, 'drawer left')
        near(grid.width, code.width, 'drawer width')
        expect(bottom(grid)).toBeLessThanOrEqual(bottom(main) + 0.5)
        await whole(page.getByTestId('panel-step-grid').locator('.cm-panel-head'), 'drawer head')
      })
    })
  }
}

// Panel: the Agent column is the studio's one panel, and it stays hidden until the agent chat is built (B-210),
// so its 20rem default is checked in src/layout/state.test.ts rather than measured here.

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
      Promise.all([topbar(page), statusbar(page), page.getByTestId('library-rail'), view(page), canvas(page).locator('.cm-panel-head')].map(rect))
    const first = await regions()
    await expect(page.getByTestId('transport-status')).toContainText('Samples loaded')
    expect(await regions()).toEqual(first)

    const cls = await page.evaluate(() => (window as unknown as { __cls: number | null }).__cls)
    if (browserName === 'chromium') expect(cls).not.toBeNull()
    if (cls !== null) expect(cls).toBeLessThan(0.1)

    await whole(topbar(page), 'top bar')
    await whole(statusbar(page), 'status bar')
    await whole(canvas(page).locator('.cm-panel-head'), 'canvas head')
  })
})
