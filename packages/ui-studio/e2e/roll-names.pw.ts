import { expect, test, type Locator, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-235: a black-key row of the piano roll is named as the code writes its notes (eb5, not d#5); a pattern written
// with sharps keeps sharps, and a row no note names follows the spelling the pattern mostly writes. B-222: each layer's notes carry their track colour, and every step number is centred
// over its column.

const radio = (page: Page, name: string) =>
  page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true })
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab', { name, exact: true })

/** The starter song (a first visit, without the plain-start cookie), with `name` shown in the canvas piano roll. */
async function starter(page: Page, name: string, theme = 'light') {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openStudio(page)
  await page.evaluate((t) => localStorage.setItem('creamymusic.theme.v1', t), theme)
  await reloadStudio(page)
  await radio(page, 'Code').click()
  await tab(page, name).click()
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
  await radio(page, 'Piano roll').click()
  const roll = page.getByTestId('panel-code').getByTestId('piano-roll')
  await expect(roll).toBeVisible()
  return roll
}

/** One tab of `code` in the docked piano roll. */
async function docked(page: Page, code: string, theme = 'light') {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openStudio(page)
  await page.evaluate(([c, t]) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.theme.v1', t)
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { pianoRoll: true }, sizes: { pianoRoll: 420 } }))
  }, [code, theme])
  await reloadStudio(page)
  const roll = page.getByTestId('panel-piano-roll').getByTestId('piano-roll')
  await expect(roll).toBeVisible()
  return roll
}

const rows = (roll: Locator) => roll.locator('.cm-roll-key').allTextContents()

/** Each note's background next to the colour its layer's track token resolves to here. */
const colours = (roll: Locator) =>
  roll.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>('.cm-note')].map((n) => {
      const probe = document.createElement('span')
      probe.style.background = `var(--cm-track-${(Number(n.dataset.lane) % 8) + 1})`
      el.append(probe)
      const want = getComputedStyle(probe).backgroundColor
      probe.remove()
      return { lane: Number(n.dataset.lane), got: getComputedStyle(n).backgroundColor, want }
    }),
  )

/** How far each step number's text sits from the centre of its column, in px. */
const offCentre = (roll: Locator) =>
  roll.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>('[data-head]')].map((h) => {
      const range = document.createRange()
      range.selectNodeContents(h)
      const text = range.getBoundingClientRect()
      const cell = el.querySelector(`.cm-roll-cell[data-cell$=":${h.dataset.head}"]`)!.getBoundingClientRect()
      return Math.abs(text.left + text.width / 2 - (cell.left + cell.width / 2))
    }),
  )

test.describe('the starter song', () => {
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1800, height: 1040 } })

  test("B-235: the Melody's and the Bass's black-key rows read as the code writes them, every one with a flat", async ({ page }) => {
    let roll = await starter(page, 'Melody')
    expect(await rows(roll)).toEqual(['f5', 'e5', 'eb5', 'd5', 'db5', 'c5', 'b4', 'bb4', 'a4', 'ab4', 'g4', 'gb4', 'f4'])
    await expect(roll).toHaveAttribute('aria-label', 'Piano roll, 16 steps, f4 to f5')
    await radio(page, 'Code').click()
    await expect(page.locator('.cm-content')).toContainText('eb5@2')
    roll = await starter(page, 'Bass')
    const names = await rows(roll)
    expect(names).toEqual(expect.arrayContaining(['bb2', 'ab2', 'gb2', 'eb2', 'db2']))
    expect(names.filter((n) => n.includes('#'))).toEqual([])
  })

  for (const theme of ['light', 'dark', 'stage'] as const) {
    test(`B-222: Melody and Bass notes carry track colour 1 and the step numbers are centred, ${theme}`, async ({ page }) => {
      for (const name of ['Melody', 'Bass']) {
        const roll = await starter(page, name, theme)
        const notes = await colours(roll)
        expect(notes.length).toBeGreaterThan(0)
        for (const n of notes) expect(n.got).toBe(n.want)
        const off = await offCentre(roll)
        expect(off).toHaveLength(name === 'Melody' ? 16 : 8)
        for (const d of off) expect(d).toBeLessThanOrEqual(1)
      }
    })
  }
})

test('B-235: a pattern written with sharps keeps sharps; a row no note names follows what the pattern mostly writes', async ({ page }) => {
  let roll = await docked(page, '"d#5 a#4 c5 ~"')
  let names = await rows(roll)
  expect(names).toEqual(expect.arrayContaining(['d#5', 'a#4']))
  expect(names).not.toContain('eb5')
  expect(names).not.toContain('bb4')
  // As many flats as sharps: each named row keeps its own spelling, the others the sharp default.
  roll = await docked(page, '"eb4 f#4 g4 ~"')
  names = await rows(roll)
  expect(names).toEqual(expect.arrayContaining(['eb4', 'f#4', 'c#4']))
  expect(names).not.toContain('d#4')
  // Mostly flats: a row no note names takes a flat too.
  roll = await docked(page, '"eb4 bb4 f#4 ~"')
  names = await rows(roll)
  expect(names).toEqual(expect.arrayContaining(['eb4', 'bb4', 'f#4', 'db4', 'ab4']))
  // No black-key notes: the sharp default.
  roll = await docked(page, '"c4 e4 g4 ~"')
  expect(await rows(roll)).toContain('c#4')
})

for (const theme of ['light', 'dark', 'stage'] as const) {
  test(`B-222: each layer's notes carry its own track colour, and the step numbers are centred, docked, ${theme}`, async ({ page }) => {
    const roll = await docked(page, '"c3 e3 g3 ~, c2*4, g4 ~"', theme)
    const notes = await colours(roll)
    expect(new Set(notes.map((n) => n.lane))).toEqual(new Set([0, 1, 2]))
    for (const n of notes) expect(n.got).toBe(n.want)
    // Three different colours, one per layer.
    expect(new Set(notes.map((n) => n.got)).size).toBe(3)
    const off = await offCentre(roll)
    expect(off).toHaveLength(4)
    for (const d of off) expect(d).toBeLessThanOrEqual(1)
  })
}
