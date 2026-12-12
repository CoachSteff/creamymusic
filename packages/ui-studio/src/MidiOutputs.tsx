import { useState } from 'react'
import type { Platform } from '@creamymusic/platform'

/** The names of every MIDI output the platform sees. Connecting may prompt in a browser, so it waits for a click. */
export async function listMidiOutputs(platform: Platform): Promise<string[]> {
  const midi = await platform.midi.connect()
  return midi.outputs().map((o) => o.name)
}

export function MidiOutputs({ platform }: { platform: Platform }) {
  const [outputs, setOutputs] = useState<string[]>()
  const [error, setError] = useState<string>()

  const load = () => {
    setError(undefined)
    listMidiOutputs(platform).then(setOutputs, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  return (
    <section aria-label="MIDI outputs" className="mt-6">
      <h2 className="text-lg font-semibold">MIDI outputs</h2>
      <button type="button" className="mt-2 underline" onClick={load}>
        {outputs ? 'Refresh MIDI outputs' : 'Show MIDI outputs'}
      </button>
      {error && <p role="alert">{error}</p>}
      {outputs && (
        <ul className="mt-2 space-y-1" data-testid="midi-outputs">
          {outputs.length === 0 ? <li>No MIDI outputs found</li> : outputs.map((name, i) => <li key={i}>{name}</li>)}
        </ul>
      )}
    </section>
  )
}
