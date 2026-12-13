import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-248 part B, criterion 4: the studio's shell and shared controls computed-style for computed-style against the
// matching elements in the design system's templates (the installed @coachsteff/designed-by-coachsteff, v2.0.0),
// light and dark at 1800x1040 DPR 2. The templates load from the package as files with no network; they ask Google
// Fonts for Fraunces and Inter, which come from this repo's @fontsource-variable packages instead.
// Exceptions are listed in EXCEPTIONS and in docs/design.md, "The shell takes the package's CSS (B-248)".

const PKG = fileURLToPath(new URL('../../../node_modules/@coachsteff/designed-by-coachsteff/', import.meta.url))
const template = (name: string) => pathToFileURL(join(PKG, 'templates', `${name}.html`)).href

const PROPS = [
  'background-color', 'color', 'font-family', 'font-size', 'font-weight', 'box-shadow',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
] as const
// The colour that shows behind an element: its own background, or the first opaque one above it.
const KEYS = [...PROPS, 'effective-background'] as const

type Pair = { name: string; file: string; template: string; studio: string; open?: 'library' | 'about' }
const PAIRS: Pair[] = [
  { name: 'top bar', file: 'canvas-studio', template: '.topbar', studio: 'header.cm-topbar' },
  { name: 'sidebar', file: 'canvas-studio', template: '.sidebar', studio: '[data-testid="panel-library"]', open: 'library' },
  { name: 'rail', file: 'canvas-studio', template: '.sidebar', studio: '[data-testid="library-rail"]' },
  { name: 'rail button', file: 'canvas-studio', template: '.rail:not([hidden])', studio: '[data-testid="library-rail"] button' },
  { name: 'rail icon', file: 'canvas-studio', template: '.rail:not([hidden]) .i', studio: '[data-testid="library-rail"] button svg' },
  { name: 'active nav item', file: 'canvas-studio', template: '.nav-item[aria-current="page"]', studio: '.cm-tree-item[aria-current="true"]', open: 'library' },
  { name: 'primary button', file: 'workspace', template: '.btn--primary.btn--md', studio: '[data-testid="transport-row"] > button:first-child' },
  { name: 'secondary button', file: 'canvas-studio', template: '.btn--quiet.btn--sm', studio: '.cm-library-head button', open: 'library' },
  { name: 'input', file: 'canvas-studio', template: 'input.input', studio: '[data-testid="tempo"] input' },
  { name: 'select', file: 'canvas-studio', template: 'select.select', studio: 'header select' },
  { name: 'panel', file: 'canvas-studio', template: '.panel:not([hidden])', studio: '[data-testid="panel-code"]' },
  { name: 'panel head', file: 'canvas-studio', template: '.panel:not([hidden]) .panel__head', studio: '[data-testid="panel-code"] > .cm-panel-head' },
  { name: 'panel title', file: 'canvas-studio', template: '.panel:not([hidden]) .panel__head h2', studio: '[data-testid="panel-code"] > .cm-panel-head h2' },
  { name: 'dialog', file: 'library', template: 'dialog.dialog', studio: 'dialog.cm-about', open: 'about' },
  { name: 'dialog heading', file: 'library', template: 'dialog.dialog h2', studio: 'dialog.cm-about h2', open: 'about' },
  { name: 'status bar', file: 'canvas-studio', template: '.statusbar', studio: 'footer.cm-footer' },
  { name: 'signature', file: 'canvas-studio', template: '.statusbar .designed-by', studio: 'footer .cm-signature' },
]

/** Differences the package has no rule for, or that demo safety keeps; each is named in docs/design.md. */
const EXCEPTIONS: Record<string, readonly string[]> = {
  // The package's .panel is a sheet at the window's edge and draws only its inner (left) edge; the studio's panels
  // are cards in the workspace, with the hairline on all four sides and the large radius. Ground and hairline colour
  // are the package's.
  panel: [
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-top-color', 'border-right-color', 'border-bottom-color',
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  ],
  // The template's .rail sets only its top padding; the other three are the browser's own button padding, which
  // Tailwind's reset zeroes in the studio. The package has no rule for them.
  // Ground: the template's rail button stands in the right-hand .rails, on the paper; the studio's stands in the
  // collapsed library column, the package's .sidebar, on the alternate paper ('rail' above matches that ground).
  'rail button': ['padding-right', 'padding-bottom', 'padding-left', 'effective-background'],
  'rail icon': ['effective-background'],
}
/** Light only: .designed-by is --color-ink-faint, 3.2:1 on the status bar's ground, which axe fails for 12 px text,
 *  so light takes the approved soft ink (--color-ink-soft, #524C42, 7.2:1). Dark matches the template (4.9:1). */
const LIGHT_SIGNATURE = 'rgb(82, 76, 66)'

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

const styleOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el, props) => {
    const s = getComputedStyle(el)
    let bg: Element | null = el
    while (bg && /^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(bg).backgroundColor)) bg = bg.parentElement
    return {
      ...Object.fromEntries(props.map((p) => [p, s.getPropertyValue(p)])),
      'effective-background': bg ? getComputedStyle(bg).backgroundColor : 'none',
    } as Record<string, string>
  }, [...PROPS])

/**
 * Border colours count only on a side that has a border. The self-hosted fonts register as "Inter Variable" and
 * "Fraunces Variable" (@fontsource-variable), the names the studio puts in front of the package's stacks; the
 * templates load the same files here under the package's names, so that one leading name is not a difference.
 */
function compare(t: Record<string, string>, s: Record<string, string>) {
  const out: string[] = []
  // The family the template names first must be the self-hosted one in the studio, or it would not load there.
  const first = t['font-family']!.match(/^"?(Inter|Fraunces)"?,/)?.[1]
  const own = first && new RegExp(`^"?${first} Variable"?, `)
  if (own && !own.test(s['font-family']!)) out.push(`font-family: studio does not name "${first} Variable" first: ${s['font-family']}`)
  s = { ...s, 'font-family': own ? s['font-family']!.replace(own, '') : s['font-family']! }
  for (const p of KEYS) {
    const side = p.match(/^border-(top|right|bottom|left)-color$/)?.[1]
    if (side && t[`border-${side}-width`] === '0px' && s[`border-${side}-width`] === '0px') continue
    if (t[p] !== s[p]) out.push(`${p}: template ${t[p]} | studio ${s[p]}`)
  }
  return out
}

test.use({ viewport: { width: 1800, height: 1040 }, deviceScaleFactor: 2 })

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: the shell and shared controls match the templates`, async ({ page, browser }) => {
    test.slow()
    // The templates, one page per file.
    const expected: Record<string, Record<string, string>> = {}
    const ctx = await browser.newContext({ viewport: { width: 1800, height: 1040 }, deviceScaleFactor: 2, colorScheme: theme, reducedMotion: 'reduce' })
    const tpage = await ctx.newPage()
    await tpage.route(/^https?:/, (r) => r.abort())
    for (const file of [...new Set(PAIRS.map((p) => p.file))]) {
      await tpage.goto(template(file))
      await tpage.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
      await tpage.addStyleTag({ content: fontFaces() })
      await tpage.evaluate(() => (document.querySelector('dialog.dialog') as HTMLDialogElement | null)?.showModal())
      for (const pair of PAIRS.filter((p) => p.file === file)) expected[pair.name] = await styleOf(tpage, pair.template)
    }
    await ctx.close()

    // The studio, opened as each pair needs it.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openStudio(page)
    await page.evaluate((t) => {
      localStorage.clear()
      localStorage.setItem('creamymusic.theme.v1', t === 'light' ? 'light' : 'dark')
    }, theme)
    const found: Record<string, string[]> = {}
    for (const open of [undefined, 'library', 'about'] as const) {
      await openStudio(page)
      await expect(page.locator('html')).toHaveClass(`theme-${theme}`)
      if (open === 'library') await page.getByTestId('library-rail').getByRole('button', { name: 'Show library' }).click()
      if (open === 'about') await page.getByRole('contentinfo').getByRole('button', { name: 'About' }).click()
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      for (const pair of PAIRS.filter((p) => p.open === open)) {
        const studio = await styleOf(page, pair.studio)
        let skip = EXCEPTIONS[pair.name] ?? []
        if (pair.name === 'signature' && theme === 'light') {
          expect(studio.color, 'the light signature is the soft ink').toBe(LIGHT_SIGNATURE)
          expect(expected[pair.name]!.color, "the template's light signature is the faint ink").toBe('rgb(138, 131, 120)')
          skip = ['color']
        }
        const diff = compare(expected[pair.name]!, studio).filter((d) => !skip.includes(d.split(':')[0]!))
        if (diff.length) found[pair.name] = diff
      }
      if (open === 'library') await page.getByRole('button', { name: 'Hide library' }).click()
    }
    expect(found).toEqual({})
  })
}
