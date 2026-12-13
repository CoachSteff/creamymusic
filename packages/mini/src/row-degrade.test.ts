// B-136: a ? on a whole row or group (bd*4?, [bd sd]?) opens in the step grid and the piano roll, shows its
// amount on the row, and stays in the code through every grid and roll edit.

import { describe, expect, it } from 'vitest';
import {
  addNote, apply, deleteNote, makeDocument, moveNote, resizeNote, toggleCell, treeToGrid, treeToRoll, validateDocument,
  type Operation, type PatternDocument, type RollMove,
} from '@creamymusic/core';
import { parseMini, printMini } from './index.ts';

const grid = (doc: PatternDocument) => {
  const view = treeToGrid(doc.root);
  if (!view.ok) throw new Error(view.reason);
  return view;
};
const roll = (doc: PatternDocument) => {
  const view = treeToRoll(doc.root);
  if (!view.ok) throw new Error(view.reason);
  return view;
};
const edit = (src: string, op: (doc: PatternDocument) => Operation) => {
  const doc = makeDocument(parseMini(src));
  const next = apply(doc, op(doc));
  expect(validateDocument(next)).toEqual([]);
  return printMini(next.root).text;
};
const ok = (move: RollMove) => {
  if (!move.ok) throw new Error(move.reason);
  return move.op;
};

describe('the step grid shows a ? on a whole row or group', () => {
  const CASES: [string, Record<string, string | undefined>][] = [
    ['bd*4?', { bd: '0.5' }],
    // A group of 2 steps opens beside a row of 4 (polymeter); on its own it has 2 steps, which the grid does not
    // show, with or without a ? (bd sd).
    ['[bd sd]?, hh*4', { bd: '0.5', sd: '0.5', hh: undefined }],
    ['[bd sd bd sd]?', { bd: '0.5', sd: '0.5' }],
    ['bd*4?0.3', { bd: '3/10' }],
    ['[bd ~ sd ~]?0.25, hh*4', { bd: '1/4', sd: '1/4', hh: undefined }],
    ['bd(3,8)?', { bd: '0.5' }],
    ['[bd? ~ sd ~]?0.2', { bd: '1/5', sd: '1/5' }],
    // One sound in lanes with and without a ? shows no amount on its row; its cells say which play at random.
    ['[bd ~ ~ ~]?, [~ bd ~ ~]', { bd: undefined }],
  ];
  for (const [src, amounts] of CASES) {
    it(`${src}: opens with the amount on each row`, () => {
      const view = grid(makeDocument(parseMini(src)));
      expect(Object.fromEntries(view.grid.rows.map((r) => [r.sound, r.degrade]))).toEqual(amounts);
    });
  }

  it('keeps reading as before what still does not fit: a group inside a row, nested or stacked ?', () => {
    for (const src of ['[bd sd]? hh hh', 'bd?*4', '[bd*4, hh*4]?', '[[bd sd]?]?']) {
      const view = treeToGrid(parseMini(src));
      expect(view.ok, src).toBe(false);
      if (!view.ok) expect(view.reason, src).toMatch(/^Random drops \(\?\)/);
    }
  });
});

describe('a grid edit keeps the ? on the row and its amount', () => {
  const CASES: [string, string, number, string][] = [
    ['bd*4?', 'bd', 1, '[bd ~ bd bd]?'],
    ['bd*4?0.3', 'bd', 3, '[bd bd bd ~]?0.3'],
    ['[bd ~]?, hh*4', 'bd', 2, '[bd bd]?, hh*4'],
    ['[bd sd]?, hh*4', 'sd', 2, '[bd ~]?, hh*4'],
    ['[bd sd]?0.75, hh*4', 'bd', 0, '[~ sd]?0.75, hh*4'],
    ['[bd sd bd sd]?', 'sd', 1, '[bd ~ bd sd]?'],
    ['[bd ~ sd ~]?0.25, hh*4', 'sd', 3, '[bd ~ sd sd]?0.25, hh*4'],
    ['[bd ~ sd ~]?0.25, hh*4', 'hh', 0, '[bd ~ sd ~]?0.25, ~ hh hh hh'],
    ['bd(3,8)?', 'bd', 1, '[bd bd ~ bd ~ ~ bd ~]?'],
    ['[bd? ~ sd ~]?0.2', 'sd', 1, '[bd? sd sd ~]?0.2'],
    // A new sound goes into the row's free step, inside its ?.
    ['[bd ~ ~ ~]?', 'cp', 1, '[bd cp ~ ~]?'],
    // A row's last cell turned off in a stack deletes the row with its ?.
    ['[bd ~ ~ ~]?, hh*4', 'bd', 0, 'hh*4'],
    // Polymeter: a ? on one lane of a different step count.
    ['bd*4?, hh*6', 'bd', 3, '[bd ~ bd bd]?, hh*6'],
  ];
  for (const [src, sound, step, out] of CASES) {
    it(`${src}: toggling ${sound} on step ${step + 1} prints ${out}`, () => {
      expect(edit(src, (doc) => toggleCell(doc.root, grid(doc), sound, step))).toBe(out);
      // The printed code opens in the grid again with the same amount.
      const again = grid(makeDocument(parseMini(out)));
      const before = grid(makeDocument(parseMini(src))).grid.rows.find((r) => r.sound === sound)?.degrade;
      if (before && again.grid.rows.some((r) => r.sound === sound)) expect(again.grid.rows.find((r) => r.sound === sound)?.degrade).toBe(before);
    });
  }

  it('round-trips: every cell of "bd*4?0.3" and "[bd sd]?" flipped twice gives the same grid and keeps the ?', () => {
    for (const [src, mark] of [['bd*4?0.3', '?0.3'], ['[bd sd]?, hh*4', ']?,']]) {
      const first = grid(makeDocument(parseMini(src))).grid;
      for (const sound of ['bd', 'sd']) {
        // The step grid keeps a row's cell width (span) while it edits, also when the row has no cells left.
        const span = first.rows.find((r) => r.sound === sound)?.span ?? 1;
        for (let step = 0; step < first.steps; step += span) {
          const once = edit(src, (doc) => toggleCell(doc.root, grid(doc), sound, step, span));
          const twice = edit(once, (doc) => toggleCell(doc.root, grid(doc), sound, step, span));
          expect(once, `${src} ${sound} ${step}`).toContain(mark);
          expect(twice, `${src} ${sound} ${step}`).toContain(mark);
          const rows = (code: string) => grid(makeDocument(parseMini(code))).grid.rows
            .filter((r) => r.cells.some(Boolean)).map((r) => `${r.sound}:${r.cells.join()}`).sort();
          expect(rows(twice)).toEqual(rows(src));
          expect(grid(makeDocument(parseMini(twice))).grid.rows.find((r) => r.sound === 'bd')?.degrade).toBe(src === 'bd*4?0.3' ? '3/10' : '0.5');
        }
      }
    }
  });
});

describe('the piano roll shows and keeps a ? on a whole row or group', () => {
  it('opens "c3*4?" and "[c3 e3]?0.3" with the ? on the lane', () => {
    expect(roll(makeDocument(parseMini('c3*4?'))).lanes[0].degrade?.amount).toBe('0.5');
    expect(roll(makeDocument(parseMini('[c3 e3]?0.3'))).lanes[0].degrade?.amount).toBe('3/10');
  });

  const CASES: [string, string, (doc: PatternDocument) => Operation][] = [
    ['[c3 e3]?0.3', '[d3 e3]?0.3', (doc) => ok(moveNote(doc.root, roll(doc), { lane: 0, step: 0 }, { pitch: 50, step: 0 }))],
    ['[c3 ~ e3 ~]?', '[~ c3 e3 ~]?', (doc) => ok(moveNote(doc.root, roll(doc), { lane: 0, step: 0 }, { pitch: 48, step: 1 }))],
    ['[c3 ~ e3 ~]?', '[c3@2 e3 ~]?', (doc) => ok(resizeNote(doc.root, roll(doc), { lane: 0, step: 0 }, 2))],
    ['[c3 ~ e3 ~]?', '[c3 g3 e3 ~]?', (doc) => ok(addNote(doc.root, roll(doc), { pitch: 55, step: 1 }))],
    ['[c3 ~ e3 ~]?', '[~ ~ e3 ~]?', (doc) => ok(deleteNote(doc.root, roll(doc), { lane: 0, step: 0 }))],
    ['c3*4?0.3', '[c3 c3 d3 c3]?0.3', (doc) => ok(moveNote(doc.root, roll(doc), { lane: 0, step: 2 }, { pitch: 50, step: 2 }))],
    // A note that has to move to a new lane: the ? stays on the lane it had, the new lane has none.
    ['[c3 e3]?, g3 ~', '[~ e3]?, g3 c3', (doc) => ok(moveNote(doc.root, roll(doc), { lane: 0, step: 0 }, { pitch: 48, step: 1 }))],
    // Unchanged lanes keep their ? when the whole stack is rewritten.
    ['[c3 e3]?0.25, [g3 b3]?', '[~ e3]?0.25, [g3 b3]?, ~ c3', (doc) => ok(moveNote(doc.root, roll(doc), { lane: 0, step: 0 }, { pitch: 48, step: 1 }))],
    // A lane left with only rests goes, with its ?.
    ['[c3 ~]?, g3 b3', 'g3 b3', (doc) => ok(deleteNote(doc.root, roll(doc), { lane: 0, step: 0 }))],
    ['c3 ~, [~ e3]?', 'c3 ~', (doc) => ok(deleteNote(doc.root, roll(doc), { lane: 1, step: 1 }))],
  ];
  for (const [src, out, op] of CASES) {
    it(`${src} prints ${out}`, () => {
      expect(edit(src, op)).toBe(out);
    });
  }
});
