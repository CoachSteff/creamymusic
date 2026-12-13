// The arpeggiator (B-077), written from our own spec and general knowledge of hardware synth arpeggiators
// (docs/clean-room.md). It is a pure function of time like every other node, so it can be queried anywhere.
//
// The spec:
// - Held notes. At time t the arp "holds" every event of its child whose whole contains t (begin <= t < end).
//   That set is the chord at t. "c e g" stacked, [c,e,g], holds three notes for the whole cycle; a plain
//   sequence holds one note at a time. An empty chord plays nothing.
// - Steps. The cycle is cut into `rate` equal steps (rate 8: steps 1/8 of a cycle long), on a grid fixed to
//   cycle 0, so step k starts at k/rate. Every step whose start lies inside a chord plays one note of it.
// - Gate. A step sounds for `gate` of its length (0 < gate <= 1), never past the end of the note it plays,
//   just as a hardware arp lets go when the key is released.
// - Octaves. The chord is played over `octaves` octaves (1 to 4): first the notes as they are, then each one
//   12 semitones higher, and so on. A number is a MIDI note and gets +12; a note name such as "eb3" becomes the
//   name of the higher note ("eb4", flats kept as flats). A value that is not a note (a sample name) plays as it
//   is in every octave. The first octave keeps the values exactly as written.
// - Order. "as-played" is the order the notes started (earlier first; at the same start, the order they appear
//   in the code). "up" sorts by pitch, low to high (equal pitches keep the as-played order, values that are not
//   notes come last), across all octaves: c e g c' e' g'. "down" is up reversed. "up-down" goes up and back down
//   without playing the top and bottom note twice: c e g c' e' g' e' c' g e, then again. "down-up" is the mirror:
//   g' e' c' g e c e g c' e'. One note on its own just repeats.
// - Counting. The step count restarts when a new note joins the chord: the step at or after the latest start of a
//   held note is step 0 of the order. Releasing a note does not restart it; the order continues over what is left.
// - Random. "random" picks each step's note from the up order with a small hash of `seed` and the step number k
//   (the lowbias32 integer mixer, Math.imul and shifts only, so Node and every browser give the same bits).
//   The same seed always plays the same notes.
// - The event of a step keeps the node id of the note it plays, so the code view highlights that note.

import { noteName, noteNumber } from './notes.ts';
import type { Event, Span } from './query.ts';
import { parseRational, Rational } from './rational.ts';
import type { ArpMode, ArpNode, Value } from './tree.ts';

type Held = { value: Value; nodeId: string; begin: Rational; end: Rational; pitch: number | undefined; gain?: number; pan?: number };

const pitchOf = (v: Value): number | undefined => (typeof v === 'number' ? v : noteNumber(v));
const ceil = (x: Rational): bigint => -new Rational(-x.n, x.d).floor();

/** `value` moved up `octave` octaves; values that are not notes stay as they are. */
export function transpose(value: Value, octave: number): Value {
  if (octave === 0) return value;
  if (typeof value === 'number') return value + 12 * octave;
  const n = noteNumber(value);
  if (n === undefined) return value;
  const flat = /^[a-g](b|f)/i.test(value);
  return noteName(n + 12 * octave, flat);
}

function lowbias32(x: number): number {
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

/** A uniform number in [0, 1) from `seed` and the step number `k`, the same in every JavaScript engine. */
export function arpRandom(seed: number, k: bigint): number {
  const lo = Number(BigInt.asUintN(32, k));
  const hi = Number(BigInt.asUintN(32, k >> 32n));
  return lowbias32(lowbias32(lowbias32((seed >>> 0) ^ 0x9e3779b9) ^ lo) ^ hi) / 2 ** 32;
}

/** The notes held at `t`, distinct, in as-played order, from the child's events (fragments) around `t`. */
function heldAt(events: Event[], t: Rational): Held[] {
  const out: Held[] = [];
  const seen = new Set<string>();
  for (const e of events) {
    if (e.whole.begin.gt(t) || !t.lt(e.whole.end)) continue;
    const key = `${e.nodeId}|${typeof e.value}:${e.value}|${e.whole.begin}|${e.whole.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const mix = { ...(e.gain === undefined ? {} : { gain: e.gain }), ...(e.pan === undefined ? {} : { pan: e.pan }) };
    out.push({ value: e.value, nodeId: e.nodeId, begin: e.whole.begin, end: e.whole.end, pitch: pitchOf(e.value), ...mix });
  }
  // A stable sort: notes that start together keep the order they came in, which is the order of the code.
  return out.sort((a, b) => a.begin.cmp(b.begin));
}

type Note = { value: Value; source: Held };

const across = (base: Held[], octaves: number): Note[] =>
  Array.from({ length: octaves }, (_, o) => base.map((h) => ({ value: transpose(h.value, o), source: h }))).flat();

function upOrder(held: Held[], octaves: number): Note[] {
  const pitched = held.filter((h) => h.pitch !== undefined).sort((a, b) => a.pitch! - b.pitch!);
  const other = held.filter((h) => h.pitch === undefined);
  // Across octaves the pitched notes rise octave by octave; the others follow each octave as they are.
  return Array.from({ length: octaves }, (_, o) => [...pitched, ...other].map((h) => ({ value: transpose(h.value, o), source: h }))).flat();
}

/** The notes of one turn of the order for `mode` (not used for random, which picks from the up order). */
function arpOrder(mode: Exclude<ArpMode, 'random'>, held: Held[], octaves: number): Note[] {
  const up = upOrder(held, octaves);
  switch (mode) {
    case 'up': return up;
    case 'down': return [...up].reverse();
    case 'up-down': return up.length < 2 ? up : [...up, ...[...up].reverse().slice(1, -1)];
    case 'down-up': {
      const down = [...up].reverse();
      return down.length < 2 ? down : [...down, ...up.slice(1, -1)];
    }
    case 'as-played': return across(held, octaves);
  }
}

/** Events of `node` in `span`; `queryChild` queries the arp's child (query.ts passes its own queryTree). */
export function queryArp(node: ArpNode, span: Span, queryChild: (span: Span) => Event[]): Event[] {
  const rate = parseRational(node.rate);
  const step = new Rational(1n).div(rate);
  const sound = step.mul(parseRational(node.gate));
  const out: Event[] = [];
  // Steps whose sound can overlap the span: from the one containing its start to the last one starting before its end.
  const last = ceil(span.end.mul(rate)) - 1n;
  for (let k = span.begin.mul(rate).floor(); k <= last; k++) {
    const t = new Rational(k).mul(step);
    const held = heldAt(queryChild({ begin: t, end: t.add(step) }), t);
    if (!held.length) continue;
    let note: Note;
    if (node.mode === 'random') {
      const up = upOrder(held, node.octaves);
      note = up[Math.floor(arpRandom(node.seed, k) * up.length)];
    } else {
      const order = arpOrder(node.mode, held, node.octaves);
      const latest = held.reduce((m, h) => h.begin.max(m), held[0].begin);
      const i = k - ceil(latest.mul(rate));
      note = order[Number(i % BigInt(order.length))];
    }
    const whole = { begin: t, end: t.add(sound).min(note.source.end) };
    const part = { begin: whole.begin.max(span.begin), end: whole.end.min(span.end) };
    if (!part.begin.lt(part.end)) continue;
    const { gain, pan } = note.source;
    out.push({ whole, part, value: note.value, nodeId: note.source.nodeId, ...(gain === undefined ? {} : { gain }), ...(pan === undefined ? {} : { pan }) });
  }
  return out;
}
