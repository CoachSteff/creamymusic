import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-183: a note moved or lengthened in the piano roll under solo or mute is still heard: it stays in a soloed,
// unmuted layer, else goes into a new layer, soloed when another one is.

async function open(page: Page, code: string) {
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { pianoRoll: true }, sizes: { pianoRoll: 420 } }))
  }, code)
  await reloadStudio(page)
}

const editorText = (page: Page) => page.evaluate(() => document.querySelector('.cm-content')!.textContent!.replace(/\s+/g, ' '))
const played = async (page: Page) => (await page.evaluate(() => window.__creamDebug!.playedEvents!(1))).sort()

async function selectFirstNote(page: Page) {
  await page.getByRole('region', { name: 'Piano roll content' }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'c3, step 1', exact: true })).toBeFocused()
}

test('a note moved out of a full soloed layer goes into a new soloed layer and plays', async ({ page }) => {
  await open(page, '"[c3 e3]^solo, [~ ~]"')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => played(page)).toEqual(['0-1/2 c3', '1/2-1 e3'])

  await selectFirstNote(page)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => editorText(page)).toBe('"[~ e3]^solo, ~ ~, [~ c3]^solo"')
  await expect.poll(() => played(page)).toEqual(['1/2-1 c3', '1/2-1 e3'])
})

test('a note lengthened over its soloed layer goes into a new soloed layer and plays', async ({ page }) => {
  await open(page, '"[c3 e3]^solo, [~ ~]"')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => played(page)).toEqual(['0-1/2 c3', '1/2-1 e3'])

  await selectFirstNote(page)
  await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(() => editorText(page)).toBe('"[~ e3]^solo, ~ ~, [c3@2]^solo"')
  await expect.poll(() => played(page)).toEqual(['0-1 c3', '1/2-1 e3'])
})

test('a note moved past a muted layer with room goes into a new layer and plays', async ({ page }) => {
  await open(page, '"[c3 e3], [~ ~]^mute"')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => played(page)).toEqual(['0-1/2 c3', '1/2-1 e3'])

  await selectFirstNote(page)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => editorText(page)).toBe('"~ e3, [~ ~]^mute, ~ c3"')
  await expect.poll(() => played(page)).toEqual(['1/2-1 c3', '1/2-1 e3'])
})
