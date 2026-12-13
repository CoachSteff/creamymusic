import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-151: the agent lists the MIDI outputs and plays a note through the platform's MIDI layer. The model's replies
// are recorded (src/agent/fixtures/openai-midi.json) and handed out by the stubbed llm.call, so no model runs. A fake
// MIDIAccess records what each output is sent; window.unplug(id) marks a port 'disconnected' as Chromium does.

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, '../src/agent/fixtures/openai-midi.json'), 'utf8'))

type Sent = { id: string; data: number[]; timestamp: number }

test('the agent lists the MIDI outputs and sends a note-on and the matching note-off to the chosen one', async ({ page }) => {
  await page.addInitScript(() => {
    const sent: { id: string; data: number[]; timestamp: number }[] = []
    const port = (id: string, name: string) => Object.assign(new EventTarget(), {
      id, name, manufacturer: 'Test', type: 'output', state: 'connected',
      send: (data: number[], timestamp: number) => void sent.push({ id, data: [...data], timestamp }),
    })
    const outputs = new Map([['out-1', port('out-1', 'Fake synth')], ['out-2', port('out-2', 'Fake drums')]])
    const access = Object.assign(new EventTarget(), { inputs: new Map(), outputs, sysexEnabled: false })
    Object.defineProperty(Navigator.prototype, 'requestMIDIAccess', { configurable: true, value: async () => access })
    const w = window as unknown as Record<string, unknown>
    w.midiSent = sent
    w.unplug = (id: string) => {
      outputs.get(id)!.state = 'disconnected'
      access.dispatchEvent(new Event('statechange'))
    }
  })
  await openStudio(page)
  const sent = () => page.evaluate(() => (window as unknown as { midiSent: Sent[] }).midiSent)

  const run = await page.evaluate(({ provider, model, prompt, replies }) => window.__creamDebug!.runAgent!({ provider, model, prompt, replies }), fixture)
  expect(run).toMatchObject({ status: 'done', text: 'Played middle C on Fake synth.', steps: 4, requests: 4 })
  expect(run.results.map((r) => [r.name, r.isError])).toEqual([['list_midi_outputs', false], ['send_midi_note', true], ['send_midi_note', false]])
  expect(JSON.parse(run.results[0].content).outputs).toEqual([
    { id: 'out-1', name: 'Fake synth', manufacturer: 'Test' }, { id: 'out-2', name: 'Fake drums', manufacturer: 'Test' },
  ])
  expect(run.results[1].content).toBe('Error: there is no connected MIDI output with id "out-9"; the outputs are: "out-1" (Fake synth), "out-2" (Fake drums)')

  const notes = await sent()
  expect(notes.map(({ id, data }) => [id, data])).toEqual([['out-1', [0x90, 60, 96]], ['out-1', [0x80, 60, 0]]])
  expect(notes[1].timestamp - notes[0].timestamp).toBeCloseTo(200, 3)

  // Unplugged, the synth is no longer a target: the same call answers with an error naming its id, and sends nothing.
  await page.evaluate(() => (window as unknown as { unplug: (id: string) => void }).unplug('out-1'))
  const again = await page.evaluate(({ provider, model, prompt, replies }) => window.__creamDebug!.runAgent!({ provider, model, prompt, replies }), {
    ...fixture, replies: [fixture.replies[2], fixture.replies[3]],
  })
  expect(again.results).toEqual([{
    name: 'send_midi_note', isError: true, content: 'Error: there is no connected MIDI output with id "out-1"; the outputs are: "out-2" (Fake drums)',
  }])
  expect(await sent()).toHaveLength(2)
})
