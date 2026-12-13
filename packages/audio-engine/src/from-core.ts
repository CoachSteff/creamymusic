// Turns pattern events from @creamymusic/core into timed SoundEvents. A number is a MIDI note, a note name
// such as "c4", "eb3" or "f#5" is a note, any other string names a sound (an oscillator or a sample).

import { noteNumber, onsets, type Event } from '@creamymusic/core';
import type { SoundEvent, SoundParams } from './params.ts';

export { noteNumber };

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
    // A mixer strip's level and pan (B-033): the level scales the voice's own gain, the pan places it.
    if (e.gain !== undefined) params.postgain = e.gain;
    if (e.pan !== undefined) params.pan = e.pan;
    const begin = e.whole.begin.toNumber();
    return { time: begin / cps, duration: (e.whole.end.toNumber() - begin) / cps, params };
  });
}
