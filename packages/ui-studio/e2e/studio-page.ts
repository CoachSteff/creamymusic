import type { Page } from '@playwright/test'

// B-116: the debug hook exists as soon as the Transport is created, which in WebKit is before React's first
// commit, so a call made then can be undone by a mount effect. These open or reload the page and return only once
// the studio has mounted (`__creamDebug.mounted`). Every spec that reads __creamDebug after a goto or reload uses them.

export async function waitForStudio(page: Page) {
  await page.waitForFunction(() => window.__creamDebug?.mounted === true)
}

export async function openStudio(page: Page, url = '/') {
  const response = await page.goto(url)
  await waitForStudio(page)
  return response
}

/** B-210: the MIDI outputs and what this browser can do live in the About dialog; since B-249 it is Settings, in
 * the sidebar's foot. */
export async function openAbout(page: Page) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' }).click()
  return page.getByRole('dialog', { name: 'Settings' })
}

export async function reloadStudio(page: Page) {
  const response = await page.reload()
  await waitForStudio(page)
  return response
}

// B-133: `level()` is the peak of the analyser's last 2048 frames (about 43 ms), so a poll that lands between
// drum hits reads a decay tail and fails at random. The worklet keeps the largest output sample since the last
// stop on the audio thread, so these read that instead.

export async function peak(page: Page) {
  return (await page.evaluate(() => window.__creamDebug!.worklet())).peak
}

/** Waits for the audio graph and for the audio clock to pass the first scheduled event: then it has sounded. */
export async function waitForFirstEvent(page: Page) {
  await page.waitForFunction(() => window.__creamDebug!.audioReady && window.__creamDebug!.eventTimes.length > 0)
  const first = await page.evaluate(() => window.__creamDebug!.eventTimes[0])
  await page.waitForFunction((t) => window.__creamDebug!.audioTime > t, first)
}

/** B-249: the top bar's three-icon theme switch (Light, Dark, Stage) in place of the Theme select. */
export async function chooseTheme(page: Page, theme: 'light' | 'dark' | 'stage') {
  const name = { light: 'Light', dark: 'Dark', stage: 'Stage' }[theme]
  await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name, exact: true }).click()
}
