// Row names in the piano roll (B-235): a black-key row is named the way the code writes its notes, so "eb5" in the
// code reads eb5 on the row, not d#5. A row whose own notes name a spelling takes it; a row no note names takes the
// spelling the pattern mostly writes, so flats and sharps do not mix in one roll. With no black-key notes, or as
// many sharps as flats, a row keeps the sharp name noteName gives by default.

import { noteName, type Value } from '@creamymusic/core'

const ACCIDENTAL = /^[a-g](#|b|s|f)?-?\d*$/i

/** +1 for a note written with a flat ("eb5", "bf4"), -1 for one written with a sharp, 0 otherwise. */
function lean(value: Value): number {
  if (typeof value !== 'string') return 0
  const mark = ACCIDENTAL.exec(value)?.[1]?.toLowerCase()
  return !mark ? 0 : mark === 'b' || mark === 'f' ? 1 : -1
}

/** A function naming each row of the roll for these notes. */
export function rowNamer(notes: { value: Value; pitch: number }[]): (pitch: number) => string {
  const byPitch = new Map<number, number>()
  let overall = 0
  for (const { value, pitch } of notes) {
    const l = lean(value)
    if (!l) continue
    byPitch.set(pitch, (byPitch.get(pitch) ?? 0) + l)
    overall += l
  }
  return (pitch) => noteName(pitch, (byPitch.get(pitch) ?? overall) > 0)
}
