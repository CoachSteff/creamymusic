// B-104: lanes of different step counts (polymeter) in the step grid and the piano roll. Both show them on the
// least common multiple of the lanes' steps; a coarser lane has longer cells, and every edit is one operation
// that keeps each lane's own step count.

import { describe, expect, it } from 'vitest';
import {
  addNote, apply, deleteNote, findNode, gridToTree, moveNote, query, r, readLanes, resizeNote, rollToTree, toggleCell,
  treeToGrid, treeToRoll, validateDocument, makeDocument,
  type GridView, type PatternNode, type RollView,
} from '@creamymusic/core';
import { parseMini, printMini } from './index.ts';

/** Events over 4 cycles without node ids: what is heard, not which node made it. */
const heard = (node: PatternNode) =>
  query(node, r(0), r(4))
    .map((e) => `${e.whole.begin}-${e.whole.end}|${typeof e.value}:${e.value}`)
    .sort();

type Grid = Extract<GridView, { ok: true }>;
type Roll = Extract<RollView, { ok: true }>;
const grid = (src: string): Grid => {
  const view = treeToGrid(parseMini(src));
  if (!view.ok) throw new Error(`${src}: ${view.reason}`);
  return view;
};
const roll = (src: string): Roll => {
  const view = treeToRoll(parseMini(src));
  if (!view.ok) throw new Error(`${src}: ${view.reason}`);
  return view;
};
/** Each lane's own step count, by lane id. */
const counts = (node: PatternNode) => {
  const read = readLanes(node, () => undefined, 64);
  if (!read.ok) throw new Error(read.reason);
  return Object.fromEntries(read.lanes.map((l) => [l.id, l.cells.length]));
};
const applied = (root: PatternNode, op: Parameters<typeof apply>[1]) => {
  const next = apply(makeDocument(root), op).root;
  expect(validateDocument(makeDocument(next))).toEqual([]);
  return next;
};
/** Lanes of `before` still in `after` have the same step count there. */
function keepsCounts(before: PatternNode, after: PatternNode) {
  const was = counts(before);
  const now = counts(after);
  for (const [id, n] of Object.entries(now)) if (id in was) expect(n, `lane ${id}`).toBe(was[id]);
  return now;
}

const DRUMS = [
  'bd*4, hh*8',
  'bd(3,8), hh*6',
  'bd ~ sd ~, hh*6',
  'bd sd hh, cp cp',
  'bd*4, hh*3',
  'bd ~ ~ bd ~ ~ bd ~, sd ~ sd ~ sd ~',
  'bd(5,16), hh*12, cp ~ ~ ~',
  'bd*2, hh*16',
  'bd ~ sd, hh hh hh hh, oh',
  'lt mt ht, hh*4, ~ cp',
];
const NOTES = [
  'c3 e3 g3, c2 g2',
  'c3*4, e4*6',
  'c3@2 ~ e3 ~ ~, g2 g2 g2 g2',
  'c3 e3 g3 c4, a2(3,8)',
  'c3 ~ e3 ~ g3 ~, c2 c2 c2 c2',
  'c4*16, c2 g2 c3',
  'c3 e3 g3 b3 d4, c2*4',
  'c3@3 e3, g2 ~ g2 ~ g2 ~',
  '60 64 67, 48 ~',
  'c3 e3 g3, c2*8',
];

describe('the step grid shows polymeter on the least common multiple of its lanes (B-104)', () => {
  it('shows bd*4, hh*8 on 8 steps, bd with cells of 2', () => {
    const { grid: g } = grid('bd*4, hh*8');
    expect(g.steps).toBe(8);
    expect(g.rows).toEqual([
      { sound: 'bd', cells: [true, true, true, true], span: 2 },
      { sound: 'hh', cells: Array(8).fill(true) },
    ]);
  });

  it('shows bd(3,8), hh*6 on 24 steps, bd with cells of 3 and hh of 4', () => {
    const { grid: g } = grid('bd(3,8), hh*6');
    expect(g.steps).toBe(24);
    expect(g.rows).toEqual([
      { sound: 'bd', cells: [true, false, false, true, false, false, true, false], span: 3 },
      { sound: 'hh', cells: Array(6).fill(true), span: 4 },
    ]);
  });

  it('has 10 polymeter patterns, and each opens', () => {
    expect(new Set(DRUMS).size).toBe(10);
    for (const src of DRUMS) expect(new Set(Object.values(counts(parseMini(src)))).size, src).toBeGreaterThan(1);
  });

  for (const src of DRUMS) {
    it(`tree -> grid -> tree plays the same over 4 cycles: ${src}`, () => {
      const tree = parseMini(src);
      const back = gridToTree(grid(src).grid);
      expect(heard(back)).toEqual(heard(tree));
      expect(heard(parseMini(printMini(back).text))).toEqual(heard(tree));
    });
  }

  for (const src of DRUMS) {
    it(`a click on any cell is one operation that keeps each lane's step count: ${src}`, () => {
      const tree = parseMini(src);
      const view = grid(src);
      for (const [r, row] of view.grid.rows.entries()) {
        const span = row.span ?? 1;
        for (let i = 0; i < row.cells.length; i++) {
          const op = toggleCell(tree, view, row.sound, i * span);
          const next = applied(tree, op);
          keepsCounts(tree, next);
          // What it plays is the grid with that one cell flipped.
          const want = structuredClone(view.grid);
          want.rows[r].cells[i] = !want.rows[r].cells[i];
          expect(heard(next), `${row.sound} step ${i + 1}`).toEqual(heard(gridToTree(want)));
        }
      }
    });
  }

  it('turns a cell on in a lane of the row\'s own step count, or adds a lane of that count', () => {
    const tree = parseMini('bd ~ ~ ~, hh*6');
    const view = grid('bd ~ ~ ~, hh*6');
    // Step 7 of 12 is bd's third step (cells of 3).
    const on = applied(tree, toggleCell(tree, view, 'bd', 6));
    expect(printMini(on).text).toBe('bd ~ bd ~, hh*6');
    // A new sound gets a lane of the view's 12 steps.
    const cp = toggleCell(tree, view, 'cp', 1);
    expect(cp.op).toBe('insert');
    const added = applied(tree, cp);
    expect(Object.values(keepsCounts(tree, added)).sort((a, b) => a - b)).toEqual([4, 6, 12]);
    // A sound whose row kept its span after its last step went off (the UI passes it) goes to a lane of that count.
    expect(printMini(applied(tree, toggleCell(tree, view, 'cp', 3, 3))).text).toBe('bd cp ~ ~, hh*6');
    const full = parseMini('bd sd sd sd, hh*6');
    const again = toggleCell(full, grid('bd sd sd sd, hh*6'), 'cp', 3, 3);
    expect(Object.values(counts(applied(full, again))).sort((a, b) => a - b)).toEqual([4, 4, 6]);
  });

  it('keeps a ? on a step of a polymeter lane, and replaces it whole when the step is clicked', () => {
    const tree = parseMini('bd? ~ sd ~, hh*6');
    const view = grid('bd? ~ sd ~, hh*6');
    expect(view.lanes[0].cells[0].degrade).toBeDefined();
    expect(printMini(applied(tree, toggleCell(tree, view, 'hh', 0))).text).toBe('bd? ~ sd ~, ~ hh hh hh hh hh');
    expect(printMini(applied(tree, toggleCell(tree, view, 'bd', 0))).text).toBe('~ ~ sd ~, hh*6');
  });

  it('turns a generated lane into the plain steps it plays, with its own step count', () => {
    const tree = parseMini('bd(3,8), hh*6');
    const view = grid('bd(3,8), hh*6');
    const next = applied(tree, toggleCell(tree, view, 'hh', 4));
    expect(printMini(next).text).toBe('bd(3,8), hh ~ hh hh hh hh');
  });
});

describe('the piano roll shows polymeter on the least common multiple of its lanes (B-104)', () => {
  it('reads steps and lengths in view steps', () => {
    const view = roll('c3 e3 g3, c2 g2');
    expect(view.roll.steps).toBe(6);
    expect(view.roll.notes.map((n) => `${n.value}@${n.step}+${n.length}`)).toEqual(['c3@0+2', 'e3@2+2', 'g3@4+2', 'c2@0+3', 'g2@3+3']);
  });

  it('has 10 polymeter patterns, and each opens', () => {
    expect(new Set(NOTES).size).toBe(10);
    for (const src of NOTES) expect(new Set(Object.values(counts(parseMini(src)))).size, src).toBeGreaterThan(1);
  });

  for (const src of NOTES) {
    it(`tree -> roll -> tree plays the same over 4 cycles: ${src}`, () => {
      const tree = parseMini(src);
      const back = rollToTree(roll(src).roll);
      expect(heard(back)).toEqual(heard(tree));
      expect(heard(parseMini(printMini(back).text))).toEqual(heard(tree));
    });
  }

  for (const src of NOTES) {
    it(`every move, resize and delete of a note is one operation that keeps each lane's step count: ${src}`, () => {
      const tree = parseMini(src);
      const view = roll(src);
      for (const n of view.roll.notes) {
        const from = { lane: n.lane, step: n.step };
        const unit = view.roll.steps / view.lanes[n.lane].cells.length;
        const edits = [
          moveNote(tree, view, from, { pitch: n.pitch + 1, step: n.step }),
          moveNote(tree, view, from, { pitch: n.pitch, step: n.step + unit }),
          resizeNote(tree, view, from, n.length + unit),
          deleteNote(tree, view, from),
        ];
        for (const e of edits) {
          if (!e.ok) continue;
          const next = applied(tree, e.op);
          keepsCounts(tree, next);
          expect(treeToRoll(next).ok).toBe(true);
        }
      }
    });
  }

  it('moves a note of a coarser lane by its own steps, and says why it cannot land between them', () => {
    const tree = parseMini('c3 e3 g3, c2 g2');
    const view = roll('c3 e3 g3, c2 g2');
    const moved = moveNote(tree, view, { lane: 1, step: 0 }, { pitch: 43, step: 3 });
    expect(moved.ok).toBe(false);
    expect(moved.ok || moved.reason).toBe('g2 already plays on step 4.');
    const odd = moveNote(tree, view, { lane: 0, step: 0 }, { pitch: 48, step: 1 });
    expect(odd.ok || odd.reason).toBe('Layer 1 has 3 steps per cycle, so its notes start every 2 steps; step 2 is not one of them.');
    const short = resizeNote(tree, view, { lane: 0, step: 0 }, 3);
    expect(short.ok || short.reason).toBe('Layer 1 has 3 steps per cycle, so its notes last a multiple of 2 steps.');
    const down = moveNote(tree, view, { lane: 1, step: 3 }, { pitch: 41, step: 3 });
    if (!down.ok) throw new Error(down.reason);
    expect(printMini(applied(tree, down.op)).text).toBe('c3 e3 g3, c2 f2');
  });

  it('adds a note in a lane with a step there, else in a new lane of the view\'s steps', () => {
    const tree = parseMini('c3 ~ g3, c2 ~');
    const view = roll('c3 ~ g3, c2 ~');
    // Step 3 (index 2) starts e3's rest in lane 1 (cells of 2).
    const a = addNote(tree, view, { pitch: 52, step: 2 });
    if (!a.ok) throw new Error(a.reason);
    expect(printMini(applied(tree, a.op)).text).toBe('c3 e3 g3, c2 ~');
    // Step 4 (index 3) starts lane 2's rest (cells of 3).
    const b = addNote(tree, view, { pitch: 43, step: 3 });
    if (!b.ok) throw new Error(b.reason);
    expect(printMini(applied(tree, b.op)).text).toBe('c3 ~ g3, c2 g2');
    // Step 2 (index 1) starts no step of either lane: a new lane of 6 steps.
    const c = addNote(tree, view, { pitch: 60, step: 1 });
    if (!c.ok) throw new Error(c.reason);
    const next = applied(tree, c.op);
    expect(Object.values(keepsCounts(tree, next)).sort((x, y) => x - y)).toEqual([2, 3, 6]);
    expect(heard(next)).toContain('1/6-1/3|string:c4');
  });

  it('a note keeps its node id and its ? when it moves in a polymeter lane', () => {
    const tree = parseMini('c3? e3 g3, c2*8');
    const view = roll('c3? e3 g3, c2*8');
    const note = view.roll.notes[0];
    const id = view.lanes[0].cells[0].nodeId!;
    const m = moveNote(tree, view, { lane: 0, step: 0 }, { pitch: 49, step: 0 });
    if (!m.ok) throw new Error(m.reason);
    const next = applied(tree, m.op);
    expect(findNode(next, id)).toMatchObject({ type: 'atom', value: 'c#3' });
    expect(printMini(next).text).toBe('c#3? e3 g3, c2*8');
    expect(note.length).toBe(8);
  });
});
