import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-136: a ? on a whole row or group (bd*4?, [bd sd]?) opens in the step grid and the piano roll, shows its amount
// on the row, and stays in the code through cell edits.

type Op = { op: string }

async function open(page: Page, code: string, open: Record<string, boolean>) {
  await openStudio(page)
  await page.evaluate(([c, o]) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: o, sizes: { pianoRoll: 420 } }))
  }, [code, open] as const)
  await reloadStudio(page)
}

const cell = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const editorText = (page: Page) => page.evaluate(() => document.querySelector('.cm-content')!.textContent)
const gridOps = (page: Page) => page.evaluate(() => window.__creamDebug!.gridOps!() as Op[])

test('the grid shows a ? on a whole row with its amount and keeps it through cell edits', async ({ page }) => {
  await open(page, '"bd*4?0.3"', { grid: true })
  await expect(page.getByTestId('grid-readonly')).toHaveCount(0)
  const header = page.getByRole('rowheader')
  await expect(header).toHaveText(['bd?0.3, drops 30% at random'])
  await expect(page.getByTestId('row-chance')).toBeVisible()
  await expect(page.getByTestId('row-chance')).toHaveText('?0.3')
  await expect(cell(page, 'bd, step 2, plays at random')).toHaveAttribute('aria-pressed', 'true')
  await cell(page, 'bd, step 2, plays at random').click()
  await expect.poll(() => editorText(page)).toBe('"[bd ~ bd bd]?0.3"')
  await cell(page, 'bd, step 2').click()
  await expect.poll(() => editorText(page)).toBe('"[bd bd bd bd]?0.3"')
  expect((await gridOps(page)).map((o) => o.op)).toEqual(['replace', 'replace'])
  await expect(page.getByTestId('row-chance')).toHaveText('?0.3')
})

test('the grid shows a ? on a group with its amount on each of its rows and keeps it', async ({ page }) => {
  await open(page, '"[bd sd]?, hh*4"', { grid: true })
  await expect(page.getByRole('grid', { name: 'Step grid, 4 steps, polymeter' })).toBeVisible()
  await expect(page.getByRole('rowheader')).toHaveText(['bd?0.5, drops 50% at random', 'sd?0.5, drops 50% at random', 'hh'])
  await cell(page, 'sd, step 2 of 2, plays at random').click()
  await expect.poll(() => editorText(page)).toBe('"[bd ~]?, hh*4"')
  await cell(page, 'bd, step 2 of 2').click()
  await expect.poll(() => editorText(page)).toBe('"[bd bd]?, hh*4"')
  await expect(page.getByRole('rowheader')).toHaveText(['bd?0.5, drops 50% at random', 'sd', 'hh'])
  expect((await gridOps(page)).map((o) => o.op)).toEqual(['replace', 'replace'])
})

test('the piano roll shows a ? on a whole row and keeps it through note edits', async ({ page }) => {
  await open(page, '"[c3 ~ e3 ~]?0.25"', { pianoRoll: true })
  await expect(page.getByTestId('roll-readonly')).toHaveCount(0)
  await expect(page.getByTestId('roll-chance')).toHaveText('The pattern has ?0.25: it drops 25% at random.')
  const c3 = cell(page, 'c3, step 1, plays at random')
  await expect(c3).toHaveAttribute('data-random', 'true')
  await c3.focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => editorText(page)).toBe('"[c#3 ~ e3 ~]?0.25"')
  await page.locator('[data-cell="55:1"]').click()
  await expect.poll(() => editorText(page)).toBe('"[c#3 g3 e3 ~]?0.25"')
  await expect(page.getByTestId('roll-chance')).toHaveText('The pattern has ?0.25: it drops 25% at random.')
})
