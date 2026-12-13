// B-035: the arrangement in mini-notation, Creamymusic's own syntax (not in Strudel): ^arrange(track, ...) holds
// tracks, ^track(clip ...) holds clips, ^clip(ref,start,length) plays tab `ref` from bar `start` for `length` bars.
// Placing three clips on two tracks is one operation each; after each one the printed code parses back to the same
// tree, and the result plays the clips in order over 8 cycles.

import { describe, expect, it } from 'vitest';
import { apply, makeDocument, newArrangement, placeClip, query, r, walk, type PatternNode, type Resolver } from '@creamymusic/core';
import { MiniSyntaxError, parseMini, printMini } from './index.ts';

/** The tree without ids (and spans, if `spans` is false), keys sorted, so field order does not count. */
const canon = (node: PatternNode, spans: boolean) =>
  JSON.stringify(node, (k, v) => {
    if (k === 'id' || (!spans && k === 'span')) return undefined;
    return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v;
  });
const shape = (node: PatternNode) => canon(node, true);
const noSpans = (node: PatternNode) => canon(node, false);

const TABS: Record<string, string> = { t2: 'bd sd', t3: 'hh*2', t4: 'cp' };
const resolve: Resolver = (ref) => (TABS[ref] ? { key: `s1/${ref}`, node: parseMini(TABS[ref]) } : undefined);

describe('the arrangement in mini-notation (B-035)', () => {
  it('three placements, one operation each, print to code that parses back to the same tree and plays in order', () => {
    let root = parseMini('');
    const texts: string[] = [];
    for (const p of [
      { ref: 't2', track: 0, start: 0, length: 4 },
      { ref: 't4', track: 1, start: 2, length: 4 },
      { ref: 't3', track: 0, start: 4, length: 4 },
    ]) {
      const op = placeClip(root, p);
      expect(op).toBeDefined();
      root = apply(makeDocument(root), op!).root;
      const printed = printMini(root);
      // The printed tree carries the spans the parser gives the printed text.
      expect(shape(parseMini(printed.text)), printed.text).toBe(shape(printed.root));
      expect(noSpans(printed.root)).toBe(noSpans(root));
      texts.push(printed.text);
      root = parseMini(printed.text);
    }
    expect(texts[2]).toBe('^arrange(\n  ^track(^clip(t2,0,4) ^clip(t3,4,4)),\n  ^track(^clip(t4,2,4))\n)');
    const heard = query(root, r(0), r(8), { resolve, base: 's1/t1' })
      .map((e) => `${e.whole.begin}-${e.whole.end} ${e.value}`);
    expect(heard).toEqual([
      '0-1/2 bd', '1/2-1 sd', '1-3/2 bd', '3/2-2 sd',
      '2-5/2 bd', '2-3 cp', '5/2-3 sd', '3-7/2 bd', '3-4 cp', '7/2-4 sd',
      '4-9/2 hh', '4-5 cp', '9/2-5 hh', '5-11/2 hh', '5-6 cp', '11/2-6 hh',
      '6-13/2 hh', '13/2-7 hh', '7-15/2 hh', '15/2-8 hh',
    ]);
  });

  it('reads strip nodes on a track, spaces and line breaks, and song and tab refs', () => {
    const root = parseMini(' ^arrange( ^track( ^clip( s2/t1 , 0 , 2 ) )^mute^solo ,\n ^track(^clip(t3,2,1))^gain(0.5)^pan(1/4) ) ');
    expect([...walk(root)].map(({ node }) => node.type)).toEqual(['arrange', 'solo', 'mute', 'track', 'clip', 'pan', 'gain', 'track', 'clip']);
    const printed = printMini(root);
    expect(printed.text).toBe('^arrange(\n  ^track(^clip(s2/t1,0,2))^mute^solo,\n  ^track(^clip(t3,2,1))^gain(0.5)^pan(0.25)\n)');
    expect(shape(parseMini(printed.text))).toBe(shape(printed.root));
  });

  it('fails with a located error for a track or clip out of place, an overlap, and bad bars or refs', () => {
    const error = (source: string) => {
      try {
        parseMini(source);
      } catch (e) {
        expect(e).toBeInstanceOf(MiniSyntaxError);
        return `${(e as MiniSyntaxError).reason} @${(e as MiniSyntaxError).offset}`;
      }
      return 'no error';
    };
    expect(error('^track(^clip(t2,0,4))')).toBe('^track(...) belongs inside ^arrange(...) @0');
    expect(error('bd ^clip(t2,0,4)')).toBe('^clip(...) belongs inside ^track(...) @3');
    expect(error('^arrange(^track(^clip(t2,0,4) ^clip(t3,3,2)))')).toBe('this clip (bars 3 to 5) overlaps the clip of t2 (bars 0 to 4) on the same track @30');
    expect(error('^arrange(bd)')).toMatch(/^each part of \^arrange\(\.\.\.\) must be a \^track/);
    expect(error('^arrange(^track(^clip(t2,0,4))*2)')).toMatch(/^each part of \^arrange/);
    expect(error('^arrange(^track(^clip(t2,0,4))!)')).toMatch(/^each part of \^arrange/);
    expect(error('^arrange(^track())')).toBe('a ^track(...) needs at least one ^clip(...) @16');
    expect(error('^arrange(^track(bd))')).toBe('a ^track(...) needs at least one ^clip(...) @16');
    expect(error('^arrange(^track(^clip(t2,0,0)))')).toBe('the clip length must be from 1 to 4096 bars @27');
    expect(error('^arrange(^track(^clip(t2,-1,2)))')).toBe('the clip start bar must be from 0 to 4096 @25');
    expect(error('^arrange(^track(^clip(t2,1.5,2)))')).toMatch(/^the clip start bar must be a whole number/);
    expect(error('^arrange(^track(^clip(a/b/c,0,1)))')).toMatch(/^expected a tab id such as t2/);
    expect(error('^arrange(^track(^clip(t2,0,1))')).toMatch(/^expected "," or "\)" in \^arrange/);
    expect(error('^nope')).toBe('expected a step, or "^arrange(" to start an arrangement @0');
  });

  it('nests an arrangement as a step like any other term', () => {
    const root = parseMini('[^arrange(^track(^clip(t4,0,1))) bd]');
    expect(root.type).toBe('seq');
    expect(query(root, r(0), r(1), { resolve }).map((e) => `${e.whole.begin}-${e.whole.end} ${e.value}`)).toEqual(['0-1/2 cp', '1/2-1 bd']);
  });

  it('reads a clip ref of up to 128 characters, the schema limit, and refuses a longer one where it starts', () => {
    const text = (ref: string) => `^arrange(^track(^clip(${ref},0,1)))`;
    const at = text('').indexOf(',0,1');
    expect(parseMini(text('x'.repeat(128))).type).toBe('arrange');
    expect(parseMini(text(`s${'1'.repeat(62)}/t${'2'.repeat(63)}`)).type).toBe('arrange');
    let error: unknown;
    try {
      parseMini(text('x'.repeat(129)));
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(MiniSyntaxError);
    expect((error as MiniSyntaxError).reason).toBe('a clip ref can be at most 128 characters long, this one has 129');
    expect((error as MiniSyntaxError).offset).toBe(at);
  });
});

describe('an empty arrangement in mini-notation (B-194)', () => {
  it('prints as ^arrange(), which parses back to the same tree and plays nothing', () => {
    const empty = parseMini('');
    const root = apply(makeDocument(empty), newArrangement(empty)!).root;
    const printed = printMini(root);
    expect(printed.text).toBe('^arrange()');
    expect(shape(parseMini(printed.text))).toBe(shape(printed.root));
    expect(noSpans(printed.root)).toBe(noSpans(root));
    expect(parseMini(' ^arrange(  ) ').type).toBe('arrange');
    expect(query(parseMini('^arrange()'), r(0), r(4), { resolve })).toEqual([]);
  });
});
