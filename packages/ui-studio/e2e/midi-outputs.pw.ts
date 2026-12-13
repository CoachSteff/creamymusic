import { expect, test } from '@playwright/test'
import { openAbout, openStudio } from './studio-page.ts'

// B-138: the MIDI outputs list follows outputs plugged in or removed after it is shown, from `statechange`, as the
// keyboard's inputs do (B-122). A fake MIDIAccess; window.plugOutput(id, name, connected) adds or removes an output
// and dispatches `statechange` on the access, as a browser does (an unplugged port stays in the map as
// 'disconnected'). window.plugInput does the same for an input, which must leave the outputs alone.

test('the MIDI outputs list follows plugging and unplugging, with no Refresh', async ({ page }) => {
  await page.addInitScript(() => {
    type Port = EventTarget & { id: string; name: string; manufacturer: string; type: string; state: string }
    const port = (id: string, name: string, type: string): Port =>
      Object.assign(new EventTarget(), { id, name, manufacturer: 'Test', type, state: 'connected' })
    const outputs = new Map<string, Port>([['out-1', port('out-1', 'Fake synth', 'output')]])
    const inputs = new Map<string, Port>()
    const access = Object.assign(new EventTarget(), { inputs, outputs, sysexEnabled: false })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', { configurable: true, value: async () => access })
    const plug = (map: Map<string, Port>, type: string) => (id: string, name: string, connected: boolean) => {
      const p = map.get(id) ?? port(id, name, type)
      p.state = connected ? 'connected' : 'disconnected'
      map.set(id, p)
      const e = new Event('statechange')
      Object.defineProperty(e, 'port', { value: p })
      access.dispatchEvent(e)
    }
    const w = window as unknown as Record<string, unknown>
    w.plugOutput = plug(outputs, 'output')
    w.plugInput = plug(inputs, 'input')
  })
  type Fakes = Record<'plugOutput' | 'plugInput', (id: string, name: string, on: boolean) => void>
  const plug = (fn: keyof Fakes, id: string, name: string, on: boolean) =>
    page.evaluate(([f, i, n, o]) => (window as unknown as Fakes)[f](i, n, o), [fn, id, name, on] as const)

  await openStudio(page)
  await openAbout(page)
  const section = page.getByRole('region', { name: 'MIDI outputs' })
  await section.getByRole('button', { name: 'Show MIDI outputs' }).click()
  const list = page.getByTestId('midi-outputs')
  await expect(list.locator('li')).toHaveText(['Fake synth'])
  // Nothing to refresh: the button goes and the focus moves to the list it revealed.
  await expect(section.getByRole('button')).toHaveCount(0)
  await expect(list).toBeFocused()

  await plug('plugOutput', 'out-2', 'Fake drums', true)
  await expect(list.locator('li')).toHaveText(['Fake synth', 'Fake drums'])
  await plug('plugOutput', 'out-1', 'Fake synth', false)
  await expect(list.locator('li')).toHaveText(['Fake drums'])
  await plug('plugInput', 'in-1', 'Fake keys', true)
  await expect(list.locator('li')).toHaveText(['Fake drums'])
  await plug('plugOutput', 'out-2', 'Fake drums', false)
  await expect(list.locator('li')).toHaveText(['No MIDI outputs found'])
  await plug('plugOutput', 'out-1', 'Fake synth', true)
  await expect(list.locator('li')).toHaveText(['Fake synth'])
})
