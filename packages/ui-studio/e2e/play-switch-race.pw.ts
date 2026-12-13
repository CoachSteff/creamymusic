import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-202: switching song after Play is pressed but before the audio has started stops that Play, as a switch while
// playing does (B-075): the old song never sounds, and nothing plays until the next Play, which plays the new song.
// The worklet module load is held in the page until the test lets it go (as in play-edit-race.pw.ts), so the switch
// lands during start-up on every run.

declare global {
  interface Window {
    __releaseWorklet?: () => void
  }
}

const tree = (page: Page) => page.getByRole('tree', { name: 'Projects and songs' })
const item = (page: Page, name: string) => tree(page).getByRole('treeitem', { name, exact: true })
const debug = <T,>(page: Page, read: () => T) => page.evaluate(read)

async function open(page: Page) {
  await page.addInitScript(() => {
    const held = new Promise<void>((resolve) => (window.__releaseWorklet = resolve))
    const addModule = AudioWorklet.prototype.addModule
    AudioWorklet.prototype.addModule = async function (this: AudioWorklet, ...args: Parameters<typeof addModule>) {
      await held
      return addModule.apply(this, args)
    }
  })
  await openStudio(page)
  await page.evaluate(() => {
    const song = (id: string, name: string, code: string) => ({ id, name, cps: 1, tabs: { active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code }] } })
    localStorage.clear()
    localStorage.setItem(
      'creamymusic.library.v1',
      JSON.stringify({ active: 's1', seq: 3, projects: [{ id: 'p1', name: 'My project', songs: [song('s1', 'Song 1', '"bd*2"'), song('s2', 'Song 2', '"hh*4"')] }] }),
    )
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ library: true }))
  })
  await reloadStudio(page)
  if (!(await tree(page).isVisible())) await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await expect(item(page, 'Song 1')).toHaveAttribute('aria-current', 'true')
}

test('a song switch while Play is starting the audio stops that Play; the next Play plays the new song', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible()
  expect(await debug(page, () => window.__creamDebug!.audioReady)).toBe(false)

  await item(page, 'Song 2').click()
  await expect(item(page, 'Song 2')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()

  await page.evaluate(() => window.__releaseWorklet!())
  await page.waitForFunction(() => window.__creamDebug!.audioReady)
  // The scheduler ticks every 25 ms with 100 ms lookahead; 600 ms covers many ticks.
  await page.waitForTimeout(600)
  expect(await debug(page, () => window.__creamDebug!.playing)).toBe(false)
  expect(await debug(page, () => window.__creamDebug!.scheduled)).toBe(0)
  expect(await debug(page, () => window.__creamDebug!.eventTimes)).toEqual([])
  expect(await debug(page, () => window.__creamDebug!.worklet().then((w) => w.played))).toEqual({})
  await expect(page.getByTestId('transport-status')).toContainText('Stopped')

  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => debug(page, () => window.__creamDebug!.playing)).toBe(true)
  await expect.poll(() => debug(page, () => window.__creamDebug!.scheduled)).toBeGreaterThan(0)
  expect(await debug(page, () => window.__creamDebug!.playedEvents!(1))).toEqual(['0-1/4 hh', '1/4-1/2 hh', '1/2-3/4 hh', '3/4-1 hh'])
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})
