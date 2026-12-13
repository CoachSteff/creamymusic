// B-183: a note moved or lengthened in the piano roll stays heard under solo and mute: it stays in a soloed,
// unmuted layer, else goes into a new layer soloed when another is. A grid step or roll note that is added prefers an
// unmuted layer to a free step in a ^mute layer. The first describe holds the Gemini probes kept from B-177.

import { describe, expect, it } from 'vitest';
import { addNote, moveNote, resizeNote, apply, makeDocument, query, r, toggleCell, treeToGrid, treeToRoll, validateDocument, type Operation, type PatternNode } from '@creamymusic/core';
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

const moveNoteOp = (root: PatternNode, fromPitch: number, fromStep: number, toPitch: number, toStep: number) => {
  const view = treeToRoll(root);
  if (!view.ok) throw new Error(view.reason);
  const fromLane = view.roll.notes.find(n => n.pitch === fromPitch && n.step === fromStep)?.lane;
  if (fromLane === undefined) throw new Error('Note not found');
  const move = moveNote(root, view, { lane: fromLane, step: fromStep }, { pitch: toPitch, step: toStep });
  if (!move.ok) throw new Error(move.reason);
  return move.op;
};

const resizeNoteOp = (root: PatternNode, pitch: number, step: number, length: number) => {
  const view = treeToRoll(root);
  if (!view.ok) throw new Error(view.reason);
  const lane = view.roll.notes.find(n => n.pitch === pitch && n.step === step)?.lane;
  if (lane === undefined) throw new Error('Note not found');
  const move = resizeNote(root, view, { lane, step }, length);
  if (!move.ok) throw new Error(move.reason);
  return move.op;
};

describe('solo logic edge cases (B-177, B-183)', () => {
  // Restated (B-183): 'hh ~ ~ ~, [bd cp ~ ~]^mute^solo' -> a new soloed layer, because a step in the muted
  // layer is silent (played has no cp); the new layer is heard.
  it('adds beside a muted solo layer, in a new soloed one', () => {
    const out = edit('[hh ~ ~ ~], [bd ~ ~ ~]^mute^solo', (root) => toggleCell(root, grid(root), 'cp', 1));
    expect(out.code).toBe('hh ~ ~ ~, [bd ~ ~ ~]^mute^solo, [~ cp ~ ~]^solo');
    expect(out.played).toContain('1/4-1/2 cp');
  });

  it('handles empty grid with solo', () => {
    const out = edit('[~ ~ ~ ~]^solo', (root) => toggleCell(root, grid(root), 'cp', 0));
    expect(out.code).toBe('[cp ~ ~ ~]^solo');
  });

  it('keeps a moved note audible if it moves to a new layer under solo', () => {
    const out = edit('[c3 e3]^solo', (root) => moveNoteOp(root, 48, 0, 48, 1));
    expect(out.code).toBe('[~ e3]^solo, [~ c3]^solo');
    expect(out.played).toContain('1/2-1 c3');
  });

  it('keeps a resized note audible if it moves to a new layer under solo', () => {
    const out = edit('[c3 e3]^solo', (root) => resizeNoteOp(root, 48, 0, 2));
    // Restated (B-183): 'c3@2^solo' -> '[c3@2]^solo', because 'c3@2^solo' solos the step, not the layer, and the
    // piano roll refuses it ("Mixer settings ... on a step"); both play c3 over 0-1.
    expect(out.code).toBe('[~ e3]^solo, [c3@2]^solo');
    expect(out.played).toContain('0-1 c3');
  });
});

const addOp = (root: PatternNode, pitch: number, step: number) => {
  const view = treeToRoll(root);
  if (!view.ok) throw new Error(view.reason);
  const move = addNote(root, view, { pitch, step });
  if (!move.ok) throw new Error(move.reason);
  return move.op;
};

describe('a moved or lengthened note stays heard under solo and mute (B-183)', () => {
  it('a move with room in its own soloed layer stays there', () => {
    expect(edit('[c3 ~ e3 ~]^solo', (root) => moveNoteOp(root, 48, 0, 48, 1)).code).toBe('[~ c3 e3 ~]^solo');
  });

  it('a move skips a silent unsoloed layer with room and makes a new soloed one', () => {
    const out = edit('[c3 e3]^solo, [~ ~]', (root) => moveNoteOp(root, 48, 0, 48, 1));
    expect(out.code).toBe('[~ e3]^solo, ~ ~, [~ c3]^solo');
    expect(out.played).toEqual(['1/2-1 c3', '1/2-1 e3']);
  });

  it('a lengthened note skips a silent unsoloed layer with room', () => {
    const out = edit('[c3 e3]^solo, [~ ~]', (root) => resizeNoteOp(root, 48, 0, 2));
    expect(out.code).toBe('[~ e3]^solo, ~ ~, [c3@2]^solo');
    expect(out.played).toEqual(['0-1 c3', '1/2-1 e3']);
  });

  it('a move skips a muted layer with room and makes a new plain one', () => {
    const out = edit('[c3 e3], [~ ~]^mute', (root) => moveNoteOp(root, 48, 0, 48, 1));
    expect(out.code).toBe('~ e3, [~ ~]^mute, ~ c3');
    expect(out.played).toEqual(['1/2-1 c3', '1/2-1 e3']);
  });

  it('a lengthened note skips a muted layer with room', () => {
    const out = edit('[c3 e3], [~ ~]^mute', (root) => resizeNoteOp(root, 48, 0, 2));
    expect(out.code).toBe('~ e3, [~ ~]^mute, c3@2');
    expect(out.played).toEqual(['0-1 c3', '1/2-1 e3']);
  });

  it('without solo or mute a move fills the first layer with room, as before', () => {
    expect(edit('[c3 e3], [~ ~]', (root) => moveNoteOp(root, 48, 0, 48, 1)).code).toBe('~ e3, ~ c3');
  });
});

describe('an added step or note prefers an unmuted layer (B-183)', () => {
  it('a grid step goes into an unmuted layer, not a free step of a muted one before it', () => {
    const out = edit('[hh ~ ~ ~]^mute, [bd ~ ~ ~]', (root) => toggleCell(root, grid(root), 'cp', 1));
    expect(out.code).toBe('[hh ~ ~ ~]^mute, bd cp ~ ~');
    expect(out.played).toEqual(['0-1/4 bd', '1/4-1/2 cp']);
  });

  it('a grid step with only a muted layer free is a new layer', () => {
    const out = edit('[hh ~ ~ ~]^mute, bd*4', (root) => toggleCell(root, grid(root), 'cp', 1));
    expect(out.code).toBe('[hh ~ ~ ~]^mute, bd*4, ~ cp ~ ~');
    expect(out.played).toContain('1/4-1/2 cp');
  });

  it('a row only in a muted layer stays there', () => {
    expect(edit('[hh ~ ~ ~]^mute, bd*4', (root) => toggleCell(root, grid(root), 'hh', 2)).code).toBe('[hh ~ hh ~]^mute, bd*4');
  });

  it('a roll note goes into an unmuted layer, not a free step of a muted one before it', () => {
    const out = edit('[c3 ~]^mute, [e3 ~]', (root) => addOp(root, 55, 1));
    expect(out.code).toBe('[c3 ~]^mute, e3 g3');
    expect(out.played).toEqual(['0-1/2 e3', '1/2-1 g3']);
  });

  it('a roll note on a muted only layer is a new layer', () => {
    const out = edit('[c3 ~]^mute', (root) => addOp(root, 55, 1));
    expect(out.code).toBe('[c3 ~]^mute, ~ g3');
    expect(out.played).toEqual(['1/2-1 g3']);
  });
});
