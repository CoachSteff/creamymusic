// The on-screen keyboard's model (B-078): which keys it shows, what the computer keyboard plays and what a MIDI
// message means. Pure, so the panel and the tests share it.

import { noteName } from '@creamymusic/core'

/** The lowest octave the keyboard can show, and the highest it can start at (C7 to C9 tops out at note 120). */
export const MIN_OCTAVE = 0
export const MAX_OCTAVE = 7
export const DEFAULT_OCTAVE = 3
/** Two octaves and the C above them. */
export const KEY_COUNT = 25

/** The A row, by physical key (KeyboardEvent.code), as semitones above the lowest C shown: one octave and a C. */
export const COMPUTER_KEYS: Record<string, number> = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6,
  KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12,
}
export const OCTAVE_DOWN = 'KeyZ'
export const OCTAVE_UP = 'KeyX'

export type PianoKey = { note: number; label: string; black: boolean; /** White keys to its left. */ white: number }

const BLACK = new Set([1, 3, 6, 8, 10])

/** MIDI note of C in `octave` (C4 is 60). */
export const lowestNote = (octave: number) => 12 * (octave + 1)

export const clampOctave = (octave: number) => Math.min(MAX_OCTAVE, Math.max(MIN_OCTAVE, octave))

/** The label a key carries: its note name, as "C4" or "C#4". */
export const keyLabel = (note: number) => {
  const name = noteName(note)
  return name[0].toUpperCase() + name.slice(1)
}

/** The keys from C in `octave` up, KEY_COUNT of them, in pitch order. */
export function pianoKeys(octave: number): PianoKey[] {
  const keys: PianoKey[] = []
  let white = 0
  for (let i = 0; i < KEY_COUNT; i++) {
    const note = lowestNote(octave) + i
    const black = BLACK.has(note % 12)
    keys.push({ note, label: keyLabel(note), black, white })
    if (!black) white++
  }
  return keys
}

export type MidiNote = { type: 'on' | 'off'; channel: number; note: number; velocity: number }

/** A note-on or note-off from raw MIDI bytes (a note-on with velocity 0 is a note-off); undefined for anything else. */
export function parseMidi(data: ArrayLike<number>): MidiNote | undefined {
  if (data.length < 3) return undefined
  const kind = data[0] & 0xf0
  const channel = data[0] & 0x0f
  const note = data[1] & 0x7f
  const velocity = data[2] & 0x7f
  if (kind === 0x90 && velocity > 0) return { type: 'on', channel, note, velocity }
  if (kind === 0x80 || kind === 0x90) return { type: 'off', channel, note, velocity }
  return undefined
}
