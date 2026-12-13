import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { openStudio, peak, reloadStudio } from './studio-page.ts'

// B-160: Shift, or the Sustain button held by a pointer, sustains the on-screen and computer keys as the MIDI
// sustain pedal does (B-125). A note let go of while it is down keeps sounding (no note-off reaches the transport,
// seen in __creamDebug.liveNotes(), and the output level stays up) until it lifts; a note still held when it lifts
// sounds on until let go of; Stop silences what it sustains. None of these compare the DOM with audio time.

async function open(page: Page) {
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: '"c3"' }] }))
    // A wide docked keyboard (B-249: sizes are widths), so its bar has room to move sideways under the pointer.
    localStorage.setItem('creamymusic.layout.v2', JSON.stringify({ open: { keys: true }, sizes: { keys: 720 } }))
  })
  await reloadStudio(page)
  await expect(page.getByTestId('panel-keys')).toBeVisible()
}

const panel = (page: Page) => page.getByTestId('panel-keys')
const key = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true })
const sustainButton = (page: Page) => panel(page).getByRole('button', { name: 'Sustain', exact: true })
const log = async (page: Page) => (await page.evaluate(() => window.__creamDebug!.liveNotes())).map((n) => `${n.type} ${n.note}`)
const level = (page: Page) => page.evaluate(() => window.__creamDebug!.level())
const focusKeys = (page: Page) => page.getByRole('group', { name: 'Piano keyboard' }).focus()

/** Waits `seconds` of audio time. */
async function audioWait(page: Page, seconds: number) {
  const t = await page.evaluate(() => window.__creamDebug!.audioTime)
  await page.waitForFunction(([t, s]) => window.__creamDebug!.audioTime > t + s, [t, seconds] as const)
}

test('Shift holds an A-row note let go of until it lifts, but not one still held', async ({ page }) => {
  await open(page)
  await focusKeys(page)
  await page.keyboard.down('Shift')
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.down('a')
  await expect(key(page, 'C3')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.up('a')
  await expect(key(page, 'C3')).toHaveAttribute('aria-pressed', 'false')
  await page.waitForFunction(() => window.__creamDebug!.audioReady)
  await audioWait(page, 0.4)
  expect(await log(page)).toEqual(['on 48'])
  expect(await level(page)).toBeGreaterThan(0.01)

  // E3 (the D key) is still held when Shift lifts: C3 stops, E3 sounds on until let go of.
  await page.keyboard.down('d')
  await page.keyboard.up('Shift')
  await expect.poll(() => log(page)).toEqual(['on 48', 'on 52', 'off 48'])
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'false')
  await audioWait(page, 0.4)
  expect(await level(page)).toBeGreaterThan(0.01)
  await page.keyboard.up('d')
  expect(await log(page)).toEqual(['on 48', 'on 52', 'off 48', 'off 52'])
  await audioWait(page, 0.4)
  expect(await level(page)).toBe(0)
})

test('Shift holds a key let go of by the mouse, and one played by Space on a focused key', async ({ page }) => {
  await open(page)
  await focusKeys(page)
  await page.keyboard.down('Shift')
  await key(page, 'C4').hover()
  await page.mouse.down()
  await page.mouse.up()
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'false')
  await key(page, 'G4').focus()
  await page.keyboard.down(' ')
  await page.keyboard.up(' ')
  await page.waitForFunction(() => window.__creamDebug!.audioReady)
  await audioWait(page, 0.4)
  expect(await log(page)).toEqual(['on 60', 'on 67'])
  expect(await level(page)).toBeGreaterThan(0.01)
  await page.keyboard.up('Shift')
  await expect.poll(async () => (await log(page)).sort()).toEqual(['off 60', 'off 67', 'on 60', 'on 67'])
  await audioWait(page, 0.4)
  expect(await level(page)).toBe(0)
})

const sustainX = async (page: Page) => (await sustainButton(page).boundingBox())!.x
// The bank's sounds join the instrument list after the synths (B-163), so its Samples group is there once they have.
const samplesLoaded = (page: Page) => expect(panel(page).locator('select optgroup[label="Samples"]')).toHaveCount(1)

test('the Sustain button held by a pointer sustains as Shift does', async ({ page }) => {
  await open(page)
  // B-232: the sounds arriving do not move Sustain (the instrument list keeps one width).
  const x = await sustainX(page)
  await samplesLoaded(page)
  expect(await sustainX(page)).toBe(x)
  await sustainButton(page).hover()
  await page.mouse.down()
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'true')
  // The panel has the focus from the press, so the A row plays.
  await page.keyboard.down('f')
  await page.keyboard.up('f')
  await audioWait(page, 0.3)
  expect(await log(page)).toEqual(['on 53'])
  await page.mouse.up()
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => log(page)).toEqual(['on 53', 'off 53'])
})

test('a held Sustain button keeps sustaining when the bar moves under the pointer or the pointer slides off', async ({ page }) => {
  // B-232: the button keeps its pointer until it lifts, so nothing but letting go lifts the sustain. No wait for the
  // sounds to load: the bar is moved on purpose while the pointer is down.
  await open(page)
  await sustainButton(page).hover()
  await page.mouse.down()
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'true')
  const x = await sustainX(page)
  await panel(page).locator('select').evaluate((s) => (s.style.width = '30em'))
  await expect.poll(() => sustainX(page)).toBeGreaterThan(x + 50)
  await page.keyboard.down('f')
  await page.keyboard.up('f')
  await audioWait(page, 0.3)
  expect(await log(page)).toEqual(['on 53'])
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(0, 0)
  await audioWait(page, 0.3)
  expect(await log(page)).toEqual(['on 53'])
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.up()
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => log(page)).toEqual(['on 53', 'off 53'])
})

test('Stop silences notes Shift sustains, and lifting Shift after it plays nothing', async ({ page }) => {
  await open(page)
  await focusKeys(page)
  await page.keyboard.down('Shift')
  await page.keyboard.down('g')
  await page.keyboard.up('g')
  await page.waitForFunction(() => window.__creamDebug!.audioReady)
  await expect.poll(() => peak(page)).toBeGreaterThan(0)
  expect(await log(page)).toEqual(['on 55'])

  // Shift is still down while the click on Stop takes the focus out of the panel.
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  expect(await log(page)).toEqual([])
  await audioWait(page, 0.5)
  expect(await peak(page)).toBe(0)
  await page.keyboard.up('Shift')
  await audioWait(page, 0.3)
  expect(await log(page)).toEqual([])
  expect(await peak(page)).toBe(0)
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'false')
})

test('the sustain key is named in the help text and the tooltip, and axe finds nothing with it down', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await expect(panel(page).locator('.cm-keys-help')).toContainText('Hold Shift')
  await expect(sustainButton(page)).toHaveAttribute('title', /hold Shift/)
  await focusKeys(page)
  await page.keyboard.down('Shift')
  await expect(sustainButton(page)).toHaveAttribute('aria-pressed', 'true')
  const { violations } = await new AxeBuilder({ page }).include('[data-testid="keys-panel"]').analyze()
  expect(violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([])
  await page.keyboard.up('Shift')
})
