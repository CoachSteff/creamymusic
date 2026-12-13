import { useEffect, useRef, useState } from 'react'
import { UnavailableError, type MidiPortInfo, type Platform } from '@creamymusic/platform'

const names = (outputs: MidiPortInfo[]) => outputs.map((o) => o.name)

/** The names of every MIDI output the platform sees. Connecting may prompt in a browser, so it waits for a click. */
export async function listMidiOutputs(platform: Platform): Promise<string[]> {
  const midi = await platform.midi.connect()
  return names(midi.outputs())
}

export const MIDI_FAILED = 'MIDI could not start.'

/**
 * Once shown, the list follows outputs plugged in or removed (B-138), so there is nothing to refresh and the
 * button goes; the focus moves to the list it revealed.
 *
 * B-111: when requestMIDIAccess itself fails (CoreMIDI's InvalidStateError, say), the panel says MIDI could not
 * start and offers Restart MIDI. That tries a fresh access first. Chromium can keep a failed MIDI session for the
 * page's lifetime, so if the fresh attempt fails too, it reloads the page, which starts a new session; the
 * library is already saved, only undo history is lost.
 */
export function MidiOutputs({ platform, reload = () => location.reload() }: { platform: Platform; reload?: () => void }) {
  const [outputs, setOutputs] = useState<string[]>()
  const [error, setError] = useState<{ message: string; restart: boolean }>()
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
      if (e instanceof UnavailableError) return setError({ message: e.message, restart: false })
      if (restart) return reload()
      setError({ message: MIDI_FAILED, restart: true })
    }
  }

  return (
    <section aria-label="MIDI outputs" className="mt-6">
      <h2 className="text-lg font-semibold">MIDI outputs</h2>
      {!outputs && !error?.restart && (
        <button type="button" className="mt-2 underline" onClick={() => void load()}>
          Show MIDI outputs
        </button>
      )}
      {error && <p role="alert">{error.message}</p>}
      {error?.restart && (
        <button type="button" className="mt-2 underline" onClick={() => void load(true)}>
          Restart MIDI
        </button>
      )}
      {outputs && (
        <ul ref={list} tabIndex={-1} className="mt-2 space-y-1" data-testid="midi-outputs">
          {outputs.length === 0 ? <li>No MIDI outputs found</li> : outputs.map((name, i) => <li key={i}>{name}</li>)}
        </ul>
      )}
    </section>
  )
}
