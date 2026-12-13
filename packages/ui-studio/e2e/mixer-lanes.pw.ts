import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-172: layers with mixer nodes (^gain, ^pan, ^mute, ^solo) open editable in the step grid and the piano roll,
// say their settings on the row header and under the roll, and keep every mixer node through cell and note edits.

type Op = { op: string }

async function open(page: Page, code: string, open: Record<string, boolean>) {
  await openStudio(page)
  await page.evaluate(([c, o]) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: o, sizes: { pianoRoll: 420, mixer: 420 } }))
  }, [code, open] as const)
  await reloadStudio(page)
}

const cell = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const editorText = (page: Page) => page.evaluate(() => document.querySelector('.cm-content')!.textContent)
const gridOps = (page: Page) => page.evaluate(() => window.__creamDebug!.gridOps!() as Op[])

test('a grid cell toggle keeps ^gain and ^mute, and the Mixer panel still shows the strip muted', async ({ page }) => {
  await open(page, '"bd*4^gain(0.5), hh*8^mute"', { grid: true, mixer: true })
  await expect(page.getByTestId('grid-readonly')).toHaveCount(0)
  await expect(page.getByRole('rowheader')).toHaveText(['bd, gain 0.5', 'hh, muted'])
  await expect(page.getByTestId('row-mixer')).toHaveText([', gain 0.5', ', muted'])
  const mute = page.getByTestId('strip-1').getByRole('button', { name: 'Mute Track 2' })
  await expect(mute).toHaveAttribute('aria-pressed', 'true')

  await cell(page, 'bd, step 2 of 4').click()
  await expect.poll(() => editorText(page)).toBe('"[bd ~ bd bd]^gain(0.5), hh*8^mute"')
  await cell(page, 'hh, step 3 of 8').click()
  await expect.poll(() => editorText(page)).toBe('"[bd ~ bd bd]^gain(0.5), [hh hh ~ hh hh hh hh hh]^mute"')
  expect((await gridOps(page)).map((o) => o.op)).toEqual(['replace', 'replace'])
  await expect(page.getByRole('rowheader')).toHaveText(['bd, gain 0.5', 'hh, muted'])
  await expect(mute).toHaveAttribute('aria-pressed', 'true')
})

test('the piano roll opens a soloed group and keeps the solo through note edits', async ({ page }) => {
  await open(page, '"[c3 e3]^solo"', { pianoRoll: true })
  await expect(page.getByTestId('roll-readonly')).toHaveCount(0)
  await expect(page.getByTestId('roll-mixer')).toHaveText('The pattern mixer: solo.')
  await cell(page, 'c3, step 1').focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => editorText(page)).toBe('"[c#3 e3]^solo"')
  await expect(page.getByTestId('roll-mixer')).toHaveText('The pattern mixer: solo.')
})
