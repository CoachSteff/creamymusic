import { expect, test, type Page } from '@playwright/test'
import { openAbout, openStudio } from './studio-page.ts'

// B-111: a failed requestMIDIAccess (CoreMIDI's InvalidStateError) shows one plain line and a Restart MIDI button.
// Restart tries a fresh access; if that fails too it warns that undo history will be lost (B-167), then reloads the
// page, which starts a new MIDI session.
// The stub fails the first `failures` calls in this page load, then answers with one output.

async function stubMidi(page: Page, failures: number) {
  await page.addInitScript((failures) => {
    let calls = 0
    const outputs = new Map([['out-1', Object.assign(new EventTarget(), { id: 'out-1', name: 'Fake synth', manufacturer: 'Test', state: 'connected' })]])
    const access = Object.assign(new EventTarget(), { inputs: new Map(), outputs, sysexEnabled: false })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', {
      configurable: true,
      value: async () => {
        if (calls++ < failures) throw new DOMException('Platform dependent initialization failed.', 'InvalidStateError')
        return access
      },
    })
  }, failures)
}

test('a failed MIDI start says so, and Restart MIDI lists the outputs', async ({ page }) => {
  await stubMidi(page, 1)
  await openStudio(page)
  await openAbout(page)
  const section = page.getByRole('region', { name: 'MIDI outputs' })
  await section.getByRole('button', { name: 'Show MIDI outputs' }).click()
  await expect(section.getByRole('alert')).toHaveText('MIDI could not start.')
  await expect(section.getByRole('button')).toHaveText(['Restart MIDI'])

  await section.getByRole('button', { name: 'Restart MIDI' }).click()
  await expect(page.getByTestId('midi-outputs').locator('li')).toHaveText(['Fake synth'])
  await expect(section.getByRole('alert')).toHaveCount(0)
  await expect(section.getByRole('button')).toHaveCount(0)
})

test('when the fresh attempt fails too, Restart MIDI reloads the page', async ({ page }) => {
  await stubMidi(page, 2)
  await openStudio(page)
  await openAbout(page)
  const section = page.getByRole('region', { name: 'MIDI outputs' })
  await section.getByRole('button', { name: 'Show MIDI outputs' }).click()
  await expect(section.getByRole('alert')).toHaveText('MIDI could not start.')
  const dialogs: string[] = []
  page.on('dialog', (d) => {
    dialogs.push(`${d.type()}: ${d.message()}`)
    void d.accept()
  })
  const reloaded = page.waitForEvent('load')
  await section.getByRole('button', { name: 'Restart MIDI' }).click()
  await reloaded
  expect(dialogs).toHaveLength(1)
  expect(dialogs[0]).toMatch(/^confirm: .*undo history will be lost/)
  // A new page load is a new session; the stub's count starts again, so it fails twice more.
  await openAbout(page)
  await expect(section.getByRole('button')).toHaveText(['Show MIDI outputs'])
  await expect(section.getByRole('alert')).toHaveCount(0)
})

test('cancelling the reload warning keeps the page and Restart MIDI', async ({ page }) => {
  await stubMidi(page, 2)
  await openStudio(page)
  await openAbout(page)
  const section = page.getByRole('region', { name: 'MIDI outputs' })
  await section.getByRole('button', { name: 'Show MIDI outputs' }).click()
  const dialogs: string[] = []
  page.on('dialog', (d) => {
    dialogs.push(d.message())
    void d.dismiss()
  })
  await page.evaluate(() => ((window as { marker?: number }).marker = 1))
  await section.getByRole('button', { name: 'Restart MIDI' }).click()
  await expect.poll(() => dialogs).toHaveLength(1)
  expect(await page.evaluate(() => (window as { marker?: number }).marker)).toBe(1)
  await expect(section.getByRole('alert')).toHaveText('MIDI could not start.')
  await expect(section.getByRole('button')).toHaveText(['Restart MIDI'])
})
