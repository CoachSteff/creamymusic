import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-023: the piano roll edits the code through one tree operation per drag or key, the code view shows it within
// one animation frame, a playing pattern swaps without stopping, and code the roll cannot show is read-only.

type Op = { op: string; id?: string; param?: string; value?: unknown; node?: { type: string } }

async function open(page: Page, code: string) {
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { pianoRoll: true }, sizes: { pianoRoll: 420 } }))
  }, code)
  await reloadStudio(page)
  await expect(page.getByTestId('panel-piano-roll')).toBeVisible()
}

const note = (page: Page, name: string, step: number) => page.getByRole('button', { name: `${name}, step ${step}`, exact: true })
const editorText = (page: Page) => page.evaluate(() => document.querySelector('.cm-content')!.textContent)
const gridOps = (page: Page) => page.evaluate(() => window.__creamDebug!.gridOps!() as Op[])

/** Records what .cm-content holds in the animation frame after each pointerup or arrow key on a note. */
async function watchFrames(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { frames: string[] }
    w.frames = []
    const record = (e: Event) => {
      if (!(e.target as Element).closest('.cm-note')) return
      if (e instanceof KeyboardEvent && !e.key.startsWith('Arrow')) return
      requestAnimationFrame(() => w.frames.push(document.querySelector('.cm-content')!.textContent!))
    }
    document.addEventListener('pointerup', record, true)
    document.addEventListener('keydown', record, true)
  })
}
const frames = (page: Page) => page.evaluate(() => (window as unknown as { frames: string[] }).frames)

/** Drags a note from its centre to the centre of the cell at (pitch, step), in small moves like a hand. */
async function dragTo(page: Page, from: ReturnType<typeof note>, pitch: number, step: number) {
  const target = page.locator(`[data-cell="${pitch}:${step}"]`)
  await from.scrollIntoViewIfNeeded()
  const a = (await from.boundingBox())!
  const b = (await target.boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 })
  await page.mouse.up()
}

test('the roll shows the notes of the code by pitch and step', async ({ page }) => {
  await open(page, '"c3 e3 g3 c4"')
  const roll = page.getByRole('group', { name: 'Piano roll, 4 steps, a#2 to d4' })
  await expect(roll.getByRole('button')).toHaveText(['', '', '', ''])
  for (const [name, step, pitch] of [['c3', 1, 48], ['e3', 2, 52], ['g3', 3, 55], ['c4', 4, 60]] as const)
    await expect(note(page, name, step)).toHaveAttribute('data-note', `${pitch}:${step - 1}`)

  // Typing in the code updates the roll.
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('"60 ~ 67 ~"')
  await expect(note(page, '67', 3)).toBeVisible()
  await expect(page.getByTestId('piano-roll').getByRole('button')).toHaveCount(2)
})

test('dragging a note in pitch, then in time, applies one operation each and the code shows it within one frame', async ({ page }) => {
  await open(page, '"c3 e3 g3 c4"')
  await watchFrames(page)

  await dragTo(page, note(page, 'e3', 2), 53, 1)
  await expect.poll(async () => (await frames(page)).length).toBe(1)
  expect((await frames(page))[0]).toBe('"c3 f3 g3 c4"')
  expect(await editorText(page)).toBe('"c3 f3 g3 c4"')
  let ops = await gridOps(page)
  expect(ops).toEqual([{ op: 'set-param', id: 'n2', param: 'value', value: 'f3' }])
  await expect(note(page, 'f3', 2)).toBeFocused()

  await dragTo(page, note(page, 'c4', 4), 60, 1)
  await expect.poll(async () => (await frames(page)).length).toBe(2)
  // Step 2 holds f3 in the only lane, so the note goes to a new lane; still one operation.
  expect((await frames(page))[1]).toBe('"c3 f3 g3 ~,\n ~ c4 ~ ~"'.replace(/\n/g, ''))
  ops = await gridOps(page)
  expect(ops).toHaveLength(2)
  expect(ops[1]).toMatchObject({ op: 'replace', node: { type: 'stack' } })

  // A drag back onto the same spot, or a click, changes nothing.
  await note(page, 'g3', 3).click()
  expect(await gridOps(page)).toHaveLength(2)

  // Each roll edit is one undo step in the editor, and the roll follows the undo.
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+z')
  expect(await editorText(page)).toBe('"c3 f3 g3 c4"')
  await expect(note(page, 'c4', 4)).toBeVisible()
})

test('a playing pattern hot-swaps without stopping', async ({ page }) => {
  await open(page, '"c3 e3 g3 ~"')
  await page.evaluate(() => window.__creamDebug!.setCps(1))
  await page.getByRole('button', { name: 'Play' }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.scheduled)).toBeGreaterThan(4)
  // Sample `playing` every 10 ms from here on.
  await page.evaluate(() => {
    const w = window as unknown as { stopped: number; sample: ReturnType<typeof setInterval> }
    w.stopped = 0
    w.sample = setInterval(() => void (window.__creamDebug!.playing || w.stopped++), 10)
  })

  // g3 (node n3) moves from step 3 to step 4: one operation on its lane, the note keeps its node id.
  await dragTo(page, note(page, 'g3', 3), 55, 3)
  await expect(page.locator('.cm-content')).toHaveText('"c3 e3 ~ g3"')
  const ops = await gridOps(page)
  expect(ops).toHaveLength(1)
  expect(ops[0]).toMatchObject({ op: 'replace', node: { type: 'seq' } })
  // The moved note is heard on its new step, three quarters into the cycle that c3 (n1) starts, without a restart.
  const late = () => page.evaluate(() => {
    const marks = window.__creamDebug!.marks()
    const cycle = marks.filter((m) => m.nodeId === 'n1').map((m) => m.time)
    return marks.some((m) => m.nodeId === 'n3' && cycle.some((t) => Math.abs(m.time - t - 0.75) < 0.001))
  })
  await expect.poll(late, { timeout: 5000 }).toBe(true)
  const { stopped, times } = await page.evaluate(() => {
    const w = window as unknown as { stopped: number; sample: ReturnType<typeof setInterval> }
    clearInterval(w.sample)
    return { stopped: w.stopped, times: window.__creamDebug!.eventTimes }
  })
  expect(stopped).toBe(0)
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  // Onsets stay on the quarter-cycle grid (0.25 s at 1 cps), with no gap longer than the rest where the swap happened.
  const distinct = [...new Set(times.map((t) => t.toFixed(4)))].map(Number).sort((a, b) => a - b)
  const gaps = distinct.slice(1).map((t, i) => t - distinct[i])
  expect(Math.max(...gaps)).toBeLessThan(0.51)
  for (const g of gaps) expect(Math.abs(g / 0.25 - Math.round(g / 0.25))).toBeLessThan(0.01)
  await page.getByRole('button', { name: 'Stop' }).click()
})

test('arrow keys move the selected note, Shift moves it an octave', async ({ page }) => {
  await open(page, '"c3 ~ e3 ~"')
  await watchFrames(page)
  await page.getByRole('region', { name: 'Piano roll content' }).focus()
  await page.keyboard.press('Tab')
  await expect(note(page, 'c3', 1)).toBeFocused()

  const steps: [string, string, string][] = [
    ['ArrowUp', '"c#3 ~ e3 ~"', 'c#3, step 1'],
    ['ArrowRight', '"~ c#3 e3 ~"', 'c#3, step 2'],
    ['Shift+ArrowUp', '"~ c#4 e3 ~"', 'c#4, step 2'],
    ['Shift+ArrowDown', '"~ c#3 e3 ~"', 'c#3, step 2'],
    ['ArrowDown', '"~ c3 e3 ~"', 'c3, step 2'],
    ['ArrowLeft', '"c3 ~ e3 ~"', 'c3, step 1'],
  ]
  for (const [i, [key, code, name]] of steps.entries()) {
    await page.keyboard.press(key)
    await expect(page.getByRole('button', { name, exact: true })).toBeFocused()
    expect(await editorText(page)).toBe(code)
    expect(await gridOps(page)).toHaveLength(i + 1)
    await expect.poll(async () => (await frames(page))[i]).toBe(code)
  }
  // At the start of the cycle Left is refused with a reason, and nothing is applied.
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('panel-piano-roll').getByRole('status')).toHaveText(/cannot move to step 0/)
  expect(await gridOps(page)).toHaveLength(steps.length)
  // Tab goes on to the next note.
  await page.keyboard.press('Tab')
  await expect(note(page, 'e3', 3)).toBeFocused()
})

test('a note written with ? stays editable and keeps its ? (B-114)', async ({ page }) => {
  await open(page, '"c3? e3 g3?0.25 c4"')
  await expect(page.getByTestId('roll-readonly')).toHaveCount(0)
  const random = (name: string, step: number) => page.getByRole('button', { name: `${name}, step ${step}, plays at random`, exact: true })
  await expect(random('c3', 1)).toHaveAttribute('data-random', 'true')
  await expect(note(page, 'e3', 2)).not.toHaveAttribute('data-random', /.*/)
  // Up a semitone, then right a step: the note takes its ? along.
  await random('c3', 1).focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => editorText(page)).toBe('"c#3? e3 g3?0.25 c4"')
  await random('c#3', 1).focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => editorText(page)).toBe('"~ e3 g3?0.25 c4,\n ~ c#3? ~ ~"'.replace(/\n/g, ''))
  expect((await gridOps(page)).map((o) => o.op)).toEqual(['set-param', 'replace'])
  await expect(random('c#3', 2)).toBeVisible()
})

// B-103: a click on an empty cell adds a note, Delete or Backspace removes the selected one, and a note's right end
// (or Shift+Right and Shift+Left) sets how many steps it lasts; each is one operation and one undo step.

const undo = async (page: Page) => {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+z')
}

test('a click on an empty cell adds a note and Delete removes it, one operation and one undo step each', async ({ page }) => {
  await open(page, '"c3 ~ e3 ~"')
  await page.locator('[data-cell="50:1"]').click()
  await expect.poll(() => editorText(page)).toBe('"c3 d3 e3 ~"')
  expect(await gridOps(page)).toEqual([{ op: 'replace', id: 'n2', node: { id: 'n2', type: 'atom', value: 'd3' } }])
  await expect(note(page, 'd3', 2)).toBeFocused()
  await expect(page.getByTestId('panel-piano-roll').getByRole('status')).toHaveText('Added d3, step 2.')

  await page.keyboard.press('Delete')
  await expect.poll(() => editorText(page)).toBe('"c3 ~ e3 ~"')
  expect(await gridOps(page)).toHaveLength(2)
  expect((await gridOps(page))[1]).toEqual({ op: 'replace', id: 'n2', node: { id: 'n2', type: 'silence' } })
  // The focus goes on to the next note.
  await expect(note(page, 'e3', 3)).toBeFocused()
  await page.keyboard.press('Backspace')
  await expect.poll(() => editorText(page)).toBe('"c3 ~ ~ ~"')
  expect(await gridOps(page)).toHaveLength(3)
  await expect(note(page, 'c3', 1)).toBeFocused()

  // Each is one undo step.
  await undo(page)
  expect(await editorText(page)).toBe('"c3 ~ e3 ~"')
  await page.keyboard.press('ControlOrMeta+z')
  expect(await editorText(page)).toBe('"c3 d3 e3 ~"')
  await page.keyboard.press('ControlOrMeta+z')
  expect(await editorText(page)).toBe('"c3 ~ e3 ~"')
  await expect(page.getByTestId('piano-roll').getByRole('button')).toHaveCount(2)
})

test("dragging a note's right end lengthens it, written as @, in one operation and one undo step", async ({ page }) => {
  await open(page, '"c3 ~ e3 ~"')
  const c3 = note(page, 'c3', 1)
  const end = c3.locator('.cm-note-end')
  const a = (await end.boundingBox())!
  const b = (await page.locator('[data-cell="48:1"]').boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => editorText(page)).toBe('"c3@2 e3 ~"')
  const ops = await gridOps(page)
  expect(ops).toHaveLength(1)
  expect(ops[0]).toMatchObject({ op: 'replace', node: { type: 'seq' } })
  const long = page.getByRole('button', { name: 'c3, step 1, 2 steps', exact: true })
  await expect(long).toHaveAttribute('data-length', '2')
  await expect(long).toBeFocused()
  // The note covers both steps.
  const box = (await long.boundingBox())!
  const second = (await page.locator('[data-cell="48:1"]').boundingBox())!
  expect(box.x + box.width).toBeGreaterThan(second.x + second.width / 2)

  // Dragging the body still moves the note, with its length.
  const body = (await long.boundingBox())!
  const row = (await page.locator('[data-cell="50:0"]').boundingBox())!
  await page.mouse.move(body.x + body.width / 4, body.y + body.height / 2)
  await page.mouse.down()
  await page.mouse.move(body.x + body.width / 4, row.y + row.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => editorText(page)).toBe('"d3@2 e3 ~"')
  expect(await gridOps(page)).toHaveLength(2)

  await undo(page)
  expect(await editorText(page)).toBe('"c3@2 e3 ~"')
  await page.keyboard.press('ControlOrMeta+z')
  expect(await editorText(page)).toBe('"c3 ~ e3 ~"')
  await expect(note(page, 'c3', 1)).toHaveAttribute('data-length', '1')
})

test('Shift+Right and Shift+Left lengthen and shorten the selected note', async ({ page }) => {
  await open(page, '"c3 ~ ~ e3"')
  await note(page, 'c3', 1).focus()
  await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(() => editorText(page)).toBe('"c3@2 ~ e3"')
  await expect(page.getByRole('button', { name: 'c3, step 1, 2 steps', exact: true })).toBeFocused()
  await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(() => editorText(page)).toBe('"c3@3 e3"')
  await expect(page.getByTestId('panel-piano-roll').getByRole('status')).toHaveText('c3 now lasts 3 steps.')
  await page.keyboard.press('Shift+ArrowLeft')
  await expect.poll(() => editorText(page)).toBe('"c3@2 ~ e3"')
  expect(await gridOps(page)).toHaveLength(3)
  await page.keyboard.press('Shift+ArrowLeft')
  await expect.poll(() => editorText(page)).toBe('"c3 ~ ~ e3"')
  // One step is the shortest: refused with a reason, nothing applied.
  await page.keyboard.press('Shift+ArrowLeft')
  await expect(page.getByTestId('panel-piano-roll').getByRole('status')).toHaveText('A note lasts at least one step.')
  expect(await gridOps(page)).toHaveLength(4)
  await undo(page)
  expect(await editorText(page)).toBe('"c3@2 ~ e3"')
})

// One test per case, so each case's two page loads get the whole test budget under machine load (B-100).
for (const [code, reason] of [
  ['"c3 bd e3 g3"', /^Read only bd is not a note/],
  ['"<c3 e3> g3 a3 b3"', /^Read only Alternation/],
  // Polymeter opens since B-104, up to 64 steps on the least common multiple of its layers.
  ['"c3*5, c2*16"', /\(polymeter\) on 80 steps; the piano roll shows up to 64\.$/],
  ['"c3@1.5 e3"', /whole number of steps/],
  ['"c3 e3, c3 g3"', /c3 plays twice on step 1/],
] as const) {
  test(`code the roll cannot show opens read-only with a one-line reason and is never rewritten: ${code}`, async ({ page }) => {
    await open(page, code)
    const readonly = page.getByTestId('roll-readonly')
    await expect(readonly).toHaveText(reason)
    await expect(readonly).not.toContainText('undefined')
    await expect(page.getByTestId('piano-roll')).toHaveCount(0)
    expect(await editorText(page)).toBe(code)
  })
}
