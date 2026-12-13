// B-177: a row added in the step grid, or a note added in the piano roll, while some layer is soloed is heard. The
// new step goes into a soloed layer when one has room, else into a new layer soloed too; the code the user wrote
// stays as it was. Without solo nothing changes.

import { describe, expect, it } from 'vitest';
import { addNote, apply, makeDocument, query, r, toggleCell, treeToGrid, treeToRoll, validateDocument, type Operation, type PatternNode } from '@creamymusic/core';
import { parseMini, printMini } from './index.ts';

const played = (root: PatternNode) => query(root, r(0), r(1)).map((e) => `${e.whole.begin}-${e.whole.end} ${e.value}`).sort();

function edit(src: string, op: (root: PatternNode) => Operation) {
  const doc = makeDocument(parseMini(src));
  const next = apply(doc, op(doc.root));
  expect(validateDocument(next)).toEqual([]);
  return { code: printMini(next.root).text, played: played(next.root), before: played(doc.root) };
}

const grid = (root: PatternNode) => {
  const view = treeToGrid(root);
  if (!view.ok) throw new Error(view.reason);
  return view;
};
const add = (root: PatternNode, pitch: number, step: number) => {
  const view = treeToRoll(root);
  if (!view.ok) throw new Error(view.reason);
  const move = addNote(root, view, { pitch, step });
  if (!move.ok) throw new Error(move.reason);
  return move.op;
};

describe('the step grid keeps a new row audible under solo', () => {
  it('a new row with no room in the soloed layer is a new layer, soloed too', () => {
    const out = edit('[bd ~ ~ ~]^solo, hh*4', (root) => toggleCell(root, grid(root), 'cp', 0));
    expect(out.code).toBe('[bd ~ ~ ~]^solo, hh*4, [cp ~ ~ ~]^solo');
    expect(out.played).toEqual([...out.before, '0-1/4 cp'].sort());
  });

  it('a new row on the only layer, soloed, becomes a second soloed layer', () => {
    const out = edit('[bd sd ~ ~]^solo', (root) => toggleCell(root, grid(root), 'cp', 0));
    expect(out.code).toBe('[bd sd ~ ~]^solo, [cp ~ ~ ~]^solo');
    expect(out.played).toContain('0-1/4 cp');
  });

  it('a new row fills a free step of the soloed layer, not of a silent one before it', () => {
    const out = edit('[hh ~ ~ ~], [bd ~ ~ ~]^solo', (root) => toggleCell(root, grid(root), 'cp', 2));
    expect(out.code).toBe('hh ~ ~ ~, [bd ~ cp ~]^solo');
    expect(out.played).toEqual(['0-1/4 bd', '1/2-3/4 cp']);
  });

  it('a row only in a silent layer stays there, and nothing is soloed for it', () => {
    const out = edit('[hh ~ ~ ~], [bd ~ ~ ~]^solo', (root) => toggleCell(root, grid(root), 'hh', 2));
    expect(out.code).toBe('hh ~ hh ~, [bd ~ ~ ~]^solo');
  });

  it('without solo a new row is a plain layer, as before', () => {
    expect(edit('[bd ~ ~ ~], hh*4', (root) => toggleCell(root, grid(root), 'cp', 0)).code).toBe('bd ~ ~ ~, hh*4, cp ~ ~ ~');
  });
});

describe('the piano roll keeps a new note audible under solo', () => {
  it('a note with no room in the soloed layer goes into a new layer, soloed too', () => {
    const out = edit('[c3 e3]^solo', (root) => add(root, 55, 0));
    expect(out.code).toBe('[c3 e3]^solo, [g3 ~]^solo');
    expect(out.played).toContain('0-1/2 g3');
  });

  it('a note goes into the soloed layer with room, not into a silent one before it', () => {
    const out = edit('[c3 ~], [e3 ~]^solo', (root) => add(root, 55, 1));
    expect(out.code).toBe('c3 ~, [e3 g3]^solo');
    expect(out.played).toEqual(['0-1/2 e3', '1/2-1 g3']);
  });

  it('a note added while a layer past the others is soloed goes into a new soloed layer', () => {
    const out = edit('[c3 ~], [e3 a3]^solo', (root) => add(root, 55, 1));
    expect(out.code).toBe('c3 ~, [e3 a3]^solo, [~ g3]^solo');
    expect(out.played).toContain('1/2-1 g3');
  });

  it('without solo a note fills the first free layer, as before', () => {
    expect(edit('[c3 ~], [e3 ~]', (root) => add(root, 55, 1)).code).toBe('c3 g3, e3 ~');
  });
});
