import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-109: the tempo control in the transport bar, a BPM field and the B-016 knob (BPM = cps × 240).

const field = (page: Page) => page.getByRole('group', { name: 'Tempo' }).getByRole('spinbutton', { name: 'BPM' })
const knob = (page: Page) => page.getByRole('group', { name: 'Tempo' }).getByRole('slider', { name: 'Tempo' })
const cps = (page: Page) => page.evaluate(() => window.__creamDebug!.cps)
const songCps = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('creamymusic.library.v1') ?? 'null')?.projects[0].songs[0].cps)

async function fresh(page: Page) {
  await openStudio(page)
  await page.evaluate(() => localStorage.clear())
  await reloadStudio(page)
}

async function typeCode(page: Page, code: string) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(code)
}

test('1. the field and the knob show the song tempo in BPM', async ({ page }) => {
  await fresh(page)
  await expect(field(page)).toHaveValue('120')
  await expect(knob(page)).toHaveAttribute('aria-valuenow', '120')
  await expect(knob(page)).toHaveAttribute('aria-valuetext', '120 BPM')
  await expect(knob(page)).toHaveAttribute('aria-valuemin', '12')
  await expect(knob(page)).toHaveAttribute('aria-valuemax', '960')
  // A change from elsewhere (the agent's set_tempo goes through the same transport) shows in both.
  await page.evaluate(() => window.__creamDebug!.setCps(0.75))
  await expect(field(page)).toHaveValue('180')
  await expect(knob(page)).toHaveAttribute('aria-valuenow', '180')
})

test('2. setting 120 BPM while playing changes the event spacing from the next slice', async ({ page }) => {
  await fresh(page)
  await field(page).fill('60')
  expect(await cps(page)).toBe(0.25)
  // "bd hh sd hh" at 60 BPM: one event a second; at 120 BPM, one every half second.
  await typeCode(page, '"bd hh sd hh"')
  await page.keyboard.press('Control+Enter')
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.eventTimes.length)).toBeGreaterThanOrEqual(3)

  await field(page).fill('120')
  expect(await cps(page)).toBe(0.5)
  const changedAt = await page.evaluate(() => window.__creamDebug!.audioTime)
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.audioTime), { timeout: 10_000 }).toBeGreaterThan(changedAt + 3)
  await page.keyboard.press('Control+.')

  const times = await page.evaluate(() => window.__creamDebug!.eventTimes)
  const gaps = times.slice(1).map((t, i) => t - times[i])
  // Before the change one second apart, after it half a second; the one gap across the change lies between
  // the two (the clock is re-anchored at the slice boundary), so nothing is skipped or doubled.
  expect(gaps.slice(0, 2).every((g) => Math.abs(g - 1) < 1e-6)).toBe(true)
  expect(gaps.slice(-4).every((g) => Math.abs(g - 0.5) < 1e-6)).toBe(true)
  for (const g of gaps) {
    expect(g).toBeGreaterThan(0.5 - 1e-6)
    expect(g).toBeLessThan(1 + 1e-6)
  }
  expect(gaps.filter((g) => Math.abs(g - 1) > 1e-6 && Math.abs(g - 0.5) > 1e-6).length).toBeLessThanOrEqual(1)
})

test('3. zero, negative, empty and out-of-range values are refused and the tempo stays', async ({ page }) => {
  await fresh(page)
  for (const text of ['0', '-120', '', '5', '1000']) {
    await field(page).fill(text)
    await expect(field(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByTestId('tempo')).toContainText('12 to 960 BPM')
    expect(await cps(page)).toBe(0.5)
  }
  // Leaving the field shows the tempo again.
  await field(page).blur()
  await expect(field(page)).toHaveValue('120')
  await expect(field(page)).not.toHaveAttribute('aria-invalid', 'true')
})

test('4. the knob changes the tempo with the keyboard', async ({ page }) => {
  await fresh(page)
  await knob(page).focus()
  await page.keyboard.press('ArrowUp')
  await expect(field(page)).toHaveValue('121')
  expect(await cps(page)).toBe(121 / 240)
  await page.keyboard.press('Home')
  await expect(field(page)).toHaveValue('12')
  await page.keyboard.press('End')
  await expect(field(page)).toHaveValue('960')
  expect(await cps(page)).toBe(4)
})

test('5. the tempo is saved per song and survives a reload', async ({ page }) => {
  await fresh(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await field(page).fill('90')
  await expect.poll(() => songCps(page)).toBe(0.375)
  await page.getByRole('button', { name: 'New song in My project' }).click()
  await expect(field(page)).toHaveValue('120')
  await field(page).fill('150')
  const tree = page.getByRole('tree', { name: 'Projects and songs' })
  await tree.getByRole('treeitem', { name: 'Song 1', exact: true }).click()
  await expect(field(page)).toHaveValue('90')
  expect(await cps(page)).toBe(0.375)
  await reloadStudio(page)
  await expect(field(page)).toHaveValue('90')
  await page.getByRole('tree', { name: 'Projects and songs' }).getByRole('treeitem', { name: 'Song 2', exact: true }).click()
  await expect(field(page)).toHaveValue('150')
  expect(await cps(page)).toBe(0.625)
})

// axe on the transport bar with the refusal message showing; the default page is covered by axe.pw.ts.
const script = fileURLToPath(new URL('../../../scripts/design-check.mjs', import.meta.url))
const accepted = new Set(
  [...execFileSync('node', [script], { encoding: 'utf8' }).matchAll(/accepted by Steff[^\n]*?(#[0-9A-Fa-f]{6}) on (#[0-9A-Fa-f]{6})/g)].map(
    ([, fg, bg]) => `${fg.toLowerCase()} on ${bg.toLowerCase()}`,
  ),
)

for (const theme of ['light', 'dark', 'stage'] as const) {
  test(`6. axe: ${theme}, tempo field focused and refusing a value`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openStudio(page)
    await page.evaluate((t) => {
      localStorage.clear()
      localStorage.setItem('creamymusic.theme.v1', t)
    }, theme)
    await reloadStudio(page)
    await field(page).fill('0')
    await expect(page.getByTestId('tempo')).toContainText('12 to 960 BPM')
    const { violations } = await new AxeBuilder({ page }).analyze()
    const remaining = violations
      .map((v) => {
        if (v.id !== 'color-contrast') return v
        const nodes = v.nodes.filter((n) => {
          const d = n.any.find((c) => c.id === 'color-contrast')?.data as { fgColor?: string; bgColor?: string } | undefined
          return !(d?.fgColor && d.bgColor && accepted.has(`${d.fgColor.toLowerCase()} on ${d.bgColor.toLowerCase()}`))
        })
        return { ...v, nodes }
      })
      .filter((v) => v.nodes.length > 0)
    expect(remaining.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([])
  })
}
