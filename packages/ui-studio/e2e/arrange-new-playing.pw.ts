import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-204: New arrangement opens a tab, and opening a tab never changes what plays, as with any tab switch. The pattern
// playing goes on sounding (more events are scheduled, all of the old pattern) until Play or Stop; Play then plays
// the new tab's arrangement and Stop stops it.

const TABS = [
  { id: 't1', name: 'Song', code: '"bd sd"' },
  { id: 't2', name: 'Beat', code: '"hh*2"' },
]

async function open(page: Page) {
  await openStudio(page)
  await page.evaluate((tabs) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs }))
  }, TABS)
  await reloadStudio(page)
  await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Arrange', exact: true }).click()
}

const view = (page: Page) => page.getByTestId('arrange-view')
const editorText = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('.cm-content .cm-line')].map((l) => l.textContent).join('\n'))
const played = (page: Page, cycles: number) => page.evaluate((n) => window.__creamDebug!.playedEvents!(n), cycles)
const scheduled = (page: Page) => page.evaluate(() => window.__creamDebug!.scheduled)
const playing = (page: Page) => page.evaluate(() => window.__creamDebug!.playing)
const tab = (page: Page, id: string) => page.locator(`#code-tab-${id}`)

/** Waits until the transport has scheduled more events than it had, so it still sounds. */
async function stillSounding(page: Page) {
  const before = await scheduled(page)
  await expect.poll(() => scheduled(page)).toBeGreaterThan(before)
  expect(await playing(page)).toBe(true)
}

test('B-204. 1, 2. New arrangement from a playing pattern tab keeps the pattern playing until Play, then Stop stops', async ({ page }) => {
  await open(page)
  await expect(page.getByTestId('arrange-readonly')).toBeVisible()
  await page.evaluate(() => window.__creamDebug!.setCps(2))
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.waitForFunction(() => window.__creamDebug!.playing && window.__creamDebug!.scheduled > 0)
  expect(await played(page, 1)).toEqual(['0-1/2 bd', '1/2-1 sd'])

  await page.getByRole('button', { name: 'New arrangement' }).click()
  await expect(tab(page, 't3')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => editorText(page)).toBe('^arrange()')
  await expect(view(page).getByTestId('arrange-empty')).toBeVisible()
  // The old pattern goes on: more events are scheduled, and they are its own, none of the new tab's.
  await stillSounding(page)
  expect(await played(page, 1)).toEqual(['0-1/2 bd', '1/2-1 sd'])
  await expect(page.getByTestId('editor-error')).toHaveCount(0)

  // Play plays the shown tab, the new arrangement: silent until a clip is placed, which is then heard.
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => played(page, 1)).toEqual([])
  const form = view(page).getByRole('form', { name: 'New clip' })
  await form.getByLabel('Clip of').selectOption({ label: 'Beat' })
  await form.getByLabel('Bars').fill('1')
  await form.getByLabel('Bars').press('Enter')
  await expect.poll(() => editorText(page)).toBe('^arrange(\n  ^track(^clip(t2,0,1))\n)')
  await expect.poll(() => played(page, 1)).toEqual(['0-1/2 hh', '1/2-1 hh'])

  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect.poll(() => playing(page)).toBe(false)
})

test('B-204. 1. New arrangement from a playing arrangement keeps that arrangement playing', async ({ page }) => {
  await open(page)
  await expect(page.getByTestId('arrange-readonly')).toBeVisible()
  await page.getByRole('button', { name: 'New arrangement' }).click()
  await expect(tab(page, 't3')).toHaveAttribute('aria-selected', 'true')
  const form = view(page).getByRole('form', { name: 'New clip' })
  await form.getByLabel('Clip of').selectOption({ label: 'Song' })
  await form.getByLabel('Bars').fill('1')
  await form.getByLabel('Bars').press('Enter')
  await expect.poll(() => editorText(page)).toBe('^arrange(\n  ^track(^clip(t1,0,1))\n)')

  await page.evaluate(() => window.__creamDebug!.setCps(2))
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.waitForFunction(() => window.__creamDebug!.playing && window.__creamDebug!.scheduled > 0)
  expect(await played(page, 1)).toEqual(['0-1/2 bd', '1/2-1 sd'])

  // The form's own New arrangement button, in the playing arrangement's tab.
  await form.getByRole('button', { name: 'New arrangement' }).click()
  await expect(tab(page, 't4')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => editorText(page)).toBe('^arrange()')
  await stillSounding(page)
  expect(await played(page, 1)).toEqual(['0-1/2 bd', '1/2-1 sd'])

  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect.poll(() => playing(page)).toBe(false)
})
