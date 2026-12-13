import { expect, test } from '@playwright/test'
import { openAbout } from './studio-page.ts'

// Files end in .pw.ts so Vitest does not collect them.
// B-210: what this browser can do is in the About dialog, under "This browser".

test('loads the studio with zero console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  // The top bar's heading is the song's name (B-249); the app's name is the sidebar's brand.
  await expect(page.getByRole('navigation', { name: 'Main' }).locator('.brand__name')).toHaveText('Creamymusic')
  await expect((await openAbout(page)).getByTestId('capabilities')).toBeVisible()
  expect(errors).toEqual([])
})

test('reports MIDI from what the browser can do', async ({ page, browserName }) => {
  await page.goto('/')
  const midi = (await openAbout(page)).getByTestId('capability-midi')
  await expect(midi).toBeVisible()
  if (browserName === 'webkit') {
    await expect(midi).toHaveText('Not in this browser. The desktop app has it.')
    await expect(midi).toHaveAttribute('data-status', 'unavailable')
  } else {
    // Chromium and Firefox have Web MIDI (ADR-005). Headless may not grant it, which shows as "permission needed".
    await expect(midi).not.toHaveText(/Not in this browser/)
    await expect(midi).toHaveAttribute('data-status', /^(available|permission-needed)$/)
  }
})

test('every capability is reported in plain words, and OSC is for the desktop app', async ({ page }) => {
  await page.goto('/')
  const dialog = await openAbout(page)
  await expect(dialog.getByRole('heading', { name: 'This browser' })).toBeVisible()
  for (const key of ['midi', 'serial', 'osc', 'storage', 'offline', 'sharedMemory']) {
    await expect(dialog.getByTestId(`capability-${key}`)).toHaveAttribute('data-status', /.+/)
  }
  // No AI model until the agent chat is built.
  await expect(dialog.getByTestId('capability-llm')).toHaveCount(0)
  await expect(dialog.getByTestId('capability-osc')).toHaveText('Only in the desktop app.')
  await expect(dialog).not.toContainText(/cross-origin|UDP|buffers|AI model/i)
})

test('shared memory follows crossOriginIsolated', async ({ page }) => {
  await page.goto('/')
  const isolated = await page.evaluate(() => crossOriginIsolated)
  await expect((await openAbout(page)).getByTestId('capability-sharedMemory')).toHaveAttribute(
    'data-status',
    isolated ? 'available' : 'unavailable',
  )
})
