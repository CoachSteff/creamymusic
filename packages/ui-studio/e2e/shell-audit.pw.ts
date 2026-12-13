import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-249, criterion 3: the design system's own shell audit (components/html/shell-audit.js of the pinned
// @coachsteff/designed-by-coachsteff) runs in the studio, light and dark, at 1440x900, the size its command-line
// runner uses, and at the demo screen's 1800x1040. It checks structure: the regions, the sidebar in its order, the
// top bar, panels with rails, the Assistant, the signature, one frame per region. The one option is
// `account: false`: the studio has no sign-in (docs/design.md, "The shell map (B-249)").

const AUDIT = fileURLToPath(new URL('../../../node_modules/@coachsteff/designed-by-coachsteff/components/html/shell-audit.js', import.meta.url))

for (const size of [{ width: 1440, height: 900 }, { width: 1800, height: 1040 }])
  for (const theme of ['light', 'dark'] as const)
    test(`${theme} ${size.width}x${size.height}: the shell audit passes`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      await openStudio(page)
      await page.evaluate((t) => localStorage.setItem('creamymusic.theme.v1', t), theme)
      await openStudio(page)
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await page.addScriptTag({ path: AUDIT })
      const result = await page.evaluate(() => (window as unknown as { CoachSteffShellAudit: (o: object) => { failures: unknown[] } }).CoachSteffShellAudit({ account: false }))
      expect(result.failures).toEqual([])
    })
