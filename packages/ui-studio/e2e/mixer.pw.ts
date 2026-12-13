import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio, waitForFirstEvent } from './studio-page.ts'

// B-033: the mixer shows one channel strip per layer of the shown tab's top-level stack. Every control change is
// one tree operation that the code view shows, muting a track takes only its events out of what plays, solo keeps
// only the soloed tracks, turning mute off gives back the code exactly, and each strip's meter follows its own track.

type Op = { op: string; id?: string; param?: string; value?: unknown; node?: { type: string } }

async function open(page: Page, code: string) {
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { mixer: true }, sizes: { mixer: 420 } }))
  }, code)
  await reloadStudio(page)
  await expect(page.getByTestId('mixer-panel')).toBeVisible()
}

const strip = (page: Page, i: number) => page.getByTestId(`strip-${i}`)
const editorText = (page: Page) => page.evaluate(() => document.querySelector('.cm-content')!.textContent)
const gridOps = (page: Page) => page.evaluate(() => window.__creamDebug!.gridOps!() as Op[])
const played = async (page: Page) => (await page.evaluate(() => window.__creamDebug!.playedEvents!(1))).sort()

test('one strip per layer, and each control change is one operation the code shows', async ({ page }) => {
  // The layout as typed, with its odd spacing, is kept: only the changed layer's text changes.
  const code = '"bd*4,  hh*8, c3 e3"'
  await open(page, code)
  await expect(page.getByTestId('mixer-panel').getByRole('region')).toHaveCount(3)
  await expect(strip(page, 2)).toContainText('c3 e3')

  await strip(page, 1).getByRole('button', { name: 'Mute Track 2' }).click()
  await expect.poll(() => editorText(page)).toBe('"bd*4,  hh*8^mute, c3 e3"')
  await expect(strip(page, 1).getByRole('button', { name: 'Mute Track 2' })).toHaveAttribute('aria-pressed', 'true')

  await strip(page, 2).getByRole('button', { name: 'Solo Track 3' }).click()
  await expect.poll(() => editorText(page)).toBe('"bd*4,  hh*8^mute, [c3 e3]^solo"')

  // The fader and the knob work from the keyboard: one step each.
  await strip(page, 0).getByRole('slider', { name: 'Track 1 level' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => editorText(page)).toBe('"bd*4^gain(0.8913),  hh*8^mute, [c3 e3]^solo"')
  await expect(strip(page, 0).getByRole('slider', { name: 'Track 1 level' })).toHaveAttribute('aria-valuetext', '-1.0 dB')
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => editorText(page)).toBe('"bd*4^gain(0.7943),  hh*8^mute, [c3 e3]^solo"')
  await strip(page, 0).getByRole('slider', { name: 'Track 1 pan' }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => editorText(page)).toBe('"bd*4^gain(0.7943)^pan(0.45),  hh*8^mute, [c3 e3]^solo"')
  await expect(strip(page, 0).getByRole('slider', { name: 'Track 1 pan' })).toHaveAttribute('aria-valuetext', 'L10')

  const ops = await gridOps(page)
  expect(ops.map((o) => [o.op, o.param ?? o.node?.type])).toEqual([
    ['replace', 'mute'], ['replace', 'solo'], ['replace', 'gain'], ['set-param', 'amount'], ['replace', 'pan'],
  ])

  // Off again: the code is the one typed, apart from the level and pan still set.
  await strip(page, 1).getByRole('button', { name: 'Mute Track 2' }).click()
  await strip(page, 2).getByRole('button', { name: 'Solo Track 3' }).click()
  await expect.poll(() => editorText(page)).toBe('"bd*4^gain(0.7943)^pan(0.45),  hh*8, c3 e3"')
  expect(await gridOps(page)).toHaveLength(7)
})

test('mute takes out only its track\'s events, solo keeps only the soloed ones, and un-mute gives back the code', async ({ page }) => {
  const code = '"bd*2, hh*4,\n sd"'
  await open(page, code)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => played(page)).toEqual(['0-1/2 bd', '1/2-1 bd', '0-1/4 hh', '1/4-1/2 hh', '1/2-3/4 hh', '3/4-1 hh', '0-1 sd'].sort())
  const all = await played(page)

  await strip(page, 1).getByRole('button', { name: 'Mute Track 2' }).click()
  await expect.poll(() => played(page)).toEqual(all.filter((e) => !e.endsWith(' hh')))
  await strip(page, 1).getByRole('button', { name: 'Mute Track 2' }).click()
  await expect.poll(() => editorText(page)).toBe(code.replace('\n', ''))
  expect(await page.evaluate(() => (document.querySelector('.cm-content') as HTMLElement).innerText)).toBe(code)
  await expect.poll(() => played(page)).toEqual(all)

  await strip(page, 2).getByRole('button', { name: 'Solo Track 3' }).click()
  await expect.poll(() => played(page)).toEqual(['0-1 sd'])
  await strip(page, 0).getByRole('button', { name: 'Solo Track 1' }).click()
  await expect.poll(() => played(page)).toEqual(all.filter((e) => e.endsWith(' bd') || e.endsWith(' sd')))
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})

test('each strip\'s meter follows its own track', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the meter check runs in Chromium (B-033)')
  await open(page, '"bd*8, ~, hh*8^mute"')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await waitForFirstEvent(page)
  const level = (i: number) => page.locator(`[data-testid="strip-${i}"] canvas`).evaluate((c) => Number((c as HTMLElement).dataset.level))
  const peakText = (i: number) => strip(page, i).getByRole('status', { name: `Track ${i + 1} peak` })
  await expect.poll(() => level(0)).toBeGreaterThan(-40)
  // Two seconds of every strip's level, read in animation frames after the meters have drawn theirs.
  const seen = await page.evaluate(
    () =>
      new Promise<number[][]>((done) => {
        const out: number[][] = [[], [], []]
        const until = performance.now() + 2000
        const look = () => {
          document.querySelectorAll<HTMLElement>('[data-testid^="strip-"] canvas').forEach((c, i) => out[i].push(Number(c.dataset.level)))
          if (performance.now() < until) requestAnimationFrame(() => requestAnimationFrame(look))
          else done(out)
        }
        requestAnimationFrame(look)
      }),
  )
  // The playing track moves, from its hits down through their decay; the rest and the muted track stay at the floor.
  expect(Math.max(...seen[0])).toBeGreaterThan(-30)
  expect(Math.max(...seen[0]) - Math.min(...seen[0])).toBeGreaterThan(3)
  expect(new Set(seen[0]).size).toBeGreaterThan(3)
  expect(new Set(seen[1])).toEqual(new Set([-60]))
  expect(new Set(seen[2])).toEqual(new Set([-60]))
  await expect(peakText(1)).toHaveText('-∞ dB')
  await expect(peakText(2)).toHaveText('-∞ dB')
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
})
