import { expect, test } from '@playwright/test'
import { launch } from './app.ts'

// Criterion 1: the packaged app plays the B-008 pattern.
test('the packaged app plays code on Ctrl+Enter', async () => {
  const { app, page } = await launch()
  try {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    expect(page.url()).toBe('app://creamymusic/index.html')
    await expect(page.locator('.cm-content')).toBeVisible()
    await page.locator('.cm-content').click()
    await page.keyboard.press('Meta+a')
    await page.keyboard.type('"bd hh sd hh"')
    await page.keyboard.press('Control+Enter')
    await expect.poll(() => page.evaluate(() => window.__creamDebug!.scheduled), { timeout: 5000 }).toBeGreaterThan(0)
    await expect.poll(() => page.evaluate(() => window.__creamDebug!.level()), { timeout: 5000 }).toBeGreaterThan(0.01)
    await expect(page.getByTestId('transport-status')).toContainText('Playing')
    // B-013: the samples came over app:// and reached the worklet, and bd, sd and hh played them.
    // B-105: the bank decodes in the background (B-089) and reaches the worklet only once it is ready, so under
    // load the first events play synth stand-ins. Wait for the decode; the test timeout bounds it.
    await page.waitForFunction(() => window.__creamDebug!.samples !== 'loading')
    expect(await page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
    const worklet = await page.evaluate(() => window.__creamDebug!.worklet())
    expect(Object.keys(worklet.frames)).toEqual(expect.arrayContaining(['bd:0', 'sd:0', 'hh:0', 'cp:0', 'oh:0', 'flbass:0']))
    await expect.poll(async () => {
      const { played } = await page.evaluate(() => window.__creamDebug!.worklet())
      return ['bd:0', 'sd:0', 'hh:0'].every((k) => (played[k] ?? 0) > 0)
    }, { timeout: 5000 }).toBe(true)
    expect(await page.evaluate(() => window.__creamDebug!.sampleFailures)).toEqual([])
    await page.keyboard.press('Control+.')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

// Criterion 5, at runtime: the page has no Node.js, only the typed bridge.
test('the page sees the bridge and no Node.js', async () => {
  const { app, page } = await launch()
  try {
    const seen = await page.evaluate(() => {
      const g = globalThis as Record<string, unknown>
      const bridge = g.creamymusicDesktop as Record<string, unknown> | undefined
      return {
        require: typeof g.require,
        process: typeof g.process,
        module: typeof g.module,
        bridgeKeys: bridge ? Object.keys(bridge).sort() : [],
        electron: (bridge?.versions as { electron?: string } | undefined)?.electron,
      }
    })
    expect(seen).toEqual({ require: 'undefined', process: 'undefined', module: 'undefined', bridgeKeys: ['llm', 'osc', 'versions'], electron: '45.7.0' })
  } finally {
    await app.close()
  }
})
