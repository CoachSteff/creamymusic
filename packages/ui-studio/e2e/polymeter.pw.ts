import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-104: layers of different step counts (polymeter) open in the step grid and the piano roll on the least common
// multiple of their steps, a coarser layer with longer cells; each edit is one operation that keeps every layer's
// own step count. A 64-step roll scrolls sideways and keeps the playhead in view.

type Op = { op: string; id?: string; param?: string; value?: unknown }

async function open(page: Page, code: string, panel: 'grid' | 'pianoRoll') {
  await openStudio(page)
  await page.evaluate(([c, p]) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { [p]: true }, sizes: { [p]: 420 } }))
  }, [code, panel])
  await reloadStudio(page)
  await expect(page.getByTestId(panel === 'grid' ? 'panel-step-grid' : 'panel-piano-roll')).toBeVisible()
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const editorText = (page: Page) => page.evaluate(() => document.querySelector('.cm-content')!.textContent)
const gridOps = (page: Page) => page.evaluate(() => window.__creamDebug!.gridOps!() as Op[])
const width = async (page: Page, name: string) => (await button(page, name).boundingBox())!.width

test('the grid shows bd*4, hh*8 on 8 columns with bd cells twice as long, and a click is one operation', async ({ page }) => {
  await open(page, '"bd*4, hh*8"', 'grid')
  const grid = page.getByRole('grid', { name: 'Step grid, 8 steps, polymeter' })
  await expect(grid.getByRole('rowheader')).toHaveText(['bd', 'hh'])
  await expect(grid.getByRole('row').nth(1).getByRole('button')).toHaveCount(4)
  await expect(grid.getByRole('row').nth(2).getByRole('button')).toHaveCount(8)
  // A bd cell spans two hh cells and the gap between them.
  const [bd, hh] = [await width(page, 'bd, step 1 of 4'), await width(page, 'hh, step 1 of 8')]
  expect(bd).toBeGreaterThan(hh * 2)
  expect(bd).toBeLessThan(hh * 2 + 8)
  const bd2 = (await button(page, 'bd, step 2 of 4').boundingBox())!
  const hh3 = (await button(page, 'hh, step 3 of 8').boundingBox())!
  expect(Math.abs(bd2.x - hh3.x)).toBeLessThan(1)

  await button(page, 'bd, step 2 of 4').click()
  await expect.poll(() => editorText(page)).toBe('"bd ~ bd bd, hh*8"')
  await button(page, 'hh, step 3 of 8').click()
  await expect.poll(() => editorText(page)).toBe('"bd ~ bd bd, hh hh ~ hh hh hh hh hh"')
  const ops = await gridOps(page)
  expect(ops.map((o) => o.op)).toEqual(['replace', 'replace'])
  await expect(button(page, 'bd, step 2 of 4')).toHaveAttribute('aria-pressed', 'false')

  // Arrows move by the row's own cells: Right goes to bd's next cell, Down to the hh cell under its start.
  await button(page, 'bd, step 1 of 4').focus()
  await page.keyboard.press('ArrowRight')
  await expect(button(page, 'bd, step 2 of 4')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(button(page, 'hh, step 3 of 8')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(button(page, 'hh, step 4 of 8')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(button(page, 'bd, step 2 of 4')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(() => editorText(page)).toBe('"bd bd bd bd, hh hh ~ hh hh hh hh hh"')
})

test('the grid shows bd(3,8), hh*6 on 24 columns, and turning a euclid step off keeps its 8 steps', async ({ page }) => {
  await open(page, '"bd(3,8), hh*6"', 'grid')
  await expect(page.getByRole('grid', { name: 'Step grid, 24 steps, polymeter' })).toBeVisible()
  await expect(button(page, 'bd, step 4 of 8')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'hh, step 6 of 6')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'bd, step 4 of 8').click()
  await expect.poll(() => editorText(page)).toBe('"bd ~ ~ ~ ~ ~ bd ~, hh*6"')
  expect(await gridOps(page)).toHaveLength(1)
})

test('the roll shows c3 e3 g3, c2 g2 on 6 steps, and a key moves a note by its own layer', async ({ page }) => {
  await open(page, '"c3 e3 ~, c2 g2"', 'pianoRoll')
  await expect(page.getByRole('group', { name: /^Piano roll, 6 steps/ })).toBeVisible()
  await expect(button(page, 'c3, step 1, 2 steps')).toBeVisible()
  await expect(button(page, 'c2, step 1, 3 steps')).toBeVisible()
  await expect(button(page, 'g2, step 4, 3 steps')).toBeVisible()

  // Shift+Right lengthens e3 by one step of its layer (2 roll steps).
  await button(page, 'e3, step 3, 2 steps').focus()
  await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(() => editorText(page)).toBe('"c3 e3@2, c2 g2"')
  await expect(button(page, 'e3, step 3, 4 steps')).toBeFocused()
  // Up moves c2 a semitone: one set-param.
  await button(page, 'c2, step 1, 3 steps').focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => editorText(page)).toBe('"c3 e3@2, c#2 g2"')
  const ops = await gridOps(page)
  expect(ops).toHaveLength(2)
  expect(ops[1]).toMatchObject({ op: 'set-param', param: 'value', value: 'c#2' })
  // Right moves g2 by 3 roll steps, off the cycle: refused with a reason.
  await button(page, 'g2, step 4, 3 steps').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('panel-piano-roll').getByRole('status')).toHaveText('The cycle has steps 1 to 6; a note cannot move to step 7.')
  expect(await gridOps(page)).toHaveLength(2)
})

test('a polymeter over the roll\'s 64 steps opens read-only with the limit named', async ({ page }) => {
  await open(page, '"c3*5, c2*16"', 'pianoRoll')
  await expect(page.getByTestId('roll-readonly')).toHaveText(
    'Read only Rows of 5 and 16 steps play at once (polymeter) on 80 steps; the piano roll shows up to 64.',
  )
})

const NAMES = ['c', 'd', 'e', 'f', 'g', 'a', 'b']
const SIXTY_FOUR = `"${Array.from({ length: 64 }, (_, i) => `${NAMES[i % 7]}${3 + Math.floor((i % 14) / 7)}`).join(' ')}"`

test('a 64-step roll scrolls sideways and keeps the playhead in view while it plays', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 })
  await open(page, SIXTY_FOUR, 'pianoRoll')
  await expect(page.getByRole('group', { name: /^Piano roll, 64 steps/ })).toBeVisible()
  const scroll = page.getByTestId('roll-scroll')
  const sizes = await scroll.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
  expect(sizes.scroll).toBeGreaterThan(sizes.client * 1.2)
  // Scrolled by hand, the last note can be reached and edited.
  await scroll.evaluate((el) => (el.scrollLeft = el.scrollWidth))
  await expect(page.getByTestId('roll-playhead')).toHaveCount(0)
  await button(page, 'c4, step 64').click()
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => editorText(page)).toMatch(/ c#4"$/)

  await page.evaluate(() => window.__creamDebug!.setCps(1))
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Enter')
  await expect(page.getByTestId('roll-playhead')).toHaveCount(1)
  // B-225: sampled by time, every 20 ms for 2.2 cycles, not once per animation frame: a loaded browser draws only a
  // few frames a second, so a frame count measured the machine, not the roll. A timer task runs between React's
  // commits, so each sample sees a playhead and a scroll position from the same render.
  const samples = await page.evaluate(
    () =>
      new Promise<{ t: number; step: number; inView: boolean; scrollLeft: number }[]>((done) => {
        const out: { t: number; step: number; inView: boolean; scrollLeft: number }[] = []
        const start = performance.now()
        const sample = () => {
          const box = document.querySelector<HTMLElement>('[data-testid="roll-scroll"]')!
          const mark = document.querySelector<HTMLElement>('[data-testid="roll-playhead"]')
          const t = performance.now() - start
          if (mark) {
            const [b, m] = [box.getBoundingClientRect(), mark.getBoundingClientRect()]
            out.push({ t, step: Number(mark.dataset.step), inView: m.left >= b.left - 1 && m.right <= b.right + 1, scrollLeft: box.scrollLeft })
          }
          if (t < 2200) setTimeout(sample, 20)
          else done(out)
        }
        sample()
      }),
  )
  await page.keyboard.press('Control+.')
  // The samples cover the two cycles, and in every one of them the playhead is inside the visible part.
  expect(samples[samples.length - 1].t - samples[0].t).toBeGreaterThanOrEqual(2000)
  expect(samples.filter((s) => !s.inView)).toEqual([])
  const steps = new Set(samples.map((s) => s.step))
  expect([...steps].some((s) => s < 16)).toBe(true)
  expect([...steps].some((s) => s >= 48)).toBe(true)
  // The roll scrolled both ways to follow it: to the end of the cycle and back to its start.
  const lefts = samples.map((s) => s.scrollLeft)
  expect(Math.max(...lefts)).toBeGreaterThan(0)
  expect(lefts.some((l, i) => i > 0 && l < lefts[i - 1])).toBe(true)
  await expect(page.getByTestId('roll-playhead')).toHaveCount(0)
})

// B-216: a sound at two step counts (hh in a layer of 4 and one of 8) keeps the grid drawn in the canvas. The other
// rows stay editable; hh's rows are drawn read only under them, with the reason above.
test('one sound at two step counts keeps every row drawn, only its rows read only with the reason above', async ({ page }) => {
  await open(page, '"bd hh sd hh, ~ cp bd cp"', 'grid')
  await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Step grid' }).click()
  const canvas = page.getByTestId('panel-code')
  await expect(canvas.getByRole('region', { name: 'Step grid view', exact: true })).toBeVisible()
  await expect(canvas.getByRole('grid', { name: 'Step grid, 4 steps' }).getByRole('rowheader')).toHaveText(['bd', 'hh', 'sd', 'cp'])

  // Live coding: a layer of hh at 8 steps is added in the code view, then the grid is shown again.
  await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Code' }).click()
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type(', hh*8')
  await expect.poll(() => editorText(page)).toBe('"bd hh sd hh, ~ cp bd cp, hh*8"')
  await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Step grid' }).click()

  const grid = canvas.getByRole('grid', { name: 'Step grid, 8 steps, polymeter' })
  await expect(grid.getByRole('rowheader')).toHaveText(['bd', 'sd', 'cp'])
  await expect(canvas.getByTestId('grid-readonly')).toHaveCount(0)
  const fixed = canvas.getByTestId('grid-readonly-rows')
  const reason = fixed.locator('.cm-grid-readonly')
  await expect(reason).toHaveText(/^Read only hh plays in layers of 4 and 8 steps \(polymeter\)/)
  const table = fixed.getByRole('table', { name: 'Read-only rows' })
  await expect(table.getByRole('rowheader')).toHaveText(['hh', 'hh'])
  await expect(table.getByRole('row').nth(0).getByRole('cell')).toHaveCount(4)
  await expect(table.getByRole('row').nth(1).getByRole('cell')).toHaveCount(8)
  await expect(table.getByRole('cell', { name: 'hh, step 2 of 4, plays', exact: true })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'hh, step 1 of 4, rests', exact: true })).toBeVisible()
  await expect(table.getByRole('button')).toHaveCount(0)
  // The reason sits above the read-only rows, and those sit under the editable grid.
  const [g, r, t] = [await grid.boundingBox(), await reason.boundingBox(), await table.boundingBox()]
  expect(r!.y).toBeGreaterThanOrEqual(g!.y + g!.height)
  expect(t!.y).toBeGreaterThanOrEqual(r!.y + r!.height)
  // A read-only hh cell lines up with the editable column it covers.
  const hh8 = (await table.getByRole('cell', { name: 'hh, step 3 of 8, plays', exact: true }).boundingBox())!
  const bd2 = (await button(page, 'bd, step 2 of 4').boundingBox())!
  expect(Math.abs(hh8.x - bd2.x)).toBeLessThan(1)

  // An editable row still takes a click, as one operation, and leaves hh as written.
  await button(page, 'sd, step 1 of 4').click()
  await expect.poll(() => editorText(page)).toBe('"bd hh sd hh, sd cp bd cp, hh*8"')
  expect((await gridOps(page)).map((o) => o.op)).toEqual(['replace'])
  await expect(button(page, 'sd, step 1 of 4')).toHaveAttribute('aria-pressed', 'true')
  await expect(table.getByRole('rowheader')).toHaveText(['hh', 'hh'])
})
