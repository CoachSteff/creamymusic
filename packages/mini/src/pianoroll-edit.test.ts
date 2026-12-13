// B-103: notes that last several steps in the piano roll (written c3@2 or c3 _), and adding, deleting and
// lengthening notes, each as one operation, with the printer bringing the edit back to code that reads as the
// same roll.

import { describe, expect, it } from 'vitest';
import {
  addNote, apply, deleteNote, makeDocument, moveNote, query, r, resizeNote, rollToTree, treeToRoll, validateDocument,
  type Operation, type PatternNode, type RollMove, type RollView,
} from '@creamymusic/core';
import { parseMini, printMini } from './index.ts';

type Shown = Extract<RollView, { ok: true }>;

const heard = (node: PatternNode) =>
  query(node, r(0), r(4))
    .map((e) => `${e.whole.begin}-${e.whole.end}|${e.part.begin}-${e.part.end}|${typeof e.value}:${e.value}`)
    .sort();

const shown = (src: string): Shown => {
  const view = treeToRoll(parseMini(src));
  if (!view.ok) throw new Error(`${src}: ${view.reason}`);
  return view;
};

/** The notes of a roll as "pitch@step:length", sorted. */
const drawn = (view: RollView) => {
  if (!view.ok) throw new Error(view.reason);
  return view.roll.notes.map((n) => `${n.pitch}@${n.step}:${n.length}`).sort();
};

const LENGTHS = [
  'c3@2 e3 g3',
  'c3 _ e3 g3',
  'c3@3 e3',
  'c3 e3@2 ~ g3',
  'c4@4 e4@4',
  'c3@2 e3@2, g2@4',
  'c3 _ _ _, e3 g3 b3 d4',
  '60@2 ~ 64',
  'eb3@3 ~ bb3@4',
  'c3 ~@2 e3',
  'a2@8 ~ ~ ~ ~ ~ ~ ~ ~',
  'c3@2 c3@2',
];

describe('notes of several steps', () => {
  it('has at least 10 patterns with lengths', () => expect(LENGTHS.length).toBeGreaterThanOrEqual(10));

  it('reads a weight as a length', () => {
    expect(shown('c3@2 e3 g3').roll).toEqual({
      steps: 4,
      notes: [
        { value: 'c3', pitch: 48, step: 0, length: 2, lane: 0 },
        { value: 'e3', pitch: 52, step: 2, length: 1, lane: 0 },
        { value: 'g3', pitch: 55, step: 3, length: 1, lane: 0 },
      ],
    });
    expect(drawn(shown('c3 _ e3 g3'))).toEqual(drawn(shown('c3@2 e3 g3')));
  });

  for (const src of LENGTHS) {
    it(`${JSON.stringify(src)}: tree to roll and back plays the same, and its code reads as the same roll`, () => {
      const tree = parseMini(src);
      const view = shown(src);
      const back = rollToTree(view.roll);
      expect(validateDocument(makeDocument(back))).toEqual([]);
      expect(heard(back)).toEqual(heard(tree));
      expect(drawn(treeToRoll(back))).toEqual(drawn(view));
      const code = printMini(back).text;
      expect(drawn(treeToRoll(parseMini(code)))).toEqual(drawn(view));
      expect(heard(parseMini(code))).toEqual(heard(tree));
    });
  }
});

/** Applies an edit to `src`; returns the op, the code after it and the roll of that code read back. */
function edited(src: string, edit: (root: PatternNode, view: Shown) => RollMove) {
  const doc = makeDocument(parseMini(src));
  const result = edit(doc.root, shown(src));
  if (!result.ok) throw new Error(result.reason);
  const next = apply(doc, result.op);
  expect(validateDocument(next)).toEqual([]);
  const code = printMini(next.root).text;
  const roll = treeToRoll(parseMini(code));
  expect(drawn(roll)).toEqual(drawn(treeToRoll(next.root)));
  return { op: result.op as Operation, code, roll, next };
}
const refused = (src: string, edit: (root: PatternNode, view: Shown) => RollMove) => {
  const result = edit(parseMini(src), shown(src));
  expect(result.ok).toBe(false);
  return (result as { reason: string }).reason;
};
const at = (view: Shown, pitch: number, step: number) => view.roll.notes.find((n) => n.pitch === pitch && n.step === step)!;

describe('resizeNote', () => {
  it('lengthens and shortens a note in its own lane, written as a weight', () => {
    const longer = edited('c3 ~ e3 ~', (root, view) => resizeNote(root, view, at(view, 48, 0), 2));
    expect(longer.code).toBe('c3@2 e3 ~');
    expect(longer.op).toMatchObject({ op: 'replace', id: shown('c3 ~ e3 ~').lanes[0].id, node: { type: 'seq', weights: ['2', '1', '1'] } });
    // The note keeps its node id.
    expect((longer.op as Extract<Operation, { op: 'replace' }>).node).toMatchObject({ children: { 0: { id: 'n1', value: 'c3' } } });
    expect(edited('c3@2 e3 ~', (root, view) => resizeNote(root, view, at(view, 48, 0), 1)).code).toBe('c3 ~ e3 ~');
    expect(edited('c3 _ _ e3', (root, view) => resizeNote(root, view, at(view, 48, 0), 2)).code).toBe('c3@2 ~ e3');
    expect(edited('c3 ~ ~ ~', (root, view) => resizeNote(root, view, at(view, 48, 0), 4)).code).toBe('c3@4');
  });

  it('moves the note to a lane with room when the next step is taken', () => {
    const { code, roll } = edited('c3 e3 g3 c4', (root, view) => resizeNote(root, view, at(view, 48, 0), 2));
    expect(drawn(roll)).toEqual(['48@0:2', '52@1:1', '55@2:1', '60@3:1']);
    expect(code).toBe('~ e3 g3 c4, c3@2 ~ ~');
  });

  it('keeps the ? of a note', () => {
    const { code, roll } = edited('c3? ~ e3 ~', (root, view) => resizeNote(root, view, at(view, 48, 0), 2));
    expect(code).toMatch(/^c3\?[^ ]*@2 e3 ~$/);
    const view = roll as Shown;
    expect(view.lanes[at(view, 48, 0).lane].cells[0].degrade).toBeDefined();
    expect(edited('c3?@3 e3', (root, v) => resizeNote(root, v, at(v, 48, 0), 1)).code).toMatch(/^c3\?[^ @]* ~ ~ e3$/);
  });

  for (const src of LENGTHS) {
    it(`${JSON.stringify(src)}: every note one step longer and one shorter changes exactly that note`, () => {
      const view = shown(src);
      for (const note of view.roll.notes) {
        for (const length of [note.length + 1, note.length - 1]) {
          if (length < 1 || note.step + length > view.roll.steps) continue;
          if (view.roll.notes.some((n) => n !== note && n.pitch === note.pitch && n.step === note.step + note.length)) continue;
          const { roll } = edited(src, (root, v) => resizeNote(root, v, at(v, note.pitch, note.step), length));
          const expected = [...drawn(view).filter((n) => n !== `${note.pitch}@${note.step}:${note.length}`), `${note.pitch}@${note.step}:${length}`].sort();
          expect(drawn(roll), `${note.value}@${note.step} to ${length}`).toEqual(expected);
        }
      }
    });
  }

  it('refuses in one line: past the cycle, below one step, onto the same pitch', () => {
    expect(refused('c3 e3 g3 c4', (root, v) => resizeNote(root, v, at(v, 60, 3), 2))).toMatch(/ends after step 4/);
    expect(refused('c3 e3 g3 c4', (root, v) => resizeNote(root, v, at(v, 48, 0), 0))).toMatch(/at least one step/);
    expect(refused('c3 c3 g3 c4', (root, v) => resizeNote(root, v, at(v, 48, 0), 2))).toBe('c3 already plays on step 2.');
    expect(refused('c3 e3', (root, v) => resizeNote(root, v, at(v, 48, 0), 1))).toMatch(/already lasts 1 step/);
  });
});

describe('moveNote with lengths', () => {
  for (const src of LENGTHS) {
    it(`${JSON.stringify(src)}: every note moved a step or a semitone keeps its length`, () => {
      const view = shown(src);
      for (const note of view.roll.notes) {
        for (const to of [
          { pitch: note.pitch + 1, step: note.step }, { pitch: note.pitch - 1, step: note.step },
          { pitch: note.pitch, step: note.step + 1 }, { pitch: note.pitch, step: note.step - 1 },
        ]) {
          const move = moveNote(parseMini(src), view, note, to);
          if (!move.ok) continue;
          const { roll } = edited(src, (root, v) => moveNote(root, v, at(v, note.pitch, note.step), to));
          const expected = [...drawn(view).filter((n) => n !== `${note.pitch}@${note.step}:${note.length}`), `${to.pitch}@${to.step}:${note.length}`].sort();
          expect(drawn(roll), `${note.value}@${note.step} to ${to.pitch}@${to.step}`).toEqual(expected);
        }
      }
    });
  }

  it('moves a long note in time and in pitch with its length', () => {
    expect(edited('c3@2 ~ ~', (root, v) => moveNote(root, v, at(v, 48, 0), { pitch: 48, step: 1 })).code).toBe('~ c3@2 ~');
    expect(edited('c3@2 ~ ~', (root, v) => moveNote(root, v, at(v, 48, 0), { pitch: 50, step: 0 })).op)
      .toEqual({ op: 'set-param', id: 'n1', param: 'value', value: 'd3' });
    expect(refused('c3@2 ~ ~', (root, v) => moveNote(root, v, at(v, 48, 0), { pitch: 48, step: 3 }))).toMatch(/cannot start on step 4/);
  });
});

describe('addNote', () => {
  it('fills a rest with one operation on that step, keeping its node id', () => {
    const { op, code } = edited('c3 ~ e3 ~', (root, v) => addNote(root, v, { pitch: 50, step: 1 }));
    expect(op).toEqual({ op: 'replace', id: 'n2', node: { id: 'n2', type: 'atom', value: 'd3' } });
    expect(code).toBe('c3 d3 e3 ~');
  });

  it('writes the note like the others, and in a new layer when the step is full', () => {
    expect(edited('60 ~ 64 ~', (root, v) => addNote(root, v, { pitch: 62, step: 1 })).code).toBe('60 62 64 ~');
    expect(edited('eb3 ~', (root, v) => addNote(root, v, { pitch: 49, step: 1 })).code).toBe('eb3 db3');
    expect(edited('~ ~ ~ ~', (root, v) => addNote(root, v, { pitch: 60, step: 2 })).code).toBe('~ ~ c4 ~');
    const stacked = edited('c3 e3, g3 b3', (root, v) => addNote(root, v, { pitch: 60, step: 0 }));
    expect(stacked.op).toMatchObject({ op: 'insert', index: 2, node: { type: 'seq' } });
    expect(stacked.code).toBe('c3 e3, g3 b3, c4 ~');
    expect(edited('c3 e3', (root, v) => addNote(root, v, { pitch: 60, step: 0 })).code).toBe('c3 e3, c4 ~');
    // A generated lane becomes the sequence it plays.
    expect(edited('c3(3,8)', (root, v) => addNote(root, v, { pitch: 52, step: 1 })).code).toBe('c3 e3 ~ c3 ~ ~ c3 ~');
    // On the free step of a held rest, and next to a held note.
    expect(edited('c3 ~@2 e3', (root, v) => addNote(root, v, { pitch: 50, step: 2 })).code).toBe('c3 ~ d3 e3');
    expect(edited('c3@2 ~', (root, v) => addNote(root, v, { pitch: 52, step: 1 })).code).toBe('c3@2 ~, ~ e3 ~');
  });

  it('refuses a note that already plays there', () => {
    expect(refused('c3@2 ~', (root, v) => addNote(root, v, { pitch: 48, step: 1 }))).toBe('c3 already plays on step 2.');
    expect(refused('c3 ~', (root, v) => addNote(root, v, { pitch: 48, step: 2 }))).toMatch(/steps 1 to 2/);
  });
});

describe('deleteNote', () => {
  it('silences the note with one operation, keeping its node id', () => {
    const { op, code } = edited('c3 e3 g3 c4', (root, v) => deleteNote(root, v, at(v, 52, 1)));
    expect(op).toEqual({ op: 'replace', id: 'n2', node: { id: 'n2', type: 'silence' } });
    expect(code).toBe('c3 ~ g3 c4');
    // A note with a ? becomes a plain rest.
    expect(edited('c3? e3', (root, v) => deleteNote(root, v, at(v, 48, 0))).code).toBe('~ e3');
    // A long note leaves rests for all its steps.
    expect(edited('c3@3 e3', (root, v) => deleteNote(root, v, at(v, 48, 0))).code).toBe('~ ~ ~ e3');
  });

  it('removes a layer left with nothing in it', () => {
    const { op, code } = edited('c3 e3, g3 ~', (root, v) => deleteNote(root, v, at(v, 55, 0)));
    expect(op).toMatchObject({ op: 'delete' });
    expect(code).toBe('c3 e3');
  });
});
