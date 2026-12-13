import { readFileSync } from 'node:fs'
import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'

// B-016: Knob, Fader and Meter on the specimen page, in all three themes.

const THEMES = ['light', 'dark', 'stage'] as const

function strip(page: Page, theme = 'light', density = 'comfort'): Locator {
  return page.getByTestId(`theme-${theme}`).getByTestId(`strip-${density}`)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/specimen.html')
})

for (const name of ['Gain', 'Level'] as const) {
  test(`${name} is a slider with dB in aria-valuetext and the APG keys`, async ({ page }) => {
    const s = strip(page).getByRole('slider', { name })
    const max = name === 'Gain' ? '+24.0 dB' : '+6.0 dB'
    const min = name === 'Gain' ? '-24.0 dB' : '-∞ dB'
    await expect(s).toHaveAttribute('aria-valuetext', '-6.0 dB')
    await expect(s).toHaveAttribute('aria-valuemin', /.+/)
    await expect(s).toHaveAttribute('aria-valuemax', /.+/)
    await expect(s).toHaveAttribute('aria-valuenow', /.+/)
    await s.focus()
    await page.keyboard.press('ArrowUp')
    await expect(s).toHaveAttribute('aria-valuetext', '-5.0 dB')
    await page.keyboard.press('ArrowRight')
    await expect(s).toHaveAttribute('aria-valuetext', '-4.0 dB')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowLeft')
    await expect(s).toHaveAttribute('aria-valuetext', '-6.0 dB')
    await page.keyboard.press('Shift+ArrowUp')
    await expect(s).toHaveAttribute('aria-valuetext', '-5.9 dB')
    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Shift+ArrowDown')
    await expect(s).toHaveAttribute('aria-valuetext', '-6.1 dB')
    await page.keyboard.press('Home')
    await expect(s).toHaveAttribute('aria-valuetext', min)
    await page.keyboard.press('End')
    await expect(s).toHaveAttribute('aria-valuetext', max)
    await s.dblclick()
    await expect(s).toHaveAttribute('aria-valuetext', '0.0 dB')
  })
}

test('the fader passes through the floor to -∞ and back', async ({ page }) => {
  const s = strip(page).getByRole('slider', { name: 'Level' })
  await s.focus()
  await page.keyboard.press('Home')
  await expect(s).toHaveAttribute('aria-valuenow', '0')
  await page.keyboard.press('ArrowUp')
  await expect(s).toHaveAttribute('aria-valuetext', '-60.0 dB')
  await page.keyboard.press('ArrowDown')
  await expect(s).toHaveAttribute('aria-valuetext', '-∞ dB')
})

test('dragging the knob up raises it, with pointer capture', async ({ page }) => {
  const s = strip(page).getByRole('slider', { name: 'Gain' })
  const box = (await s.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  // Leave the knob well behind: capture keeps the drag going.
  await page.mouse.move(box.x + 300, box.y + box.height / 2 - 50, { steps: 5 })
  await page.mouse.up()
  // 50 px of a 200 px range of 48 dB is +12 dB, from -6 to +6.
  await expect(s).toHaveAttribute('aria-valuetext', '+6.0 dB')
  await expect(s).toBeFocused()
})

test('the meter draws on a canvas and holds its peak above the level', async ({ page }) => {
  const canvas = strip(page).getByRole('img', { name: 'L level meter' })
  await expect(canvas).toHaveAttribute('data-peak', /.+/)
  const { level, peak, drawn } = await canvas.evaluate((el: HTMLCanvasElement) => {
    const ctx = el.getContext('2d')!
    const data = ctx.getImageData(0, 0, el.width, el.height).data
    const colours = new Set<string>()
    for (let i = 0; i < data.length; i += 4) colours.add(`${data[i]},${data[i + 1]},${data[i + 2]}`)
    return { level: Number(el.dataset.level), peak: Number(el.dataset.peak), drawn: colours.size }
  })
  expect(peak).toBeGreaterThanOrEqual(level)
  expect(drawn).toBeGreaterThan(1)
})

test('loads the specimen with zero console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/specimen.html')
  for (const t of THEMES) await expect(page.getByTestId(`theme-${t}`).getByTestId('controls').getByRole('slider')).toHaveCount(6)
  expect(errors).toEqual([])
})

// The brand pairs Steff accepted (scripts/design-check.mjs, B-067): blue text on any ground and white on the
// blue fill. Read from the resolved hexes in docs/design/specimen.html (generated, and checked by
// scripts/design-check.mjs; src/theme/tokens.css holds var() references since B-240). Nothing else is excused.
function acceptedPairs(): Set<string> {
  const css = readFileSync(new URL('../../../docs/design/specimen.html', import.meta.url), 'utf8')
  const pairs = new Set<string>()
  for (const [, body] of css.matchAll(/\.theme-\w+\s*\{([^}]*)\}/g)) {
    const t = Object.fromEntries([...body.matchAll(/(--cm-[\w-]+):\s*(#[0-9a-f]{6})/gi)].map(([, k, v]) => [k, v.toLowerCase()]))
    for (const g of ['--cm-bg', '--cm-bg-alt', '--cm-surface', '--cm-raised']) pairs.add(`${t['--cm-link']} on ${t[g]}`)
    pairs.add(`${t['--cm-on-accent']} on ${t['--cm-accent']}`)
  }
  return pairs
}

test('axe finds no violations apart from the accepted brand pairs', async ({ page }) => {
  await page.goto('/specimen.html?still')
  await expect(page.getByTestId('theme-stage').getByTestId('controls').getByRole('slider')).toHaveCount(6)
  const results = await new AxeBuilder({ page }).analyze()
  const accepted = acceptedPairs()
  const left = results.violations
    .map((v) => ({
      ...v,
      nodes: v.nodes.filter((n) => {
        if (v.id !== 'color-contrast') return true
        const d = n.any[0]?.data as { fgColor?: string; bgColor?: string } | undefined
        return !(d?.fgColor && d.bgColor && accepted.has(`${d.fgColor.toLowerCase()} on ${d.bgColor.toLowerCase()}`))
      }),
    }))
    .filter((v) => v.nodes.length > 0)
  expect(left.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
})

// Refresh docs/design/controls-*.png with SHOTS=1 npm run test:e2e (Chromium only).
test('screenshots for docs/design', async ({ page, browserName }) => {
  test.skip(!process.env.SHOTS || browserName !== 'chromium', 'set SHOTS=1 to refresh the screenshots')
  await page.setViewportSize({ width: 900, height: 1400 })
  await page.goto('/specimen.html?still')
  for (const t of THEMES) {
    const section = page.getByTestId(`theme-${t}`).getByTestId('controls')
    await expect(section.getByRole('slider')).toHaveCount(6)
    await section.screenshot({ path: `../../docs/design/controls-${t}.png`, animations: 'disabled' })
  }
})
