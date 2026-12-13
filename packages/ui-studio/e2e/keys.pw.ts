import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { noteName } from '@creamymusic/core'
import type { Manifest } from '../src/transport/samples.ts'
import { openStudio, reloadStudio, peak, waitForFirstEvent } from './studio-page.ts'

// B-078: the on-screen keyboard. Two octaves and a C with octave down and up; pointer, touch, the computer
// keyboard's A row and MIDI input sound notes through the transport's live path (seen in
// __creamDebug.liveNotes()); a held key shows as pressed; the playing pattern's notes light up on audible time.
// MIDI input is a fake MIDIAccess injected before the page loads, since this Mac has no MIDI input to play.

async function open(page: Page, code = '"c3 [e3 g3]"') {
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
    localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { keys: true }, sizes: { keys: 280 } }))
  }, code)
  await reloadStudio(page)
  await expect(page.getByTestId('panel-keys')).toBeVisible()
}

const panel = (page: Page) => page.getByTestId('panel-keys')
const key = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true })
const notes = (page: Page) => page.evaluate(() => window.__creamDebug!.liveNotes())
const ons = async (page: Page) => (await notes(page)).filter((n) => n.type === 'on').map((n) => n.note)

/** Focuses the keyboard itself, as a click on the panel would. */
const focusKeys = (page: Page) => page.getByRole('group', { name: 'Piano keyboard' }).focus()

test('two octaves and a C, every key a button named by its note, with octave down and up', async ({ page }) => {
  await open(page)
  const keys = panel(page).locator('.cm-key')
  await expect(keys).toHaveCount(25)
  await expect(page.getByTestId('keys-range')).toHaveText('C3 to C5')
  const names = await keys.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  expect(names.slice(0, 13)).toEqual(['C3', 'C#3', 'D3', 'D#3', 'E3', 'F3', 'F#3', 'G3', 'G#3', 'A3', 'A#3', 'B3', 'C4'])
  await panel(page).getByRole('button', { name: 'Octave up' }).click()
  await expect(page.getByTestId('keys-range')).toHaveText('C4 to C6')
  await expect(key(page, 'C6')).toBeVisible()
  for (let i = 0; i < 4; i++) await panel(page).getByRole('button', { name: 'Octave down' }).click()
  await expect(page.getByTestId('keys-range')).toHaveText('C0 to C2')
  await expect(panel(page).getByRole('button', { name: 'Octave down' })).toBeDisabled()
})

test('a mouse press sounds the note while held and shows the key pressed', async ({ page }) => {
  await open(page)
  const c4 = key(page, 'C4')
  await c4.hover()
  await page.mouse.down()
  await expect(c4).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => notes(page)).toEqual([{ type: 'on', note: 60, instrument: 'triangle', source: 'pointer' }])
  await page.waitForFunction(() => window.__creamDebug!.audioReady)
  await expect.poll(() => peak(page)).toBeGreaterThan(0.01)
  await page.mouse.up()
  await expect(c4).toHaveAttribute('aria-pressed', 'false')
  expect((await notes(page)).map((n) => `${n.type} ${n.note}`)).toEqual(['on 60', 'off 60'])
})

test('a touch sounds the note on the chosen instrument', async ({ page }) => {
  await open(page)
  await panel(page).getByRole('combobox', { name: 'Instrument' }).selectOption('sawtooth')
  const e4 = key(page, 'E4')
  await e4.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true })
  await expect(e4).toHaveAttribute('aria-pressed', 'true')
  await e4.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true })
  await expect(e4).toHaveAttribute('aria-pressed', 'false')
  expect(await notes(page)).toEqual([
    { type: 'on', note: 64, instrument: 'sawtooth', source: 'pointer' },
    { type: 'off', note: 64, instrument: 'sawtooth', source: 'pointer' },
  ])
})

test('the sample bank is in the instrument list and plays pitched', async ({ page }) => {
  await open(page)
  const instrument = panel(page).getByRole('combobox', { name: 'Instrument' })
  await expect(instrument.locator('option[value="flbass"]')).toHaveCount(1)
  await instrument.selectOption('flbass')
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  await key(page, 'G3').click()
  await expect.poll(async () => (await page.evaluate(() => window.__creamDebug!.worklet())).played['flbass:0'] ?? 0).toBe(1)
})

test('the A row plays one octave, Z and X shift it, and key repeat does not retrigger', async ({ page }) => {
  await open(page)
  await focusKeys(page)
  await page.keyboard.down('a')
  await expect(key(page, 'C3')).toHaveAttribute('aria-pressed', 'true')
  // A held key sends repeats; none of them sounds a note again.
  for (let i = 0; i < 5; i++) await page.keyboard.down('a')
  await page.keyboard.up('a')
  await expect(key(page, 'C3')).toHaveAttribute('aria-pressed', 'false')
  expect((await notes(page)).map((n) => `${n.type} ${n.note} ${n.source}`)).toEqual(['on 48 key', 'off 48 key'])

  for (const k of 'wsedftgyhujk') await page.keyboard.press(k)
  expect((await ons(page)).slice(1)).toEqual([49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60])

  await page.keyboard.press('x')
  await expect(page.getByTestId('keys-range')).toHaveText('C4 to C6')
  await page.keyboard.press('a')
  await page.keyboard.press('z')
  await page.keyboard.press('z')
  await expect(page.getByTestId('keys-range')).toHaveText('C2 to C4')
  await page.keyboard.press('k')
  expect((await ons(page)).slice(-2)).toEqual([60, 48])
})

test('typing code never sounds a note', async ({ page }) => {
  await open(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('"a s d f g h j k z x"')
  await expect(page.locator('.cm-content')).toHaveText('"a s d f g h j k z x"')
  await expect(page.getByTestId('keys-range')).toHaveText('C3 to C5')
  expect(await notes(page)).toEqual([])
})

test('a MIDI note-on lights and sounds the key, a note-off releases it', async ({ page }) => {
  // A fake MIDIAccess with one input; window.fakeMidi(bytes) sends a message from it.
  await page.addInitScript(() => {
    const input = Object.assign(new EventTarget(), { id: 'fake-1', name: 'Fake keys', manufacturer: 'Test', type: 'input' })
    const access = Object.assign(new EventTarget(), { inputs: new Map([['fake-1', input]]), outputs: new Map(), sysexEnabled: false })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', { configurable: true, value: async () => access })
    ;(window as unknown as { fakeMidi: (b: number[]) => void }).fakeMidi = (bytes) => {
      const e = new Event('midimessage')
      Object.defineProperty(e, 'data', { value: new Uint8Array(bytes) })
      input.dispatchEvent(e)
    }
  })
  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).click()
  await expect(page.getByTestId('keys-midi')).toContainText('MIDI input: Fake keys')
  const send = (bytes: number[]) => page.evaluate((b) => (window as unknown as { fakeMidi: (b: number[]) => void }).fakeMidi(b), bytes)
  await send([0x90, 62, 100])
  await expect(key(page, 'D4')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => notes(page)).toEqual([{ type: 'on', note: 62, instrument: 'triangle', source: 'midi' }])
  await send([0x90, 62, 0])
  await expect(key(page, 'D4')).toHaveAttribute('aria-pressed', 'false')
  await send([0x92, 67, 90])
  await send([0x82, 67, 0])
  expect((await notes(page)).map((n) => `${n.type} ${n.note}`)).toEqual(['on 62', 'off 62', 'on 67', 'off 67'])
})

test('Stop lets go of every held note, and a key still held sounds again only when pressed again', async ({ page }) => {
  // B-121: Stop rebuilds the worklet's engine, so it is a panic: the pointer, the computer key and the MIDI note
  // held across it are let go, shown so and silent; the next Play and a new press work as before.
  await page.addInitScript(() => {
    const input = Object.assign(new EventTarget(), { id: 'fake-1', name: 'Fake keys', manufacturer: 'Test', type: 'input' })
    const access = Object.assign(new EventTarget(), { inputs: new Map([['fake-1', input]]), outputs: new Map(), sysexEnabled: false })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', { configurable: true, value: async () => access })
    ;(window as unknown as { fakeMidi: (b: number[]) => void }).fakeMidi = (bytes) => {
      const e = new Event('midimessage')
      Object.defineProperty(e, 'data', { value: new Uint8Array(bytes) })
      input.dispatchEvent(e)
    }
  })
  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).click()
  await expect(page.getByTestId('keys-midi')).toContainText('MIDI input: Fake keys')
  const send = (bytes: number[]) => page.evaluate((b) => (window as unknown as { fakeMidi: (b: number[]) => void }).fakeMidi(b), bytes)
  // A sample instrument, so the worklet's play count shows each note-on that reached it (the pattern plays synths).
  await panel(page).getByRole('combobox', { name: 'Instrument' }).selectOption('flbass')
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  const played = async () => (await page.evaluate(() => window.__creamDebug!.worklet())).played['flbass:0'] ?? 0
  const pressed = () => panel(page).locator('.cm-key[aria-pressed="true"]')
  // Play and Stop are clicked by dispatching the event: a real click would move the held mouse and the focus.
  const stopButton = page.getByRole('button', { name: 'Stop', exact: true })
  const playButton = page.getByRole('button', { name: 'Play', exact: true })

  await playButton.dispatchEvent('click')
  await waitForFirstEvent(page)
  await key(page, 'C4').hover()
  await page.mouse.down()
  await page.keyboard.down('d')
  await send([0x90, 67, 100])
  await expect(pressed()).toHaveCount(3)
  await expect.poll(played).toBe(3)
  expect((await notes(page)).map((n) => `${n.type} ${n.note} ${n.source}`)).toEqual(['on 60 pointer', 'on 52 key', 'on 67 midi'])

  await stopButton.dispatchEvent('click')
  await expect(pressed()).toHaveCount(0)
  expect(await notes(page)).toEqual([])
  const stoppedAt = await page.evaluate(() => window.__creamDebug!.audioTime)
  await page.waitForFunction((t) => window.__creamDebug!.audioTime > t + 0.5, stoppedAt)
  expect(await peak(page)).toBe(0)

  // Still held: the computer key repeats, the mouse drags onto another key, the MIDI key sends nothing. None restarts.
  for (let i = 0; i < 3; i++) await page.keyboard.down('d')
  await key(page, 'D4').hover()
  await expect(pressed()).toHaveCount(0)
  expect(await notes(page)).toEqual([])
  expect(await played()).toBe(3)
  expect(await peak(page)).toBe(0)
  // Let go off the keyboard; a new press off it, dragged onto a key, plays that key (a new press, not a held one).
  await page.mouse.move(0, 0)
  await page.mouse.up()
  await page.keyboard.up('d')
  await send([0x80, 67, 0])
  expect(await notes(page)).toEqual([])
  const c4 = await key(page, 'C4').boundingBox()
  await page.mouse.move(c4!.x + c4!.width / 2, c4!.y + c4!.height + 15)
  await page.mouse.down()
  await page.mouse.move(c4!.x + c4!.width / 2, c4!.y + c4!.height - 10)
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(played).toBe(4)
  await page.mouse.move(0, 0)
  await page.mouse.up()
  await expect(pressed()).toHaveCount(0)
  expect((await notes(page)).map((n) => `${n.type} ${n.note} ${n.source}`)).toEqual(['on 60 pointer', 'off 60 pointer'])

  await playButton.dispatchEvent('click')
  await waitForFirstEvent(page)
  await focusKeys(page)
  await page.keyboard.down('f')
  await expect(key(page, 'F3')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await notes(page)).at(-1)).toEqual({ type: 'on', note: 53, instrument: 'flbass', source: 'key' })
  await expect.poll(played).toBe(5)
  await expect.poll(() => peak(page)).toBeGreaterThan(0)
  await page.keyboard.up('f')
  await stopButton.dispatchEvent('click')
})

/** A fake MIDIAccess with one input, connected; returns send(bytes), a message from that input. */
async function connectFakeMidi(page: Page) {
  await page.addInitScript(() => {
    const input = Object.assign(new EventTarget(), { id: 'fake-1', name: 'Fake keys', manufacturer: 'Test', type: 'input' })
    const access = Object.assign(new EventTarget(), { inputs: new Map([['fake-1', input]]), outputs: new Map(), sysexEnabled: false })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', { configurable: true, value: async () => access })
    ;(window as unknown as { fakeMidi: (b: number[]) => void }).fakeMidi = (bytes) => {
      const e = new Event('midimessage')
      Object.defineProperty(e, 'data', { value: new Uint8Array(bytes) })
      input.dispatchEvent(e)
    }
  })
  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).click()
  await expect(page.getByTestId('keys-midi')).toContainText('MIDI input: Fake keys')
  return (bytes: number[]) => page.evaluate((b) => (window as unknown as { fakeMidi: (b: number[]) => void }).fakeMidi(b), bytes)
}

/** Waits `seconds` of audio time. */
async function audioWait(page: Page, seconds: number) {
  const t = await page.evaluate(() => window.__creamDebug!.audioTime)
  await page.waitForFunction(([t, s]) => window.__creamDebug!.audioTime > t + s, [t, seconds] as const)
}

test('a MIDI note plays at its velocity: 32 sounds well under half as loud as 127', async ({ page }) => {
  // B-125: the worklet's peak since the last Stop, for the same note at each velocity, with a Stop between.
  const send = await connectFakeMidi(page)
  const stopButton = page.getByRole('button', { name: 'Stop', exact: true })
  const loudness = async (velocity: number) => {
    await send([0x90, 60, velocity])
    await page.waitForFunction(() => window.__creamDebug!.audioReady)
    await expect.poll(() => peak(page)).toBeGreaterThan(0)
    await audioWait(page, 0.3)
    const p = await peak(page)
    await send([0x80, 60, 0])
    await stopButton.click()
    await expect.poll(() => peak(page)).toBe(0)
    return p
  }
  const loud = await loudness(127)
  const soft = await loudness(32)
  expect(soft).toBeGreaterThan(0)
  expect(soft / loud).toBeLessThan(0.5)
})

test('the sustain pedal holds a released MIDI note until it lifts, but not one still held', async ({ page }) => {
  // B-125: CC64 at 64 or more holds the pedal down. A note let go of under it is shown released but keeps sounding
  // (no note-off reaches the transport) until the pedal lifts; a note still held then sounds until let go of.
  const send = await connectFakeMidi(page)
  const level = () => page.evaluate(() => window.__creamDebug!.level())
  const log = async () => (await notes(page)).map((n) => `${n.type} ${n.note}`)

  await send([0xb0, 64, 127])
  await send([0x90, 60, 100])
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'true')
  await send([0x80, 60, 0])
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'false')
  await page.waitForFunction(() => window.__creamDebug!.audioReady)
  await audioWait(page, 0.4)
  expect(await log()).toEqual(['on 60'])
  expect(await level()).toBeGreaterThan(0.01)

  // E4 is pressed and still held when the pedal lifts: C4 stops, E4 sounds on.
  await send([0x90, 64, 100])
  await send([0xb0, 64, 63])
  await expect.poll(log).toEqual(['on 60', 'on 64', 'off 60'])
  await audioWait(page, 0.4)
  expect(await level()).toBeGreaterThan(0.01)
  await expect(key(page, 'E4')).toHaveAttribute('aria-pressed', 'true')
  await send([0x80, 64, 0])
  await expect(key(page, 'E4')).toHaveAttribute('aria-pressed', 'false')
  expect(await log()).toEqual(['on 60', 'on 64', 'off 60', 'off 64'])
  await audioWait(page, 0.4)
  expect(await level()).toBe(0)
})

test('Stop lets go of sustained notes too', async ({ page }) => {
  // B-125 with B-121: a note sustained by the pedal is silenced by Stop and not restarted when the pedal lifts.
  const send = await connectFakeMidi(page)
  await send([0xb0, 64, 127])
  await send([0x90, 67, 100])
  await send([0x80, 67, 0])
  await page.waitForFunction(() => window.__creamDebug!.audioReady)
  await expect.poll(() => peak(page)).toBeGreaterThan(0)
  expect((await notes(page)).map((n) => `${n.type} ${n.note}`)).toEqual(['on 67'])

  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  expect(await notes(page)).toEqual([])
  await audioWait(page, 0.5)
  expect(await peak(page)).toBe(0)
  await send([0xb0, 64, 0])
  await audioWait(page, 0.3)
  expect(await notes(page)).toEqual([])
  expect(await peak(page)).toBe(0)
  await expect(panel(page).locator('.cm-key[aria-pressed="true"]')).toHaveCount(0)
})

test('a MIDI input plugged in after Connect plays without Refresh, and one removed lets go of its notes', async ({ page }) => {
  // B-122: a fake MIDIAccess that starts with one input. window.plugMidi(id, name, connected) adds or removes an
  // input and dispatches `statechange` on the access, as a browser does (an unplugged port stays in the map as
  // 'disconnected'); window.fakeMidi(id, bytes) sends a message from an input.
  await page.addInitScript(() => {
    type Port = EventTarget & { id: string; name: string; manufacturer: string; type: string; state: string }
    const port = (id: string, name: string): Port =>
      Object.assign(new EventTarget(), { id, name, manufacturer: 'Test', type: 'input', state: 'connected' })
    const inputs = new Map<string, Port>([['fake-1', port('fake-1', 'Fake keys')]])
    const access = Object.assign(new EventTarget(), { inputs, outputs: new Map(), sysexEnabled: false })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', { configurable: true, value: async () => access })
    const w = window as unknown as Record<string, unknown>
    w.plugMidi = (id: string, name: string, connected: boolean) => {
      const p = inputs.get(id) ?? port(id, name)
      p.state = connected ? 'connected' : 'disconnected'
      inputs.set(id, p)
      const e = new Event('statechange')
      Object.defineProperty(e, 'port', { value: p })
      access.dispatchEvent(e)
    }
    w.fakeMidi = (id: string, bytes: number[]) => {
      const e = new Event('midimessage')
      Object.defineProperty(e, 'data', { value: new Uint8Array(bytes) })
      inputs.get(id)!.dispatchEvent(e)
    }
  })
  type Fakes = { plugMidi: (id: string, name: string, on: boolean) => void; fakeMidi: (id: string, b: number[]) => void }
  const plug = (id: string, name: string, on: boolean) =>
    page.evaluate(([i, n, o]) => (window as unknown as Fakes).plugMidi(i, n, o), [id, name, on] as const)
  const send = (id: string, bytes: number[]) => page.evaluate(([i, b]) => (window as unknown as Fakes).fakeMidi(i, b), [id, bytes] as const)

  await open(page)
  await panel(page).getByRole('button', { name: 'Connect MIDI input' }).click()
  const status = page.getByTestId('keys-midi')
  await expect(status).toContainText('MIDI input: Fake keys')
  // B-138: the list follows itself, so there is no Refresh; the focus moves from the gone button to the status.
  await expect(panel(page).getByRole('button', { name: /MIDI/ })).toHaveCount(0)
  await expect(status).toBeFocused()

  await plug('fake-2', 'Fake pads', true)
  await expect(status).toContainText('MIDI input: Fake keys, Fake pads')
  await send('fake-2', [0x90, 64, 100])
  await expect(key(page, 'E4')).toHaveAttribute('aria-pressed', 'true')
  await send('fake-1', [0x90, 60, 100])
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'true')

  // Unplugging the pads with E4 held lets go of E4 only; the keys' C4 still sounds.
  await plug('fake-2', 'Fake pads', false)
  await expect(status).toContainText('MIDI input: Fake keys')
  await expect(status).not.toContainText('Fake pads')
  await expect(key(page, 'E4')).toHaveAttribute('aria-pressed', 'false')
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'true')
  expect((await notes(page)).map((n) => `${n.type} ${n.note}`)).toEqual(['on 64', 'on 60', 'off 64'])

  // A message from the unplugged port no longer plays.
  await send('fake-2', [0x90, 67, 100])
  await send('fake-1', [0x80, 60, 0])
  await expect(key(page, 'C4')).toHaveAttribute('aria-pressed', 'false')
  expect((await notes(page)).map((n) => `${n.type} ${n.note}`)).toEqual(['on 64', 'on 60', 'off 64', 'off 60'])

  // Plugged back in, it plays again.
  await plug('fake-2', 'Fake pads', true)
  await expect(status).toContainText('MIDI input: Fake keys, Fake pads')
  await send('fake-2', [0x90, 67, 100])
  await expect(key(page, 'G4')).toHaveAttribute('aria-pressed', 'true')
})

test('without Web MIDI the panel says so and the keys still play', async ({ page, browserName }) => {
  // WebKit has no Web MIDI; elsewhere it is taken away before the page loads.
  if (browserName !== 'webkit')
    await page.addInitScript(() => {
      delete (Navigator.prototype as { requestMIDIAccess?: unknown }).requestMIDIAccess
    })
  await open(page)
  await expect(page.getByTestId('keys-midi')).toHaveText('MIDI is unavailable in this browser; the keys and the computer keyboard still play.')
  await expect(panel(page).getByRole('button', { name: 'Connect MIDI input' })).toHaveCount(0)
  await key(page, 'A3').click()
  await focusKeys(page)
  await page.keyboard.press('h')
  expect(await ons(page)).toEqual([57, 57])
})

type Sample = { t: number; lit: string }

test('the notes the pattern sounds light up, on audible time', async ({ page }) => {
  await open(page)
  await page.evaluate(() => window.__creamDebug!.setCps(1))
  await page.evaluate(() => {
    const w = window as unknown as { samples: Sample[]; stopSampling: () => void }
    w.samples = []
    // Sampled once per animation frame, after the panel's own frame callback (registered earlier), so each sample
    // pairs the keys the panel just painted with the audible time of that frame. A 25 ms timer could fire between
    // frames and pair a fresh clock with the previous frame's paint, which under machine load is far behind (B-100).
    let id = 0
    const sample = () => {
      const lit = [...document.querySelectorAll('[data-testid="keys-panel"] [data-sounding]')].map((e) => e.getAttribute('aria-label')).join('|')
      w.samples.push({ t: window.__creamDebug!.audibleTime(), lit })
      id = requestAnimationFrame(sample)
    }
    id = requestAnimationFrame(sample)
    w.stopSampling = () => cancelAnimationFrame(id)
  })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.marks().length)).toBeGreaterThan(0)
  const t0 = await page.evaluate(() => Math.min(...window.__creamDebug!.marks().map((m) => m.time)))
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.audibleTime()), { timeout: 5000 }).toBeGreaterThan(t0 + 2.05)
  const samples = await page.evaluate(() => {
    const w = window as unknown as { samples: Sample[]; stopSampling: () => void }
    w.stopSampling()
    return w.samples
  })
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(panel(page).locator('[data-sounding]')).toHaveCount(0)

  // Over two cycles: c3 for the first half of each, e3 for the third quarter, g3 for the last; nothing before it
  // starts. A sample within 30 ms of an edge may show either side.
  const TOLERANCE = 0.03
  const seen: Record<string, number> = {}
  for (const s of samples.filter((s) => s.t < t0 + 2)) {
    const x = s.t < t0 ? s.t - t0 : (s.t - t0) % 1
    if ([0, 0.5, 0.75, 1].some((b) => Math.abs(x - b) <= TOLERANCE)) continue
    const expected = x < 0 ? '' : x < 0.5 ? 'C3' : x < 0.75 ? 'E3' : 'G3'
    expect(s.lit, `at ${x.toFixed(3)} s`).toBe(expected)
    seen[expected] = (seen[expected] ?? 0) + 1
  }
  expect(Object.keys(seen).filter(Boolean).sort()).toEqual(['C3', 'E3', 'G3'])
})

test('the keyboard is also a canvas view, Cmd/Ctrl+6, and plays there', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => localStorage.clear())
  await reloadStudio(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+6')
  const canvas = page.getByTestId('panel-code')
  await expect(page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: 'Keyboard' })).toHaveAttribute('aria-checked', 'true')
  await canvas.getByRole('button', { name: 'G4', exact: true }).click()
  await expect.poll(() => ons(page)).toEqual([67])
})

test('in light, dark and stage every sharp key is darker than every natural key', async ({ page }) => {
  // B-124: piano convention. Relative luminance by the WCAG formula, on each key's computed background, read once
  // the theme's background transitions have finished.
  await open(page)
  const select = page.getByRole('combobox', { name: 'Theme' })
  for (const t of ['light', 'dark', 'stage'] as const) {
    await select.selectOption(t)
    await expect(page.locator('html')).toHaveClass(`theme-${t}`)
    const { sharps, naturals } = await page.evaluate(async () => {
      await Promise.all(document.getAnimations().map((a) => a.finished))
      const lum = (el: Element) => {
        const [r, g, b] = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
          const c = Number(v) / 255
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const of = (sel: string) => [...document.querySelectorAll(`[data-testid="keys-panel"] ${sel}`)].map(lum)
      return { sharps: of('.cm-key-black'), naturals: of('.cm-key-white') }
    })
    expect(sharps, t).toHaveLength(10)
    expect(naturals, t).toHaveLength(15)
    expect(Math.max(...sharps), t).toBeLessThan(Math.min(...naturals))
  }
})

// B-163: each sample recorded at a note other than C4 says so in its tooltip, as the manifest says.
// B-218: the visible names are plain words with the code name after them; the root note is in the tooltip only.
test('the instrument list shows plain names, and each rooted sound\'s root note with C4 = 60 in the tooltip', async ({ page }) => {
  const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '../public/samples/manifest.json'), 'utf8')) as Manifest
  const label = (m: number) => noteName(m).toUpperCase()
  const rooted = manifest.sounds.flatMap((s) => {
    const roots = s.files.map((f) => f.root ?? s.root ?? 60)
    if (roots.every((r) => r === 60)) return []
    return [[s.name, (roots.every((r) => r === roots[0]) ? [roots[0]] : roots).map(label).join(', ')]]
  })
  expect(rooted).toContainEqual(['flbass', 'C2, C3'])
  await open(page)
  const select = panel(page).getByLabel('Instrument')
  await expect(select.locator('optgroup[label="Synths"] option')).toHaveText(['Triangle synth', 'Sine synth', 'Sawtooth synth', 'Square synth', 'FM synth'])
  const samples = select.locator('optgroup[label="Samples"] option')
  await expect(samples).toHaveCount(manifest.sounds.length)
  await expect(samples.first()).toHaveText('Bass drum (bd)')
  for (const text of await samples.allTextContents()) expect(text).not.toMatch(/root|·/)
  for (const [name, roots] of rooted)
    await expect(samples.and(page.locator(`[value="${name}"]`))).toHaveAttribute('title', `${name} is recorded at ${roots}, so a key plays it transposed from there (C4 = 60, middle C)`)
  const flbass = samples.and(page.locator('[value="flbass"]'))
  await expect(flbass).toHaveText('Bass guitar (flbass)')
  await expect(samples.and(page.locator('[value="bd"]'))).not.toHaveAttribute('title')
  await expect(select).not.toHaveAttribute('title')
  await select.selectOption('flbass')
  await expect(select).toHaveAttribute('title', /recorded at C2, C3.*C4 = 60/)
})
