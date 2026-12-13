// B-114: a seeded property test of printMini against parseMini. A small hand-written generator writes 500 sources
// over everything the grammar in parse.ts reads (atoms, rests, [] <> , . _ @ ! * / (k,n,r) ^arp ^gain ^pan ^mute ^solo ?); each must parse,
// print, and parse again to the same tree, and the printed tree must carry the spans the parser gives the printed text.

import { describe, expect, it } from 'vitest';
import { walk, type PatternNode } from '@creamymusic/core';
import { parseMini, printMini } from './index.ts';

/** mulberry32: a tiny seeded generator, so every run makes the same sources. */
function random(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[int(0, xs.length - 1)];
  return { next, int, pick, chance: (p: number) => next() < p };
}

const WORDS = ['bd', 'sd', 'hh', 'cp', 'c3', 'e3', 'g#4', 'bb2', 'bd:3', '0', '7', '-2', '0.5', '.5', '1.0', '007', 'café', "x'", 'a_b', '-.'];
const FACTORS = ['2', '3', '0.5', '1.5', '4', '0.25'];
const AMOUNTS = ['', '', '0', '0.25', '.5', '0.5', '1', '0.75'];
const MODES = ['up', 'down', 'up-down', 'down-up', 'as-played', 'random'];

function source(seed: number): string {
  const g = random(seed);
  const term = (depth: number): string => {
    const roll = g.next();
    if (depth < 3 && roll < 0.15) return `[${pattern(depth + 1)}]`;
    if (depth < 3 && roll < 0.27) return `<${pattern(depth + 1)}>`;
    if (roll < 0.35) return g.pick(['~', '-']);
    return g.pick(WORDS);
  };
  const step = (depth: number): string => {
    let s = term(depth);
    const mods = g.int(0, 3);
    for (let i = 0; i < mods; i++) {
      const m = g.next();
      if (m < 0.3) s += `?${g.pick(AMOUNTS)}`;
      else if (m < 0.45) s += `*${g.pick(FACTORS)}`;
      else if (m < 0.55) s += `/${g.pick(FACTORS)}`;
      else if (m < 0.67) {
        const n = g.int(1, 16);
        s += `(${g.int(0, n)},${n}${g.chance(0.5) ? `,${g.int(-4, 4)}` : ''})`;
      } else if (m < 0.75) s += `@${g.pick(['2', '3', '0.5', '1.5'])}`;
      else if (m < 0.85) s += g.chance(0.5) ? '!' : `!${g.int(1, 3)}`;
      else if (m < 0.93) s += g.pick(['^gain(0.5)', '^gain(1/3)', '^gain(0)', '^gain(1.25)', '^pan(0)', '^pan(0.25)', '^pan(1)', '^mute', '^solo']);
      else {
        const seedPart = g.chance(0.4) ? `,${g.int(0, 9)}` : '';
        s += `^arp(${g.pick(MODES)},${g.int(1, 4)},${g.pick(['8', '4', '3/2', '16'])},${g.pick(['1/2', '1', '0.25'])}${seedPart})`;
      }
    }
    return s;
  };
  const layer = (depth: number): string => {
    const parts: string[] = [step(depth)];
    const n = g.int(0, 4);
    for (let i = 0; i < n; i++) {
      const r = g.next();
      if (r < 0.12) parts.push('_');
      else if (r < 0.24) parts.push('!');
      else if (r < 0.32) parts.push('.', step(depth));
      else parts.push(step(depth));
    }
    return parts.join(' ');
  };
  const pattern = (depth: number): string => {
    const layers = [layer(depth)];
    while (layers.length < 3 && g.chance(depth === 0 ? 0.35 : 0.2)) layers.push(layer(depth));
    return layers.join(g.pick([', ', ',', ',\n ']));
  };
  return pattern(0);
}

const strip = (node: PatternNode, keepSpans: boolean): unknown =>
  JSON.parse(JSON.stringify(node, (key, value) => (key === 'id' || (!keepSpans && key === 'span') ? undefined : value)));

describe('printMini round trip (seeded property test)', () => {
  const COUNT = 500;
  const sources = Array.from({ length: COUNT }, (_, i) => source(1140 + i));

  it('makes the same 500 sources on every run', () => {
    expect(new Set(sources).size).toBeGreaterThan(490);
    expect(sources[0]).toBe(source(1140));
  });

  it('parse, print and parse again gives the same tree, with the spans of the printed text', () => {
    const seen = new Map<string, number>();
    let copiedDegrades = 0;
    for (const [i, src] of sources.entries()) {
      const tree = parseMini(src);
      for (const { node } of walk(tree)) seen.set(node.type, (seen.get(node.type) ?? 0) + 1);
      const { text, root } = printMini(tree);
      if (/\?[^ \]>,]*!/.test(text)) copiedDegrades++;
      const again = parseMini(text);
      const where = `source ${i} (seed ${1140 + i}): ${JSON.stringify(src)} printed as ${JSON.stringify(text)}`;
      expect(strip(again, false), where).toEqual(strip(tree, false));
      expect(strip(root, true), where).toEqual(strip(again, true));
      for (const { node } of walk(again)) {
        if (node.type === 'atom') expect(text.slice(node.span!.start, node.span!.end), where).toBe(String(node.value));
      }
      expect(printMini(again).text, where).toBe(text);
    }
    // Every node type the parser makes came up, often.
    for (const type of ['atom', 'silence', 'seq', 'stack', 'alternate', 'euclid', 'fast', 'slow', 'degrade', 'arp']) {
      expect(seen.get(type) ?? 0, type).toBeGreaterThan(50);
    }
    expect(copiedDegrades).toBeGreaterThan(10);
  });

  it('keeps ? amounts and seeds, and writes a copied ? step as !', () => {
    for (const src of ['bd? sd?0.25 hh?0 cp?1', 'bd?!', 'bd? !', 'bd?@2!3 sd?', '<a? !>', 'a? a?', '[a?, b?] c?.5']) {
      const tree = parseMini(src);
      const again = parseMini(printMini(tree).text);
      expect(strip(again, false), src).toEqual(strip(tree, false));
    }
    expect(printMini(parseMini('bd? sd?0.25 hh?0 cp?1')).text).toBe('bd? sd?0.25 hh?0 cp?1');
    expect(printMini(parseMini('bd? !')).text).toBe('bd?!');
    expect(printMini(parseMini('a? a?')).text).toBe('a? a?');
  });

  it('renumbers ? seeds in text order, so the printed tree is what the code reads back to', () => {
    const tree = parseMini('a? b? c?');
    // A grid edit removes the first step: the seeds left are 1 and 2, the code reads back as 0 and 1.
    if (tree.type !== 'seq') throw new Error('expected a sequence');
    const edited: PatternNode = { ...tree, children: tree.children.slice(1) };
    const { text, root } = printMini(edited);
    expect(text).toBe('b? c?');
    expect(strip(root, true)).toEqual(strip(parseMini(text), true));
    expect(printMini(parseMini('a? b?'), { seed: 5 }).root).toMatchObject({ children: [{ seed: 5 }, { seed: 6 }] });
  });

  it('refuses a ? probability outside 0 to 1', () => {
    expect(() => printMini({ id: 'd', type: 'degrade', amount: '3/2', seed: 0, child: { id: 'a', type: 'atom', value: 'bd' } })).toThrow(/from 0 to 1/);
  });
});
