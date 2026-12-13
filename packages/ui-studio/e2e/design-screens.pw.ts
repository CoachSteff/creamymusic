import { expect, test, type Page } from '@playwright/test'
import { axeViolations, clippedText, COLD, openScreen, SCREENS, SIZES, THEMES } from './design-screens.ts'
import { openStudio } from './studio-page.ts'

// B-220 criterion 2, B-079 criterion 3: the screens docs/design.md shows (e2e/design-screens.ts) show their text
// whole at the demo screen's sizes, pass axe in every theme, and hold still from a cold load to Play.

test.use(COLD)

for (const theme of THEMES) {
  for (const size of SIZES) {
    test.describe(`${theme}, ${size.width}x${size.height}`, () => {
      test.use({ viewport: size, deviceScaleFactor: 2 })
      for (const screen of SCREENS) {
        test(`${screen.title}: no clipped text${size.height === 1040 ? ', axe 0' : ''}`, async ({ page }) => {
          await openScreen(page, screen, theme)
          expect(await clippedText(page)).toEqual([])
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true)
          // axe reads the same elements at every size, so it runs once per screen and theme, at the windowed demo size.
          if (size.height === 1040) expect(await axeViolations(page)).toEqual([])
        })
      }
    })
  }
}

const shell = (page: Page) =>
  Promise.all(
    // B-249: the template's regions: top bar, status bar, sidebar, rails and the view.
    [page.getByRole('banner'), page.getByRole('contentinfo'), page.getByRole('navigation', { name: 'Main' }), page.locator('.rails'), page.locator('main.shell__view')].map((l) =>
      l.evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect),
    ),
  )

// From a cold load to Play: CLS below 0.1 where the browser reports layout shifts (Chromium); in every browser the
// shell regions keep their boxes from mount until the song plays.
for (const theme of THEMES) {
  for (const size of SIZES) {
    test(`${theme}, ${size.width}x${size.height}: cold load to Play, CLS < 0.1 and the shell holds still`, async ({ page, browserName }) => {
      await page.setViewportSize(size)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((t) => {
        if (!localStorage.getItem('creamymusic.theme.v1')) localStorage.setItem('creamymusic.theme.v1', t)
        const w = window as unknown as { __cls: number | null }
        w.__cls = null
        if (!PerformanceObserver.supportedEntryTypes?.includes('layout-shift')) return
        w.__cls = 0
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) w.__cls! += e.value
        }).observe({ type: 'layout-shift', buffered: true })
      }, theme)
      await openStudio(page)
      const first = await shell(page)
      await expect(page.getByTestId('transport-status')).toContainText('Samples loaded')
      await page.getByTestId('panel-code').getByRole('button', { name: 'Play', exact: true }).click()
      await expect(page.getByTestId('panel-code').getByRole('button', { name: 'Play', exact: true })).toHaveAttribute('aria-pressed', 'true')
      await page.waitForFunction(() => window.__creamDebug!.audioReady && window.__creamDebug!.eventTimes.length > 0)
      expect(await shell(page)).toEqual(first)
      const cls = await page.evaluate(() => (window as unknown as { __cls: number | null }).__cls)
      if (browserName === 'chromium') expect(cls).not.toBeNull()
      if (cls !== null) expect(cls).toBeLessThan(0.1)
      expect(await clippedText(page)).toEqual([])
    })
  }
}
