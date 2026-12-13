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
export type MidiControl = { type: 'cc'; channel: number; controller: number; value: number }

/** The sustain (damper) pedal's controller number; a value of 64 or more holds it down. */
export const SUSTAIN = 64

/**
 * A note-on or note-off from raw MIDI bytes (a note-on with velocity 0 is a note-off), or a control change;
 * undefined for anything else.
 */
export function parseMidi(data: ArrayLike<number>): MidiNote | MidiControl | undefined {
  if (data.length < 3) return undefined
  const kind = data[0] & 0xf0
  const channel = data[0] & 0x0f
  if (kind === 0xb0) return { type: 'cc', channel, controller: data[1] & 0x7f, value: data[2] & 0x7f }
  const note = data[1] & 0x7f
  const velocity = data[2] & 0x7f
  if (kind === 0x90 && velocity > 0) return { type: 'on', channel, note, velocity }
  if (kind === 0x80 || kind === 0x90) return { type: 'off', channel, note, velocity }
  return undefined
}

/**
 * The sustain pedal's hold (B-125). Pedals are named by a prefix (one per MIDI input and channel) that the ids of
 * the notes they hold start with. A note let go of while its pedal is down keeps sounding until the pedal lifts;
 * one still held when the pedal lifts keeps sounding until it is let go of. The panel asks before each release.
 */
export class Sustain {
  private down = new Set<string>()
  /** The notes let go of under a pedal, still sounding. */
  readonly sustained = new Set<string>()

  /** Whether the note `id`, just let go of, should keep sounding; if so it is now sustained. */
  hold(id: string) {
    for (const pedal of this.down) {
      if (!id.startsWith(pedal)) continue
      this.sustained.add(id)
      return true
    }
    return false
  }

  /** The note `id` is pressed again: it is no longer only sustained. */
  press(id: string) {
    this.sustained.delete(id)
  }

  /** Sets pedal `prefix` down or up; returns the sustained notes its lifting lets go of. */
  pedal(prefix: string, down: boolean): string[] {
    if (down) {
      this.down.add(prefix)
      return []
    }
    if (!this.down.delete(prefix)) return []
    const freed = [...this.sustained].filter((id) => id.startsWith(prefix))
    for (const id of freed) this.sustained.delete(id)
    return freed
  }

  /** Lifts every pedal whose prefix starts with `prefix` (an input unplugged); returns the notes that lets go of. */
  lift(prefix: string): string[] {
    return [...this.down].filter((p) => p.startsWith(prefix)).flatMap((p) => this.pedal(p, false))
  }

  /** Forgets everything sustained (Stop), keeping the pedals as they are. */
  clear() {
    this.sustained.clear()
  }
}

/** The computer key that holds the on-screen and computer-key notes as the sustain pedal holds MIDI notes (B-160). */
export const SUSTAIN_KEYS = ['ShiftLeft', 'ShiftRight']
/** The ids of the notes the sustain key holds start with these: a pointer, the A row, Space or Enter on a key. */
export const LOCAL_NOTES = ['pointer:', 'key:', 'button:']

/** Sets the sustain key down or up for every local note source; returns the sustained notes its lifting lets go of. */
export const localPedal = (sustain: Sustain, down: boolean) => LOCAL_NOTES.flatMap((prefix) => sustain.pedal(prefix, down))
