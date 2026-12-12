import { expect, test, type Page } from '@playwright/test'

// B-008: type mini-notation, Ctrl+Enter plays it, Ctrl+. stops it. Counts come from window.__creamDebug.

const debug = (page: Page) =>
  page.evaluate(() => {
    const d = window.__creamDebug!
    return { scheduled: d.scheduled, playing: d.playing, audioState: d.audioState }
  })

async function typeCode(page: Page, code: string) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(code)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('Ctrl+Enter plays the code and Ctrl+. stops it', async ({ page }) => {
  // 1 cps so that "bd hh sd hh" makes 8 onsets in 2 s; the studio's default is 0.5 cps (docs/prd.md, Tempo).
  await page.evaluate(() => window.__creamDebug!.setCps(1))
  await typeCode(page, '"bd hh sd hh"')
  await page.keyboard.press('Control+Enter')
  const started = Date.now()
  await expect.poll(async () => (await debug(page)).audioState, { timeout: 2000 }).toBe('running')
  await expect.poll(async () => (await debug(page)).scheduled, { timeout: 2000 - (Date.now() - started) })
    .toBeGreaterThanOrEqual(8)
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  // The worklet really makes sound, not just a count.
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.level())).toBeGreaterThan(0.01)

  await page.keyboard.press('Control+.')
  await expect(page.getByTestId('transport-status')).toContainText('Stopped')
  const atStop = (await debug(page)).scheduled
  await page.waitForTimeout(1000)
  const after = await debug(page)
  expect(after.playing).toBe(false)
  expect(after.scheduled).toBe(atStop)
  // Stop also silences voices already sounding.
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.level())).toBe(0)
})

test('the default tempo plays four events per two seconds', async ({ page }) => {
  await typeCode(page, '"bd hh sd hh"')
  await page.keyboard.press('Control+Enter')
  await expect.poll(async () => (await debug(page)).scheduled, { timeout: 2500 }).toBeGreaterThanOrEqual(4)
  await page.keyboard.press('Control+.')
})

test('invalid code shows line and column while the last good pattern keeps playing', async ({ page }) => {
  await typeCode(page, '"bd hh sd hh"')
  await page.keyboard.press('Control+Enter')
  await expect.poll(async () => (await debug(page)).scheduled).toBeGreaterThan(0)

  await typeCode(page, '"bd [hh"')
  await page.keyboard.press('Control+Enter')
  await expect(page.getByTestId('editor-error')).toHaveText(/^Line 1, column 8: /)
  const before = (await debug(page)).scheduled
  await expect.poll(async () => (await debug(page)).scheduled, { timeout: 2500 }).toBeGreaterThan(before)
  expect((await debug(page)).playing).toBe(true)

  // Fixing the code clears the error.
  await typeCode(page, '"bd sd"')
  await page.keyboard.press('Control+Enter')
  await expect(page.getByTestId('editor-error')).toHaveCount(0)
  await page.keyboard.press('Control+.')
})

test('no console errors while playing', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.getByRole('button', { name: 'Play' }).click()
  await expect.poll(async () => (await debug(page)).scheduled).toBeGreaterThan(1)
  await page.getByRole('button', { name: 'Stop' }).click()
  expect(errors).toEqual([])
})
