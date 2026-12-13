// B-033: the mixer's strips. Every control change is exactly one operation, the printed code parses back to the
// same tree, muting removes only that track's events, solo keeps only the soloed tracks, and turning mute off
// gives back exactly the code from before.

import { describe, expect, it } from 'vitest';
import {
  apply, makeDocument, query, r, setGain, setMute, setPan, setSolo, stripsOf, trackIndex,
  type Event, type Operation, type PatternNode,
} from '@creamymusic/core';
import { parseMini, printMini } from './index.ts';

const STACKS = [
  'bd*4, hh*8',
  'bd sd, [hh hh] ~ hh, c3 e3 g3',
  '<bd sd> cp, bd(3,8), hh?',
  '[c3,e3,g3]^arp(up,1,8,1/2), bd*2, ~ sd',
  'bd!2 sd@2, hh*8^gain(0.5), cp^pan(0.25)',
];

const shape = (node: PatternNode) => JSON.stringify(node, (k, v) => (k === 'id' || k === 'span' ? undefined : v));
const events = (node: PatternNode) =>
  query(node, r(0), r(4)).map((e: Event) => `${e.whole.begin}-${e.whole.end} ${e.value} g${e.gain ?? 1} p${e.pan ?? '-'}`);
const eventsByTrack = (node: PatternNode) => {
  const track = trackIndex(node);
  return query(node, r(0), r(4)).map((e) => ({ track: track.get(e.nodeId), text: `${e.whole.begin}-${e.whole.end} ${e.value}` }));
};

/** Applies `op` and checks that the printed code parses back to the very tree the operation made. */
function roundTrip(root: PatternNode, op: Operation | undefined) {
  expect(op).toBeDefined();
  const next = apply(makeDocument(root), op!).root;
  const text = printMini(next, { layerSeparator: ',\n ' }).text;
  expect(shape(parseMini(text)), text).toBe(shape(next));
  return { next: parseMini(text), text };
}

describe('mixer strips (B-033)', () => {
  it('has one strip per layer of the top-level stack, and one for a pattern that is not a stack', () => {
    expect(stripsOf(parseMini('bd*4, hh*8, cp')).map((s) => s.index)).toEqual([0, 1, 2]);
    expect(stripsOf(parseMini('bd sd hh'))).toHaveLength(1);
    const [, hh, cp] = stripsOf(parseMini('bd, hh^gain(0.5)^mute, cp^pan(1/4)^solo'));
    expect(hh.gain?.amount).toBe('1/2');
    expect(hh.mute).toBeDefined();
    expect(hh.body.type).toBe('atom');
    expect(cp.pan?.amount).toBe('1/4');
    expect(cp.solo).toBeDefined();
  });

  it.each(STACKS)('changes gain, pan, mute and solo with one operation each, and round-trips: %s', (src) => {
    let root = parseMini(src);
    const before = events(root);
    for (let i = 0; i < stripsOf(root).length; i++) {
      const strip = () => stripsOf(root)[i];
      for (const make of [
        () => setGain(root, strip(), '0.6'),
        () => setGain(root, strip(), '0.25'),
        () => setPan(root, strip(), '0.75'),
        () => setPan(root, strip(), '0'),
        () => setMute(root, strip(), true),
        () => setSolo(root, strip(), true),
        () => setMute(root, strip(), false),
        () => setSolo(root, strip(), false),
      ]) {
        const op = make();
        // Exactly one operation: a set-param on the strip's node, or a replace that wraps or unwraps the layer.
        expect(['set-param', 'replace']).toContain(op?.op);
        root = roundTrip(root, op).next;
      }
      // Back to unity and the centre: the gain and pan nodes stay, at values that change nothing but the defaults.
      root = roundTrip(root, setGain(root, strip(), '1')).next;
      root = roundTrip(root, setPan(root, strip(), '1/2')).next;
    }
    expect(stripsOf(root)).toHaveLength(stripsOf(parseMini(src)).length);
    expect(before.length).toBeGreaterThan(0);
  });

  it('writes no operation when a control is set to the value it has', () => {
    const root = parseMini('bd*4, hh*8^gain(0.5)^pan(0.25)^mute');
    const [bd, hh] = stripsOf(root);
    expect(setGain(root, bd, '1')).toBeUndefined();
    expect(setPan(root, bd, '0.5')).toBeUndefined();
    expect(setMute(root, bd, false)).toBeUndefined();
    expect(setSolo(root, bd, false)).toBeUndefined();
    expect(setGain(root, hh, '1/2')).toBeUndefined();
    expect(setPan(root, hh, '0.25')).toBeUndefined();
    expect(setMute(root, hh, true)).toBeUndefined();
  });

  it.each(STACKS)('muting a track removes only its events: %s', (src) => {
    const root = parseMini(src);
    const all = eventsByTrack(root);
    for (const strip of stripsOf(root)) {
      const muted = roundTrip(root, setMute(root, strip, true)).next;
      const kept = all.filter((e) => e.track !== strip.index).map((e) => e.text).sort();
      expect(eventsByTrack(muted).map((e) => e.text).sort()).toEqual(kept);
    }
  });

  it.each(STACKS)('solo keeps only the soloed tracks: %s', (src) => {
    let root = parseMini(src);
    const all = eventsByTrack(root);
    const strips = stripsOf(root);
    root = roundTrip(root, setSolo(root, strips[0], true)).next;
    expect(eventsByTrack(root).map((e) => e.text).sort()).toEqual(all.filter((e) => e.track === 0).map((e) => e.text).sort());
    const last = strips.length - 1;
    root = roundTrip(root, setSolo(root, stripsOf(root)[last], true)).next;
    const both = all.filter((e) => e.track === 0 || e.track === last).map((e) => e.text).sort();
    expect(eventsByTrack(root).map((e) => e.text).sort()).toEqual(both);
    // A muted soloed track stays silent.
    root = roundTrip(root, setMute(root, stripsOf(root)[0], true)).next;
    expect(eventsByTrack(root).map((e) => e.text).sort()).toEqual(all.filter((e) => e.track === last).map((e) => e.text).sort());
  });

  it.each(STACKS)('un-muting restores the code exactly: %s', (src) => {
    // The code as the panels write it (one layer per line).
    const code = printMini(parseMini(src), { layerSeparator: ',\n ' }).text;
    for (let i = 0; i < stripsOf(parseMini(code)).length; i++) {
      const root = parseMini(code);
      const muted = roundTrip(root, setMute(root, stripsOf(root)[i], true));
      expect(muted.text).not.toBe(code);
      const back = roundTrip(muted.next, setMute(muted.next, stripsOf(muted.next)[i], false));
      expect(back.text).toBe(code);
      const soloed = roundTrip(root, setSolo(root, stripsOf(root)[i], true));
      expect(roundTrip(soloed.next, setSolo(soloed.next, stripsOf(soloed.next)[i], false)).text).toBe(code);
    }
  });

  it('gain multiplies, and the nearest pan wins', () => {
    const at = (src: string) => query(parseMini(src), r(0), r(1)).map((e) => [e.value, e.gain, e.pan]);
    expect(at('bd^gain(0.5)^gain(0.5)')).toEqual([['bd', 0.25, undefined]]);
    expect(at('[bd^pan(0) sd]^pan(1)')).toEqual([['bd', undefined, 0], ['sd', undefined, 1]]);
    expect(at('[c3,e3]^gain(0.5)^arp(up,1,2,1/2)')).toEqual([['c3', 0.5, undefined], ['e3', 0.5, undefined]]);
    expect(at('bd^mute')).toEqual([]);
    expect(at('bd^solo')).toEqual([['bd', undefined, undefined]]);
  });

  it('refuses amounts out of range in the code', () => {
    expect(() => parseMini('bd^gain(-1)')).toThrow('the gain amount must be 0 or more');
    expect(() => parseMini('bd^pan(2)')).toThrow('the pan amount must be from 0 (left) to 1 (right)');
    expect(() => parseMini('bd^gain')).toThrow('expected "^gain("');
    expect(() => apply(makeDocument(parseMini('bd^pan(0.5)')), { op: 'set-param', id: 'n2', param: 'amount', value: '3/2' })).toThrow('from 0 to 1');
  });
});
