// Turns pattern events from @creamymusic/core into timed SoundEvents. A number is a MIDI note, a note name
// such as "c4", "eb3" or "f#5" is a note, any other string names a sound (an oscillator or a sample).

import { onsets, type Event } from '@creamymusic/core';
import type { SoundEvent, SoundParams } from './params.ts';

const STEP: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** "c4" → 60, "a4" → 69, "eb3" → 51. Octave defaults to 3 (so "c" is 48). */
export function noteNumber(name: string): number | undefined {
  const m = /^([a-g])(#|b|s|f)?(-?\d+)?$/i.exec(name);
  if (!m) return undefined;
  const accidental = m[2] === '#' || m[2] === 's' ? 1 : m[2] === 'b' || m[2] === 'f' ? -1 : 0;
  return 12 * (Number(m[3] ?? 3) + 1) + STEP[m[1].toLowerCase()] + accidental;
}

/** Only events whose onset falls in the queried span sound; `defaults` sets every other parameter. */
export function soundEvents(events: Event[], cps: number, defaults: SoundParams = {}): SoundEvent[] {
  return onsets(events).map((e) => {
    const params: SoundParams = { ...defaults };
    if (typeof e.value === 'number') params.note = e.value;
    else {
      const note = noteNumber(e.value);
      if (note === undefined) params.s = e.value;
      else params.note = note;
    }
    const begin = e.whole.begin.toNumber();
    return { time: begin / cps, duration: (e.whole.end.toNumber() - begin) / cps, params };
  });
}
