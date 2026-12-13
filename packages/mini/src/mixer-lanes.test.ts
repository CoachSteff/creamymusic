// B-172: a layer with mixer nodes (^gain, ^pan, ^mute, ^solo) on a whole row or group opens in the step grid and
// the piano roll, says its mixer settings, and keeps every mixer node and its value through grid and roll edits.

import { describe, expect, it } from 'vitest';
import {
  addNote, apply, makeDocument, moveNote, resizeNote, stripsOf, toggleCell, treeToGrid, treeToRoll, validateDocument,
  type Operation, type PatternDocument, type PatternNode, type RollMove,
} from '@creamymusic/core';
import { parseMini, printMini } from './index.ts';

const MIXER = /\^(gain|pan)\([^)]*\)|\^(mute|solo)/g;
const tokens = (text: string) => text.match(MIXER) ?? [];
/** Each strip's settings, in order of the layers, the way the Mixer panel reads them. */
const strips = (root: PatternNode) =>
  stripsOf(root).map((s) => ({ gain: s.gain?.amount, pan: s.pan?.amount, mute: !!s.mute, solo: !!s.solo }));

const grid = (root: PatternNode) => {
  const view = treeToGrid(root);
  if (!view.ok) throw new Error(view.reason);
  return view;
};
const roll = (root: PatternNode) => {
  const view = treeToRoll(root);
  if (!view.ok) throw new Error(view.reason);
  return view;
};
const ok = (move: RollMove) => {
  if (!move.ok) throw new Error(move.reason);
  return move.op;
};

/** Applies the one operation `op` makes and checks every mixer node and its value is still in the printed code. */
function keeps(src: string, op: (doc: PatternDocument) => Operation, newLanes = 0, soloNew = false) {
  const doc = makeDocument(parseMini(src));
  const before = printMini(doc.root).text;
  const next = apply(doc, op(doc));
  expect(validateDocument(next)).toEqual([]);
  const after = printMini(next.root).text;
  expect(after).not.toBe(before);
  expect(tokens(after)).toEqual([...tokens(before), ...(soloNew ? ['^solo'] : [])]);
  expect(tokens(before).length).toBeGreaterThan(0);
  const was = strips(doc.root);
  const now = strips(next.root);
  // A new layer has no mixer settings, but a solo when another layer is soloed (B-177); every layer the code had
  // keeps its own.
  expect(now.slice(0, was.length)).toEqual(was);
  for (const added of now.slice(was.length)) expect(added).toEqual({ gain: undefined, pan: undefined, mute: false, solo: soloNew });
  expect(now.length).toBe(was.length + newLanes);
  // What was written parses back to the same mixer settings.
  expect(strips(parseMini(after))).toEqual(now);
  return after;
}

describe('the step grid opens layers with mixer nodes', () => {
  const CASES: [string, Record<string, string | undefined>][] = [
    ['bd*4^gain(0.5), hh*8^mute', { bd: 'gain 0.5', hh: 'muted' }],
    ['[bd ~ sd ~]^pan(0.25)', { bd: 'pan 0.25', sd: 'pan 0.25' }],
    ['bd(3,8)^solo, hh*8', { bd: 'solo', hh: undefined }],
    ['[bd ~ sd ~]^gain(0.5)^pan(0.75)^mute, hh*4', { bd: 'gain 0.5, pan 0.75, muted', sd: 'gain 0.5, pan 0.75, muted', hh: undefined }],
    ['bd*4?^gain(0.5), hh*8', { bd: 'gain 0.5', hh: undefined }],
  ];
  for (const [src, mixer] of CASES) {
    it(`${src}: opens editable with the settings on each row`, () => {
      const view = grid(parseMini(src));
      expect(Object.fromEntries(view.grid.rows.map((r) => [r.sound, r.mixer]))).toEqual(mixer);
    });

    it(`${src}: a cell toggled on and off keeps every mixer node`, () => {
      const sound = Object.keys(mixer)[0];
      // Step 2 (index 1) is off in every case: on, then off again from a step that plays.
      keeps(src, (doc) => toggleCell(doc.root, grid(doc.root), sound, 1));
      keeps(src, (doc) => toggleCell(doc.root, grid(doc.root), sound, 0));
      // A new row is a new layer beside them, soloed too when one of them is (B-177).
      keeps(src, (doc) => toggleCell(doc.root, grid(doc.root), 'cp', 0), 1, src.includes('^solo'));
    });
  }

  it('one sound in lanes with different settings shows none on its row', () => {
    const view = grid(parseMini('[bd ~ ~ ~]^mute, [~ bd ~ ~]'));
    expect(view.grid.rows.map((r) => r.mixer)).toEqual([undefined]);
  });

  it('keeps reading as before what does not fit: mixer nodes on a step, or around layers together', () => {
    for (const src of ['bd^gain(0.5) sd hh hh', '[bd*4, hh*8]^mute']) expect(treeToGrid(parseMini(src)).ok, src).toBe(false);
    const view = treeToGrid(parseMini('bd^gain(0.5) sd hh hh'));
    if (!view.ok) expect(view.reason).toMatch(/^Mixer settings .* on a step or a group inside a row/);
  });
});

describe('the piano roll opens layers with mixer nodes', () => {
  it('[c3 e3]^solo opens editable, and adding or moving a note keeps the solo', () => {
    const view = roll(parseMini('[c3 e3]^solo'));
    expect(view.roll.notes.map((n) => n.value)).toEqual(['c3', 'e3']);
    expect(keeps('[c3 e3]^solo', (doc) => ok(moveNote(doc.root, roll(doc.root), { lane: 0, step: 0 }, { pitch: 50, step: 0 })))).toBe('[d3 e3]^solo');
    keeps('[c3 e3 ~ ~]^solo', (doc) => ok(addNote(doc.root, roll(doc.root), { pitch: 55, step: 2 })));
  });

  it('c3*4^pan(0.25): a generated lane becomes the steps it plays, still panned', () => {
    expect(keeps('c3*4^pan(0.25)', (doc) => ok(moveNote(doc.root, roll(doc.root), { lane: 0, step: 1 }, { pitch: 60, step: 1 })))).toMatch(/\^pan\(0\.25\)$/);
  });

  it('[c3 e3 g3 ~]^gain(0.5)^solo, [c2 ~ ~ ~]^mute: edits in one layer and across layers keep both strips', () => {
    const src = '[c3 e3 g3 ~]^gain(0.5)^solo, [c2 ~ ~ ~]^mute';
    keeps(src, (doc) => ok(moveNote(doc.root, roll(doc.root), { lane: 1, step: 0 }, { pitch: 38, step: 2 })));
    keeps(src, (doc) => ok(addNote(doc.root, roll(doc.root), { pitch: 67, step: 3 })));
    // c3 cannot grow over e3 in its own layer, so it moves to a new one, soloed so it is still heard (B-183): the
    // whole stack is written again.
    keeps(src, (doc) => {
      const op = ok(resizeNote(doc.root, roll(doc.root), { lane: 0, step: 0 }, 4));
      expect(op.op).toBe('replace');
      return op;
    }, 1, true);
  });
});
