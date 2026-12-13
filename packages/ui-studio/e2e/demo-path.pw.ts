import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { CSP_DIST } from './build-for-csp.ts'
import { openStudio, peak, waitForFirstEvent } from './studio-page.ts'

// B-219: docs/demo.md, walked step by step from a cold load on Steff's demo screen (a 14-inch MacBook Pro, the
// browser windowed at 1800x1040 points, devicePixelRatio 2), asserting what the audience sees and, through
// __creamDebug, hears. No console error and no page error in the whole walk. Steps 1 to 11 are the script's.

const SCREEN = { viewport: { width: 1800, height: 1040 }, deviceScaleFactor: 2 }
// A true cold load: no plain-start cookie (playwright.config.ts), so the studio opens the starter song.
test.use({ storageState: { cookies: [], origins: [] }, ...SCREEN })

const MOD = process.platform === 'darwin' ? 'Cmd' : 'Ctrl'
const radio = (page: Page, name: string) =>
  page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true })
const tabs = (page: Page) => page.getByRole('tablist', { name: 'Code tabs' })
const tab = (page: Page, name: string) => tabs(page).getByRole('tab', { name, exact: true })
const canvas = (page: Page) => page.getByTestId('panel-code')
const status = (page: Page) => page.getByTestId('transport-status')
const edited = (page: Page) => page.getByTestId('transport-edited')
const play = (page: Page) => canvas(page).getByRole('button', { name: 'Play', exact: true })
const text = (page: Page) =>
  page.locator('.cm-content').evaluate((el) => {
    const hint = el.querySelector('.cm-placeholder') as HTMLElement | null
    const all = (el as HTMLElement).innerText
    return (hint ? all.replace(hint.innerText, '') : all).replace(/\n$/, '')
  })
const played = (page: Page, cycles = 1) => page.evaluate((n) => window.__creamDebug!.playedEvents!(n), cycles)
const playedValues = async (page: Page, cycles = 1) => (await played(page, cycles)).map((e) => e.split(' ')[1])

/** The tab strip shows in every view (B-227): open the tab where you are, then show it in `view`. */
async function show(page: Page, name: string, view: string) {
  await tab(page, name).click()
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
  await radio(page, view).click()
  await expect(radio(page, view)).toHaveAttribute('aria-checked', 'true')
}

/** Types `edit` just before the closing quote, as the script says, then sends it with Cmd/Ctrl+Enter. */
async function typeAndSend(page: Page, edit: string) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type(edit)
  await expect(edited(page)).toHaveText(`Edited: ${MOD}+Enter to hear it`)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(edited(page)).toHaveCount(0)
  await expect(page.getByTestId('editor-error')).toHaveCount(0)
}

/** Bars (0-based) in which the played arrangement sounds any of `values`, over its eight bars. */
async function bars(page: Page, values: string[]) {
  const events = (await played(page, 8)).map((e) => {
    const [span, value] = e.split(' ')
    const [n, d = '1'] = span!.split('-')[0]!.split('/')
    return { bar: Math.floor(Number(n) / Number(d)), value }
  })
  return [...new Set(events.filter((e) => values.includes(e.value!)).map((e) => e.bar))].sort()
}

const BEAT = '"bd bd bd bd, ~ hh ~ hh ~ hh ~ hh, ~ sd ~ sd"'
const BASS = ['c2', 'c3', 'ab1', 'ab2', 'bb1', 'bb2']
const CHORDS = ['c4', 'eb4', 'g4']
const MELODY = ['eb5', 'c5', 'g4', 'bb4', 'd5']

test('the demo script walks from a cold load at 1800x1040, with no console or page error', async ({ page, browserName }) => {
  test.slow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })

  await test.step('1. Cold open', async () => {
    await openStudio(page)
    expect(await page.evaluate(() => localStorage.length)).toBe(0)
    // B-249: the template's shell. The product in the sidebar; the open song and what it is in the top bar.
    await expect(page.getByRole('navigation', { name: 'Main' })).toContainText('Creamymusic')
    await expect(page.getByRole('banner').getByRole('heading', { level: 1 })).toHaveText('First Groove')
    await expect(page.getByRole('banner')).toContainText('120 BPM · 5 parts')
    await expect(radio(page, 'Code')).toHaveAttribute('aria-checked', 'true')
    await expect(tabs(page).getByRole('tab')).toHaveText(['Beat', 'Bass', 'Melody', 'Chords', 'Arrangement'])
    await expect(tab(page, 'Beat')).toHaveAttribute('aria-selected', 'true')
    await expect.poll(() => text(page)).toBe(BEAT)
    await expect(play(page)).toBeVisible()
    await expect(canvas(page).getByRole('button', { name: 'Stop', exact: true })).toBeVisible()
    await expect(status(page)).toContainText('Stopped')
    await expect(status(page)).toContainText('Samples loaded')
    await expect(page.getByTestId('tempo').getByRole('spinbutton')).toHaveValue('120')
    await expect(page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio')).toHaveText(
      ['Code', 'Arrange', 'Step grid', 'Piano roll', 'Arpeggiator', 'Keyboard'],
    )
    // The Assistant is the rightmost rail; its panel stays closed on a cold open.
    await expect(page.locator('.rails > .rail').last()).toHaveText('Assistant')
    await expect(page.getByRole('complementary', { name: 'Assistant' })).toHaveCount(0)
    await expect(page.getByRole('contentinfo')).toContainText('Audio stopped')
    // Nothing is cut off: no page scrollbar on the demo screen.
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })

  await test.step('2. First sound', async () => {
    await play(page).click()
    await waitForFirstEvent(page)
    await expect.poll(() => peak(page)).toBeGreaterThan(0.01)
    await expect(play(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(status(page)).toContainText('Playing')
    await expect(page.getByRole('contentinfo')).toContainText('Audio running')
    expect((await playedValues(page)).sort()).toEqual(['bd', 'bd', 'bd', 'bd', 'hh', 'hh', 'hh', 'hh', 'sd', 'sd'])
    // The tokens that sound are underlined as they play.
    await expect(page.locator('.cm-content .cm-sounding').first()).toBeAttached()
  })

  await test.step('3. Live coding: add a layer', async () => {
    await typeAndSend(page, ', ~ ~ ~ oh')
    await expect.poll(() => text(page)).toBe('"bd bd bd bd, ~ hh ~ hh ~ hh ~ hh, ~ sd ~ sd, ~ ~ ~ oh"')
    await expect.poll(async () => (await played(page)).filter((e) => e.endsWith(' oh'))).toEqual(['3/4-1 oh'])
  })

  const grid = canvas(page).getByRole('grid', { name: 'Step grid, 8 steps' })
  await test.step('4. Code to grid', async () => {
    await radio(page, 'Step grid').click()
    await expect(grid.getByRole('rowheader')).toHaveText(['bd', 'hh', 'sd', 'oh'])
    for (const step of [1, 2, 3, 4]) await expect(grid.getByRole('button', { name: `bd, step ${step} of 4`, exact: true })).toBeVisible()
    await expect(grid.getByRole('button', { name: 'hh, step 8 of 8', exact: true })).toBeVisible()
    const cell = grid.getByRole('button', { name: 'hh, step 7 of 8', exact: true })
    await expect(cell).toHaveAttribute('aria-pressed', 'false')
    await cell.click()
    await expect(cell).toHaveAttribute('aria-pressed', 'true')
    // Heard: three hi-hats in a row at the end of the bar.
    await expect.poll(async () => (await played(page)).filter((e) => e.endsWith(' hh')).slice(-3)).toEqual(['5/8-3/4 hh', '3/4-7/8 hh', '7/8-1 hh'])
  })

  await test.step('5. Grid to code, and back', async () => {
    await radio(page, 'Code').click()
    await expect.poll(() => text(page)).toContain('~ hh ~ hh ~ hh hh hh')
    await typeAndSend(page, ', ~ cp ~ cp')
    await expect.poll(async () => (await played(page)).filter((e) => e.endsWith(' cp'))).toEqual(['1/4-1/2 cp', '3/4-1 cp'])
    await radio(page, 'Step grid').click()
    await expect(grid.getByRole('rowheader')).toHaveText(['bd', 'hh', 'sd', 'oh', 'cp'])
    for (const step of [2, 4]) await expect(grid.getByRole('button', { name: `cp, step ${step} of 4`, exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(canvas(page).getByText(/read.only/i)).toHaveCount(0)
  })

  await test.step('6. The melody in the piano roll', async () => {
    await show(page, 'Melody', 'Piano roll')
    await expect(canvas(page).getByText('Another tab is playing')).toBeVisible()
    await play(page).click()
    await expect(canvas(page).getByText('Another tab is playing')).toHaveCount(0)
    await expect.poll(async () => [...new Set(await playedValues(page))].sort()).toEqual([...MELODY].sort())
    const roll = canvas(page).getByTestId('piano-roll')
    await expect(roll.getByRole('button', { name: 'eb5, step 1, 2 steps', exact: true })).toBeVisible()
    const cell = page.locator('[data-cell="74:15"]')
    await cell.scrollIntoViewIfNeeded()
    await cell.click()
    await expect(canvas(page).getByRole('status').filter({ hasText: 'Added' })).toHaveText('Added d5, step 16.')
    await expect(roll.getByRole('button', { name: 'd5, step 16', exact: true })).toBeVisible()
    await expect.poll(async () => (await played(page)).at(-1)).toBe('15/16-1 d5')
    await radio(page, 'Code').click()
    await expect.poll(() => text(page)).toMatch(/bb4 d5"$/)
  })

  await test.step('7. Play it on the keyboard', async () => {
    await radio(page, 'Keyboard').click()
    await canvas(page).getByRole('combobox', { name: 'Instrument' }).selectOption('flbass')
    await canvas(page).getByRole('button', { name: 'C4', exact: true }).click()
    for (const k of ['a', 'e', 'f', 'g']) await page.keyboard.press(k)
    const ons = () => page.evaluate(() => window.__creamDebug!.liveNotes().filter((n) => n.type === 'on'))
    await expect.poll(async () => (await ons()).map((n) => n.note)).toEqual([60, 48, 51, 53, 55])
    expect(new Set((await ons()).map((n) => n.instrument))).toEqual(new Set(['flbass']))
    // The melody plays on under it.
    expect(await page.evaluate(() => window.__creamDebug!.playing)).toBe(true)
  })

  const view = canvas(page).getByTestId('arrange-view')
  await test.step('8. The whole song', async () => {
    // The script: Arrange shows the Melody pattern as read only, and Open Arrangement goes to the song's arrangement.
    await radio(page, 'Arrange').click()
    await expect(radio(page, 'Arrange')).toHaveAttribute('aria-checked', 'true')
    await canvas(page).getByTestId('arrange-open').filter({ hasText: 'Open Arrangement' }).click()
    await expect(tab(page, 'Arrangement')).toHaveAttribute('aria-selected', 'true')
    await play(page).click()
    await expect(status(page)).toContainText('Playing')
    await expect(view.locator('.cm-clip')).toHaveText(['Beat', 'Bass', 'Chords', 'Melody'])
    // Heard: the beat from bar 1, the bass and chords from bar 3, the melody from bar 5, with every edit so far.
    await expect.poll(() => bars(page, ['bd', 'hh', 'sd', 'oh', 'cp'])).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(await bars(page, BASS)).toEqual([2, 3, 4, 5, 6, 7])
    expect(await bars(page, CHORDS.filter((n) => n !== 'g4'))).toEqual([2, 3, 4, 5, 6, 7])
    expect(await bars(page, ['eb5', 'c5', 'd5'])).toEqual([4, 5, 6, 7])
    expect(await bars(page, ['oh'])).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(await bars(page, ['cp'])).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect((await played(page, 8)).filter((e) => e === '79/16-5 d5')).toHaveLength(1)
    // A playhead moves across the bars.
    await expect.poll(() => page.evaluate(() => window.__creamDebug!.audioTime)).toBeGreaterThan(0)
    const melody = view.getByRole('button', { name: /^Melody, bars 5 to 8, / })
    await melody.click()
    // Safari does not focus a button on click, so there the keys would go nowhere; the demo runs in Chrome.
    if (browserName === 'webkit') await melody.focus()
    await expect(melody).toBeFocused()
    await page.keyboard.press('Alt+ArrowLeft')
    await page.keyboard.press('Alt+ArrowLeft')
    await expect(view.getByRole('button', { name: /^Melody, bars 3 to 6, / })).toBeVisible()
    await expect.poll(() => bars(page, ['eb5', 'c5', 'd5'])).toEqual([2, 3, 4, 5])
  })

  const mixer = page.getByTestId('mixer-panel')
  await test.step('9. Mix it', async () => {
    // B-249: the Mixer opens from its rail on the right.
    await page.locator('.rails').getByRole('button', { name: 'Mixer' }).click()
    await expect(page.getByRole('complementary', { name: 'Mixer' })).toBeVisible()
    await expect(mixer.getByRole('region')).toHaveCount(4)
    for (const n of [1, 2, 3, 4]) {
      await expect(mixer.getByRole('slider', { name: `Track ${n} level` })).toBeVisible()
      await expect(mixer.getByRole('button', { name: `Mute Track ${n}` })).toBeVisible()
    }
    await mixer.getByRole('button', { name: 'Mute Track 2' }).click()
    await expect.poll(() => bars(page, BASS)).toEqual([])
    await radio(page, 'Code').click()
    await expect.poll(() => text(page)).toContain('^track(^clip(t2,2,6))^mute')
    await mixer.getByRole('button', { name: 'Mute Track 2' }).click()
    const original = '^arrange(\n  ^track(^clip(t1,0,8)),\n  ^track(^clip(t2,2,6)),\n  ^track(^clip(t4,2,6)),\n  ^track(^clip(t3,2,4))\n)'
    await expect.poll(() => text(page)).toBe(original)
    await expect.poll(() => bars(page, BASS)).toEqual([2, 3, 4, 5, 6, 7])
    const fader = mixer.getByRole('slider', { name: 'Track 4 level' })
    await fader.focus()
    await page.keyboard.press('ArrowDown')
    await expect.poll(() => text(page)).toContain('^track(^clip(t3,2,4))^gain(')
    await page.keyboard.press('ArrowUp')
  })

  await test.step('10. Stage theme', async () => {
    // B-249: the top bar's three-icon theme switch: Light, Dark, Stage.
    await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Stage' }).click()
    await expect(page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Stage' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('html')).toHaveClass(/\btheme-stage\b/)
    expect(await page.evaluate(() => window.__creamDebug!.playing)).toBe(true)
  })

  await test.step('11. Close', async () => {
    await canvas(page).getByRole('button', { name: 'Stop', exact: true }).click()
    await expect(play(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(status(page)).toContainText('Stopped')
    // B-249: Settings, in the sidebar's foot, holds About.
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' }).click()
    const about = page.getByRole('dialog', { name: 'Settings' })
    await expect(about).toContainText('About Creamymusic')
    await expect(about).toContainText('An agent-first algorithmic music workstation')
    await expect(about).toContainText('MIT')
    await expect(about.getByRole('link', { name: /github/i }).first()).toBeVisible()
    await expect(about).toContainText('This browser')
    // It wraps once the capabilities are in, the long MIDI permission sentence too: no sideways scroll (B-248).
    await expect(about.getByTestId('capabilities')).toBeVisible()
    expect(await about.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
    // Centred, not in the top-left corner (F-15, B-215).
    const box = (await about.boundingBox())!
    expect(Math.abs(box.x + box.width / 2 - 900)).toBeLessThan(4)
    await about.getByRole('button', { name: 'Close' }).click()
    await expect(about).toHaveCount(0)
  })

  expect(await page.evaluate(() => window.__creamDebug!.sampleFailures)).toEqual([])
  expect(errors).toEqual([])
})

// Criterion 2: on the production build, served by `vite preview` (dist-e2e/, built by the config's global setup with
// VITE_CREAM_SILENT=1, so it stays silent), the time from the Play click to the first non-zero worklet peak on five
// cold contexts. The demo runs in desktop Chrome, so this is measured in chromium, one copy under --repeat-each. The
// preview takes a port the OS hands out, so suites in two worktrees never collide (PREVIEW_PORT overrides it).
const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number }
      server.close(() => resolve(port))
    })
  })

test.describe('first sound on the production build', () => {
  const RUNS = 5
  const LIMIT_MS = 3000
  let preview: ChildProcess | undefined

  test.beforeEach(({ browserName }, info) => {
    test.skip(browserName !== 'chromium', 'the demo runs in desktop Chrome')
    test.skip(info.repeatEachIndex > 0, 'one measurement per run')
  })

  test.afterAll(() => {
    preview?.kill()
  })

  test(`Play to first sound, median of ${RUNS} cold loads, under ${LIMIT_MS} ms`, async ({ browser }, info) => {
    test.slow()
    const root = fileURLToPath(new URL('..', import.meta.url))
    const port = Number(process.env.PREVIEW_PORT ?? (await freePort()))
    preview = spawn('npx', ['vite', 'preview', '--outDir', CSP_DIST, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'pipe' })
    let log = ''
    preview.stdout!.on('data', (d) => (log += d))
    preview.stderr!.on('data', (d) => (log += d))
    const origin = `http://localhost:${port}`
    await expect.poll(async () => fetch(origin).then((r) => r.ok, () => false), { timeout: 20_000, message: log }).toBe(true)

    const runs: { firstPeakMs: number; playLatencyMs: number | undefined; errors: string[] }[] = []
    for (let i = 0; i < RUNS; i++) {
      const context = await browser.newContext({ ...SCREEN, storageState: { cookies: [], origins: [] }, serviceWorkers: 'allow' })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      await openStudio(page, `${origin}/`)
      expect(await page.evaluate(() => window.__creamDebug!.silent)).toBe(true)
      await page.waitForFunction(() => window.__creamDebug!.samples === 'ready')
      // Timed in the page from the trusted pointerdown of the click, so no Playwright round trip is in it.
      await page.evaluate(() => {
        const w = window as unknown as { ttfs: { sound?: number } }
        w.ttfs = {}
        document.addEventListener('pointerdown', () => {
          const t = performance.now()
          void (async () => {
            for (;;) {
              if ((await window.__creamDebug!.worklet()).peak > 0) return void (w.ttfs.sound = performance.now() - t)
              if (performance.now() - t > 20_000) return void (w.ttfs.sound = -1)
              await new Promise((r) => setTimeout(r, 2))
            }
          })()
        }, { capture: true, once: true })
      })
      await page.getByRole('button', { name: 'Play', exact: true }).click()
      await page.waitForFunction(() => (window as unknown as { ttfs: { sound?: number } }).ttfs.sound !== undefined, null, { timeout: 25_000 })
      const ms = await page.evaluate(() => (window as unknown as { ttfs: { sound: number } }).ttfs.sound)
      runs.push({ firstPeakMs: Math.round(ms), playLatencyMs: await page.evaluate(() => window.__creamDebug!.playLatency), errors })
      await page.getByRole('button', { name: 'Stop', exact: true }).click()
      await context.close()
    }
    const sorted = runs.map((r) => r.firstPeakMs).sort((a, b) => a - b)
    const median = sorted[Math.floor(sorted.length / 2)]!
    const result = { median, all: sorted, runs }
    writeFileSync(info.outputPath('first-sound.json'), JSON.stringify(result, null, 2))
    await info.attach('first-sound', { body: JSON.stringify(result, null, 2), contentType: 'application/json' })
    console.log(`B-219 first sound on the production build: median ${median} ms of ${sorted.join(', ')} ms`)
    expect(sorted.every((ms) => ms > 0), 'every run sounded').toBe(true)
    expect(runs.flatMap((r) => r.errors)).toEqual([])
    expect(median).toBeLessThan(LIMIT_MS)
  })
})
