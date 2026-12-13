import { expect, test, type Page } from '@playwright/test'
import { launch } from './app.ts'

// Criterion 2: the MIDI output list in the app comes from the desktop platform layer.
// B-210: the MIDI outputs and what the app can do are in the About dialog, under "This browser".
const openAbout = (page: Page) => page.getByRole('contentinfo').getByRole('button', { name: 'About' }).click()

test('lists every CoreMIDI output the app can see, without a permission prompt', async () => {
  const { page, close } = await launch()
  try {
    // B-105: CoreMIDI is a live, external list. Under load, Chromium's first MIDI session can start before
    // CoreMIDI has published every endpoint (the page saw [] and the app a moment later saw a port), or its
    // initialisation can fail outright (InvalidStateError). So compare a Web MIDI snapshot and the app's list
    // taken back to back, and read both again until they agree; the test timeout still bounds the wait. Since
    // B-138 the shown list follows statechange and the Show button goes, so a later attempt only re-reads the
    // list; Show is clicked again only while it is still there (the first connect failed).
    await openAbout(page)
    const button = page.getByRole('button', { name: 'Show MIDI outputs' })
    const list = page.getByTestId('midi-outputs')
    let fromWebMidi: string[] = []
    let shown: string[] = []
    const misses: string[] = []
    await expect(async () => {
      fromWebMidi = []
      shown = []
      try {
        fromWebMidi = await page.evaluate(async () => {
          const access = await navigator.requestMIDIAccess()
          return [...access.outputs.values()].filter((o) => o.state !== 'disconnected').map((o) => o.name ?? '')
        })
        if (await button.isVisible()) await button.click()
        await expect(list).toBeVisible({ timeout: 1000 })
        shown = await list.locator('li').allTextContents()
        expect(shown).toEqual(fromWebMidi.length ? fromWebMidi : ['No MIDI outputs found'])
      } catch (e) {
        misses.push(`${(e as Error).message.split('\n')[0]} (web midi ${JSON.stringify(fromWebMidi)}, shown ${JSON.stringify(shown)})`)
        throw e
      }
    }).toPass({ intervals: [250, 500, 1000] })
    test.info().annotations.push({ type: 'midi outputs', description: JSON.stringify(fromWebMidi) })
    if (misses.length) test.info().annotations.push({ type: 'midi reads that disagreed', description: misses.join(' | ') })
    if (process.env.EXPECT_IAC === '1') expect(shown.some((n) => n.includes('IAC Driver'))).toBe(true)
  } finally {
    await close()
  }
})

test('the list is wired to requestMIDIAccess (stubbed)', async () => {
  const { page, close } = await launch()
  try {
    await page.evaluate(() => {
      const outputs = new Map([
        ['a', { id: 'a', name: 'IAC Driver Bus 1', manufacturer: 'Apple Inc.' }],
        ['b', { id: 'b', name: 'Stub Synth', manufacturer: 'Test' }],
      ])
      Object.defineProperty(navigator, 'requestMIDIAccess', {
        configurable: true,
        value: async () => Object.assign(new EventTarget(), { inputs: new Map(), outputs }),
      })
    })
    await openAbout(page)
    await page.getByRole('button', { name: 'Show MIDI outputs' }).click()
    await expect(page.getByTestId('midi-outputs').locator('li')).toHaveText(['IAC Driver Bus 1', 'Stub Synth'])
  } finally {
    await close()
  }
})

test('a failed MIDI start says so, and Restart MIDI lists the outputs (stubbed, B-111)', async () => {
  const { page, close } = await launch()
  try {
    await page.evaluate(() => {
      let calls = 0
      const outputs = new Map([['a', { id: 'a', name: 'IAC Driver Bus 1', manufacturer: 'Apple Inc.' }]])
      Object.defineProperty(navigator, 'requestMIDIAccess', {
        configurable: true,
        value: async () => {
          if (calls++ === 0) throw new DOMException('Platform dependent initialization failed.', 'InvalidStateError')
          return Object.assign(new EventTarget(), { inputs: new Map(), outputs })
        },
      })
    })
    await openAbout(page)
    const section = page.getByRole('region', { name: 'MIDI outputs' })
    await section.getByRole('button', { name: 'Show MIDI outputs' }).click()
    await expect(section.getByRole('alert')).toHaveText('MIDI could not start.')
    await section.getByRole('button', { name: 'Restart MIDI' }).click()
    await expect(page.getByTestId('midi-outputs').locator('li')).toHaveText(['IAC Driver Bus 1'])
    await expect(section.getByRole('alert')).toHaveCount(0)
  } finally {
    await close()
  }
})

test('the capability report says MIDI is available in the desktop app', async () => {
  const { page, close } = await launch()
  try {
    await openAbout(page)
    await expect(page.getByTestId('capability-midi')).toHaveAttribute('data-status', 'available')
    await expect(page.getByTestId('capability-osc')).toHaveAttribute('data-status', 'available')
    await expect(page.getByTestId('capability-offline')).toHaveText('Works without an internet connection.')
  } finally {
    await close()
  }
})
