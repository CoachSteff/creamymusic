// B-035: the arrangement node. Creamymusic's own (not in Strudel or Tidal): an arrangement plays its tracks side by
// side, each track its clips at their bars, each clip another tab's pattern from that pattern's cycle 0, looped
// over the arrangement's length. Every edit is one operation.

import { describe, expect, it } from 'vitest';
import { findClip, moveClip, newArrangement, placeClip, removeClip, type Placement } from './arrange.ts';
import { setMute, setSolo, stripsOf } from './mixer.ts';
import { apply, OperationError, type Operation } from './ops.ts';
import { arrangementLength, query, type Resolver } from './query.ts';
import { r } from './rational.ts';
import { validateDocument } from './schema.ts';
import { makeDocument, walk, type ArrangeNode, type PatternNode } from './tree.ts';

const atom = (id: string, value: string): PatternNode => ({ id, type: 'atom', value });
const seq = (id: string, ...values: string[]): PatternNode =>
  ({ id, type: 'seq', children: values.map((v, i) => atom(`${id}.${i}`, v)) });

/** Three tabs of the same song, s1: a two-step beat, a hi-hat, a clap. */
const TABS: Record<string, PatternNode> = { 's1/t2': seq('b', 'bd', 'sd'), 's1/t3': atom('h', 'hh'), 's1/t4': atom('c', 'cp') };
const resolve: Resolver = (ref, base) => {
  const key = ref.includes('/') ? ref : `${(base ?? 's1/').split('/')[0]}/${ref}`;
  return TABS[key] ? { key, node: TABS[key] } : undefined;
};
const play = (root: PatternNode, cycles = 8, base = 's1/t1') =>
  query(root, r(0), r(cycles), { resolve, base }).map((e) => `${e.whole.begin}-${e.whole.end} ${e.value}`);

const EMPTY: PatternNode = { id: 'n1', type: 'silence' };

/** Applies `op`, which must exist, and returns the new root. */
const step = (root: PatternNode, op: Operation | undefined) => {
  expect(op).toBeDefined();
  return apply(makeDocument(root), op!).root;
};

/** The tree after placing each clip in turn, one operation each. */
function build(...placements: Placement[]) {
  const ops: Operation[] = [];
  let root = EMPTY;
  for (const p of placements) {
    const op = placeClip(root, p);
    ops.push(op!);
    root = step(root, op);
  }
  return { root, ops };
}

/** The id of the clip of tab `ref`. */
const clipId = (tree: PatternNode, ref: string) =>
  [...walk(tree)].find(({ node }) => node.type === 'clip' && node.ref === ref)!.node.id;

/** Events whose start lies in bars [from, to), sorted. */
const inBars = (root: PatternNode, from: number, to: number) =>
  query(root, r(0), r(8), { resolve, base: 's1/t1' })
    .filter((e) => !e.whole.begin.lt(r(from)) && e.whole.begin.lt(r(to)))
    .map((e) => `${e.whole.begin}-${e.whole.end} ${e.value}`)
    .sort();

/** Beat on bars 0-3 and hats on 4-7 of track 1, claps on bars 2-5 of track 2. */
const threeClips = () =>
  build(
    { ref: 't2', track: 0, start: 0, length: 4 },
    { ref: 't4', track: 1, start: 2, length: 4 },
    { ref: 't3', track: 0, start: 4, length: 4 },
  );

describe('the arrangement node (B-035)', () => {
  it('placing three clips on two tracks is one operation each and makes an arrangement', () => {
    const { root, ops } = threeClips();
    expect(ops.map((o) => o.op)).toEqual(['replace', 'insert', 'insert']);
    expect(root.type).toBe('arrange');
    const a = root as ArrangeNode;
    expect(a.children.map((t) => t.type)).toEqual(['track', 'track']);
    // The hats go after the beat on track 1, in bar order.
    expect(stripsOf(a).map((s) => (s.body as { children: { ref: string }[] }).children.map((c) => c.ref))).toEqual([['t2', 't3'], ['t4']]);
    expect(validateDocument(makeDocument(root))).toEqual([]);
  });

  it('plays the clips in order over 8 cycles, each from its own cycle 0', () => {
    const { root } = threeClips();
    expect(arrangementLength(root as ArrangeNode)).toBe(8);
    expect(inBars(root, 0, 2)).toEqual(['0-1/2 bd', '1-3/2 bd', '1/2-1 sd', '3/2-2 sd']);
    expect(inBars(root, 2, 4)).toEqual(['2-3 cp', '2-5/2 bd', '3-4 cp', '3-7/2 bd', '5/2-3 sd', '7/2-4 sd']);
    expect(inBars(root, 4, 6)).toEqual(['4-5 cp', '4-5 hh', '5-6 cp', '5-6 hh']);
    expect(inBars(root, 6, 8)).toEqual(['6-7 hh', '7-8 hh']);
    expect(play(root)).toHaveLength(4 * 2 + 4 + 4);
  });

  it('loops over its length: bars 8 to 16 play as bars 0 to 8', () => {
    const { root } = threeClips();
    const again = query(root, r(8), r(16), { resolve, base: 's1/t1' }).map((e) => `${e.whole.begin.sub(r(8))}-${e.whole.end.sub(r(8))} ${e.value}`);
    expect(again).toEqual(play(root));
  });

  it('cuts a clip at its end, a long note too, and starts the pattern at its own cycle 0', () => {
    TABS['s1/t5'] = { id: 'l', type: 'slow', factor: '4', child: atom('l.0', 'pad') };
    TABS['s1/t6'] = { id: 'alt', type: 'alternate', children: [atom('x', 'a'), atom('y', 'b')] };
    const { root } = build({ ref: 't5', track: 0, start: 1, length: 2 }, { ref: 't6', track: 1, start: 3, length: 2 });
    expect(play(root, 5)).toEqual(['1-3 pad', '3-4 a', '4-5 b']);
  });

  it('gives every event the clip node id, so it sounds on the clip track and highlights the clip', () => {
    const { root } = threeClips();
    const ids = new Set(query(root, r(0), r(8), { resolve, base: 's1/t1' }).map((e) => e.nodeId));
    const clips = ['t2', 't3', 't4'].map((ref) => [...ids].find((id) => findClip(root, id)?.clip.ref === ref));
    expect(clips.every(Boolean)).toBe(true);
    expect(ids.size).toBe(3);
  });

  it('is silent for a clip of a missing tab, without a resolver, and for a clip that plays its own tab', () => {
    const lone = build({ ref: 't9', track: 0, start: 0, length: 2 }).root;
    expect(play(lone)).toEqual([]);
    const { root } = threeClips();
    expect(query(root, r(0), r(8))).toEqual([]);
    // Tab t1 holds the arrangement; a clip of t1 in it would play itself forever.
    const self = build({ ref: 't1', track: 0, start: 0, length: 2 }).root;
    expect(play(self)).toEqual([]);
    // t7 plays t8, which plays t7: the loop stops at the second visit, so t8's own clip of t7 is silent.
    TABS['s1/t7'] = build({ ref: 't8', track: 0, start: 0, length: 1 }).root;
    TABS['s1/t8'] = build({ ref: 't7', track: 0, start: 0, length: 1 }, { ref: 't3', track: 1, start: 0, length: 1 }).root;
    expect(play(TABS['s1/t7'], 1, 's1/t7')).toEqual(['0-1 hh']);
  });

  it('resolves a song and tab id, and a relative ref inside another song against that song', () => {
    TABS['s2/t1'] = atom('o', 'other');
    TABS['s2/t2'] = build({ ref: 't1', track: 0, start: 0, length: 1 }).root;
    const { root } = build({ ref: 's2/t2', track: 0, start: 0, length: 1 });
    expect(play(root, 1)).toEqual(['0-1 other']);
  });

  it('mutes and solos a track with the mixer strip nodes', () => {
    const { root } = threeClips();
    const muted = step(root, setMute(root, stripsOf(root)[1], true));
    expect(play(muted).filter((e) => e.endsWith('cp'))).toEqual([]);
    expect(play(muted)).toHaveLength(12);
    const soloed = step(root, setSolo(root, stripsOf(root)[1], true));
    expect(play(soloed)).toEqual(['2-3 cp', '3-4 cp', '4-5 cp', '5-6 cp']);
  });

  it('refuses a clip that overlaps another on its track, out-of-range bars, and a tab that holds a pattern', () => {
    const { root } = threeClips();
    expect(placeClip(root, { ref: 't3', track: 0, start: 3, length: 2 })).toBeUndefined();
    expect(placeClip(root, { ref: 't3', track: 1, start: -1, length: 2 })).toBeUndefined();
    expect(placeClip(root, { ref: 't3', track: 1, start: 0, length: 0 })).toBeUndefined();
    expect(placeClip(root, { ref: 't3', track: 1, start: 0.5, length: 1 })).toBeUndefined();
    expect(placeClip(atom('n1', 'bd'), { ref: 't3', track: 0, start: 0, length: 1 })).toBeUndefined();
    // On a free stretch of an existing track it fits.
    expect(placeClip(root, { ref: 't3', track: 1, start: 6, length: 2 })).toMatchObject({ op: 'insert' });
  });

  it('moves a clip with one set-param of its start, and refuses a move onto another clip', () => {
    const { root } = threeClips();
    const hats = clipId(root, 't3');
    expect(moveClip(root, hats, 4)).toBeUndefined();
    expect(moveClip(root, hats, 3)).toBeUndefined();
    const op = moveClip(root, hats, 9);
    expect(op).toEqual({ op: 'set-param', id: hats, param: 'start', value: 9 });
    const moved = step(root, op);
    expect(arrangementLength(moved as ArrangeNode)).toBe(13);
    // Set through the operation directly, an overlap is refused by the validator and the tree is left as it was.
    expect(() => apply(makeDocument(root), { op: 'set-param', id: hats, param: 'start', value: 2 })).toThrow(OperationError);
  });

  it('removes a clip, its track with its last clip, and the arrangement with its last clip', () => {
    const { root } = threeClips();
    const noHats = step(root, removeClip(root, clipId(root, 't3')));
    expect(play(noHats).some((e) => e.endsWith('hh'))).toBe(false);
    const noClaps = step(noHats, removeClip(noHats, clipId(noHats, 't4')));
    expect((noClaps as ArrangeNode).children).toHaveLength(1);
    const empty = step(noClaps, removeClip(noClaps, clipId(noClaps, 't2')));
    expect(empty.type).toBe('silence');
  });

  it('validates its structure: tracks hold clips that never overlap, and live only in an arrangement', () => {
    const clip = (id: string, start: number, length: number) => ({ id, type: 'clip' as const, ref: 't2', start, length });
    const issues = (root: unknown) => validateDocument({ version: 1, root }).map((i) => `${i.nodeId} ${i.field}: ${i.message}`);
    expect(issues({ id: 'a', type: 'arrange', children: [{ id: 't', type: 'track', children: [clip('c1', 0, 4), clip('c2', 3, 1)] }] }))
      .toEqual(['t children.1: overlaps clip c1 (bars 0 to 4)']);
    expect(issues({ id: 'a', type: 'arrange', children: [atom('x', 'bd')] }))
      .toEqual(['a children.0: must be a track (^track), directly or under ^mute, ^solo, ^gain or ^pan']);
    expect(issues({ id: 's', type: 'stack', children: [{ id: 't', type: 'track', children: [clip('c1', 0, 1)] }] }))
      .toEqual(['t (node): a track belongs in an arrangement (^arrange)']);
    expect(issues({ id: 'a', type: 'arrange', children: [{ id: 't', type: 'track', children: [atom('x', 'bd')] }] })).not.toEqual([]);
    expect(issues({ id: 'a', type: 'arrange', children: [{ id: 'm', type: 'mute', child: { id: 't', type: 'track', children: [clip('c1', 0, 1)] } }] })).toEqual([]);
    expect(issues(clip('c', 0, 0))).not.toEqual([]);
    expect(issues({ ...clip('c', 0, 1), ref: 'a/b/c' })).not.toEqual([]);
  });

  it('refuses a clip anywhere but on a track: as the root, in a sequence, in a stack, by insert or replace', () => {
    const clip = { id: 'c', type: 'clip' as const, ref: 't2', start: 0, length: 1 };
    const issues = (root: unknown) => validateDocument({ version: 1, root }).map((i) => `${i.nodeId} ${i.field}: ${i.message}`);
    expect(issues(clip)).toEqual(['c (node): a clip belongs on a track (^track)']);
    expect(issues({ id: 's', type: 'seq', children: [atom('a', 'bd'), clip] })).toEqual(['c (node): a clip belongs on a track (^track)']);
    expect(issues({ id: 'g', type: 'gain', amount: '1', child: clip })).toEqual(['c (node): a clip belongs on a track (^track)']);
    const doc = makeDocument(seq('s', 'bd', 'hh'));
    expect(() => apply(doc, { op: 'insert', parentId: 's', index: 1, node: clip })).toThrow(/a clip belongs on a track/);
    expect(() => apply(doc, { op: 'replace', id: 's.0', node: clip })).toThrow(OperationError);
    expect(() => apply(doc, { op: 'replace', id: 's', node: clip })).toThrow(OperationError);
    // On a track it is fine, and moving it out of the track into the arrangement is refused.
    const { root } = threeClips();
    const beat = clipId(root, 't2');
    expect(() => apply(makeDocument(root), { op: 'move', id: beat, parentId: root.id, index: 0 })).toThrow(OperationError);
  });

  it('restarts a clip at the loop seam: a slice across the end of the loop plays the end, then the start again', () => {
    TABS['s1/t9'] = seq('bh', 'bd', 'hh');
    const { root } = build({ ref: 't9', track: 0, start: 0, length: 1 });
    expect(query(root, r(3, 4), r(5, 4), { resolve, base: 's1/t1' }).map((e) => `${e.value} ${e.part.begin}-${e.part.end}`))
      .toEqual(['hh 3/4-1', 'bd 1-5/4']);
  });
});

describe('a new, empty arrangement (B-194)', () => {
  it('is one replace of an empty tab, valid, silent, and takes clips like any arrangement', () => {
    const op = newArrangement(EMPTY);
    expect(op).toEqual({ op: 'replace', id: 'n1', node: { id: expect.any(String), type: 'arrange', children: [] } });
    const root = step(EMPTY, op);
    expect(root.type).toBe('arrange');
    expect(validateDocument(makeDocument(root))).toEqual([]);
    expect(arrangementLength(root as ArrangeNode)).toBe(0);
    expect(play(root)).toEqual([]);
    const placed = step(root, placeClip(root, { ref: 't2', track: 0, start: 0, length: 1 }));
    expect(play(placed, 2)).toEqual(['0-1/2 bd', '1/2-1 sd', '1-3/2 bd', '3/2-2 sd']);
  });

  it('is not made over a pattern', () => {
    expect(newArrangement(seq('p', 'bd'))).toBeUndefined();
    expect(newArrangement(step(EMPTY, newArrangement(EMPTY)))).toBeUndefined();
  });
});
