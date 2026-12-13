import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-077: the arpeggiator panel shows the arp in the code with the B-016 knobs and a mode selector, every change
// writes one tree operation and the code view shows it within one animation frame, and an arp built in the panel
// plays the same events over 4 cycles as the same arp written in the code.

type Op = { op: string; id?: string; param?: string; value?: unknown; node?: { type: string } }

async function open(page: Page, code: string) {
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { arp: true }, sizes: { arp: 240 } }))
  }, code)
  await reloadStudio(page)
  await expect(page.getByTestId('panel-arp')).toBeVisible()
}

const panel = (page: Page) => page.getByTestId('panel-arp')
const knob = (page: Page, name: string) => panel(page).getByRole('slider', { name })
const mode = (page: Page) => panel(page).getByRole('combobox', { name: 'Mode' })
const editorText = (page: Page) => page.evaluate(() => document.querySelector('.cm-content')!.textContent)
const gridOps = (page: Page) => page.evaluate(() => window.__creamDebug!.gridOps!() as Op[])
const played = (page: Page) => page.evaluate(() => window.__creamDebug!.playedEvents!(4))

/** Records what .cm-content holds in the animation frame after each change in the panel. */
async function watchFrames(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { frames: string[] }
    w.frames = []
    const record = (e: Event) => {
      if (!(e.target as Element).closest('[data-testid="arp-panel"]')) return
      if (e instanceof KeyboardEvent && !e.key.startsWith('Arrow')) return
      requestAnimationFrame(() => w.frames.push(document.querySelector('.cm-content')!.textContent!))
    }
    document.addEventListener('change', record, true)
    document.addEventListener('keydown', record, true)
  })
}
const frames = (page: Page) => page.evaluate(() => (window as unknown as { frames: string[] }).frames)

test('the panel shows the arp of the code', async ({ page }) => {
  await open(page, '"[c,e,g]^arp(up,2,8,1/2)"')
  await expect(mode(page)).toHaveValue('up')
  await expect(knob(page, 'Octaves')).toHaveAttribute('aria-valuetext', '2 octaves')
  await expect(knob(page, 'Rate')).toHaveAttribute('aria-valuetext', '8 per cycle')
  await expect(knob(page, 'Gate')).toHaveAttribute('aria-valuetext', '50%')
  await expect(knob(page, 'Seed')).toHaveCount(0)

  // Typing in the code updates the panel.
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('"[c,e]^arp(as-played,4,3/2,1)"')
  await expect(mode(page)).toHaveValue('as-played')
  await expect(knob(page, 'Octaves')).toHaveAttribute('aria-valuetext', '4 octaves')
  await expect(knob(page, 'Rate')).toHaveAttribute('aria-valuetext', '3/2 per cycle')
  await expect(knob(page, 'Gate')).toHaveAttribute('aria-valuetext', '100%')
})

test('each change writes one operation and the code shows it within one animation frame', async ({ page }) => {
  await open(page, '"[c,e,g]^arp(up,2,8,1/2)"')
  await watchFrames(page)

  await mode(page).selectOption('down')
  await expect.poll(async () => (await frames(page)).length).toBe(1)
  await knob(page, 'Octaves').focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => (await frames(page)).length).toBe(2)
  await knob(page, 'Rate').focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => (await frames(page)).length).toBe(3)
  await knob(page, 'Gate').focus()
  await page.keyboard.press('ArrowDown')
  await expect.poll(async () => (await frames(page)).length).toBe(4)
  await mode(page).selectOption('random')
  await expect.poll(async () => (await frames(page)).length).toBe(5)
  await knob(page, 'Seed').focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => (await frames(page)).length).toBe(6)

  expect((await gridOps(page)).map((o) => [o.op, o.param, o.value])).toEqual([
    ['set-param', 'mode', 'down'],
    ['set-param', 'octaves', 3],
    ['set-param', 'rate', '12'],
    ['set-param', 'gate', '9/20'],
    ['set-param', 'mode', 'random'],
    ['set-param', 'seed', 1],
  ])
  expect(await frames(page)).toEqual([
    '"[c, e, g]^arp(down,2,8,1/2)"',
    '"[c, e, g]^arp(down,3,8,1/2)"',
    '"[c, e, g]^arp(down,3,12,1/2)"',
    '"[c, e, g]^arp(down,3,12,9/20)"',
    '"[c, e, g]^arp(random,3,12,9/20)"',
    '"[c, e, g]^arp(random,3,12,9/20,1)"',
  ])

  // End moves Octaves to 4, one more operation; a key past the end of the travel changes nothing and writes none.
  await knob(page, 'Octaves').focus()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowUp')
  expect(await gridOps(page)).toHaveLength(7)
})

test('an arp built in the panel plays the same events over 4 cycles as the arp written in code', async ({ page }) => {
  await open(page, '"[c,e,g] [d,f,a]"')
  await page.getByRole('button', { name: 'Play' }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.playing)).toBe(true)

  await panel(page).getByRole('button', { name: 'Add an arpeggiator' }).click()
  await expect.poll(() => editorText(page)).toBe('"[[c, e, g] [d, f, a]]^arp(up,1,8,1/2)"')
  await mode(page).selectOption('down-up')
  await knob(page, 'Octaves').focus()
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowUp')
  await knob(page, 'Rate').focus()
  await page.keyboard.press('ArrowUp')
  await knob(page, 'Gate').focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp')
  const written = '"[[c, e, g] [d, f, a]]^arp(down-up,3,12,3/4)"'
  await expect.poll(() => editorText(page)).toBe(written)
  const ops = await gridOps(page)
  expect(ops.map((o) => o.op)).toEqual(['replace', ...Array(9).fill('set-param')])
  expect(ops[0].node?.type).toBe('arp')
  const built = await played(page)
  expect(built).toHaveLength(48)

  // The same arp, typed into the code and played.
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(written)
  await page.keyboard.press('Control+Enter')
  await expect.poll(() => played(page)).toEqual(built)
  expect(built.slice(0, 6)).toEqual(['0-1/16 g5', '1/12-7/48 e5', '1/6-11/48 c5', '1/4-5/16 g4', '1/3-19/48 e4', '5/12-23/48 c4'])
})

test('code with ? stays editable (B-114), and code without an arp offers one', async ({ page }) => {
  // Random drops (?) used to make the panel read-only, because the printer could not write them back.
  await open(page, '"[c,e,g]^arp(up,2,8,1/2)? c?0.25"')
  await expect(panel(page).getByTestId('arp-readonly')).toHaveCount(0)
  await knob(page, 'Octaves').focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => editorText(page)).toBe('"[c, e, g]^arp(up,3,8,1/2)? c?0.25"')
  expect((await gridOps(page)).map((o) => [o.op, o.param, o.value])).toEqual([['set-param', 'octaves', 3]])
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('"c e g"')
  await expect(panel(page).getByRole('button', { name: 'Add an arpeggiator' })).toBeVisible()
})

test('seeded random plays the same notes in every browser as in Node', async ({ page }) => {
  await open(page, '"[c,e,g]^arp(random,2,8,1,7)"')
  await page.getByRole('button', { name: 'Play' }).click()
  // Recorded once in Node (vitest) from the same code; the hash uses Math.imul and shifts only.
  const node = 'e4 c g4 e e c e4 g e4 c e4 e4 c g4 c g4 g c g4 g4 e4 e4 e c c4 c4 g g4 g4 g4 e4 e'
  await expect.poll(async () => (await played(page)).map((e) => e.split(' ')[1]).join(' ')).toBe(node)
})

test('the rate knob reaches the fractions by keyboard and pointer, and keeps an unlisted rate as written (B-115)', async ({ page }) => {
  await open(page, '"[c,e,g]^arp(up,2,1,1/2)"')
  const rate = knob(page, 'Rate')
  const expectRate = async (r: string) => {
    await expect(rate).toHaveAttribute('aria-valuetext', `${r} per cycle`)
    await expect.poll(() => editorText(page)).toBe(`"[c, e, g]^arp(up,2,${r},1/2)"`)
  }

  // Keyboard: down from 1 through every fraction under it, then Home, then up to 3/2.
  await rate.focus()
  for (const r of ['3/4', '2/3', '1/2', '1/3', '1/4']) {
    await page.keyboard.press('ArrowDown')
    await expectRate(r)
  }
  await page.keyboard.press('ArrowDown') // past the end of the travel: nothing
  for (const r of ['1/3', '1/2', '2/3', '3/4', '1', '3/2', '2']) {
    await page.keyboard.press('ArrowUp')
    await expectRate(r)
  }
  await page.keyboard.press('Home')
  await expectRate('1/4')
  const keyOps = (await gridOps(page)).map((o) => [o.op, o.param, o.value])
  expect(keyOps).toEqual(
    ['3/4', '2/3', '1/2', '1/3', '1/4', '1/3', '1/2', '2/3', '3/4', '1', '3/2', '2', '1/4'].map((v) => ['set-param', 'rate', v]),
  )

  // Pointer: a drag upwards from 1/4 goes through the fractions one at a time, one op each, never back.
  const box = (await rate.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  // 200 px is the full travel of 15 steps; move one step and a bit at a time.
  for (let k = 1; k <= 6; k++) await page.mouse.move(x, y - (k * 200) / 15 - 2, { steps: 2 })
  await page.mouse.up()
  await expectRate('3/2')
  const dragged = (await gridOps(page)).slice(keyOps.length).map((o) => o.value)
  expect(dragged).toEqual(['1/3', '1/2', '2/3', '3/4', '1', '3/2'])

  // A rate in the code that is not on the list shows as written and is not rewritten by focusing or clicking.
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('"[c,e,g]^arp(up,2,5/3,1/2)"')
  await expect(rate).toHaveAttribute('aria-valuetext', '5/3 per cycle')
  const before = (await gridOps(page)).length
  await rate.click()
  await page.keyboard.press('Shift') // not a slider key
  await expect(rate).toHaveAttribute('aria-valuetext', '5/3 per cycle')
  expect(await editorText(page)).toBe('"[c,e,g]^arp(up,2,5/3,1/2)"')
  expect(await gridOps(page)).toHaveLength(before)
  // One step down from it is its lower neighbour.
  await page.keyboard.press('ArrowDown')
  await expectRate('3/2')
})
