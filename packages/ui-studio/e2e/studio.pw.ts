import { expect, test } from '@playwright/test'

// Files end in .pw.ts so Vitest does not collect them.

test('loads the studio with zero console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Creamymusic' })).toBeVisible()
  await expect(page.getByTestId('capabilities')).toBeVisible()
  expect(errors).toEqual([])
})

test('reports MIDI from what the browser can do', async ({ page, browserName }) => {
  await page.goto('/')
  const midi = page.getByTestId('capability-midi')
  await expect(midi).toBeVisible()
  if (browserName === 'webkit') {
    await expect(midi).toHaveText('MIDI unavailable in this browser')
    await expect(midi).toHaveAttribute('data-status', 'unavailable')
  } else {
    // Chromium and Firefox have Web MIDI (ADR-005). Headless may not grant it, which shows as "permission needed".
    await expect(page.getByText('MIDI unavailable in this browser')).toHaveCount(0)
    await expect(midi).toHaveAttribute('data-status', /^(available|permission-needed)$/)
  }
})

test('every capability is reported, and OSC is unavailable with a reason', async ({ page }) => {
  await page.goto('/')
  for (const key of ['midi', 'serial', 'osc', 'llm', 'storage', 'sharedMemory']) {
    await expect(page.getByTestId(`capability-${key}`)).toHaveAttribute('data-status', /.+/)
  }
  await expect(page.getByTestId('capability-osc')).toHaveText(/cannot send UDP/)
})

test('shared memory follows crossOriginIsolated', async ({ page }) => {
  await page.goto('/')
  const isolated = await page.evaluate(() => crossOriginIsolated)
  await expect(page.getByTestId('capability-sharedMemory')).toHaveAttribute(
    'data-status',
    isolated ? 'available' : 'unavailable',
  )
})
