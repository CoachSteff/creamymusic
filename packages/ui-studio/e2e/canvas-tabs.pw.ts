import { expect, test, type Page } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-227: the song's tabs show in every canvas view, not only in Code, and switch there; in the Arrange view a
// pattern tab offers the song's arrangement tab beside New arrangement. Opening or switching a tab never changes
// what plays (B-204). These run on the starter song, as a first-time visitor sees it.
test.use({ storageState: { cookies: [], origins: [] } })

const radio = (page: Page, name: string) =>
  page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true })
const tablist = (page: Page) => page.getByRole('tablist', { name: 'Code tabs' })
const tab = (page: Page, name: string) => tablist(page).getByRole('tab', { name, exact: true })
const canvas = (page: Page) => page.getByTestId('panel-code')
const TABS = ['Beat', 'Bass', 'Melody', 'Chords', 'Arrangement']

test('1. every canvas view shows the song tabs above it, and a click there switches the tab', async ({ page }) => {
  await openStudio(page)
  await expect(tablist(page).getByRole('tab')).toHaveText(TABS)
  for (const [view, from, to] of [
    ['Step grid', 'Beat', 'Bass'],
    ['Piano roll', 'Bass', 'Melody'],
    ['Arpeggiator', 'Melody', 'Chords'],
    ['Keyboard', 'Chords', 'Beat'],
    ['Arrange', 'Beat', 'Arrangement'],
  ] as const) {
    if (await tab(page, from).getAttribute('aria-selected') !== 'true') await tab(page, from).click()
    await radio(page, view).click()
    await expect(canvas(page).getByRole('region', { name: `${view} view`, exact: true })).toBeVisible()
    await expect(tablist(page).getByRole('tab')).toHaveText(TABS)
    for (const name of TABS) await expect(tab(page, name), `${view}: ${name}`).toBeVisible()
    // The strip sits above the view, under the Play row.
    const strip = await tablist(page).evaluate((e) => e.getBoundingClientRect().bottom)
    const top = await page.getByTestId('canvas-view').evaluate((e) => e.getBoundingClientRect().top)
    expect(strip, view).toBeLessThanOrEqual(top)
    await tab(page, to).click()
    await expect(tab(page, to)).toHaveAttribute('aria-selected', 'true')
    await expect(radio(page, view)).toHaveAttribute('aria-checked', 'true')
  }
  // The Arrangement tab in the Arrange view: its tracks, no read-only hint.
  await expect(canvas(page).getByTestId('arrange-readonly')).toHaveCount(0)
  await expect(canvas(page).getByRole('group', { name: /^Arrangement, \d+ tracks?/ })).toBeVisible()
  // And the tab switched there is the one Code shows.
  await radio(page, 'Code').click()
  await expect(tab(page, 'Arrangement')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => page.locator('.cm-content').innerText()).toContain('^arrange')
})

test('2. switching a tab in the step grid while it plays leaves the playing pattern as it is', async ({ page }) => {
  await openStudio(page)
  await radio(page, 'Step grid').click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const before = await page.evaluate(() => window.__creamDebug!.playedEvents!(1))
  expect(before.length).toBeGreaterThan(0)
  await tab(page, 'Bass').click()
  await expect(tab(page, 'Bass')).toHaveAttribute('aria-selected', 'true')
  expect(await page.evaluate(() => window.__creamDebug!.playedEvents!(1))).toEqual(before)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})

test('3. Arrange on a pattern tab offers the song arrangement tab by name, beside New arrangement', async ({ page }) => {
  await openStudio(page)
  await radio(page, 'Arrange').click()
  await expect(canvas(page).getByTestId('arrange-readonly')).toBeVisible()
  const open = canvas(page).getByRole('button', { name: 'Open Arrangement', exact: true })
  await expect(open).toBeVisible()
  await expect(canvas(page).getByRole('button', { name: 'New arrangement' })).toBeVisible()
  await open.click()
  await expect(tab(page, 'Arrangement')).toHaveAttribute('aria-selected', 'true')
  await expect(tab(page, 'Arrangement')).toBeFocused()
  // No new tab: the existing one is shown, with its tracks.
  await expect(tablist(page).getByRole('tab')).toHaveText(TABS)
  await expect(canvas(page).getByTestId('arrange-readonly')).toHaveCount(0)
  await expect(canvas(page).getByRole('group', { name: /^Arrangement, \d+ tracks?/ })).toBeVisible()
})

test('4. a song without an arrangement tab offers only New arrangement', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Drums', code: '"bd hh sd hh"' }, { id: 't2', name: 'Keys', code: 'note("c3 e3")' }] }))
    // Keeps the starter song out: this store already has a song.
    document.cookie = 'creamymusic-plain-start=1; path=/'
  })
  await page.reload()
  await page.waitForFunction(() => window.__creamDebug?.mounted === true)
  await expect(tablist(page).getByRole('tab')).toHaveText(['Drums', 'Keys'])
  await radio(page, 'Arrange').click()
  await expect(canvas(page).getByTestId('arrange-readonly')).toBeVisible()
  await expect(canvas(page).getByRole('button', { name: 'New arrangement' })).toBeVisible()
  await expect(canvas(page).getByRole('button', { name: /^Open / })).toHaveCount(0)
})
