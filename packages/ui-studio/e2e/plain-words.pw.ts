import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-218: the empty states lead with a button in plain words (Add an arpeggiator, Try a melody), the code only as a
// second way in; a new tab's editor takes the focus and shows an example pattern as a placeholder, never saved.

const MELODY = 'c4 e4 g4 e4 a4 g4 e4 d4'
// Playwright's device presets fake the user agent, but navigator.platform stays the real OS (B-212).
const MOD = process.platform === 'darwin' ? 'Cmd' : 'Ctrl'

async function open(page: Page, code: string, layout: object) {
  await openStudio(page)
  await page.evaluate(
    ([c, l]) => {
      localStorage.clear()
      localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
      localStorage.setItem('creamymusic.layout.v1', JSON.stringify(l))
    },
    [code, layout] as const,
  )
  await reloadStudio(page)
}

const tablist = (page: Page) => page.getByRole('tablist', { name: 'Code tabs' })
const tab = (page: Page, name: string) => tablist(page).getByRole('tab', { name, exact: true })
/** The editor's document: its lines, without the placeholder (which is not part of the code). */
const doc = (page: Page) =>
  page.locator('.cm-content').evaluate((el) =>
    [...el.querySelectorAll('.cm-line')].map((l) => [...l.childNodes].filter((n) => !(n as Element).classList?.contains('cm-placeholder')).map((n) => n.textContent).join('')).join('\n'),
  )
/** The open song's tabs as the library stores them. */
type Stored = { active: string; projects: { songs: { id: string; tabs: { tabs: { name: string; code: string }[] } }[] }[] }
const storedTabs = (page: Page) =>
  page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem('creamymusic.library.v1') ?? 'null') as Stored | null
    return lib?.projects.flatMap((p) => p.songs).find((s) => s.id === lib.active)?.tabs
  })

test('1. the arpeggiator\'s empty state leads with Add an arpeggiator; the code is a second, smaller way in', async ({ page }) => {
  await open(page, '"c3 e3 g3"', { open: { arp: true }, sizes: { arp: 280 } })
  const empty = page.getByTestId('panel-arp').getByTestId('arp-empty')
  const button = empty.getByRole('button', { name: 'Add an arpeggiator' })
  await expect(button).toBeVisible()
  // The button comes first, and says in words what it does.
  expect(await empty.evaluate((el) => el.firstElementChild?.textContent)).toBe('Add an arpeggiator')
  await expect(button).toHaveAccessibleDescription(/plays the notes of a chord one after another/)
  await expect(empty.locator('p').last()).toHaveText('Or write one in the code, such as [c,e,g]^arp(up,2,8,1/2).')
  await expect(empty).not.toContainText('Write one, as in')

  await button.click()
  await expect.poll(() => doc(page)).toBe('"[c3 e3 g3]^arp(up,1,8,1/2)"')
  await expect(page.getByTestId('arp-panel')).toBeVisible()
})

test('1. a tab of sounds leads the piano roll with Try a melody, which opens a new tab with a tune and leaves what plays', async ({ page }) => {
  await open(page, '"bd hh sd hh"', { open: { pianoRoll: true }, sizes: { pianoRoll: 420 } })
  const panel = page.getByTestId('panel-piano-roll')
  const empty = panel.getByTestId('roll-empty')
  const button = empty.getByRole('button', { name: 'Try a melody' })
  await expect(button).toBeVisible()
  expect(await empty.evaluate((el) => el.firstElementChild?.textContent)).toBe('Try a melody')
  await expect(button).toHaveAccessibleDescription(/no notes for the piano roll to show.*opens a new tab/)
  await expect(empty.locator('p').last()).toHaveText('Or write notes in the code, such as c3 e3 g3 c4.')
  await expect(panel).not.toContainText('is not a note')

  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.playing)).toBe(true)
  await button.click()

  await expect(tab(page, 'Melody 1')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => doc(page)).toBe(MELODY)
  await expect(page.getByTestId('tabs-notice')).toHaveText('Opened Melody 1, a short melody. Press Play to hear it.')
  await expect(panel.locator('.cm-note')).toHaveCount(8)
  await expect(panel.getByRole('button', { name: 'c4, step 1', exact: true })).toBeFocused()
  // Opening the tab did not change what plays (B-204): the drums go on until Play.
  expect(await page.evaluate(() => window.__creamDebug!.playing)).toBe(true)
  await expect(page.getByTestId('transport-edited')).toBeVisible()
  // The first tab is as it was; the new one is stored with the tune.
  await expect.poll(async () => (await storedTabs(page))?.tabs.map((t) => [t.name, t.code])).toEqual([
    ['Tab 1', '"bd hh sd hh"'],
    ['Melody 1', MELODY],
  ])
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})

test('1. in an empty tab Try a melody writes the tune into that tab, and in the canvas the roll shows it at once', async ({ page }) => {
  await open(page, '', {})
  await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Piano roll' }).click()
  const canvas = page.getByTestId('panel-code')
  const button = canvas.getByRole('button', { name: 'Try a melody' })
  await expect(button).toHaveAccessibleDescription(/This tab is empty\. Try a melody writes a short tune into it/)
  await button.click()
  await expect(canvas.locator('.cm-note')).toHaveCount(8)
  await expect(canvas.getByRole('button', { name: 'c4, step 1', exact: true })).toBeFocused()
  await expect(canvas.getByTestId('piano-roll').locator('xpath=..').locator('xpath=..').getByRole('status')).toHaveText('Added a short melody. Press Play to hear it.')
  await expect.poll(async () => (await storedTabs(page))?.tabs.map((t) => [t.name, t.code])).toEqual([['Tab 1', MELODY]])
  // One undo takes the tune back out.
  await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Code' }).click()
  await page.locator('.cm-content').focus()
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => doc(page)).toBe('')
})

test('1. code of rests keeps the roll\'s cells to click, with Try a melody first', async ({ page }) => {
  await open(page, '"~ ~ ~ ~"', { open: { pianoRoll: true }, sizes: { pianoRoll: 420 } })
  const panel = page.getByTestId('panel-piano-roll')
  await expect(panel.getByTestId('piano-roll')).toBeVisible()
  const empty = panel.getByTestId('roll-empty')
  expect(await empty.evaluate((el) => el.firstElementChild?.textContent)).toBe('Try a melody')
  await expect(empty.getByRole('button', { name: 'Try a melody' })).toHaveAccessibleDescription('No notes yet. Click a cell to add one, or try a melody in a new tab.')
  await expect(panel).not.toContainText('Write notes such as')
})

test('3. a new tab\'s editor has the focus and shows an example pattern as a placeholder that is not saved as code', async ({ page }) => {
  await open(page, '"bd sd"', {})
  await page.getByRole('button', { name: 'New tab' }).click()
  await expect(tab(page, 'Tab 2')).toHaveAttribute('aria-selected', 'true')
  const content = page.locator('.cm-content')
  await expect(content).toBeFocused()
  const hint = `Type a pattern, such as "bd hh sd hh", then press ${MOD}+Enter to play`
  await expect(content.locator('.cm-placeholder')).toHaveText(hint)
  await expect(content).toHaveAttribute('aria-placeholder', hint)
  expect(await doc(page)).toBe('')
  // Nothing of it is code: the tab is stored empty, and stays empty after a reload.
  await expect.poll(async () => (await storedTabs(page))?.tabs.map((t) => t.code)).toEqual(['"bd sd"', ''])
  await reloadStudio(page)
  await expect(tab(page, 'Tab 2')).toHaveAttribute('aria-selected', 'true')
  expect(await doc(page)).toBe('')
  await expect(page.locator('.cm-placeholder')).toBeVisible()
  // Typing takes the placeholder's place.
  await page.getByRole('button', { name: 'New tab' }).click()
  await expect(content).toBeFocused()
  await page.keyboard.type('"hh*4"')
  await expect.poll(() => doc(page)).toBe('"hh*4"')
  await expect(page.locator('.cm-placeholder')).toHaveCount(0)
  await expect.poll(async () => (await storedTabs(page))?.tabs.map((t) => t.code)).toEqual(['"bd sd"', '', '"hh*4"'])
})
