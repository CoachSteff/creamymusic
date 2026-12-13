import { expect, test, type Page } from '@playwright/test'
import { openStudio, peak, reloadStudio, waitForFirstEvent } from './studio-page.ts'

// B-213: a first visit opens the starter song, so every view has something in it. The other specs get the cookie
// that asks for the plain single tab (playwright.config.ts); these run without it, as a first-time visitor does.
test.use({ storageState: { cookies: [], origins: [] } })

const radio = (page: Page, name: string) =>
  page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true })
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab', { name, exact: true })
const canvas = (page: Page) => page.getByTestId('panel-code')
/** The tab strip is in the Code view: back to Code, open the tab, then show it in `view`. */
async function show(page: Page, name: string, view: string) {
  await radio(page, 'Code').click()
  await tab(page, name).click()
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
  await radio(page, view).click()
}
const text = (page: Page) => page.locator('.cm-content').evaluate((el) => (el as HTMLElement).innerText.replace(/\n$/, ''))
const library = (page: Page) => page.evaluate(() => localStorage.getItem('creamymusic.library.v1'))

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return errors
}

test('1. an empty store opens the named starter song, and the grid, roll, mixer, arpeggiator and Arrange show it', async ({ page }) => {
  const errors = watchErrors(page)
  await openStudio(page)
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
  await expect(page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab')).toHaveText(['Beat', 'Bass', 'Melody', 'Chords', 'Arrangement'])
  await expect(tab(page, 'Beat')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"bd bd bd bd, ~ hh ~ hh ~ hh ~ hh, ~ sd ~ sd"')
  await page.getByRole('button', { name: 'Show library' }).click()
  const tree = page.getByRole('tree', { name: 'Projects and songs' })
  await expect(tree.getByRole('treeitem')).toHaveText(['▾My songs', 'First Groove'])
  await expect(tree.getByRole('treeitem', { name: 'First Groove', exact: true })).toHaveAttribute('aria-current', 'true')
  await page.getByRole('button', { name: 'Hide library' }).click()

  // The beat in the step grid: three rows, kick on every beat.
  await radio(page, 'Step grid').click()
  const grid = canvas(page).getByRole('grid', { name: 'Step grid, 8 steps' })
  await expect(grid.getByRole('rowheader')).toHaveText(['bd', 'hh', 'sd'])
  for (const step of [1, 2, 3, 4]) await expect(grid.getByRole('button', { name: `bd, step ${step} of 4`, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(grid.getByRole('button', { name: 'hh, step 2 of 8', exact: true })).toHaveAttribute('aria-pressed', 'true')

  // The mixer: one strip per layer of the beat.
  await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Mixer' }).click()
  await expect(page.getByTestId('mixer-panel').getByRole('region')).toHaveCount(3)
  await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Mixer' }).click()

  // The melody and the bass in the piano roll.
  await show(page, 'Melody', 'Piano roll')
  const roll = canvas(page).getByTestId('piano-roll')
  await expect(roll).toBeVisible()
  await expect(roll.getByRole('button', { name: 'eb5, step 1, 2 steps', exact: true })).toBeVisible()
  await expect(roll.getByRole('button', { name: /^[a-g]b?\d, step \d+/ })).toHaveCount(9)
  await show(page, 'Bass', 'Piano roll')
  await expect(roll.getByRole('button', { name: /^[a-g]b?\d, step \d+/ })).toHaveCount(8)

  // The chords in the arpeggiator.
  await show(page, 'Chords', 'Arpeggiator')
  await expect(canvas(page).getByTestId('arp-panel')).toBeVisible()
  await expect(canvas(page).getByRole('combobox', { name: 'Mode' })).toHaveValue('up')

  // The arrangement: four tracks, each clip named after its tab, over eight bars.
  await show(page, 'Arrangement', 'Arrange')
  const view = canvas(page).getByTestId('arrange-view')
  await expect(view).toBeVisible()
  await expect(view.locator('.cm-clip')).toHaveText(['Beat', 'Bass', 'Chords', 'Melody'])
  for (const name of ['Beat, bars 1 to 8', 'Bass, bars 3 to 8', 'Chords, bars 3 to 8', 'Melody, bars 5 to 8'])
    await expect(view.getByRole('button', { name: new RegExp(`^${name}, `) })).toBeVisible()
  expect(errors).toEqual([])
})

test('2. Play sounds at once on bundled sounds, with no error; the arrangement plays every clip', async ({ page }) => {
  const errors = watchErrors(page)
  await openStudio(page)
  await canvas(page).getByRole('button', { name: 'Play' }).click()
  await waitForFirstEvent(page)
  await expect.poll(() => peak(page)).toBeGreaterThan(0.01)
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  await expect(page.getByTestId('editor-error')).toHaveCount(0)
  await page.waitForFunction(() => window.__creamDebug!.samples !== 'loading')
  expect(await page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  expect(await page.evaluate(() => window.__creamDebug!.sampleFailures)).toEqual([])

  // The arrangement tab: Play plays its clips, each from its bar.
  await tab(page, 'Arrangement').click()
  await canvas(page).getByRole('button', { name: 'Play' }).click()
  await expect.poll(async () => (await page.evaluate(() => window.__creamDebug!.playedEvents!(8))).length).toBeGreaterThan(0)
  const events = (await page.evaluate(() => window.__creamDebug!.playedEvents!(8))).map((e) => {
    const [span, value] = e.split(' ')
    const [n, d = '1'] = span.split('-')[0].split('/')
    return { bar: Math.floor(Number(n) / Number(d)), value }
  })
  const bars = (values: string[]) => [...new Set(events.filter((e) => values.includes(e.value)).map((e) => e.bar))].sort()
  expect(bars(['bd', 'hh', 'sd'])).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  expect(bars(['c2', 'c3', 'ab1', 'ab2', 'bb1', 'bb2'])).toEqual([2, 3, 4, 5, 6, 7])
  expect(bars(['c4', 'eb4', 'g4'])).toEqual([2, 3, 4, 5, 6, 7])
  expect(bars(['eb5', 'c5', 'bb4', 'd5'])).toEqual([4, 5, 6, 7])
  await expect(page.getByTestId('editor-error')).toHaveCount(0)
  await page.getByRole('button', { name: 'Stop' }).first().click()
  expect(await page.evaluate(() => window.__creamDebug!.sampleFailures)).toEqual([])
  expect(errors).toEqual([])
})

test('3. a saved library is kept as it is: the starter only fills an empty one', async ({ page }) => {
  await openStudio(page)
  // Opening the starter writes nothing; only a change stores it.
  expect(await library(page)).toBeNull()
  const saved = JSON.stringify({
    active: 's4',
    seq: 5,
    projects: [{ id: 'p3', name: 'Gigs', songs: [{ id: 's4', name: 'Encore', cps: 0.6, tabs: { active: 't1', tabs: [{ id: 't1', name: 'Drums', code: '"cp*2"' }] } }] }],
  })
  await page.evaluate((lib) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.library.v1', lib)
  }, saved)
  await reloadStudio(page)
  await expect(page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab')).toHaveText(['Drums'])
  await expect.poll(() => text(page)).toBe('"cp*2"')
  expect(await library(page)).toBe(saved)

  // The tabs of an older version (B-018) are kept too.
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Old', code: '"sd"' }] }))
  })
  await reloadStudio(page)
  await expect(page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab')).toHaveText(['Old'])

  // An edit to the starter is stored, and a reload opens the edited song, not a fresh starter.
  await page.evaluate(() => localStorage.clear())
  await reloadStudio(page)
  await tab(page, 'Bass').dblclick()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Low end')
  await page.keyboard.press('Enter')
  await expect(tab(page, 'Low end')).toBeVisible()
  await reloadStudio(page)
  await expect(page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab')).toHaveText(['Beat', 'Low end', 'Melody', 'Chords', 'Arrangement'])
})

// docs/demo.md, walked on the starter song as written, with no console or page error. The demo runs in desktop
// Chrome, so this walks it in chromium only.
test('4. the demo script walks on the starter song', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the demo runs in desktop Chrome')
  const errors = watchErrors(page)
  const code = async (edit: string) => {
    await page.locator('.cm-content').click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.type(edit)
    await expect(canvas(page).getByText(/^Edited: (Cmd|Ctrl)\+Enter to hear it$/)).toBeVisible()
    await page.keyboard.press('ControlOrMeta+Enter')
    await expect(canvas(page).getByText(/^Edited: /)).toHaveCount(0)
  }
  // 1, 2. Cold open and first sound.
  await openStudio(page)
  await expect.poll(() => text(page)).toBe('"bd bd bd bd, ~ hh ~ hh ~ hh ~ hh, ~ sd ~ sd"')
  await canvas(page).getByRole('button', { name: 'Play' }).click()
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  // 3. Live coding: an open hi-hat on beat 4.
  await code(', ~ ~ ~ oh')
  await expect.poll(() => text(page)).toBe('"bd bd bd bd, ~ hh ~ hh ~ hh ~ hh, ~ sd ~ sd, ~ ~ ~ oh"')
  await expect.poll(async () => (await page.evaluate(() => window.__creamDebug!.playedEvents!(1))).filter((e) => e.endsWith(' oh'))).toEqual(['3/4-1 oh'])
  // 4. Code to grid: a hi-hat on step 7.
  await radio(page, 'Step grid').click()
  const grid = canvas(page).getByRole('grid', { name: 'Step grid, 8 steps' })
  await expect(grid.getByRole('rowheader')).toHaveText(['bd', 'hh', 'sd', 'oh'])
  await grid.getByRole('button', { name: 'hh, step 7 of 8', exact: true }).click()
  await expect(grid.getByRole('button', { name: 'hh, step 7 of 8', exact: true })).toHaveAttribute('aria-pressed', 'true')
  // 5. Grid to code, and back: a clap on 2 and 4.
  await radio(page, 'Code').click()
  await expect.poll(() => text(page)).toContain('~ hh ~ hh ~ hh hh hh')
  await code(', ~ cp ~ cp')
  await radio(page, 'Step grid').click()
  await expect(grid.getByRole('rowheader')).toHaveText(['bd', 'hh', 'sd', 'oh', 'cp'])
  for (const step of [2, 4]) await expect(grid.getByRole('button', { name: `cp, step ${step} of 4`, exact: true })).toHaveAttribute('aria-pressed', 'true')
  // 6. The melody in the piano roll: Play, then d5 on step 16.
  await show(page, 'Melody', 'Piano roll')
  await canvas(page).getByRole('button', { name: 'Play' }).click()
  await page.locator('[data-cell="74:15"]').click()
  await expect(canvas(page).getByRole('status').filter({ hasText: 'Added' })).toHaveText('Added d5, step 16.')
  await radio(page, 'Code').click()
  await expect.poll(() => text(page)).toBe('"eb5@2 ~ c5 ~ g4 bb4 c5 ~ eb5@2 c5 d5@2 bb4 d5"')
  // 7. The keyboard: flbass, C4, then A E F G.
  await radio(page, 'Keyboard').click()
  await canvas(page).getByRole('combobox', { name: 'Instrument' }).selectOption('flbass')
  await canvas(page).getByRole('button', { name: 'C4', exact: true }).click()
  for (const k of ['a', 'e', 'f', 'g']) await page.keyboard.press(k)
  await expect.poll(async () => (await page.evaluate(() => window.__creamDebug!.liveNotes())).filter((n) => n.type === 'on').map((n) => n.note)).toEqual([60, 48, 51, 53, 55])
  // 8. The whole song, then the melody two bars earlier.
  await show(page, 'Arrangement', 'Arrange')
  await canvas(page).getByRole('button', { name: 'Play' }).click()
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  const melody = canvas(page).getByRole('button', { name: /^Melody, bars 5 to 8, / })
  await melody.click()
  await page.keyboard.press('Alt+ArrowLeft')
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(canvas(page).getByRole('button', { name: /^Melody, bars 3 to 6, / })).toBeVisible()
  // 9. Mix it: mute the bass track and back; the melody's level down and up.
  await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Mixer' }).click()
  const mixer = page.getByTestId('mixer-panel')
  await expect(mixer.getByRole('region')).toHaveCount(4)
  await mixer.getByRole('button', { name: 'Mute Track 2' }).click()
  await radio(page, 'Code').click()
  await expect.poll(() => text(page)).toContain('^track(^clip(t2,2,6))^mute')
  await mixer.getByRole('button', { name: 'Mute Track 2' }).click()
  await expect.poll(() => text(page)).toBe('^arrange(\n  ^track(^clip(t1,0,8)),\n  ^track(^clip(t2,2,6)),\n  ^track(^clip(t4,2,6)),\n  ^track(^clip(t3,2,4))\n)')
  const fader = mixer.getByRole('slider', { name: 'Track 4 level' })
  await fader.focus()
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => text(page)).toContain('^track(^clip(t3,2,4))^gain(')
  await page.keyboard.press('ArrowUp')
  // 10, 11. Stage theme, Stop, About.
  await page.getByRole('combobox', { name: 'Theme' }).selectOption({ label: 'Stage' })
  await canvas(page).getByRole('button', { name: 'Stop' }).click()
  await page.getByRole('button', { name: 'About' }).click()
  await expect(page.getByRole('dialog')).toContainText('An agent-first algorithmic music workstation')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  expect(await page.evaluate(() => window.__creamDebug!.sampleFailures)).toEqual([])
  expect(errors).toEqual([])
})
