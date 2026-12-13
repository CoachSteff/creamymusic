import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-022: the step grid edits the code through one tree operation per click, the code view shows it within one
// animation frame, a playing pattern swaps without stopping, and the grid works from the keyboard.

type Op = { op: string; node?: { id: string; type: string; children?: { id: string; type: string; value?: unknown }[] } }

async function open(page: Page, code: string) {
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { grid: true } }))
  }, code)
  await reloadStudio(page)
  await expect(page.getByTestId('panel-step-grid')).toBeVisible()
}

const cell = (page: Page, sound: string, step: number) => page.getByRole('button', { name: `${sound}, step ${step}`, exact: true })
const editorText = (page: Page) => page.evaluate(() => window.__creamDebug && document.querySelector('.cm-content')!.textContent)
const gridOps = (page: Page) => page.evaluate(() => window.__creamDebug!.gridOps!() as Op[])
/** The editor's text as .cm-content shows it: lines are elements, so the newlines are not in textContent. */
const shown = (code: string) => code.replace(/\n/g, '')

test('the grid shows the code as rows per sound', async ({ page }) => {
  await open(page, '"bd hh sd hh"')
  const grid = page.getByRole('grid', { name: 'Step grid, 4 steps' })
  await expect(grid.getByRole('rowheader')).toHaveText(['bd', 'hh', 'sd'])
  const pressed = async (sound: string) =>
    Promise.all([1, 2, 3, 4].map((s) => cell(page, sound, s).getAttribute('aria-pressed')))
  expect(await pressed('bd')).toEqual(['true', 'false', 'false', 'false'])
  expect(await pressed('hh')).toEqual(['false', 'true', 'false', 'true'])
  expect(await pressed('sd')).toEqual(['false', 'false', 'true', 'false'])

  // Typing in the code updates the grid.
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('"bd*8"')
  await expect(page.getByRole('grid', { name: 'Step grid, 8 steps' }).getByRole('rowheader')).toHaveText(['bd'])
})

test('a click applies one operation and the code shows it within one animation frame', async ({ page }) => {
  await open(page, '"bd hh sd hh"')
  // A capture listener runs before React's handler; the frame it asks for comes after the click is handled
  // and before the next paint. Whatever .cm-content holds then is what the user sees in that frame.
  await page.evaluate(() => {
    const w = window as unknown as { frames: { text: string; ms: number }[] }
    w.frames = []
    document.addEventListener('click', (e) => {
      if (!(e.target as Element).closest('.cm-cell')) return
      const t0 = performance.now()
      requestAnimationFrame(() => w.frames.push({ text: document.querySelector('.cm-content')!.textContent!, ms: performance.now() - t0 }))
    }, true)
  })
  const frames = () => page.evaluate(() => (window as unknown as { frames: { text: string; ms: number }[] }).frames)

  await cell(page, 'bd', 2).click()
  await expect.poll(async () => (await frames()).length).toBe(1)
  const first = '"bd hh sd hh,\n ~ bd ~ ~"'
  expect((await frames())[0].text).toBe(shown(first))
  expect(await editorText(page)).toBe(shown(first))
  let ops = await gridOps(page)
  expect(ops).toHaveLength(1)
  expect(ops[0]).toMatchObject({ op: 'replace', node: { type: 'stack' } })
  await expect(cell(page, 'bd', 2)).toHaveAttribute('aria-pressed', 'true')

  await cell(page, 'bd', 1).click()
  await expect.poll(async () => (await frames()).length).toBe(2)
  const second = '"~ hh sd hh,\n ~ bd ~ ~"'
  expect((await frames())[1].text).toBe(shown(second))
  ops = await gridOps(page)
  expect(ops).toHaveLength(2)
  expect(ops[1]).toMatchObject({ op: 'replace', node: { type: 'silence' } })
  console.log(`code view updated in the frame after the click: ${(await frames()).map((f) => f.ms.toFixed(1)).join(' ms, ')} ms`)

  // Each grid edit is one undo step in the editor, and the grid follows the undo.
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+z')
  expect(await editorText(page)).toBe(shown(first))
  await expect(cell(page, 'bd', 1)).toHaveAttribute('aria-pressed', 'true')
})

test('a playing pattern hot-swaps without stopping', async ({ page }) => {
  await open(page, '"bd hh sd hh"')
  await page.evaluate(() => window.__creamDebug!.setCps(1))
  await page.getByRole('button', { name: 'Play' }).click()
  // Playing, with its first events out, before the swap: states, not a count within the poll's 5 s, which a loaded
  // machine's audio start could eat (B-237).
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.playing)).toBe(true)
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.scheduled)).toBeGreaterThan(0)
  // Sample `playing` every 10 ms from here on.
  await page.evaluate(() => {
    const w = window as unknown as { stopped: number; sample: ReturnType<typeof setInterval> }
    w.stopped = 0
    w.sample = setInterval(() => void (window.__creamDebug!.playing || w.stopped++), 10)
  })
  const before = await page.evaluate(() => window.__creamDebug!.scheduled)

  await cell(page, 'bd', 2).click()
  const ops = await gridOps(page)
  const lane = ops[0].node!.children!.at(-1) as unknown as { children: { id: string; type: string }[] }
  const added = lane.children[1]
  expect(added).toMatchObject({ type: 'atom' })
  // The new step is heard: the scheduler marks events of the new node, without a restart.
  await expect.poll(() => page.evaluate((id) => window.__creamDebug!.marks().some((m) => m.nodeId === id), added.id), { timeout: 5000 }).toBe(true)
  const after = await page.evaluate(() => window.__creamDebug!.scheduled)
  expect(after).toBeGreaterThan(before)
  const { stopped, times } = await page.evaluate(() => {
    const w = window as unknown as { stopped: number; sample: ReturnType<typeof setInterval> }
    clearInterval(w.sample)
    return { stopped: w.stopped, times: window.__creamDebug!.eventTimes }
  })
  expect(stopped).toBe(0)
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  // Onsets stay on the quarter-cycle grid (0.25 s at 1 cps), with no gap where the swap happened.
  const distinct = [...new Set(times.map((t) => t.toFixed(4)))].map(Number).sort((a, b) => a - b)
  const gaps = distinct.slice(1).map((t, i) => t - distinct[i])
  expect(Math.max(...gaps)).toBeLessThan(0.26)
  await page.getByRole('button', { name: 'Stop' }).click()
})

test('the grid is keyboard operable: arrows move, Home and End jump, Space toggles', async ({ page }) => {
  await open(page, '"bd ~ sd ~, hh hh hh hh"')
  const grid = page.getByRole('grid')
  await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1)
  await page.getByRole('region', { name: 'Step grid content' }).focus()
  await page.keyboard.press('Tab')
  await expect(cell(page, 'bd', 1)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(cell(page, 'bd', 2)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(cell(page, 'sd', 2)).toBeFocused()
  await page.keyboard.press('End')
  await expect(cell(page, 'sd', 4)).toBeFocused()
  await page.keyboard.press('Home')
  await expect(cell(page, 'sd', 1)).toBeFocused()
  await page.keyboard.press('ControlOrMeta+End')
  await expect(cell(page, 'hh', 4)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(cell(page, 'hh', 4)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(cell(page, 'sd', 4)).toBeFocused()

  await page.keyboard.press('Space')
  await expect(cell(page, 'sd', 4)).toHaveAttribute('aria-pressed', 'true')
  expect(await gridOps(page)).toHaveLength(1)
  expect(await editorText(page)).toBe(shown('"bd ~ sd sd,\n hh hh hh hh"'))
  // Focus stays on the cell, and Space turns it off again.
  await expect(cell(page, 'sd', 4)).toBeFocused()
  await page.keyboard.press('Space')
  await expect(cell(page, 'sd', 4)).toHaveAttribute('aria-pressed', 'false')
  expect(await gridOps(page)).toHaveLength(2)
  await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1)
})

test('a row can be added, and its first step starts a new lane', async ({ page }) => {
  await open(page, '"bd ~ sd ~"')
  await page.getByRole('textbox', { name: 'Sound' }).fill('cp')
  await page.getByRole('button', { name: 'Add row' }).click()
  await expect(page.getByRole('rowheader')).toHaveText(['bd', 'sd', 'cp'])
  await cell(page, 'cp', 3).click()
  expect(await editorText(page)).toBe(shown('"bd ~ sd ~,\n ~ ~ cp ~"'))
  // Turning the last step of a row off keeps the row, so it can be turned on again.
  await cell(page, 'cp', 3).click()
  await expect(page.getByRole('rowheader')).toHaveText(['bd', 'sd', 'cp'])
})

test('a step written with ? stays editable and keeps its ? (B-114)', async ({ page }) => {
  await open(page, '"bd? ~ sd?0.25 ~, hh*4"')
  await expect(page.getByTestId('grid-readonly')).toHaveCount(0)
  const random = (sound: string, step: number) => page.getByRole('button', { name: `${sound}, step ${step}, plays at random`, exact: true })
  await expect(random('bd', 1)).toHaveAttribute('aria-pressed', 'true')
  await expect(random('bd', 1)).toHaveAttribute('data-random', 'true')
  await expect(random('sd', 3)).toHaveAttribute('aria-pressed', 'true')
  // Another step of the row: the ? steps keep theirs.
  await cell(page, 'bd', 2).click()
  await expect.poll(() => editorText(page)).toBe(shown('"bd? bd sd?0.25 ~,\n hh*4"'))
  // A ? step turned off becomes a plain rest.
  await random('sd', 3).click()
  await expect.poll(() => editorText(page)).toBe(shown('"bd? bd ~ ~,\n hh*4"'))
  expect((await gridOps(page)).map((o) => o.op)).toEqual(['replace', 'replace'])
  await expect(page.getByTestId('grid-readonly')).toHaveCount(0)
})

// One test per case, so each case's two page loads get the whole test budget under machine load (B-100).
for (const [code, reason] of [
  ['"<bd sd> hh hh hh"', /^Read only Alternation/],
  ['"<bd <sd cp>> ~ ~ ~"', /^Read only Nested alternation/],
  // Polymeter opens since B-104, up to 64 steps on the least common multiple of its layers.
  ['"bd*5, hh*16"', /\(polymeter\) on 80 steps; the grid shows up to 64\.$/],
  ['"<bd*2 bd*4>"', /patterned argument/],
  ['"bd sd [hh hh] cp"', /subdivided step/],
] as const) {
  test(`code the grid cannot show opens read-only with a one-line reason and is never rewritten: ${code}`, async ({ page }) => {
    await open(page, code)
    await expect(page.getByTestId('grid-readonly')).toHaveText(reason)
    await expect(page.getByRole('grid')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /step \d+$/ })).toHaveCount(0)
    expect(await editorText(page)).toBe(code)
  })
}
