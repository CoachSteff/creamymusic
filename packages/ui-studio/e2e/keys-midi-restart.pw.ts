import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-167: the keyboard's MIDI input fails the way the MIDI outputs do (B-111): one plain line and Restart MIDI, which
// tries a fresh access and, if that fails too, warns that undo history will be lost before it reloads the page.
// The stub fails the first `failures` calls in this page load, then answers with one input.

async function stubMidi(page: Page, failures: number) {
  await page.addInitScript((failures) => {
    let calls = 0
    const input = Object.assign(new EventTarget(), { id: 'in-1', name: 'Fake keys', manufacturer: 'Test', state: 'connected', onmidimessage: null })
    const access = Object.assign(new EventTarget(), { inputs: new Map([['in-1', input]]), outputs: new Map(), sysexEnabled: false })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', {
      configurable: true,
      value: async () => {
        if (calls++ < failures) throw new DOMException('Platform dependent initialization failed.', 'InvalidStateError')
        return access
      },
    })
  }, failures)
}

async function open(page: Page, failures: number) {
  await stubMidi(page, failures)
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { keys: true }, sizes: { keys: 280 } }))
  })
  await reloadStudio(page)
  const status = page.getByTestId('keys-midi')
  await status.getByRole('button', { name: 'Connect MIDI input' }).click()
  await expect(status.getByRole('alert')).toHaveText('MIDI could not start.')
  await expect(status.getByRole('button')).toHaveText(['Restart MIDI'])
  return status
}

test('a failed MIDI input start says so, and Restart MIDI connects the input', async ({ page }) => {
  // The reload in open() is a new page load, so the stub fails once more there.
  const status = await open(page, 1)
  await status.getByRole('button', { name: 'Restart MIDI' }).click()
  await expect(status).toHaveText('MIDI input: Fake keys')
  await expect(status.getByRole('alert')).toHaveCount(0)
})

test('when the fresh attempt fails too, Restart MIDI warns that undo history goes, and cancel keeps the page', async ({ page }) => {
  const status = await open(page, 2)
  const dialogs: string[] = []
  page.on('dialog', (d) => {
    dialogs.push(`${d.type()}: ${d.message()}`)
    void d.dismiss()
  })
  await page.evaluate(() => ((window as { marker?: number }).marker = 1))
  await status.getByRole('button', { name: 'Restart MIDI' }).click()
  await expect.poll(() => dialogs).toHaveLength(1)
  expect(dialogs[0]).toMatch(/^confirm: .*undo history will be lost/)
  expect(await page.evaluate(() => (window as { marker?: number }).marker)).toBe(1)
  await expect(status.getByRole('alert')).toHaveText('MIDI could not start.')
  await expect(status.getByRole('button')).toHaveText(['Restart MIDI'])
})

test('accepting the warning reloads the page, which starts MIDI afresh', async ({ page }) => {
  const status = await open(page, 2)
  page.on('dialog', (d) => void d.accept())
  const reloaded = page.waitForEvent('load')
  await status.getByRole('button', { name: 'Restart MIDI' }).click()
  await reloaded
  await expect(status.getByRole('button')).toHaveText(['Connect MIDI input'])
  await expect(status.getByRole('alert')).toHaveCount(0)
})
