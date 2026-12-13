import { expect, test, type Page } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-130: a Stop that arrives while Play is still starting the audio wins. The worklet module load is held back in the
// page until the test lets it go, so Stop lands before `audioReady` on every run, however fast the machine is.

declare global {
  interface Window {
    __releaseWorklet?: () => void
  }
}

async function holdWorklet(page: Page) {
  await page.addInitScript(() => {
    const held = new Promise<void>((resolve) => (window.__releaseWorklet = resolve))
    const addModule = AudioWorklet.prototype.addModule
    AudioWorklet.prototype.addModule = async function (this: AudioWorklet, ...args: Parameters<typeof addModule>) {
      await held
      return addModule.apply(this, args)
    }
  })
}

const debug = (page: Page) =>
  page.evaluate(() => {
    const d = window.__creamDebug!
    return { playing: d.playing, audioReady: d.audioReady, events: d.eventTimes.length, audioTime: d.audioTime }
  })

test('Stop before the audio is ready leaves the transport stopped, and the next Play starts', async ({ page }) => {
  await holdWorklet(page)
  await openStudio(page)
  await page.evaluate(() => window.__creamDebug!.setCps(1))

  // Cold page: this click is the first gesture, so it also starts the audio, which is held.
  await page.getByRole('button', { name: 'Play' }).click()
  await page.getByRole('button', { name: 'Stop' }).click()
  const atStop = await debug(page)
  expect(atStop.audioReady).toBe(false)
  expect(atStop.events).toBe(0)

  await page.evaluate(() => window.__releaseWorklet!())
  await expect.poll(async () => (await debug(page)).audioReady).toBe(true)
  const ready = await debug(page)
  // Half a second of audio time later, nothing has been scheduled and the transport is still stopped.
  await expect.poll(async () => (await debug(page)).audioTime).toBeGreaterThanOrEqual(ready.audioTime + 0.5)
  const later = await debug(page)
  expect(later.playing).toBe(false)
  expect(later.events).toBe(0)
  await expect(page.getByTestId('transport-status')).toContainText('Stopped')

  // A following Play starts normally.
  await page.getByRole('button', { name: 'Play' }).click()
  await expect.poll(async () => (await debug(page)).events).toBeGreaterThan(0)
  expect((await debug(page)).playing).toBe(true)
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect.poll(async () => (await debug(page)).playing).toBe(false)
})
