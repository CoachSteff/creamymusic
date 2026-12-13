import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-035: the Arrange view. Track headers (name, colour, Mute, Solo), a bar ruler, clips on lanes and a playhead that
// follows the transport. Each placement and each move is one tree operation; a clip plays another tab's pattern
// from a start bar for a length in bars; the arrangement plays its clips in order.

type Op = { op: string; id?: string; param?: string; value?: unknown; node?: { type: string } }

const TABS = [
  { id: 't1', name: 'Song', code: '' },
  { id: 't2', name: 'Beat', code: '"bd sd"' },
  { id: 't3', name: 'Hats', code: '"hh*2"' },
  { id: 't4', name: 'Claps', code: '"cp"' },
]

/** Opens a song whose first tab, shown, holds `code`, in the Arrange view. */
async function open(page: Page, code = '', editable = true) {
  await openStudio(page)
  await page.evaluate((tabs) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs }))
  }, TABS.map((x) => (x.id === 't1' ? { ...x, code } : x)))
  await reloadStudio(page)
  await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Arrange', exact: true }).click()
  await expect(page.getByTestId(editable ? 'arrange-view' : 'arrange-readonly')).toBeVisible()
}

const view = (page: Page) => page.getByTestId('arrange-view')
const editorText = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('.cm-content .cm-line')].map((l) => l.textContent).join('\n'))
const gridOps = (page: Page) => page.evaluate(() => window.__creamDebug!.gridOps!() as Op[])
const played = (page: Page, cycles: number) => page.evaluate((n) => window.__creamDebug!.playedEvents!(n), cycles)
const clip = (page: Page, name: RegExp) => view(page).getByRole('button', { name })

/** Clicks lane `lane` (a track index, or 'new') in the middle of bar `bar` (from 1). */
async function clickLane(page: Page, lane: number | 'new', bar: number) {
  const row = view(page).getByTestId(lane === 'new' ? 'track-new' : `track-${lane}`)
  const box = (await row.locator('.cm-arrange-lane').boundingBox())!
  const width = box.width / Number(await row.locator('.cm-arrange-lane').evaluate((el) => getComputedStyle(el.closest('.cm-arrange-rows')!).getPropertyValue('--cm-bars')))
  await page.mouse.click(box.x + (bar - 0.5) * width, box.y + box.height / 2)
}

async function placeThree(page: Page) {
  const form = view(page).getByRole('form', { name: 'New clip' })
  // By mouse: Beat on a new track at bar 1, then Claps on a new track at bar 3.
  await form.getByLabel('Clip of').selectOption({ label: 'Beat' })
  await clickLane(page, 'new', 1)
  await expect.poll(() => editorText(page)).toBe('^arrange(\n  ^track(^clip(t2,0,4))\n)')
  await form.getByLabel('Clip of').selectOption({ label: 'Claps' })
  await clickLane(page, 'new', 3)
  // By keyboard, through the form: Hats on Track 1 at bar 5.
  await form.getByLabel('Clip of').selectOption({ label: 'Hats' })
  await form.getByLabel('On').selectOption({ label: 'Track 1' })
  await form.getByLabel('At bar').fill('5')
  await form.getByLabel('At bar').press('Enter')
  await expect.poll(() => editorText(page)).toBe('^arrange(\n  ^track(^clip(t2,0,4) ^clip(t3,4,4)),\n  ^track(^clip(t4,2,4))\n)')
}

test('1, 2. headers, ruler and clips; three placements on two tracks are three operations that play in order', async ({ page }) => {
  await open(page)
  await expect(view(page).getByTestId('arrange-ruler')).toContainText('1')
  await expect(view(page).getByTestId('arrange-ruler').locator('.cm-arrange-bar')).toHaveCount(16)
  await placeThree(page)

  const ops = await gridOps(page)
  expect(ops.map((o) => [o.op, o.node?.type])).toEqual([['replace', 'arrange'], ['insert', 'track'], ['insert', 'clip']])

  // Track headers: name, colour, Mute and Solo.
  for (const [i, name] of ['Track 1', 'Track 2'].entries()) {
    const row = view(page).getByRole('group', { name, exact: true })
    await expect(row.locator('.cm-arrange-name')).toHaveText(name)
    await expect(row.getByRole('button', { name: `Mute ${name}` })).toHaveAttribute('aria-pressed', 'false')
    await expect(row.getByRole('button', { name: `Solo ${name}` })).toHaveAttribute('aria-pressed', 'false')
    const [swatch, token] = await row.locator('.cm-arrange-swatch').evaluate((el, n) => {
      const probe = document.createElement('i')
      probe.style.color = `var(--cm-track-${n})`
      el.append(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return [getComputedStyle(el).backgroundColor, value]
    }, i + 1)
    expect(swatch).toBe(token)
  }
  // Clips carry the names of their tabs and sit at their bars.
  await expect(clip(page, /^Beat, bars 1 to 4, Track 1$/)).toHaveText('Beat')
  await expect(clip(page, /^Hats, bars 5 to 8, Track 1$/)).toHaveText('Hats')
  await expect(clip(page, /^Claps, bars 3 to 6, Track 2$/)).toHaveText('Claps')
  const lane = (await view(page).getByTestId('lane-0').boundingBox())!
  const [beat, hats, claps] = await Promise.all([/^Beat/, /^Hats/, /^Claps/].map(async (n) => (await clip(page, n).boundingBox())!))
  const bar = lane.width / 16
  expect(Math.abs(beat.x - lane.x)).toBeLessThan(3)
  expect(Math.abs(hats.x - (lane.x + 4 * bar))).toBeLessThan(3)
  expect(Math.abs(claps.x - (lane.x + 2 * bar))).toBeLessThan(3)
  expect(Math.abs(beat.width - 4 * bar)).toBeLessThan(4)

  // It plays: the clips in order over 8 bars, each tab's pattern from its own cycle 0.
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => played(page, 8)).toEqual([
    '0-1/2 bd', '1/2-1 sd', '1-3/2 bd', '3/2-2 sd',
    '2-5/2 bd', '2-3 cp', '5/2-3 sd', '3-7/2 bd', '3-4 cp', '7/2-4 sd',
    '4-9/2 hh', '4-5 cp', '9/2-5 hh', '5-11/2 hh', '5-6 cp', '11/2-6 hh',
    '6-13/2 hh', '13/2-7 hh', '7-15/2 hh', '15/2-8 hh',
  ])

  // Mute on a track header is the mixer's ^mute: Track 2's claps go, nothing else does.
  await view(page).getByRole('button', { name: 'Mute Track 2' }).click()
  await expect.poll(() => editorText(page)).toBe('^arrange(\n  ^track(^clip(t2,0,4) ^clip(t3,4,4)),\n  ^track(^clip(t4,2,4))^mute\n)')
  await expect(view(page).getByRole('button', { name: 'Mute Track 2' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await played(page, 8)).filter((e) => e.endsWith('cp'))).toEqual([])
  expect(await played(page, 8)).toHaveLength(16)
  await view(page).getByRole('button', { name: 'Solo Track 2' }).click()
  await expect(view(page).getByRole('button', { name: 'Solo Track 2' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()

  // A clip that would overlap another on its track is refused and says why; nothing is written.
  const before = (await gridOps(page)).length
  await view(page).getByRole('form', { name: 'New clip' }).getByLabel('Clip of').selectOption({ label: 'Beat' })
  // Bar 1 of Track 2 is free, but four bars from there run into the claps at bar 3.
  await clickLane(page, 1, 1)
  await expect(view(page).getByTestId('arrange-notice')).toHaveText('A 4-bar clip at bar 1 overlaps a clip on Track 2.')
  expect(await gridOps(page)).toHaveLength(before)
})

test('3. dragging a clip or Alt+Left/Right moves it by whole bars, one operation per move', async ({ page }) => {
  await open(page)
  await placeThree(page)
  const start = (await gridOps(page)).length
  const claps = clip(page, /^Claps/)

  // Drag one bar and a bit to the right: it snaps to the next bar.
  const lane = (await view(page).getByTestId('lane-1').boundingBox())!
  const bar = lane.width / 16
  const box = (await claps.boundingBox())!
  await page.mouse.move(box.x + 10, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 10 + bar * 0.6, box.y + box.height / 2, { steps: 3 })
  await page.mouse.move(box.x + 10 + bar * 1.3, box.y + box.height / 2, { steps: 3 })
  await page.mouse.up()
  await expect.poll(() => editorText(page)).toBe('^arrange(\n  ^track(^clip(t2,0,4) ^clip(t3,4,4)),\n  ^track(^clip(t4,3,4))\n)')
  await expect(clip(page, /^Claps, bars 4 to 7/)).toBeVisible()

  // The keyboard: focus the clip, Alt+Right then Alt+Left twice. The clip keeps the focus.
  await clip(page, /^Claps/).focus()
  await page.keyboard.press('Alt+ArrowRight')
  await expect.poll(() => editorText(page)).toContain('^clip(t4,4,4)')
  await expect(clip(page, /^Claps/)).toBeFocused()
  await page.keyboard.press('Alt+ArrowLeft')
  await page.keyboard.press('Alt+ArrowLeft')
  await expect.poll(() => editorText(page)).toContain('^clip(t4,2,4)')
  await expect(clip(page, /^Claps, bars 3 to 6/)).toBeFocused()

  const moves = (await gridOps(page)).slice(start)
  expect(moves.map((o) => [o.op, o.param, o.value])).toEqual([
    ['set-param', 'start', 3], ['set-param', 'start', 4], ['set-param', 'start', 3], ['set-param', 'start', 2],
  ])

  // A move onto another clip of the same track is refused: Hats cannot go left over Beat.
  await clip(page, /^Hats/).focus()
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(view(page).getByTestId('arrange-notice')).toHaveText('Bar 4 is taken by another clip on this track.')
  expect(await gridOps(page)).toHaveLength(start + 4)

  // Delete removes the focused clip, one operation.
  await page.keyboard.press('Delete')
  await expect.poll(() => editorText(page)).toBe('^arrange(\n  ^track(^clip(t2,0,4)),\n  ^track(^clip(t4,2,4))\n)')
  expect((await gridOps(page)).slice(-1).map((o) => o.op)).toEqual(['delete'])
})

test('1. the playhead follows the transport, looped over the arrangement', async ({ page }) => {
  await open(page, '"^arrange(^track(^clip(t2,0,1) ^clip(t3,1,1)))"')
  await expect(view(page).getByRole('group', { name: /^Arrangement, 1 track, 2 bars$/ })).toBeVisible()
  await expect(view(page).getByTestId('arrange-playhead')).toBeHidden()
  await page.evaluate(() => window.__creamDebug!.setCps(1))
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(view(page).getByTestId('arrange-playhead')).toBeVisible()
  // Sampled in an animation frame registered after the app's own, for 3 seconds: 3 bars at 1 cycle a second.
  const samples = await page.evaluate(
    () =>
      new Promise<{ t: number; bar: number; x: number; lane: number; width: number }[]>((done) => {
        const out: { t: number; bar: number; x: number; lane: number; width: number }[] = []
        const end = performance.now() + 3000
        const frame = (t: number) => {
          const mark = document.querySelector<HTMLElement>('[data-testid="arrange-playhead"]')!
          const lane = document.querySelector<HTMLElement>('[data-testid="lane-0"]')!.getBoundingClientRect()
          if (!mark.hidden) out.push({ t, bar: Number(mark.dataset.bar), x: mark.getBoundingClientRect().left, lane: lane.left, width: lane.width })
          if (performance.now() < end) requestAnimationFrame(frame)
          else done(out)
        }
        requestAnimationFrame(() => requestAnimationFrame(frame))
      }),
  )
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(view(page).getByTestId('arrange-playhead')).toBeHidden()
  expect(samples.length).toBeGreaterThan(30)
  // Within the 2-bar loop, drawn where its bar is.
  for (const s of samples) {
    expect(s.bar).toBeGreaterThanOrEqual(0)
    expect(s.bar).toBeLessThan(2)
    expect(Math.abs(s.x - (s.lane + (s.bar * s.width) / 16))).toBeLessThan(2)
  }
  // It moves forward at the tempo (1 bar a second), wrapping at bar 2 back to bar 0.
  let travelled = 0
  let wraps = 0
  for (let i = 1; i < samples.length; i++) {
    const step = samples[i].bar - samples[i - 1].bar
    if (step < -1) {
      wraps++
      travelled += step + 2
    } else {
      expect(step).toBeGreaterThanOrEqual(0)
      travelled += step
    }
  }
  const seconds = (samples[samples.length - 1].t - samples[0].t) / 1000
  expect(wraps).toBeGreaterThanOrEqual(1)
  expect(travelled).toBeGreaterThan(seconds * 0.8)
  expect(travelled).toBeLessThan(seconds * 1.2)
})

test('a tab that holds a pattern opens read only, and a clip of a missing tab says so', async ({ page }) => {
  await open(page, '"bd sd"', false)
  await expect(view(page)).toHaveCount(0)
  await expect(page.getByTestId('arrange-readonly')).toContainText('This tab holds a pattern.')
  await open(page, '"^arrange(^track(^clip(t9,0,2)))"')
  await expect(clip(page, /^t9 \(missing\), bars 1 to 2, Track 1$/)).toHaveText('t9 (missing)')
})

test('3. a clip names its tab by id: closed it is silent, a new tab never takes it over, reopened it plays again', async ({ page }) => {
  await open(page, '"^arrange(^track(^clip(t4,0,1)))"')
  await expect(clip(page, /^Claps, bars 1 to 1/)).toBeVisible()
  const radio = (name: string) => page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true })
  const tab = (name: string) => page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab', { name, exact: true })
  const ids = () => page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem('creamymusic.library.v1')!)
    return lib.projects[0].songs[0].tabs.tabs.map((t: { id: string }) => t.id) as string[]
  })

  // Claps (t4, the last tab) closed, then a new tab: it gets t5, and the clip stays a clip of the missing t4.
  await radio('Code').click()
  await page.getByRole('button', { name: 'Close Claps' }).click()
  await page.getByRole('button', { name: 'New tab' }).click()
  await expect.poll(ids).toEqual(['t1', 't2', 't3', 't5'])
  await tab('Song').click()
  await radio('Arrange').click()
  await expect(clip(page, /^t4 \(missing\), bars 1 to 1/)).toBeVisible()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.playedEvents!(1))).toEqual([])
  await page.getByRole('button', { name: 'Stop', exact: true }).click()

  // Reopened, Claps has its own id again and the clip plays it.
  await radio('Code').click()
  await page.keyboard.press('Alt+Shift+KeyR')
  await expect.poll(ids).toEqual(['t1', 't2', 't3', 't4', 't5'])
  await tab('Song').click()
  await radio('Arrange').click()
  await expect(clip(page, /^Claps, bars 1 to 1/)).toBeVisible()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.playedEvents!(1))).toEqual(['0-1 cp'])
  await page.getByRole('button', { name: 'Stop', exact: true }).click()

  // After closing t5 and a reload, a new tab still takes an id never used: t6.
  await radio('Code').click()
  await page.getByRole('button', { name: 'Close Tab 1' }).click()
  await expect.poll(ids).toEqual(['t1', 't2', 't3', 't4'])
  await reloadStudio(page)
  await radio('Code').click()
  await page.getByRole('button', { name: 'New tab' }).click()
  await expect.poll(ids).toEqual(['t1', 't2', 't3', 't4', 't6'])
})

test('B-193: while an arrangement plays, an edit in a clip\'s tab is heard on the next cycle; a parse error keeps the last good pattern', async ({ page }) => {
  await open(page, '"^arrange(^track(^clip(t2,0,1)))"')
  const radio = (name: string) => page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true })
  const tab = (name: string) => page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab', { name, exact: true })
  const retype = async (code: string) => {
    await page.locator('.cm-content').click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type(code)
  }
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => played(page, 1)).toEqual(['0-1/2 bd', '1/2-1 sd'])

  // The clip's tab, Beat, edited in the Code view while the arrangement in Song plays on: no Play pressed.
  await radio('Code').click()
  await tab('Beat').click()
  await retype('"cp cp cp"')
  await expect.poll(() => played(page, 1)).toEqual(['0-1/3 cp', '1/3-2/3 cp', '2/3-1 cp'])
  // And it is heard: the claps reach the audio, and the transport plays on.
  const claps = async () => Object.entries((await page.evaluate(() => window.__creamDebug!.worklet())).played)
    .reduce((n, [key, count]) => (key.split(':')[0] === 'cp' ? n + count : n), 0)
  await expect.poll(claps).toBeGreaterThan(0)
  await expect(page.getByTestId('transport-status')).toHaveText(/Playing/)

  // Code that does not parse, half typed: the last good pattern plays on. Finished, it is heard.
  await retype('"hh')
  await page.waitForTimeout(300)
  expect(await played(page, 1)).toEqual(['0-1/3 cp', '1/3-2/3 cp', '2/3-1 cp'])
  await page.keyboard.type(' hh"')
  await expect.poll(() => played(page, 1)).toEqual(['0-1/2 hh', '1/2-1 hh'])

  // An edit in a tab no clip plays leaves the playing pattern as it is.
  await tab('Claps').click()
  await retype('"sd*4"')
  await page.waitForTimeout(300)
  expect(await played(page, 1)).toEqual(['0-1/2 hh', '1/2-1 hh'])
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})

// B-194: New arrangement opens a new tab holding an empty arrangement, made by one operation and printed as
// ^arrange(); the tab strip's notice says so, and the view shows what to do next with the focus on the New clip form.
const tabsNotice = (page: Page) => page.getByTestId('tabs-notice')
const tab = (page: Page, id: string) => page.locator(`#code-tab-${id}`)

test('B-194. from a pattern tab, New arrangement by keyboard opens a new tab with an empty arrangement that plays', async ({ page, browserName }) => {
  await open(page, '"bd sd"', false)
  // Reached with Tab from the transport (Option+Tab in WebKit, whose Tab skips buttons as Safari's does), and
  // pressed with Enter.
  await page.getByTestId('transport-status').focus()
  const button = page.getByRole('button', { name: 'New arrangement' })
  const next = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  for (let i = 0; i < 20 && !(await button.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press(next)
  await expect(button).toBeFocused()
  await page.keyboard.press('Enter')

  // A new tab, shown, with an id never used in the song (t1 to t4 exist), holding the printed empty arrangement.
  await expect(tab(page, 't5')).toHaveText('Arrangement 1')
  await expect(tab(page, 't5')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => editorText(page)).toBe('^arrange()')
  const ops = await gridOps(page)
  expect(ops.map((o) => [o.op, o.node?.type])).toEqual([['replace', 'arrange']])
  // Announced in the tab strip's own notice; the status regions are the three there were: the transport's, the tab
  // strip's (above the view since B-227) and the Arrange view's.
  await expect(tabsNotice(page)).toHaveText('Opened Arrangement 1, an empty arrangement. Add a clip to it.')
  await expect(page.getByRole('status')).toHaveCount(3)
  expect(await page.locator('[role=status]').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')))).toEqual(['transport-status', 'tabs-notice', 'arrange-notice'])
  // The empty state says what to do next, and the focus is where that starts.
  await expect(view(page).getByTestId('arrange-empty')).toContainText('Add a clip')
  const form = view(page).getByRole('form', { name: 'New clip' })
  await expect(form.getByLabel('Clip of')).toBeFocused()
  // The pattern tab is untouched and is the first clip on offer.
  await expect(form.getByLabel('Clip of').locator('option:checked')).toHaveText('Song')

  // Playable at once: silent, without an error, and a clip placed while it plays is heard.
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByTestId('editor-error')).toHaveCount(0)
  await expect.poll(() => played(page, 2)).toEqual([])
  await form.getByLabel('Bars').fill('1')
  await form.getByLabel('Bars').press('Enter')
  await expect.poll(() => editorText(page)).toBe('^arrange(\n  ^track(^clip(t1,0,1))\n)')
  await expect.poll(() => played(page, 1)).toEqual(['0-1/2 bd', '1/2-1 sd'])
  await expect(view(page).getByTestId('arrange-empty')).toHaveCount(0)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})

test('B-194. New arrangement in the Arrange view adds another tab each time, and an empty one survives a reload', async ({ page }) => {
  await open(page)
  const button = view(page).getByRole('button', { name: 'New arrangement' })
  await button.click()
  await expect(tab(page, 't5')).toHaveText('Arrangement 1')
  await expect.poll(() => editorText(page)).toBe('^arrange()')
  await button.click()
  await expect(tab(page, 't6')).toHaveText('Arrangement 2')
  await expect(tab(page, 't6')).toHaveAttribute('aria-selected', 'true')
  await expect(tabsNotice(page)).toHaveText('Opened Arrangement 2, an empty arrangement. Add a clip to it.')
  expect((await gridOps(page)).map((o) => [o.op, o.node?.type])).toEqual([['replace', 'arrange'], ['replace', 'arrange']])
  // The code parses back: after a reload the tab still holds the empty arrangement, open for editing.
  await reloadStudio(page)
  await expect(view(page).getByTestId('arrange-empty')).toBeVisible()
  await expect.poll(() => editorText(page)).toBe('^arrange()')
  await expect(page.getByTestId('editor-error')).toHaveCount(0)
})
