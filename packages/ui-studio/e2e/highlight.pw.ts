import { expect, test, type Page } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-019: while a pattern plays, the editor marks each token while it is heard. Samples are taken in the page
// once per animation frame: the audible time from window.__creamDebug.audibleTime() and the text of every .cm-sounding mark.

type Sample = { t: number; text: string }

async function typeCode(page: Page, code: string) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(code)
}

const sounding = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('.cm-sounding')].map((e) => e.textContent).sort().join('|'))

async function startSampling(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { samples: Sample[]; stopSampling: () => void }
    w.samples = []
    // Once per animation frame, after the highlight's own frame callback (registered when the editor mounted), so
    // each sample pairs the marks just drawn with that frame's audible time. A 25 ms timer could fire between
    // frames and pair a fresh clock with the previous frame's marks, which under machine load lag far (B-100).
    let id = 0
    const sample = () => {
      const text = [...document.querySelectorAll('.cm-sounding')].map((e) => e.textContent).sort().join('|')
      w.samples.push({ t: window.__creamDebug!.audibleTime(), text })
      id = requestAnimationFrame(sample)
    }
    id = requestAnimationFrame(sample)
    w.stopSampling = () => cancelAnimationFrame(id)
  })
}

async function stopSampling(page: Page): Promise<Sample[]> {
  return page.evaluate(() => {
    const w = window as unknown as { samples: Sample[]; stopSampling: () => void }
    w.stopSampling()
    return w.samples
  })
}

test.beforeEach(async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => window.__creamDebug!.setCps(1))
})

test('each token is marked while it sounds, on audio time', async ({ page }) => {
  await typeCode(page, '"c3 [e3 g3]"')
  await startSampling(page)
  await page.keyboard.press('Control+Enter')
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.marks().length)).toBeGreaterThan(0)
  const t0 = await page.evaluate(() => Math.min(...window.__creamDebug!.marks().map((m) => m.time)))
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.audibleTime()), { timeout: 5000 })
    .toBeGreaterThan(t0 + 1.05)
  const samples = await stopSampling(page)
  await page.keyboard.press('Control+.')

  // c3 for the first half of the cycle, e3 for the third quarter, g3 for the last; nothing before it starts.
  const TOLERANCE = 0.03
  const cycle = samples.filter((s) => s.t < t0 + 1)
  const seen: Record<string, number> = {}
  for (const s of cycle) {
    const x = s.t - t0
    const nearEdge = [0, 0.5, 0.75, 1].some((b) => Math.abs(x - b) <= TOLERANCE)
    if (nearEdge) continue
    const expected = x < 0 ? '' : x < 0.5 ? 'c3' : x < 0.75 ? 'e3' : 'g3'
    expect(s.text, `sample at ${(x * 1000).toFixed(0)} ms into the cycle`).toBe(expected)
    seen[expected] = (seen[expected] ?? 0) + 1
  }
  // At 60 frames a second: about 26 for c3 and 13 each for e3 and g3; allow for a slow page.
  expect(seen.c3).toBeGreaterThanOrEqual(10)
  expect(seen.e3).toBeGreaterThanOrEqual(4)
  expect(seen.g3).toBeGreaterThanOrEqual(4)
})

test('stacked tokens light up together and clear within one frame of Stop', async ({ page }) => {
  await typeCode(page, '"[c3, e3]"')
  await page.keyboard.press('Control+Enter')
  await expect.poll(() => sounding(page)).toBe('c3|e3')
  for (let i = 0; i < 5; i++) {
    expect(await sounding(page)).toBe('c3|e3')
    await page.waitForTimeout(50)
  }
  const afterOneFrame = await page.evaluate(() => {
    const stop = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Stop')!
    stop.click()
    return new Promise<number>((resolve) =>
      requestAnimationFrame(() => resolve(document.querySelectorAll('.cm-sounding').length)))
  })
  expect(afterOneFrame).toBe(0)
})

test('the mark animates in, and not with reduced motion', async ({ page }) => {
  // The mark element is replaced when the decorations are rebuilt, so read it in one go inside the page.
  const markStyle = () => page.evaluate(() => {
    const e = document.querySelector('.cm-sounding')
    const s = e && e.isConnected ? getComputedStyle(e) : undefined
    return { animation: s?.animationName ?? '', background: s?.backgroundColor ?? '' }
  })
  await typeCode(page, '"c3"')
  await page.keyboard.press('Control+Enter')
  await expect(page.locator('.cm-sounding')).toHaveCount(1)
  await expect.poll(async () => (await markStyle()).animation).toMatch(/sounding/)
  await page.keyboard.press('Control+.')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.keyboard.press('Control+Enter')
  await expect(page.locator('.cm-sounding')).toHaveCount(1)
  // Still shown (a background colour), but not animated.
  await expect.poll(async () => {
    const m = await markStyle()
    return m.animation === 'none' && !/^(rgba\(0, 0, 0, 0\)|transparent|)$/.test(m.background)
  }).toBe(true)
  await page.keyboard.press('Control+.')
})

test('only the tab that is playing is marked, and the marks follow it back', async ({ page }) => {
  const tab = (name: string) => page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab', { name, exact: true })
  await typeCode(page, '"c3"')
  await page.keyboard.press('Control+Enter')
  await expect.poll(() => sounding(page)).toBe('c3')

  // A new tab with other text, not run: nothing marked there.
  await page.getByRole('button', { name: 'New tab' }).click()
  await typeCode(page, '"e3 c3"')
  for (let i = 0; i < 4; i++) {
    expect(await sounding(page)).toBe('')
    await page.waitForTimeout(50)
  }
  // Back to the playing tab: marked again.
  await tab('Tab 1').click()
  await expect.poll(() => sounding(page)).toBe('c3')

  // Run the second tab: it is marked, and the first tab no longer is.
  await tab('Tab 2').click()
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Enter')
  await expect.poll(() => sounding(page)).toMatch(/^(e3|c3)$/)
  await tab('Tab 1').click()
  for (let i = 0; i < 4; i++) {
    expect(await sounding(page)).toBe('')
    await page.waitForTimeout(50)
  }
  await page.keyboard.press('Control+.')
})
