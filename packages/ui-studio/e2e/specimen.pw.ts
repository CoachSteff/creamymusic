import { readFileSync } from 'node:fs'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// B-015: Astryx controls wear the Creamymusic tokens in light, dark and stage-dark.
// SPECIMEN_SHOTS=1 also writes docs/design/astryx-<theme>.png (Chromium only).

const THEMES = ['light', 'dark', 'stage'] as const
type Theme = (typeof THEMES)[number]

// Expected values are the resolved hexes in docs/design/specimen.html, generated from docs/design/tokens.json and
// checked by scripts/design-check.mjs (src/theme/tokens.css holds var() references since B-240).
const css = readFileSync(new URL('../../../docs/design/specimen.html', import.meta.url), 'utf8')
function token(theme: Theme, name: string): string {
  const block = css.match(new RegExp(`\\.theme-${theme}\\s*\\{([^}]*)\\}`))?.[1] ?? ''
  const hex = block.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6});`))?.[1]
  if (!hex) throw new Error(`${name} missing for ${theme} in docs/design/specimen.html`)
  return hex.toUpperCase()
}
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

// The CS-Workx brand pairs scripts/design-check.mjs lists as "accepted by Steff" (B-067): blue text (--cm-link)
// on --cm-bg, --cm-bg-alt, --cm-surface and --cm-raised, and white (--cm-on-accent) on the blue fill (--cm-accent).
function acceptedPairs(theme: Theme): Set<string> {
  const link = token(theme, '--cm-link')
  const pairs = ['--cm-bg', '--cm-bg-alt', '--cm-surface', '--cm-raised'].map((g) => `${link} on ${token(theme, g)}`)
  pairs.push(`${token(theme, '--cm-on-accent')} on ${token(theme, '--cm-accent')}`)
  return new Set(pairs)
}

async function open(page: Page, theme: Theme, query = '') {
  await page.goto(`/specimen.html?theme=${theme}${query}`)
  await expect(page.getByTestId(`theme-${theme}`)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  // The menu and tooltip fade in; axe and screenshots must see them at full opacity.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  )
  await page.waitForTimeout(250)
}

for (const theme of THEMES) {
  test.describe(`${theme} theme`, () => {
    test('shows every Astryx control with zero console errors', async ({ page }) => {
      const errors: string[] = []
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      page.on('pageerror', (e) => errors.push(e.message))
      await open(page, theme)
      const col = page.getByTestId(`theme-${theme}`)
      await expect(col.getByRole('slider', { name: 'Volume' })).toHaveAttribute('aria-orientation', 'horizontal')
      await expect(col.getByRole('slider', { name: 'Send A' })).toHaveAttribute('aria-orientation', 'vertical')
      await expect(col.getByRole('tablist', { name: 'Panels' })).toBeVisible()
      await expect(col.getByRole('tab')).toHaveCount(3)
      await expect(col.getByRole('menu')).toBeVisible()
      await expect(col.getByRole('menuitem', { name: 'Delete track' })).toBeVisible()
      await expect(col.getByRole('heading', { name: 'Export pattern' })).toBeVisible()
      await expect(col.getByRole('tooltip')).toHaveText('Start playback (Space)')
      await expect(col.locator('.astryx-command-palette-list')).toContainText('Export to WAV')
      await expect(col.getByRole('separator', { name: 'Resize the browser panel' })).toBeVisible()
      expect(errors).toEqual([])
    })

    test('reads the accent at #00BFFF and the surface at --cm-surface', async ({ page }) => {
      await open(page, theme)
      const accent = token(theme, '--cm-accent')
      expect(accent).toBe('#00BFFF')
      const bg = (selector: string) =>
        page.getByTestId(`theme-${theme}`).locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(await bg('.astryx-slider-thumb')).toBe(rgb(accent))
      expect(await bg('.astryx-tab-indicator')).toBe(rgb(accent))
      expect(await bg('.astryx-dialog')).toBe(rgb(token(theme, '--cm-surface')))
      expect(await bg('.astryx-popover')).toBe(rgb(token(theme, '--cm-raised')))
      const fonts = await page.evaluate(() => ({
        heading: getComputedStyle(document.querySelector('.astryx-heading')!).fontFamily,
        body: getComputedStyle(document.querySelector('.astryx-button')!).fontFamily,
      }))
      expect(fonts.heading).toMatch(/^"?Fraunces Variable/)
      expect(fonts.body).toMatch(/^"?Inter Variable/)
    })

    test('axe finds no violations apart from the accepted brand pairs', async ({ page }) => {
      await open(page, theme)
      const results = await new AxeBuilder({ page }).analyze()
      const accepted = acceptedPairs(theme)
      let excluded = 0
      const violations = results.violations
        .map((v) => {
          if (v.id !== 'color-contrast') return v
          const nodes = v.nodes.filter((n) => {
            const d = n.any[0]?.data as { fgColor?: string; bgColor?: string } | undefined
            const ok = !!d?.fgColor && accepted.has(`${d.fgColor.toUpperCase()} on ${d.bgColor?.toUpperCase()}`)
            if (ok) excluded++
            return !ok
          })
          return { ...v, nodes }
        })
        .filter((v) => v.nodes.length > 0)
      const report = violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target} ${n.failureSummary ?? ''}`).join(' | ')}`)
      test.info().annotations.push({ type: 'accepted brand pairs', description: `${excluded} node(s)` })
      expect(report).toEqual([])
    })

    test('screenshot for docs/design', async ({ page, browserName }) => {
      test.skip(!process.env.SPECIMEN_SHOTS || browserName !== 'chromium', 'set SPECIMEN_SHOTS=1 to refresh')
      // Tall enough for the whole page, so the open menu is not flipped above its trigger.
      await page.setViewportSize({ width: 720, height: 2400 })
      await open(page, theme, '&still')
      await page.getByTestId(`theme-${theme}`).screenshot({ path: `../../docs/design/astryx-${theme}.png` })
    })
  })
}
