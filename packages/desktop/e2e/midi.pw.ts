import { expect, test } from '@playwright/test'
import { launch } from './app.ts'

// Criterion 2: the MIDI output list in the app comes from the desktop platform layer.

test('lists every CoreMIDI output the app can see, without a permission prompt', async () => {
  const { app, page } = await launch()
  try {
    const fromWebMidi = await page.evaluate(async () => {
      const access = await navigator.requestMIDIAccess()
      return [...access.outputs.values()].map((o) => o.name ?? '')
    })
    await page.getByRole('button', { name: 'Show MIDI outputs' }).click()
    const list = page.getByTestId('midi-outputs')
    await expect(list).toBeVisible()
    const shown = await list.locator('li').allTextContents()
    test.info().annotations.push({ type: 'midi outputs', description: JSON.stringify(fromWebMidi) })
    expect(shown).toEqual(fromWebMidi.length ? fromWebMidi : ['No MIDI outputs found'])
    if (process.env.EXPECT_IAC === '1') expect(shown.some((n) => n.includes('IAC Driver'))).toBe(true)
  } finally {
    await app.close()
  }
})

test('the list is wired to requestMIDIAccess (stubbed)', async () => {
  const { app, page } = await launch()
  try {
    await page.evaluate(() => {
      const outputs = new Map([
        ['a', { id: 'a', name: 'IAC Driver Bus 1', manufacturer: 'Apple Inc.' }],
        ['b', { id: 'b', name: 'Stub Synth', manufacturer: 'Test' }],
      ])
      Object.defineProperty(navigator, 'requestMIDIAccess', {
        configurable: true,
        value: async () => ({ inputs: new Map(), outputs }),
      })
    })
    await page.getByRole('button', { name: 'Show MIDI outputs' }).click()
    await expect(page.getByTestId('midi-outputs').locator('li')).toHaveText(['IAC Driver Bus 1', 'Stub Synth'])
  } finally {
    await app.close()
  }
})

test('the capability report says MIDI is available in the desktop app', async () => {
  const { app, page } = await launch()
  try {
    await expect(page.getByTestId('capability-midi')).toHaveAttribute('data-status', 'available')
    await expect(page.getByTestId('capability-osc')).toHaveAttribute('data-status', 'available')
    await expect(page.getByTestId('capability-llm')).toHaveAttribute('data-status', 'available')
  } finally {
    await app.close()
  }
})
