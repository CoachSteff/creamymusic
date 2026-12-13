import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-220, B-079: the studio screens docs/design.md shows, each opened from a cold load of the starter song, so they
// are what the audience sees. e2e/screenshots.pw.ts photographs them; e2e/design-screens.pw.ts checks them.

export const THEMES = ['light', 'dark', 'stage'] as const
export type Theme = (typeof THEMES)[number]
export const SIZES = [
  { width: 1800, height: 1169 },
  { width: 1800, height: 1040 },
  { width: 1440, height: 900 },
] as const
export type Size = (typeof SIZES)[number]

export type Screen = { id: string; title: string; tab: string; view: string; library?: boolean; mixer?: boolean }
export const SCREENS: readonly Screen[] = [
  { id: 'code', title: 'Code', tab: 'Beat', view: 'Code' },
  { id: 'arrange', title: 'Arrange', tab: 'Arrangement', view: 'Arrange' },
  { id: 'step-grid', title: 'Step grid', tab: 'Beat', view: 'Step grid' },
  { id: 'piano-roll', title: 'Piano roll', tab: 'Melody', view: 'Piano roll' },
  { id: 'arpeggiator', title: 'Arpeggiator', tab: 'Chords', view: 'Arpeggiator' },
  { id: 'keyboard', title: 'Keyboard', tab: 'Bass', view: 'Keyboard' },
  { id: 'library-mixer', title: 'Library and mixer open', tab: 'Beat', view: 'Code', library: true, mixer: true },
]

/** The cold load: no plain-start cookie and nothing stored but the theme, so the starter song opens. */
export const COLD = { storageState: { cookies: [], origins: [] } }

export async function openScreen(page: Page, screen: Screen, theme: Theme) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((t) => {
    if (!localStorage.getItem('creamymusic.theme.v1')) localStorage.setItem('creamymusic.theme.v1', t)
  }, theme)
  await openStudio(page)
  await expect(page.locator('html')).toHaveClass(`theme-${theme}`)
  await expect(page.getByTestId('transport-status')).toContainText('Samples loaded')
  const tab = page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab', { name: screen.tab, exact: true })
  await tab.click()
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  const radio = page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: screen.view, exact: true })
  await radio.click()
  await expect(radio).toHaveAttribute('aria-checked', 'true')
  if (screen.library) await page.getByTestId('library-rail').getByRole('button', { name: 'Show library' }).click()
  if (screen.mixer) await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Mixer' }).click()
  // Nothing focused, so no focus ring is photographed or measured.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
}

/**
 * Text that does not fit its box: an element holding text whose content is wider or taller than it, unless it is
 * meant to truncate (text-overflow: ellipsis) or meant to scroll (overflow auto or scroll), or is code in the editor.
 */
export function clippedText(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    for (const el of document.body.querySelectorAll<HTMLElement>('*')) {
      const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== '')
      if (!own || el.closest('.cm-editor, [hidden], dialog:not([open]), svg')) continue
      const s = getComputedStyle(el)
      if (s.display === 'none' || s.display === 'inline' || s.visibility === 'hidden' || el.getClientRects().length === 0) continue
      if (s.textOverflow === 'ellipsis' || /auto|scroll/.test(s.overflowX + s.overflowY)) continue
      if (el.tagName === 'SELECT' || el.tagName === 'OPTION' || el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') continue
      const wide = el.scrollWidth > el.clientWidth + 1
      const tall = el.scrollHeight > el.clientHeight + 1
      if (wide || tall)
        out.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} "${el.textContent!.trim().slice(0, 40)}" ${el.scrollWidth}x${el.scrollHeight} in ${el.clientWidth}x${el.clientHeight}`)
    }
    return out
  })
}

// The CS-Workx brand pairs scripts/design-check.mjs lists as accepted by Steff, read from the script (as axe.pw.ts).
const script = fileURLToPath(new URL('../../../scripts/design-check.mjs', import.meta.url))
let accepted: Set<string> | undefined
function acceptedPairs() {
  accepted ??= new Set(
    [...execFileSync('node', [script], { encoding: 'utf8' }).matchAll(/accepted by Steff[^\n]*?(#[0-9A-Fa-f]{6}) on (#[0-9A-Fa-f]{6})/g)].map(
      ([, fg, bg]) => `${fg!.toLowerCase()} on ${bg!.toLowerCase()}`,
    ),
  )
  return accepted
}

/** axe's violations, without the brand pairs design-check accepts. */
export async function axeViolations(page: Page) {
  const pairs = acceptedPairs()
  const { violations } = await new AxeBuilder({ page }).analyze()
  return violations
    .map((v) => {
      if (v.id !== 'color-contrast') return v
      const nodes = v.nodes.filter((n) => {
        const d = n.any.find((c) => c.id === 'color-contrast')?.data as { fgColor?: string; bgColor?: string } | undefined
        return !(d?.fgColor && d.bgColor && pairs.has(`${d.fgColor.toLowerCase()} on ${d.bgColor.toLowerCase()}`))
      })
      return { ...v, nodes }
    })
    .filter((v) => v.nodes.length > 0)
    .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))
}
