// What a pattern does musically, read straight from the tree: no audio is rendered.

import { assertDocument, onsets, query, r, type PatternDocument, type Rational, type Value } from '@creamymusic/core';
import { noteNumber } from '@creamymusic/audio-engine';
import { findKey, type Key } from './key.ts';

export type TreeAnalysis = {
  cycles: number;
  /** Events that start inside [0, cycles). */
  events: number;
  /** Events that carry a note (a MIDI number or a note name such as "eb3"). */
  notes: number;
  /** Events per cycle. */
  density: number;
  /** Distinct onset times in [0, cycles), sorted, exact. */
  onsets: Rational[];
  /** Duration-weighted pitch-class distribution, C first, in cycles. */
  pitchClasses: number[];
  /** Krumhansl-Schmuckler key, or null when the pattern has no notes. */
  key: Key | null;
  /** Lowest, highest and mean MIDI note, or null when the pattern has no notes. */
  register: { lowest: number; highest: number; mean: number } | null;
};

/** The MIDI note an event value plays, as audio-engine reads it (from-core.ts), or undefined for a sound name. */
export function noteOf(value: Value): number | undefined {
  return typeof value === 'number' ? value : noteNumber(value);
}

export function analyseTree(doc: unknown, options: { cycles: number }): TreeAnalysis {
  assertDocument(doc);
  const { cycles } = options;
  if (!Number.isInteger(cycles) || cycles < 1) throw new RangeError(`cycles must be a positive whole number, got ${cycles}`);
  const events = onsets(query((doc as PatternDocument).root, r(0), r(cycles)));

  const times = new Map<string, Rational>();
  const pitchClasses = new Array<number>(12).fill(0);
  const notes: number[] = [];
  for (const e of events) {
    times.set(e.whole.begin.toString(), e.whole.begin);
    const note = noteOf(e.value);
    if (note === undefined) continue;
    notes.push(note);
    pitchClasses[((Math.round(note) % 12) + 12) % 12] += e.whole.end.sub(e.whole.begin).toNumber();
  }
  const sorted = [...times.values()].sort((a, b) => a.cmp(b));
  const register = notes.length
    ? { lowest: Math.min(...notes), highest: Math.max(...notes), mean: notes.reduce((s, n) => s + n, 0) / notes.length }
    : null;
  return {
    cycles,
    events: events.length,
    notes: notes.length,
    density: events.length / cycles,
    onsets: sorted,
    pitchClasses,
    key: findKey(pitchClasses),
    register,
  };
}
