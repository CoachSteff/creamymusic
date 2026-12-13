import { useEffect, useRef, useState } from 'react'
import type { MidiPortInfo, Platform } from '@creamymusic/platform'
import { confirmReload, midiFailure, RestartMidi, type MidiFailure } from './midi-restart.tsx'

const names = (outputs: MidiPortInfo[]) => outputs.map((o) => o.name)

/** The names of every MIDI output the platform sees. Connecting may prompt in a browser, so it waits for a click. */
export async function listMidiOutputs(platform: Platform): Promise<string[]> {
  const midi = await platform.midi.connect()
  return names(midi.outputs())
}

/**
 * Once shown, the list follows outputs plugged in or removed (B-138), so there is nothing to refresh and the
 * button goes; the focus moves to the list it revealed.
 *
 * B-111: a failed MIDI start says so and offers Restart MIDI (midi-restart.tsx, shared with the keyboard panel).
 * B-210: it sits in the About dialog, under "This browser".
 */
export function MidiOutputs({ platform, reload = confirmReload }: { platform: Platform; reload?: () => void }) {
  const [outputs, setOutputs] = useState<string[]>()
  const [error, setError] = useState<MidiFailure>()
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

  const load = async (restart = false) => {
    setError(undefined)
    try {
      const midi = await platform.midi.connect()
      stop.current?.()
      stop.current = midi.onOutputsChange((o) => setOutputs(names(o)))
      focusList.current = true
      setOutputs(names(midi.outputs()))
    } catch (e) {
      setError(midiFailure(e, restart, reload))
    }
  }

  return (
    <section aria-label="MIDI outputs" className="mt-2">
      <h4>MIDI outputs</h4>
      {!outputs && !error?.restart && (
        <button type="button" className="mt-2 cm-link-button" onClick={() => void load()}>
          Show MIDI outputs
        </button>
      )}
      {error && <p role="alert">{error.message}</p>}
      {error?.restart && <RestartMidi className="mt-2 cm-link-button" onClick={() => void load(true)} />}
      {outputs && (
        <ul ref={list} tabIndex={-1} className="mt-2 space-y-1" data-testid="midi-outputs">
          {outputs.length === 0 ? <li>No MIDI outputs found</li> : outputs.map((name, i) => <li key={i}>{name}</li>)}
        </ul>
      )}
    </section>
  )
}
