// B-023: the piano roll of packages/core (treeToRoll, rollToTree, moveNote), tested on note patterns written in
// mini-notation, with the printer bringing each edit back to the code.

import { describe, expect, it } from 'vitest';
import {
  apply, makeDocument, moveNote, noteName, noteNumber, query, r, rollToTree, treeToRoll, validateDocument, walk,
  type PatternNode, type RollView, type Value,
} from '@creamymusic/core';
import { parseMini, printMini } from './index.ts';

type Shown = Extract<RollView, { ok: true }>;

/** Events over 4 cycles without node ids: what is heard, not which node made it. */
const heard = (node: PatternNode) =>
  query(node, r(0), r(4))
    .map((e) => `${e.whole.begin}-${e.whole.end}|${e.part.begin}-${e.part.end}|${typeof e.value}:${e.value}`)
    .sort();

const shown = (src: string): Shown => {
  const view = treeToRoll(parseMini(src));
  if (!view.ok) throw new Error(`${src}: ${view.reason}`);
  return view;
};

/** The notes of a roll as "pitch@step", sorted: what the roll draws, whatever lanes hold them. */
const drawn = (view: Shown) => view.roll.notes.map((n) => `${n.pitch}@${n.step}`).sort();

const FIXTURES = [
  'c3 e3 g3 c4',
  'c4 ~ e4 ~ g4 ~ c5 ~',
  '60 62 64 65 67 69 71 72',
  'c e g',
  'a3 c4 e4',
  'c3*4',
  'c3*4, e4 ~ ~ e4',
  'c3(3,8)',
  'e3(5,8,2), c2*8',
  'c3 e3 g3 b3, c2 ~ ~ ~',
  '0 2 4 7',
  'eb3 g3 bb3 d4',
  'f#3 a#3 c#4 f#4',
  'c3 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~',
  'c4',
  '~ ~ ~ ~',
  'g2 g2 bb2 c3 g2 g2 f2 f#2',
  'c3 e3 g3, e3 g3 c4, g3 c4 e4',
  'a4 ~ c5 ~ e5 ~ ~ ~, a2*8',
  '48 ~ 55 ~, 64 67 71 74',
  'd3 f3 a3 c4 e4 g4',
  'c5 b4 a4 g4 f4 e4 d4 c4',
  'cs3 ds3 fs3 gs3',
  'c3 ~, ~ g3',
  'c-1 g9',
  '127 0',
  'e2(3,8), b2(3,8,4), e3*8',
  'c3 d3 e3 f3 g3 a3 b3 c4 d4 e4 f4 g4 a4 b4 c5 d5',
  'a3 a3 a3 a3, c4 ~ ~ ~',
  'db4 ~ ab3 ~,\n gb2 gb2 gb2 gb2',
  'c3 e3 g3 c4 e4 g4 c5 e5 g5 c6 e6 g6 c7 e7 g7 c8 e8 g8 c9 e9 g9 c3 e3 g3 c4 e4 g4 c5 e5 g5 c6 e6',
];

describe('note values', () => {
  it('reads names and writes them back', () => {
    expect([noteNumber('c4'), noteNumber('a4'), noteNumber('eb3'), noteNumber('c'), noteNumber('bd')]).toEqual([60, 69, 51, 48, undefined]);
    expect([noteName(60), noteName(61), noteName(61, true), noteName(0), noteName(127)]).toEqual(['c4', 'c#4', 'db4', 'c-1', 'g9']);
    for (let n = 0; n < 128; n++) {
      expect(noteNumber(noteName(n))).toBe(n);
      expect(noteNumber(noteName(n, true))).toBe(n);
      // And the printer writes every name as an atom the parser reads back.
      const printed = printMini({ id: 'a', type: 'atom', value: noteName(n) }).text;
      expect(parseMini(printed)).toMatchObject({ type: 'atom', value: noteName(n) });
    }
  });
});

describe('treeToRoll and rollToTree', () => {
  it('has at least 30 note patterns', () => expect(new Set(FIXTURES).size).toBeGreaterThanOrEqual(30));

  for (const src of FIXTURES) {
    it(`${JSON.stringify(src)}: tree to roll and back plays the same events over 4 cycles`, () => {
      const tree = parseMini(src);
      const view = shown(src);
      const back = rollToTree(view.roll);
      expect(validateDocument(makeDocument(back))).toEqual([]);
      expect(heard(back)).toEqual(heard(tree));
      // The roll of the tree written back is the same roll, and so is the roll of its printed code.
      expect(drawn(treeToRoll(back) as Shown)).toEqual(drawn(view));
      expect(heard(parseMini(printMini(back).text))).toEqual(heard(tree));
    });
  }

  it('reads pitch and step of every note, highest lane order kept', () => {
    expect(shown('c3 e3 g3 c4').roll).toEqual({
      steps: 4,
      notes: [
        { value: 'c3', pitch: 48, step: 0, length: 1, lane: 0 },
        { value: 'e3', pitch: 52, step: 1, length: 1, lane: 0 },
        { value: 'g3', pitch: 55, step: 2, length: 1, lane: 0 },
        { value: 'c4', pitch: 60, step: 3, length: 1, lane: 0 },
      ],
    });
    expect(shown('c3*2, 64 ~').roll.notes).toEqual([
      { value: 'c3', pitch: 48, step: 0, length: 1, lane: 0 },
      { value: 'c3', pitch: 48, step: 1, length: 1, lane: 0 },
      { value: 64, pitch: 64, step: 0, length: 1, lane: 1 },
    ]);
  });

  it('packs a melody into one lane and a chord into one lane per voice', () => {
    expect(rollToTree(shown('c3 e3 g3 c4').roll).type).toBe('seq');
    const chords = rollToTree(shown('c3 e3, g3 c4, e4 g4').roll);
    expect(chords).toMatchObject({ type: 'stack', children: [{ type: 'seq' }, { type: 'seq' }, { type: 'seq' }] });
  });
});

describe('trees the roll cannot show open read-only with a one-line reason', () => {
  const at = (id: string, value: Value): PatternNode => ({ id, type: 'atom', value });
  const seq = (id: string, children: PatternNode[]): PatternNode => ({ id, type: 'seq', children });
  const CASES: [string, PatternNode | string, RegExp][] = [
    ['a drum sound', 'c3 bd e3 g3', /^bd is not a note; the piano roll shows notes/],
    ['alternation', '<c3 e3> g3 a3 b3', /^Alternation .* the piano roll shows one repeating cycle/],
    ['nested alternation', '<c3 <e3 g3>> ~', /^Nested alternation/],
    // Polymeter opens since B-104, up to ROLL_MAX_STEPS on the least common multiple of the lanes' steps.
    ['polymeter on too many steps', 'c3*5, c2*16', /^Rows of 5 and 16 steps play at once \(polymeter\) on 80 steps; the piano roll shows up to 64\./],
    ['patterned argument', '<c3*2 c3*4>', /^A patterned argument .*the piano roll has one value per step/],
    // Whole lengths (c3@3, c3 _) open since B-103; fractional ones do not.
    ['a fractional note length', 'c3@1.5 e3', /^A step of length 3\/2 does not fit the piano roll; give each step a whole number/],
    ['a note longer than the roll', 'c3@70 e3', /^A step of 70 steps is longer than the piano roll shows \(up to 64\)/],
    ['too many steps in all', 'c3@40 e3@40', /^80 steps per cycle; the piano roll shows up to 64/],
    ['a held note over the same pitch', 'c3@2 ~, ~ c3 ~', /^c3 plays twice on step 2/],
    ['a subdivided step', '[c3 e3] g3 c4', /subdivided step/],
    ['random drops on a group', '[c3 e3]? g3 c4', /^Random drops .* do not fit the piano roll/],
    ['the same note twice on a step', 'c3 e3, c3 g3', /^c3 plays twice on step 1/],
    ['two spellings of one note on a step', 'c4 ~, 60 ~', /^c4 and 60 play the same note on step 1/],
    ['a fractional pitch', '60.5 62', /^60.5 lies between two notes/],
    ['a pitch above MIDI', '128 ~', /^128 is outside the MIDI notes 0 to 127/],
    ['a name below MIDI', 'c-2 ~', /^c-2 is outside the MIDI notes/],
    ['too many steps', Array(65).fill('c3').join(' '), /^65 steps per cycle; the piano roll shows up to 64/],
    ['empty', '', /^The pattern is empty; write notes/],
    ['rev', { id: 'v', type: 'rev', child: seq('q', [at('a', 'c3'), at('b', 'e3')]) }, /^rev plays .* the piano roll/],
    ['every', { id: 'v', type: 'every', n: 2, transform: { op: 'rev' }, child: seq('q', [at('a', 'c3'), at('b', 'e3')]) }, /^every/],
    ['not a node', { id: 'x', type: 'nonsense' } as unknown as PatternNode, /not a pattern node the piano roll knows/],
  ];

  it('has at least 5 cases', () => expect(CASES.length).toBeGreaterThanOrEqual(5));

  for (const [name, input, reason] of CASES) {
    it(name, () => {
      const tree = typeof input === 'string' ? parseMini(input) : input;
      const before = structuredClone(tree);
      const view = treeToRoll(tree);
      expect(view.ok).toBe(false);
      const text = (view as { reason: string }).reason;
      expect(text).toMatch(reason);
      expect(text).not.toMatch(/undefined|\n|\bgrid\b/);
      expect(text.length).toBeLessThan(130);
      expect(tree).toEqual(before);
    });
  }
});

describe('a ? on a single note (B-114)', () => {
  const move = (src: string, pitch: number, step: number, to: { pitch: number; step: number }) => {
    const doc = makeDocument(parseMini(src));
    const view = shown(src);
    const note = view.roll.notes.find((n) => n.pitch === pitch && n.step === step)!;
    const result = moveNote(doc.root, view, note, to);
    if (!result.ok) throw new Error(result.reason);
    return printMini(apply(doc, result.op).root).text;
  };

  it('shows the note, and the note keeps its ? when moved in pitch or in time', () => {
    expect(shown('c3? e3 g3?0.25 c4').roll.notes.map((n) => n.pitch)).toEqual([48, 52, 55, 60]);
    expect(move('c3? e3 g3?0.25 c4', 48, 0, { pitch: 50, step: 0 })).toBe('d3? e3 g3?0.25 c4');
    expect(move('c3? ~ g3?0.25 c4', 48, 0, { pitch: 48, step: 1 })).toBe('~ c3? g3?0.25 c4');
    expect(move('c3? e3 g3 c4', 48, 0, { pitch: 48, step: 1 })).toBe('~ e3 g3 c4, ~ c3? ~ ~');
  });
});

describe('moveNote: one operation per drag or key', () => {
  /** Moves the note at `step` with `pitch` by (dp, ds); returns the op, and the roll and code after it. */
  const moved = (src: string, pitch: number, step: number, to: { pitch: number; step: number }) => {
    const doc = makeDocument(parseMini(src));
    const view = shown(src);
    const note = view.roll.notes.find((n) => n.pitch === pitch && n.step === step)!;
    const result = moveNote(doc.root, view, note, to);
    if (!result.ok) throw new Error(result.reason);
    const next = apply(doc, result.op);
    const after = treeToRoll(next.root);
    if (!after.ok) throw new Error(after.reason);
    return { op: result.op, before: view, after, next, code: printMini(next.root).text };
  };
  /** The notes expected after moving (pitch, step) to `to`. */
  const expected = (view: Shown, pitch: number, step: number, to: { pitch: number; step: number }) =>
    [...drawn(view).filter((n) => n !== `${pitch}@${step}`), `${to.pitch}@${to.step}`].sort();

  for (const src of FIXTURES) {
    it(`${JSON.stringify(src)}: every note moved up, down, an octave, left and right moves exactly that note`, () => {
      const view = shown(src);
      for (const note of view.roll.notes) {
        const targets = [
          { pitch: note.pitch + 1, step: note.step },
          { pitch: note.pitch - 1, step: note.step },
          { pitch: note.pitch + 12, step: note.step },
          { pitch: note.pitch - 12, step: note.step },
          { pitch: note.pitch, step: note.step + 1 },
          { pitch: note.pitch, step: note.step - 1 },
          { pitch: note.pitch + 2, step: note.step + 2 },
        ].filter((t) => t.pitch >= 0 && t.pitch <= 127 && t.step >= 0 && t.step < view.roll.steps)
          .filter((t) => !drawn(view).includes(`${t.pitch}@${t.step}`));
        for (const to of targets) {
          const { after, next } = moved(src, note.pitch, note.step, to);
          expect(drawn(after), `${note.value}@${note.step} to ${to.pitch}@${to.step}`).toEqual(expected(view, note.pitch, note.step, to));
          // The note keeps the way it is written: a number stays a number.
          const landed = after.roll.notes.find((n) => n.pitch === to.pitch && n.step === to.step)!;
          expect(typeof landed.value).toBe(typeof note.value);
          // The printed code reads back as the same roll.
          expect(drawn(treeToRoll(parseMini(printMini(next.root).text)) as Shown)).toEqual(drawn(after));
        }
      }
    });
  }

  it('uses the smallest operation, and the note keeps its node id', () => {
    // In pitch: the atom's value.
    expect(moved('c3 e3 g3 c4', 52, 1, { pitch: 53, step: 1 }).op).toEqual({ op: 'set-param', id: 'n2', param: 'value', value: 'f3' });
    expect(moved('60 ~ 64 ~', 60, 0, { pitch: 72, step: 0 }).op).toEqual({ op: 'set-param', id: 'n1', param: 'value', value: 72 });
    expect(moved('eb3 ~', 51, 0, { pitch: 49, step: 0 }).op).toMatchObject({ value: 'db3' });
    expect(moved('c4', 60, 0, { pitch: 62, step: 0 }).op).toEqual({ op: 'set-param', id: 'n1', param: 'value', value: 'd4' });
    // In time, within its lane: the lane, with the note and the rest trading places.
    const time = moved('c3 ~ ~ ~', 48, 0, { pitch: 48, step: 2 });
    expect(time.op).toEqual({
      op: 'replace', id: 'n5', node: {
        id: 'n5', type: 'seq', children: [
          { id: 'n3', type: 'silence' }, { id: 'n2', type: 'silence' }, { id: 'n1', type: 'atom', value: 'c3' }, { id: 'n4', type: 'silence' },
        ],
      },
    });
    expect(time.code).toBe('~ ~ c3 ~');
    // A generated lane becomes the plain sequence it plays.
    expect(moved('c3*4', 48, 1, { pitch: 50, step: 1 }).code).toBe('c3 d3 c3 c3');
    // Into another lane: the stack.
    const across = moved('c3 e3, g3 ~', 52, 1, { pitch: 52, step: 0 })
    expect(across.op).toMatchObject({ op: 'replace', id: across.before.rootId, node: { type: 'stack', id: across.before.rootId } });
    expect(across.code).toBe('c3 ~, g3 ~, e3 ~');
    // A full step adds a lane.
    expect(moved('c3 e3', 52, 1, { pitch: 52, step: 0 }).code).toBe('c3 ~, e3 ~');
  });

  it('keeps every node id but the ones it has to make', () => {
    const { next } = moved('c3 ~ e3 ~, g2*4', 52, 2, { pitch: 52, step: 3 });
    const ids = new Set([...walk(next.root)].map(({ node }) => node.id));
    for (const { node } of walk(parseMini('c3 ~ e3 ~, g2*4'))) expect(ids.has(node.id)).toBe(true);
  });

  it('refuses a move onto a note, off the cycle or off the MIDI range, in one line', () => {
    const doc = parseMini('c3 e3 ~ ~, e3 ~ ~ 127');
    const view = treeToRoll(doc) as Shown;
    const note = (pitch: number, step: number) => view.roll.notes.find((n) => n.pitch === pitch && n.step === step)!;
    const refused = (from: { lane: number; step: number }, to: { pitch: number; step: number }) => {
      const r = moveNote(doc, view, from, to);
      expect(r.ok).toBe(false);
      return (r as { reason: string }).reason;
    };
    expect(refused(note(48, 0), { pitch: 52, step: 0 })).toBe('e3 already plays on step 1.');
    expect(refused(note(52, 1), { pitch: 52, step: 4 })).toMatch(/steps 1 to 4; a note cannot move to step 5/);
    expect(refused(note(52, 1), { pitch: 52, step: -1 })).toMatch(/cannot move to step 0/);
    expect(refused(note(127, 3), { pitch: 128, step: 3 })).toMatch(/MIDI 0 to 127/);
    expect(refused(note(48, 0), { pitch: 48, step: 0 })).toMatch(/already there/);
    expect(refused({ lane: 0, step: 2 }, { pitch: 48, step: 3 })).toMatch(/no note on step 3/);
  });
});
