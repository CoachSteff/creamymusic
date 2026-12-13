// B-077: the arpeggiator in mini-notation, `^arp(mode, octaves, rate, gate[, seed])`. This syntax is
// Creamymusic's own (Strudel's mini-notation has no such modifier), so the cases come from our spec in
// packages/core/src/arp.ts, worked out by hand.

import { describe, expect, it } from 'vitest';
import { query, r, validateDocument, walk, type PatternNode } from '@creamymusic/core';
import { MiniSyntaxError, parseDocument, parseMini, printMini } from './index.ts';

const ev = (src: string, from = 0, to = 1) =>
  query(parseMini(src), r(from), r(to)).map((e) => `${e.whole.begin}-${e.whole.end} ${e.value}`);

describe('^arp in mini-notation', () => {
  it('writes the arp node with every field, and the spans', () => {
    const src = '[c,e,g]^arp(up,2,8,0.5)';
    const node = parseMini(src);
    expect(node).toMatchObject({ type: 'arp', mode: 'up', octaves: 2, rate: '8', gate: '1/2', seed: 0, span: { start: 0, end: src.length } });
    expect((node as { child: PatternNode }).child).toMatchObject({ type: 'stack', span: { start: 0, end: 7 } });
    expect(validateDocument(parseDocument(src))).toEqual([]);
  });

  it('plays the chord c e g, up, 2 octaves, eighth steps, over one cycle', () => {
    expect(ev('[c,e,g]^arp(up,2,8,1)')).toEqual([
      '0-1/8 c', '1/8-1/4 e', '1/4-3/8 g', '3/8-1/2 c4', '1/2-5/8 e4', '5/8-3/4 g4', '3/4-7/8 c', '7/8-1 e',
    ]);
  });

  it('takes fractions, spaces and a seed', () => {
    expect(parseMini('[c,e]^arp( random , 3 , 3/2 , 1/3 , 7 )')).toMatchObject({ mode: 'random', octaves: 3, rate: '3/2', gate: '1/3', seed: 7 });
    expect(parseMini('c^arp(down-up,1,4,1)')).toMatchObject({ mode: 'down-up', rate: '4', gate: '1' });
  });

  it('works as one step of a sequence, squeezed into its slot', () => {
    // The arp's steps are in its own time: rate 2 in a half-cycle slot gives quarter-cycle notes.
    expect(ev('[c,e]^arp(up,1,2,1) ~')).toEqual(['0-1/4 c', '1/4-1/2 e']);
  });

  it('names what is wrong', () => {
    const reason = (src: string) => {
      try { parseMini(src); } catch (e) { return (e as MiniSyntaxError).reason; }
      return 'parsed';
    };
    expect(reason('c^arp(sideways,1,4,1)')).toBe('the arp mode must be one of up, down, up-down, down-up, as-played, random, got "sideways"');
    expect(reason('c^arp(up,5,4,1)')).toBe('the arp octave count must be from 1 to 4');
    expect(reason('c^arp(up,1,0,1)')).toBe('the arp rate must be greater than 0');
    expect(reason('c^arp(up,1,4,2)')).toBe('the arp gate must be above 0 and at most 1');
    expect(reason('c^arp(up,1,4,1/0)')).toBe('the arp gate cannot divide by 0');
    expect(reason('c^arp(up,1,4)')).toBe('expected "," but found ")"');
    expect(reason('c^up(1)')).toBe('expected "^arp(", "^gain(", "^pan(", "^mute" or "^solo"');
  });

  for (const src of [
    '[c, e, g]^arp(up,2,8,1/2)', '[c, e, g]^arp(random,4,16,1,42)', '<[c, e, g] [d, f, a]>^arp(up-down,2,8,3/4) ~',
    '[c3, eb3, g3]^arp(as-played,1,3/2,1)', 'bd*2 [c, e]^arp(down,3,6,1/3)',
  ]) {
    it(`${JSON.stringify(src)}: printMini round-trips it with the parser's spans`, () => {
      const tree = parseMini(src);
      const { text, root } = printMini(tree);
      expect(text).toBe(src);
      const again = parseMini(text);
      const strip = (n: PatternNode) => [...walk(n)].map(({ node }) => ({ ...node, id: '' }));
      expect(strip(root)).toEqual(strip(again));
      expect(query(again, r(0), r(4))).toEqual(query(tree, r(0), r(4)));
    });
  }

  it('seeded random gives these notes, which the e2e test (arp.pw.ts) expects in every browser too', () => {
    const notes = query(parseMini('[c,e,g]^arp(random,2,8,1,7)'), r(0), r(4)).map((e) => e.value).join(' ');
    expect(notes).toBe('e4 c g4 e e c e4 g e4 c e4 e4 c g4 c g4 g c g4 g4 e4 e4 e c c4 c4 g g4 g4 g4 e4 e');
  });

  it('prints a decimal gate as the fraction it is', () => {
    expect(printMini(parseMini('[c,e]^arp(up,1,4,0.25)')).text).toBe('[c, e]^arp(up,1,4,1/4)');
  });
});
