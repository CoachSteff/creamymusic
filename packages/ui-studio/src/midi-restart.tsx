// B-111, shared since B-167 by the MIDI outputs list and the keyboard's MIDI input: when requestMIDIAccess itself
// fails (CoreMIDI's InvalidStateError, say), the panel says MIDI could not start and offers Restart MIDI. That
// tries a fresh access first. Chromium can keep a failed MIDI session for the page's lifetime, so if the fresh
// attempt fails too, it offers to reload the page, which starts a new session. The library is already saved, so
// only undo history is lost, and the warning says so and lets the user cancel.

import { UnavailableError } from '@creamymusic/platform'

export const MIDI_FAILED = 'MIDI could not start.'
export const RELOAD_WARNING =
  'MIDI still could not start. Reloading the page starts it afresh. Your songs are saved, but undo history will be lost. Reload now?'

/** Reloads the page once the user has agreed to lose undo history. */
export const confirmReload = () => {
  if (window.confirm(RELOAD_WARNING)) location.reload()
}

export type MidiFailure = { message: string; restart: boolean }

/**
 * What a failed connect shows. A platform without Web MIDI cannot be restarted. A failure on Restart MIDI's own
 * fresh attempt asks to reload; if the user cancels, the failure stays on screen with Restart MIDI.
 */
export function midiFailure(e: unknown, restart: boolean, reload: () => void): MidiFailure {
  if (e instanceof UnavailableError) return { message: e.message, restart: false }
  if (restart) reload()
  return { message: MIDI_FAILED, restart: true }
}

export function RestartMidi({ onClick, className = 'mt-2 underline' }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" className={className} onClick={onClick}>
      Restart MIDI
    </button>
  )
}
