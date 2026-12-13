import { useEffect, useRef, useState } from 'react'
import type { MidiPortInfo, Platform } from '@creamymusic/platform'

const names = (outputs: MidiPortInfo[]) => outputs.map((o) => o.name)

/** The names of every MIDI output the platform sees. Connecting may prompt in a browser, so it waits for a click. */
export async function listMidiOutputs(platform: Platform): Promise<string[]> {
  const midi = await platform.midi.connect()
  return names(midi.outputs())
}

/**
 * Once shown, the list follows outputs plugged in or removed (B-138), so there is nothing to refresh and the
 * button goes; the focus moves to the list it revealed.
 */
export function MidiOutputs({ platform }: { platform: Platform }) {
  const [outputs, setOutputs] = useState<string[]>()
  const [error, setError] = useState<string>()
  const stop = useRef<() => void>(undefined)
  const list = useRef<HTMLUListElement>(null)
  const focusList = useRef(false)
  useEffect(() => () => stop.current?.(), [])
  useEffect(() => {
    if (outputs && focusList.current) {
      focusList.current = false
      list.current?.focus()
    }
  }, [outputs])

  const load = async () => {
    setError(undefined)
    try {
      const midi = await platform.midi.connect()
      stop.current?.()
      stop.current = midi.onOutputsChange((o) => setOutputs(names(o)))
      focusList.current = true
      setOutputs(names(midi.outputs()))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <section aria-label="MIDI outputs" className="mt-6">
      <h2 className="text-lg font-semibold">MIDI outputs</h2>
      {!outputs && (
        <button type="button" className="mt-2 underline" onClick={() => void load()}>
          Show MIDI outputs
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {outputs && (
        <ul ref={list} tabIndex={-1} className="mt-2 space-y-1" data-testid="midi-outputs">
          {outputs.length === 0 ? <li>No MIDI outputs found</li> : outputs.map((name, i) => <li key={i}>{name}</li>)}
        </ul>
      )}
    </section>
  )
}
