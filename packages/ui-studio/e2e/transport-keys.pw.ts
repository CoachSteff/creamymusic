import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-212: Play shows that it plays; Cmd/Ctrl+Enter plays and Cmd/Ctrl+. stops from every view, with the focus
// anywhere but a text field; the hints name Cmd on macOS; a note says when the code on screen is not what plays.

// The browsers run on this machine, so its platform says which modifier the studio must name.
const MOD = process.platform === 'darwin' ? 'Cmd' : 'Ctrl'

const play = (page: Page) => page.getByRole('button', { name: 'Play', exact: true })
const status = (page: Page) => page.getByTestId('transport-status')
const note = (page: Page) => page.getByTestId('transport-edited')
const canvas = (page: Page) => page.getByTestId('canvas-view')
const playing = (page: Page) => page.evaluate(() => window.__creamDebug!.playing)
const view = (page: Page, name: string) =>
  page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true }).click()

async function fresh(page: Page, code: string, theme?: string) {
  await openStudio(page)
  await page.evaluate(([c, t]) => {
    localStorage.clear()
    if (t) localStorage.setItem('creamymusic.theme.v1', t)
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
  }, [code, theme] as const)
  await reloadStudio(page)
}

async function playsAndStops(page: Page) {
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(play(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(status(page)).toContainText('Playing')
  await expect.poll(() => playing(page)).toBe(true)
  await page.keyboard.press('ControlOrMeta+.')
  await expect(play(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(status(page)).toContainText('Stopped')
  await expect.poll(() => playing(page)).toBe(false)
}

for (const theme of ['light', 'dark', 'stage'] as const) {
  test(`${theme}: Play looks pressed and says so while playing, and not when stopped`, async ({ page }) => {
    // No colour transition, so the colours read are the settled ones.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await fresh(page, '"bd hh sd hh"', theme)
    const look = () => play(page).evaluate((el) => {
      const s = getComputedStyle(el)
      return { background: s.backgroundColor, color: s.color }
    })
    await expect(play(page)).toHaveAttribute('aria-pressed', 'false')
    const stopped = await look()
    await play(page).click()
    await expect(play(page)).toHaveAttribute('aria-pressed', 'true')
    const pressed = await look()
    expect(pressed.background, 'the fill changes').not.toBe(stopped.background)
    expect(pressed.color, 'the label colour changes').not.toBe(stopped.color)
    await page.getByRole('button', { name: 'Stop', exact: true }).click()
    await expect(play(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await look()).toEqual(stopped)
  })
}

test(`the status hint names ${MOD} for both shortcuts`, async ({ page }) => {
  await fresh(page, '"bd hh sd hh"')
  await expect(status(page)).toContainText(`${MOD}+Enter to play, ${MOD}+. to stop`)
})

test('with a grid cell focused, Cmd/Ctrl+Enter plays and Cmd/Ctrl+. stops, and the cell is not toggled', async ({ page }) => {
  await fresh(page, '"bd hh sd hh"')
  await view(page, 'Step grid')
  const cell = canvas(page).getByRole('button', { name: 'bd, step 2', exact: true })
  await cell.focus()
  await expect(cell).toHaveAttribute('aria-pressed', 'false')
  await playsAndStops(page)
  await expect(cell).toBeFocused()
  await expect(cell).toHaveAttribute('aria-pressed', 'false')
  expect(await page.evaluate(() => window.__creamDebug!.gridOps!().length)).toBe(0)
})

test('with a piano roll note focused, Cmd/Ctrl+Enter plays and Cmd/Ctrl+. stops', async ({ page }) => {
  await fresh(page, '"c3 e3 g3 ~"')
  await view(page, 'Piano roll')
  const notes = page.getByTestId('piano-roll').getByRole('button')
  await expect(notes).toHaveCount(3)
  const before = await notes.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))
  await notes.first().focus()
  await playsAndStops(page)
  await expect(notes.first()).toBeFocused()
  expect(await notes.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))).toEqual(before)
})

test('with a keyboard key focused, Cmd/Ctrl+Enter plays and Cmd/Ctrl+. stops, and the key does not sound', async ({ page }) => {
  await fresh(page, '"c3 e3 g3 ~"')
  await view(page, 'Keyboard')
  const key = canvas(page).locator('[data-note]').first()
  await key.focus()
  await playsAndStops(page)
  await expect(key).toBeFocused()
  await expect(key).toHaveAttribute('aria-pressed', 'false')
})

test('in the Arrange and Arpeggiator views, Cmd/Ctrl+Enter plays and Cmd/Ctrl+. stops', async ({ page }) => {
  await fresh(page, '"c3 e3 g3 ~"')
  for (const name of ['Arrange', 'Arpeggiator']) {
    await view(page, name)
    await page.getByRole('radio', { name, exact: true }).focus()
    await playsAndStops(page)
  }
})

test('a text field keeps its own Cmd/Ctrl+Enter', async ({ page }) => {
  await fresh(page, '"bd hh sd hh"')
  await view(page, 'Step grid')
  const field = canvas(page).getByRole('textbox').first()
  await field.focus()
  await page.keyboard.press('ControlOrMeta+Enter')
  await page.waitForTimeout(300)
  expect(await playing(page)).toBe(false)
  await expect(play(page)).toHaveAttribute('aria-pressed', 'false')
})

// B-224: a modal leaves the page behind it inert, so the shortcuts do nothing to the transport while it is open,
// and work again once it closes.
test('with the About dialog open, Cmd/Ctrl+Enter and Cmd/Ctrl+. leave the transport alone; closed, they work', async ({ page }) => {
  await fresh(page, '"bd hh sd hh"')
  const about = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' })
  const dialog = page.getByRole('dialog', { name: 'Settings' })

  await about.click()
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
  await page.keyboard.press('ControlOrMeta+Enter')
  await page.waitForTimeout(300)
  expect(await playing(page)).toBe(false)
  await expect(play(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(play(page)).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => playing(page)).toBe(true)
  await about.click()
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
  await page.keyboard.press('ControlOrMeta+.')
  await page.waitForTimeout(300)
  expect(await playing(page)).toBe(true)
  await expect(play(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toHaveCount(0)

  await page.keyboard.press('ControlOrMeta+.')
  await expect(play(page)).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => playing(page)).toBe(false)
  await playsAndStops(page)
})

test('while the code differs from what plays, a note says so; Cmd/Ctrl+Enter sends it and the note goes', async ({ page }) => {
  await fresh(page, '"bd hh sd hh"')
  await expect(note(page)).toHaveCount(0)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(play(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(note(page)).toHaveCount(0)

  // Inside the closing quote, as the demo does (docs/demo.md, step 3).
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type(', ~ cp ~ cp')
  await expect(note(page)).toHaveText(`Edited: ${MOD}+Enter to hear it`)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(note(page)).toHaveCount(0)
  await expect(page.getByTestId('editor-error')).toHaveCount(0)

  // Typed back to what plays, the note goes too.
  await page.keyboard.type(' ')
  await expect(note(page)).toBeVisible()
  await page.keyboard.press('Backspace')
  await expect(note(page)).toHaveCount(0)

  // A grid edit is heard at once, so it leaves no note.
  await view(page, 'Step grid')
  await canvas(page).getByRole('button', { name: 'bd, step 2', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.gridOps!().length)).toBe(1)
  await expect(note(page)).toHaveCount(0)

  // Stopped, nothing plays, so there is nothing to differ from.
  await view(page, 'Code')
  await page.locator('.cm-content').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' ')
  await expect(note(page)).toBeVisible()
  await page.keyboard.press('ControlOrMeta+.')
  await expect(note(page)).toHaveCount(0)
})

// axe, playing with the note shown, in every theme. The CS-Workx brand pairs design-check lists as accepted by
// Steff are excused, as in axe.pw.ts.
const script = fileURLToPath(new URL('../../../scripts/design-check.mjs', import.meta.url))
const accepted = new Set(
  [...execFileSync('node', [script], { encoding: 'utf8' }).matchAll(/accepted by Steff[^\n]*?(#[0-9A-Fa-f]{6}) on (#[0-9A-Fa-f]{6})/g)].map(
    ([, fg, bg]) => `${fg.toLowerCase()} on ${bg.toLowerCase()}`,
  ),
)

for (const theme of ['light', 'dark', 'stage'] as const) {
  test(`axe: ${theme}, playing with the edited note`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await fresh(page, '"bd hh sd hh"', theme)
    await play(page).click()
    await page.locator('.cm-content').click()
    await page.keyboard.press('End')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.type(' cp')
    await expect(note(page)).toBeVisible()
    await play(page).focus()
    const { violations } = await new AxeBuilder({ page }).analyze()
    const remaining = violations
      .map((v) => {
        if (v.id !== 'color-contrast') return v
        const nodes = v.nodes.filter((n) => {
          const d = n.any.find((c) => c.id === 'color-contrast')?.data as { fgColor?: string; bgColor?: string } | undefined
          return !(d?.fgColor && d.bgColor && accepted.has(`${d.fgColor.toLowerCase()} on ${d.bgColor.toLowerCase()}`))
        })
        return { ...v, nodes }
      })
      .filter((v) => v.nodes.length > 0)
    expect(remaining.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([])
  })
}
