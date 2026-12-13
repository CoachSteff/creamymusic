import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-192: a mixer edit made after Play is pressed but before the audio has started is not lost: the played pattern
// follows it, and the first cycle the transport schedules is the edited one. The worklet module load is held in the
// page until the test lets it go (as in play-stop-race.pw.ts), so the edit lands during start-up on every run.

declare global {
  interface Window {
    __releaseWorklet?: () => void
  }
}

async function open(page: Page, code: string) {
  await page.addInitScript(() => {
    const held = new Promise<void>((resolve) => (window.__releaseWorklet = resolve))
    const addModule = AudioWorklet.prototype.addModule
    AudioWorklet.prototype.addModule = async function (this: AudioWorklet, ...args: Parameters<typeof addModule>) {
      await held
      return addModule.apply(this, args)
    }
  })
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { mixer: true }, sizes: { mixer: 420 } }))
  }, code)
  await reloadStudio(page)
  await expect(page.getByTestId('mixer-panel')).toBeVisible()
}

const played = async (page: Page) => (await page.evaluate(() => window.__creamDebug!.playedEvents!(1))).sort()

test('a mute made while Play is starting the audio is what plays', async ({ page }) => {
  await open(page, '"bd*2, hh*4"')
  await page.evaluate(() => window.__creamDebug!.setCps(1))
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.getByTestId('strip-1').getByRole('button', { name: 'Mute Track 2' }).click()
  await expect.poll(() => page.evaluate(() => document.querySelector('.cm-content')!.textContent)).toBe('"bd*2, hh*4^mute"')
  expect(await page.evaluate(() => window.__creamDebug!.audioReady)).toBe(false)
  await expect.poll(() => played(page)).toEqual(['0-1/2 bd', '1/2-1 bd'])

  await page.evaluate(() => window.__releaseWorklet!())
  await page.waitForFunction(() => window.__creamDebug!.playing && window.__creamDebug!.eventTimes.length > 0)
  const first = await page.evaluate(() => window.__creamDebug!.eventTimes[0])
  // Once the first cycle (one second at cps 1) is scheduled, it holds the two bd hits and none of the hh.
  await page.waitForFunction((t) => window.__creamDebug!.eventTimes.at(-1)! >= t + 1, first)
  const times = await page.evaluate(() => window.__creamDebug!.eventTimes)
  expect(times.filter((t) => t >= first && t < first + 0.95)).toHaveLength(2)
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})
