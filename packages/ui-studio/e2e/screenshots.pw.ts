import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test } from '@playwright/test'
import { COLD, openScreen, SCREENS, SIZES, THEMES } from './design-screens.ts'

// B-220: regenerates docs/design/studio/<screen>-<theme>-<width>x<height>.png, every screen docs/design.md shows
// (e2e/design-screens.ts) in each theme at the demo screen's sizes, devicePixelRatio 2. B-079: and
// docs/design/templates/<template>-<theme>.png, the design system's matching templates at 1800x1040, beside them.
// `npm run screenshots -w @creamymusic/ui-studio`. Skipped in the normal e2e run so tests never rewrite committed files.

test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to regenerate')

const docs = (path: string) => fileURLToPath(new URL(`../../../docs/design/${path}`, import.meta.url))

test.describe('studio', () => {
  test.use({ ...COLD, deviceScaleFactor: 2 })
  for (const theme of THEMES)
    for (const size of SIZES)
      for (const screen of SCREENS)
        test(`${screen.id} ${theme} ${size.width}x${size.height}`, async ({ page }) => {
          await page.setViewportSize(size)
          await openScreen(page, screen, theme)
          await page.screenshot({ path: docs(`studio/${screen.id}-${theme}-${size.width}x${size.height}.png`), animations: 'disabled' })
        })
})

// The templates of CoachSteff/designed-by-coachsteff v2.0.0 (0ae066a), read from a local checkout (CSWORKX_DS, as
// scripts/design-check.mjs). They ask Google Fonts for Fraunces and Inter; the page gets no network, and the same
// fonts come from this repo's @fontsource-variable packages instead. The CoachSteff mark beside the signature and the
// logo images are hidden: no CoachSteff logo enters this repository (the design system's TRADEMARKS.md).
const DS = process.env.CSWORKX_DS ?? join(homedir(), 'Developer/designed-by-coachsteff')
const TEMPLATES = ['canvas-studio', 'library', 'settings'] as const

function fontFaces() {
  return ['fraunces', 'inter']
    .map((f) => {
      const dir = fileURLToPath(new URL(`../../../node_modules/@fontsource-variable/${f}/`, import.meta.url))
      return readFileSync(join(dir, 'index.css'), 'utf8')
        .replace(/'(Fraunces|Inter) Variable'/g, "'$1'")
        .replace(/url\(\.\/files\//g, `url(${pathToFileURL(join(dir, 'files'))}/`)
    })
    .join('\n')
}

test.describe('templates', () => {
  test.skip(!existsSync(join(DS, 'templates')), `no design system checkout at ${DS}`)
  test.use({ viewport: { width: 1800, height: 1040 }, deviceScaleFactor: 2 })
  for (const theme of ['light', 'dark'] as const)
    for (const name of TEMPLATES)
      test(`template ${name} ${theme}`, async ({ page }) => {
        await page.route(/^https?:/, (route) => route.abort())
        await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
        await page.goto(pathToFileURL(join(DS, 'templates', `${name}.html`)).href)
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
        await page.addStyleTag({ content: `${fontFaces()}\n.designed-by svg, .signed img, img[src*="assets/brand"] { display: none !important; }` })
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({ path: docs(`templates/${name}-${theme}.png`), animations: 'disabled' })
      })
})
