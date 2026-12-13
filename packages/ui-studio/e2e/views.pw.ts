import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-076: the canvas view control. One main view per song, chosen with a radio group or Cmd/Ctrl+1..9.

const group = (page: Page) => page.getByRole('radiogroup', { name: 'Canvas view' })
const radio = (page: Page, name: string) => group(page).getByRole('radio', { name, exact: true })
const canvas = (page: Page) => page.getByTestId('panel-code')
const library = (page: Page) => page.evaluate(() => localStorage.getItem('creamymusic.library.v1'))
const LABELS = ['Code', 'Arrange', 'Step grid', 'Piano roll', 'Arpeggiator', 'Keyboard']

async function fresh(page: Page, code = '"bd ~ sd ~, hh*4"') {
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
  }, code)
  await reloadStudio(page)
  await expect(radio(page, 'Code')).toHaveAttribute('aria-checked', 'true')
}

test('1. one control, the sidebar sections, swaps the main view between Code and every built view', async ({ page }) => {
  await fresh(page)
  // B-249: the sections of the template's sidebar.
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('radiogroup', { name: 'Canvas view' })).toBeVisible()
  await expect(group(page).getByRole('radio')).toHaveText(LABELS)
  // Views not built yet are not shown.
  for (const name of ['Tracker', 'Notation']) await expect(radio(page, name)).toHaveCount(0)
  // Opening the studio writes nothing.
  expect(await library(page)).toBeNull()

  await expect(page.locator('.cm-content')).toBeVisible()
  await radio(page, 'Step grid').click()
  await expect(canvas(page).getByRole('region', { name: 'Step grid view', exact: true })).toBeVisible()
  await expect(canvas(page).getByRole('grid')).toBeVisible()
  await expect(page.locator('.cm-content')).toBeHidden()
  // Play and Stop stay in reach in every view.
  await expect(canvas(page).getByRole('button', { name: 'Play' })).toBeVisible()

  await radio(page, 'Piano roll').click()
  // B-218: code of sounds only shows the roll's empty state, which leads with Try a melody.
  await expect(canvas(page).getByTestId('roll-empty').getByRole('button', { name: 'Try a melody' })).toBeVisible()
  await expect(canvas(page).getByRole('grid')).toHaveCount(0)
  await radio(page, 'Arpeggiator').click()
  await expect(canvas(page).getByRole('region', { name: 'Arpeggiator view', exact: true })).toBeVisible()
  await radio(page, 'Code').click()
  await expect(page.locator('.cm-content')).toBeVisible()
  await expect(page.locator('.cm-content')).toContainText('bd ~ sd ~')
})

test('1b. a grid edit in the canvas lands in the code; the step grid does not dock while the canvas shows it', async ({ page }) => {
  await fresh(page)
  await radio(page, 'Step grid').click()
  await canvas(page).getByRole('button', { name: 'bd, step 2', exact: true }).click()
  // B-215: its Panels toggle is off and says why, so the grid is never shown twice.
  const toggle = page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Step grid' })
  await expect(toggle).toHaveAttribute('aria-disabled', 'true')
  await toggle.click({ force: true })
  await expect(page.getByTestId('panel-step-grid')).toHaveCount(0)
  await expect(page.getByRole('grid')).toHaveCount(1)
  await radio(page, 'Code').click()
  await expect(page.locator('.cm-content')).toContainText('bd bd sd ~')
  // Under Code it docks, and the docked panel shows the grid itself.
  await toggle.click()
  await expect(page.getByTestId('panel-step-grid').getByRole('grid')).toBeVisible()
})

test('2. Cmd/Ctrl+1..9 select the views in order; the control is a radio group the keyboard can drive', async ({ page }) => {
  await fresh(page)
  for (const [i, name] of [...LABELS.entries()].reverse()) {
    await page.keyboard.press(`ControlOrMeta+${i + 1}`)
    await expect(radio(page, name)).toHaveAttribute('aria-checked', 'true')
  }
  // A digit with no view does nothing.
  await page.keyboard.press('ControlOrMeta+9')
  await expect(radio(page, 'Code')).toHaveAttribute('aria-checked', 'true')
  // The shortcut works from inside the editor too.
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+4')
  await expect(radio(page, 'Piano roll')).toHaveAttribute('aria-checked', 'true')

  // Roving focus: only the checked radio is in the Tab order; the arrows move and select, wrapping.
  await expect(group(page).locator('[role="radio"][tabindex="0"]')).toHaveCount(1)
  await radio(page, 'Piano roll').focus()
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, 'Arpeggiator')).toBeFocused()
  await expect(radio(page, 'Arpeggiator')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, 'Keyboard')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, 'Code')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(radio(page, 'Keyboard')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Home')
  await expect(radio(page, 'Code')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('End')
  await expect(radio(page, 'Keyboard')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(radio(page, 'Keyboard')).not.toBeFocused()
  await page.keyboard.press('Tab')
  await expect(radio(page, 'Keyboard')).toBeFocused()
})

test('3. the active view is kept per song and survives a reload', async ({ page }) => {
  await fresh(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await radio(page, 'Piano roll').click()
  await page.getByRole('button', { name: 'New song in My project' }).click()
  // A new song opens on Code.
  await expect(radio(page, 'Code')).toHaveAttribute('aria-checked', 'true')
  await radio(page, 'Arpeggiator').click()
  const songs = () => library(page).then((l) => JSON.parse(l!).projects[0].songs.map((s: { view?: string }) => s.view))
  expect(await songs()).toEqual(['pianoRoll', 'arp'])

  await page.getByRole('treeitem', { name: 'Song 1', exact: true }).click()
  await expect(radio(page, 'Piano roll')).toHaveAttribute('aria-checked', 'true')
  await reloadStudio(page)
  await expect(radio(page, 'Piano roll')).toHaveAttribute('aria-checked', 'true')
  await expect(canvas(page).getByRole('region', { name: 'Piano roll view', exact: true })).toBeVisible()
  await page.getByRole('treeitem', { name: 'Song 2', exact: true }).click()
  await expect(radio(page, 'Arpeggiator')).toHaveAttribute('aria-checked', 'true')
  await reloadStudio(page)
  await expect(radio(page, 'Arpeggiator')).toHaveAttribute('aria-checked', 'true')
})

test('4. switching views 10 times in 4 s during playback leaves the audio untouched', async ({ page }) => {
  await fresh(page, '"bd hh sd hh"')
  // 1 cps: one onset every 0.25 s.
  await page.evaluate(() => window.__creamDebug!.setCps(1))
  await page.getByRole('button', { name: 'Play' }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.eventTimes.length)).toBeGreaterThan(4)
  await page.evaluate(() => {
    const w = window as unknown as { stopped: number; sample: ReturnType<typeof setInterval> }
    w.stopped = 0
    w.sample = setInterval(() => void (window.__creamDebug!.playing || w.stopped++), 10)
  })
  const start = await page.evaluate(() => window.__creamDebug!.audioTime)
  // Ten switches, 400 ms apart: by click and by shortcut, through every view.
  for (let i = 0; i < 10; i++) {
    const n = ((i + 1) % LABELS.length) + 1
    if (i % 2) await radio(page, LABELS[n - 1]).click()
    else await page.keyboard.press(`ControlOrMeta+${n}`)
    await expect(radio(page, LABELS[n - 1])).toHaveAttribute('aria-checked', 'true')
    await page.waitForTimeout(400)
  }
  const end = await page.evaluate(() => window.__creamDebug!.audioTime)
  expect(end - start).toBeGreaterThanOrEqual(3.9)
  // Wait until the audio clock is past the window, so every onset in it has been scheduled.
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.audioTime)).toBeGreaterThan(end + 0.5)
  const { stopped, times } = await page.evaluate(() => {
    const w = window as unknown as { stopped: number; sample: ReturnType<typeof setInterval> }
    clearInterval(w.sample)
    return { stopped: w.stopped, times: window.__creamDebug!.eventTimes }
  })
  expect(stopped).toBe(0)
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  const onsets = [...new Set(times.filter((t) => t >= start && t <= end).map((t) => t.toFixed(6)))].map(Number).sort((a, b) => a - b)
  // Evenly spaced on the quarter-cycle grid, with none missing: (end - start) / 0.25 onsets, give or take the edges.
  expect(onsets.length).toBeGreaterThanOrEqual(Math.floor((end - start) / 0.25))
  onsets.forEach((t, i) => expect(t - onsets[0]).toBeCloseTo(i * 0.25, 6))
  console.log(`${onsets.length} onsets over ${(end - start).toFixed(2)} s of audio time, 10 view switches`)
  await page.getByRole('button', { name: 'Stop' }).click()
})
