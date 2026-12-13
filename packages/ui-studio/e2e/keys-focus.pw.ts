import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-123: the 25 piano keys are one Tab stop with a roving tabindex (WAI-ARIA APG). Tab lands on the last focused
// key, or middle C; the arrows move by a semitone, Home and End go to the ends; Space or Enter plays the focused
// key while held. MIDI is a fake MIDIAccess so the Connect button, its own Tab stop, exists in every browser.

async function open(page: Page) {
  await page.addInitScript(() => {
    const input = Object.assign(new EventTarget(), { id: 'fake-1', name: 'Fake keys', manufacturer: 'Test', type: 'input' })
    const access = Object.assign(new EventTarget(), { inputs: new Map([['fake-1', input]]), outputs: new Map(), sysexEnabled: false })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', { configurable: true, value: async () => access })
  })
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: '"c3"' }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { keys: true }, sizes: { keys: 280 } }))
  })
  await reloadStudio(page)
  await expect(page.getByTestId('panel-keys')).toBeVisible()
  await expect(panel(page).getByRole('button', { name: 'Connect MIDI input' })).toBeVisible()
}

const panel = (page: Page) => page.getByTestId('panel-keys')
const key = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true })
const notes = (page: Page) => page.evaluate(() => window.__creamDebug!.liveNotes().map((n) => `${n.type} ${n.note} ${n.source}`))
/** The aria-label of the focused element, or its tag when it has none. */
const focused = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim() ?? '')
const inKeys = (page: Page) => page.evaluate(() => !!document.activeElement?.closest('.cm-keys-bed'))

test('the keys are one Tab stop between the MIDI button and what follows, entered at middle C', async ({ page }) => {
  await open(page)
  await panel(page).getByRole('button', { name: 'Octave down' }).focus()
  await page.keyboard.press('Tab')
  await expect(panel(page).getByRole('button', { name: 'Octave up' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(panel(page).getByRole('button', { name: 'Connect MIDI input' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(key(page, 'C4')).toBeFocused()
  await page.keyboard.press('Tab')
  expect(await inKeys(page)).toBe(false)
  await page.keyboard.press('Shift+Tab')
  await expect(key(page, 'C4')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(panel(page).getByRole('button', { name: 'Connect MIDI input' })).toBeFocused()
})

test('arrows move by a semitone, Home and End go to the ends, and Tab returns to the last focused key', async ({ page }) => {
  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).focus()
  await page.keyboard.press('Tab')
  await expect(key(page, 'C4')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(key(page, 'C#4')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(key(page, 'D4')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(key(page, 'B3')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(key(page, 'C3')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(key(page, 'C3')).toBeFocused()
  await page.keyboard.press('End')
  await expect(key(page, 'C5')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(key(page, 'C5')).toBeFocused()

  // Exactly one key is in the Tab order, and it is the one last focused.
  const tabIndexes = await panel(page).locator('.cm-key').evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label'), e.getAttribute('tabindex')]))
  expect(tabIndexes.filter(([, t]) => t === '0')).toEqual([['C5', '0']])
  expect(tabIndexes.filter(([, t]) => t === '-1')).toHaveLength(24)

  await page.keyboard.press('Tab')
  expect(await inKeys(page)).toBe(false)
  await page.keyboard.press('Shift+Tab')
  await expect(key(page, 'C5')).toBeFocused()
  // Moving the keys never sounded a note.
  expect(await notes(page)).toEqual([])
})

test('Space and Enter play the focused key while held', async ({ page }) => {
  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('ArrowRight')
  await expect(key(page, 'C#4')).toBeFocused()
  await page.keyboard.down(' ')
  await expect(key(page, 'C#4')).toHaveAttribute('aria-pressed', 'true')
  expect(await notes(page)).toEqual(['on 61 key'])
  await page.keyboard.up(' ')
  await expect(key(page, 'C#4')).toHaveAttribute('aria-pressed', 'false')
  expect(await notes(page)).toEqual(['on 61 key', 'off 61 key'])

  await page.keyboard.press('End')
  await page.keyboard.down('Enter')
  await expect(key(page, 'C5')).toHaveAttribute('aria-pressed', 'true')
  // Key repeat does not retrigger.
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(key(page, 'C5')).toHaveAttribute('aria-pressed', 'false')
  expect(await notes(page)).toEqual(['on 61 key', 'off 61 key', 'on 72 key', 'off 72 key'])
  // Focus stays on the key.
  expect(await focused(page)).toBe('C5')
})

test('the focused key keeps the focus across an octave shift, and the A row plays from it', async ({ page }) => {
  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('x')
  await expect(page.getByTestId('keys-range')).toHaveText('C4 to C6')
  // The roving key keeps its place, now C5.
  await expect(key(page, 'C5')).toBeFocused()
  await page.keyboard.press('a')
  expect(await notes(page)).toEqual(['on 60 key', 'off 60 key'])
})

test('from the editor, the A row types code silently; a click into the keys makes it play', async ({ page }) => {
  await open(page)
  const editor = page.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('"a s d"')
  await expect(editor).toHaveText('"a s d"')
  expect(await notes(page)).toEqual([])
  // Straight from the editor to a key, the computer keyboard plays.
  await key(page, 'C4').click()
  await expect(key(page, 'C4')).toBeFocused()
  await page.keyboard.press('a')
  await page.keyboard.press('d')
  expect(await notes(page)).toEqual(['on 60 pointer', 'off 60 pointer', 'on 48 key', 'off 48 key', 'on 52 key', 'off 52 key'])
  // And back in the editor it types again without a sound.
  await editor.click()
  await page.keyboard.type('a')
  expect(await notes(page)).toHaveLength(6)
})

test('axe: the keyboard panel with a roving key focused has no violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('ArrowRight')
  await expect(key(page, 'C#4')).toBeFocused()
  // Every key keeps its screen-reader name.
  const names = await panel(page).locator('.cm-key').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  expect(names.slice(12, 14)).toEqual(['C4', 'C#4'])
  expect(names.every(Boolean)).toBe(true)
  const { violations } = await new AxeBuilder({ page }).include('[data-testid="keys-panel"]').analyze()
  expect(violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([])
})

test('axe: the keyboard panel once MIDI is connected has no violations', async ({ page }) => {
  // B-138: connected, the Connect button goes and the focus rests on the MIDI status.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).click()
  await expect(page.getByTestId('keys-midi')).toHaveText('MIDI input: Fake keys')
  await expect(page.getByTestId('keys-midi')).toBeFocused()
  const { violations } = await new AxeBuilder({ page }).include('[data-testid="keys-panel"]').analyze()
  expect(violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([])
})

// Attempt 2: a note held by Space or Enter is let go however the hold ends, so none is left sounding.
/** Every note-on in the log has a later note-off for the same note. */
const balanced = (log: string[]) => {
  const open = new Map<number, number>()
  for (const entry of log) {
    const [type, note] = entry.split(' ')
    open.set(Number(note), (open.get(Number(note)) ?? 0) + (type === 'on' ? 1 : -1))
  }
  return [...open.values()].every((n) => n === 0)
}
const enterKeys = async (page: Page) => {
  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).focus()
  await page.keyboard.press('Tab')
  await expect(key(page, 'C4')).toBeFocused()
}

test('a held Space is let go by an octave shift, and its keyup after the shift sounds nothing more', async ({ page }) => {
  await enterKeys(page)
  await page.keyboard.down(' ')
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('x')
  await expect(page.getByTestId('keys-range')).toHaveText('C4 to C6')
  await page.keyboard.up(' ')
  const log = await notes(page)
  expect(log).toEqual(['on 60 key', 'off 60 key'])
  expect(balanced(log)).toBe(true)
  await expect(panel(page).locator('[aria-pressed="true"]')).toHaveCount(0)

  await page.keyboard.down('Enter')
  await page.keyboard.press('z')
  await page.keyboard.up('Enter')
  expect(await notes(page)).toEqual(['on 60 key', 'off 60 key', 'on 72 key', 'off 72 key'])
})

test('a held Space is let go when a pointer presses another key', async ({ page }) => {
  await enterKeys(page)
  await page.keyboard.down(' ')
  await key(page, 'G4').click()
  await page.keyboard.up(' ')
  const log = await notes(page)
  expect(log.slice(0, 2)).toEqual(['on 60 key', 'off 60 key'])
  expect(balanced(log)).toBe(true)
  await expect(panel(page).locator('[aria-pressed="true"]')).toHaveCount(0)
})

test('a held Space or Enter is let go by Tab out of the keyboard and by the window losing focus', async ({ page }) => {
  await enterKeys(page)
  await page.keyboard.down(' ')
  await page.keyboard.press('Tab')
  expect(await inKeys(page)).toBe(false)
  await page.keyboard.up(' ')
  expect(await notes(page)).toEqual(['on 60 key', 'off 60 key'])

  await page.keyboard.press('Shift+Tab')
  await expect(key(page, 'C4')).toBeFocused()
  await page.keyboard.down('Enter')
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'true')
  // The keyup lands in another window, so the page never sees it.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  const log = await notes(page)
  expect(log).toEqual(['on 60 key', 'off 60 key', 'on 60 key', 'off 60 key'])
  expect(balanced(log)).toBe(true)
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.up('Enter')
  expect(await notes(page)).toHaveLength(4)
})
