import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-177: a row added in the step grid, or a note added in the piano roll, while a layer is soloed is heard: it goes
// into a soloed layer with room, else into a new layer soloed too. The soloed layer the user wrote stays as it was.

async function open(page: Page, code: string, open: Record<string, boolean>) {
  await openStudio(page)
  await page.evaluate(([c, o]) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: o, sizes: { pianoRoll: 420 } }))
  }, [code, open] as const)
  await reloadStudio(page)
}

// The code as one line: the grid may break a long stack over lines.
const editorText = (page: Page) => page.evaluate(() => document.querySelector('.cm-content')!.textContent!.replace(/\s+/g, ' '))
const played = async (page: Page) => (await page.evaluate(() => window.__creamDebug!.playedEvents!(1))).sort()

test('a grid row added under solo is a new soloed layer and plays', async ({ page }) => {
  await open(page, '"[bd ~ ~ ~]^solo, hh*4"', { grid: true })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => played(page)).toEqual(['0-1/4 bd'])

  await page.getByRole('textbox', { name: 'Sound' }).fill('cp')
  await page.getByRole('button', { name: 'Add row' }).click()
  await page.getByRole('button', { name: 'cp, step 1', exact: true }).click()
  await expect.poll(() => editorText(page)).toBe('"[bd ~ ~ ~]^solo, hh*4, [cp ~ ~ ~]^solo"')
  await expect.poll(() => played(page)).toEqual(['0-1/4 bd', '0-1/4 cp'])
  await expect(page.getByRole('rowheader')).toHaveText(['bd, solo', 'hh', 'cp, solo'])
})

test('a piano roll note added under solo goes into a new soloed layer and plays', async ({ page }) => {
  await open(page, '"[c3 e3]^solo"', { pianoRoll: true })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => played(page)).toEqual(['0-1/2 c3', '1/2-1 e3'])

  await page.locator('[data-cell="55:0"]').click()
  await expect.poll(() => editorText(page)).toBe('"[c3 e3]^solo, [g3 ~]^solo"')
  await expect.poll(() => played(page)).toEqual(['0-1/2 c3', '0-1/2 g3', '1/2-1 e3'])
})
