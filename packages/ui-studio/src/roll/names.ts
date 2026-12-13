// Row names in the piano roll (B-235): a black-key row is named the way the code writes its notes, so "eb5" in the
// code reads eb5 on the row, not d#5. A row whose notes are written with flats takes the flat name; every other row,
// one written with sharps or one no note names, keeps the sharp name noteName gives by default.

import { noteName, type Value } from '@creamymusic/core'

const ACCIDENTAL = /^[a-g](#|b|s|f)?-?\d*$/i

/** The pitches whose notes the code writes with a flat ("eb5", "bf4") more often than with a sharp. */
export function flatPitches(notes: { value: Value; pitch: number }[]): Set<number> {
  const lean = new Map<number, number>()
  for (const { value, pitch } of notes) {
    if (typeof value !== 'string') continue
    const mark = ACCIDENTAL.exec(value)?.[1]?.toLowerCase()
    if (!mark) continue
    lean.set(pitch, (lean.get(pitch) ?? 0) + (mark === 'b' || mark === 'f' ? 1 : -1))
  }
  return new Set([...lean].filter(([, n]) => n > 0).map(([p]) => p))
}

/** A function naming each row of the roll for these notes. */
export function rowNamer(notes: { value: Value; pitch: number }[]): (pitch: number) => string {
  const flats = flatPitches(notes)
  return (pitch) => noteName(pitch, flats.has(pitch))
}
