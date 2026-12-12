// B-077: the arpeggiator, against hand-computed events. Every expected list below was worked out by hand from
// the spec at the top of arp.ts (steps at k/rate, gate as a fraction of the step, octaves stacked, the count
// restarting when a note joins); none was produced by running the code.

import { describe, expect, it } from 'vitest';
import {
  apply, arpRandom, makeDocument, onsets, parseRational, query, queryNode, transpose, validateDocument,
  type ArpMode, type PatternNode, type Value,
} from './index.ts';

let ids = 0;
const atom = (value: Value): PatternNode => ({ id: `a${++ids}`, type: 'atom', value });
const sil = (): PatternNode => ({ id: `z${++ids}`, type: 'silence' });
const chord = (...values: Value[]): PatternNode => ({ id: `s${++ids}`, type: 'stack', children: values.map(atom) });
const seq = (...children: PatternNode[]): PatternNode => ({ id: `q${++ids}`, type: 'seq', children });
const stack = (...children: PatternNode[]): PatternNode => ({ id: `s${++ids}`, type: 'stack', children });
const arp = (child: PatternNode, mode: ArpMode, octaves: number, rate: string, gate = '1', seed = 0): PatternNode =>
  ({ id: 'arp', type: 'arp', mode, octaves, rate, gate, seed, child });

/** [whole begin, whole end, value] of every event in [from, to), as text, in time order. */
const events = (node: PatternNode, from = '0', to = '1') =>
  query(node, parseRational(from), parseRational(to)).map((e) => [`${e.whole.begin}`, `${e.whole.end}`, e.value]);

/** The values only, for orders where every step is a full one. */
const values = (node: PatternNode, from = '0', to = '1') => events(node, from, to).map((e) => e[2]);

const CEG = () => chord('c', 'e', 'g');

describe('arp: the orders', () => {
  it('1. up, 1 octave, rate 4, gate 1: c e g c on the quarters', () => {
    expect(events(arp(CEG(), 'up', 1, '4'))).toEqual([
      ['0', '1/4', 'c'], ['1/4', '1/2', 'e'], ['1/2', '3/4', 'g'], ['3/4', '1', 'c'],
    ]);
  });

  it('2. the chord c e g, up, 2 octaves, rate 8 (eighth steps), gate 1/2, over 1 cycle', () => {
    expect(events(arp(CEG(), 'up', 2, '8', '1/2'))).toEqual([
      ['0', '1/16', 'c'], ['1/8', '3/16', 'e'], ['1/4', '5/16', 'g'], ['3/8', '7/16', 'c4'],
      ['1/2', '9/16', 'e4'], ['5/8', '11/16', 'g4'], ['3/4', '13/16', 'c'], ['7/8', '15/16', 'e'],
    ]);
  });

  it('3. down, 1 octave, rate 3: g e c on the thirds', () => {
    expect(events(arp(CEG(), 'down', 1, '3'))).toEqual([['0', '1/3', 'g'], ['1/3', '2/3', 'e'], ['2/3', '1', 'c']]);
  });

  it('4. down, 2 octaves, rate 6: from the top of the upper octave', () => {
    expect(values(arp(CEG(), 'down', 2, '6'))).toEqual(['g4', 'e4', 'c4', 'g', 'e', 'c']);
  });

  it('5. up-down, 1 octave, rate 8: the top and bottom notes are not played twice', () => {
    expect(values(arp(CEG(), 'up-down', 1, '8'))).toEqual(['c', 'e', 'g', 'e', 'c', 'e', 'g', 'e']);
  });

  it('6. up-down, 2 octaves, rate 10: one full turn is ten steps', () => {
    expect(values(arp(CEG(), 'up-down', 2, '10'))).toEqual(['c', 'e', 'g', 'c4', 'e4', 'g4', 'e4', 'c4', 'g', 'e']);
  });

  it('7. down-up, 1 octave, rate 4', () => {
    expect(values(arp(CEG(), 'down-up', 1, '4'))).toEqual(['g', 'e', 'c', 'e']);
  });

  it('8. down-up, 2 octaves, rate 10', () => {
    expect(values(arp(CEG(), 'down-up', 2, '10'))).toEqual(['g4', 'e4', 'c4', 'g', 'e', 'c', 'e', 'g', 'c4', 'e4']);
  });

  it('9. as-played keeps the order of the code, up sorts by pitch', () => {
    expect(values(arp(chord('g', 'c', 'e'), 'as-played', 1, '3'))).toEqual(['g', 'c', 'e']);
    expect(values(arp(chord('g', 'c', 'e'), 'up', 1, '3'))).toEqual(['c', 'e', 'g']);
  });

  it('10. as-played, 2 octaves, rate 6', () => {
    expect(values(arp(chord('g', 'c', 'e'), 'as-played', 2, '6'))).toEqual(['g', 'c', 'e', 'g4', 'c4', 'e4']);
  });

  it('11. as-played puts a note that starts later after the ones held before it', () => {
    // g is held all cycle; c joins at 1/2. Before 1/2 only g; from 1/2 the order is g c (g started first).
    const child = stack(seq(sil(), atom('c')), atom('g'));
    expect(values(arp(child, 'as-played', 1, '4'))).toEqual(['g', 'g', 'g', 'c']);
  });
});

describe('arp: time, gate and octaves', () => {
  it('12. gate 1/4 at rate 4 gives sixteenth-cycle notes', () => {
    expect(events(arp(CEG(), 'up', 1, '4', '1/4'))).toEqual([
      ['0', '1/16', 'c'], ['1/4', '5/16', 'e'], ['1/2', '9/16', 'g'], ['3/4', '13/16', 'c'],
    ]);
  });

  it('13. rate 3 with gate 1/2 gives exact rational onsets and ends', () => {
    expect(events(arp(CEG(), 'up', 1, '3', '1/2'))).toEqual([['0', '1/6', 'c'], ['1/3', '1/2', 'e'], ['2/3', '5/6', 'g']]);
  });

  it('14. a step never sounds past its note, and the count restarts on the grid step after a new chord', () => {
    // Rate 3/2: steps 2/3 of a cycle long, at 0, 2/3, 4/3, 2. The chord restarts each cycle.
    // k=1 (2/3): e, cut at 1 where the cycle's notes end. k=2 (4/3): the chord began at 1, and the first
    // grid step at or after 1 is k=2 itself, so it plays c again. k=3 (2): a new chord, c.
    expect(events(arp(CEG(), 'up', 1, '3/2'), '0', '8/3')).toEqual([
      ['0', '2/3', 'c'], ['2/3', '1', 'e'], ['4/3', '2', 'c'], ['2', '8/3', 'c'],
    ]);
  });

  it('15. numbers are MIDI notes and rise by 12 per octave, over 3 octaves', () => {
    expect(values(arp(chord(60, 64), 'up', 3, '6'))).toEqual([60, 64, 72, 76, 84, 88]);
  });

  it('16. note names rise by octave and keep their spelling', () => {
    expect(values(arp(chord('eb3', 'g3'), 'up', 2, '4'))).toEqual(['eb3', 'g3', 'eb4', 'g4']);
    expect(values(arp(chord('c#2', 'f#2'), 'down', 2, '4'))).toEqual(['f#3', 'c#3', 'f#2', 'c#2']);
    expect(transpose('a', 3)).toBe('a6');
    expect(transpose('bd', 2)).toBe('bd');
  });

  it('17. a value that is not a note plays as it is, after the notes, in every octave', () => {
    expect(values(arp(chord('bd', 'c'), 'up', 2, '4'))).toEqual(['c', 'bd', 'c4', 'bd']);
  });

  it('18. one note on its own repeats, over its octaves', () => {
    expect(values(arp(atom('c'), 'up', 2, '4'))).toEqual(['c', 'c4', 'c', 'c4']);
    expect(values(arp(atom('c'), 'up-down', 1, '4'))).toEqual(['c', 'c', 'c', 'c']);
    expect(values(arp(atom('c'), 'down-up', 2, '4'))).toEqual(['c4', 'c', 'c4', 'c']);
  });

  it('19. a sequence holds one note at a time; each new note restarts the count', () => {
    expect(values(arp(seq(atom('c'), atom('e')), 'up', 1, '4'))).toEqual(['c', 'c', 'e', 'e']);
    expect(values(arp(seq(atom('c'), atom('e')), 'up', 2, '4'))).toEqual(['c', 'c4', 'e', 'e4']);
  });

  it('20. a note joining the chord restarts the count from the bottom', () => {
    // g all cycle; c then e for half a cycle each. Up: c g, then e g from 1/2.
    expect(values(arp(stack(atom('g'), seq(atom('c'), atom('e'))), 'up', 1, '4'))).toEqual(['c', 'g', 'e', 'g']);
  });

  it('21. a note let go does not restart the count; the order goes on over what is left', () => {
    // e and g all cycle, c for the first half. Steps 0-2: c e g. At 1/2 the held notes are e g and the count
    // goes on: step 3 is index 3 mod 2 = 1 (g), then e, then g.
    const child = stack(atom('e'), atom('g'), seq(atom('c'), sil()));
    expect(values(arp(child, 'up', 1, '6'))).toEqual(['c', 'e', 'g', 'g', 'e', 'g']);
  });

  it('22. the gate is cut where the note it plays is let go', () => {
    expect(events(arp(seq(atom('c'), atom('e')), 'up', 1, '3'))).toEqual([
      ['0', '1/3', 'c'], ['1/3', '1/2', 'c'], ['2/3', '1', 'e'],
    ]);
  });

  it('23. a query cut inside a step returns the fragment with the whole step', () => {
    const got = queryNode(arp(CEG(), 'up', 1, '4'), { begin: parseRational('1/8'), end: parseRational('3/8') })
      .map((e) => [`${e.whole.begin}`, `${e.whole.end}`, `${e.part.begin}`, `${e.part.end}`, e.value]);
    expect(got).toEqual([['0', '1/4', '1/8', '1/4', 'c'], ['1/4', '1/2', '1/4', '3/8', 'e']]);
  });

  it('24. a chord held over two cycles keeps counting across the cycle line', () => {
    const slow: PatternNode = { id: 'sl', type: 'slow', factor: '2', child: CEG() };
    expect(events(arp(slow, 'up', 1, '2'), '0', '2')).toEqual([
      ['0', '1/2', 'c'], ['1/2', '1', 'e'], ['1', '3/2', 'g'], ['3/2', '2', 'c'],
    ]);
  });

  it('25. nothing held plays nothing', () => {
    expect(events(arp(sil(), 'up', 2, '8'))).toEqual([]);
    expect(values(arp(seq(atom('c'), sil()), 'up', 1, '4'))).toEqual(['c', 'c']);
  });

  it('26. later and negative cycles play the same turn', () => {
    expect(values(arp(CEG(), 'up', 1, '4'), '5', '6')).toEqual(['c', 'e', 'g', 'c']);
    expect(values(arp(CEG(), 'up', 1, '4'), '-1', '0')).toEqual(['c', 'e', 'g', 'c']);
  });

  it('27. each event keeps the node id of the note it plays', () => {
    const c = chord('c', 'e');
    const [a, b] = (c as { children: PatternNode[] }).children;
    expect(query(arp(c, 'up', 2, '4'), parseRational('0'), parseRational('1')).map((e) => e.nodeId)).toEqual([a.id, b.id, a.id, b.id]);
  });
});

describe('arp: seeded random', () => {
  const rand = (seed: number) => arp(CEG(), 'random', 2, '8', '1', seed);
  const UP = ['c', 'e', 'g', 'c4', 'e4', 'g4'];

  it('28. picks from the up order, the same notes for the same seed, however the time is queried', () => {
    const whole = values(rand(7), '0', '4');
    expect(whole).toHaveLength(32);
    for (const v of whole) expect(UP).toContain(v);
    expect(values(rand(7), '0', '4')).toEqual(whole);
    // Cut at 1/3 and 5/2, so some steps come back as two fragments; their onsets are the same notes.
    const cuts = ['0', '1/3', '1', '5/2', '4'];
    const sliced = cuts.slice(1).flatMap((to, i) =>
      onsets(query(rand(7), parseRational(cuts[i]), parseRational(to))).map((e) => e.value));
    expect(sliced).toEqual(whole);
    expect(values(rand(8), '0', '4')).not.toEqual(whole);
    expect(new Set(whole).size).toBeGreaterThan(3);
  });

  it('29. the random numbers are pinned, so a change in any engine shows up', () => {
    // lowbias32 uses only Math.imul, xor and shifts on 32-bit integers, so these bits are the same everywhere.
    expect([0n, 1n, 2n, -1n, 2n ** 40n].map((k) => arpRandom(0, k) * 2 ** 32)).toEqual(PINNED);
    for (let k = 0n; k < 200n; k++) {
      const x = arpRandom(3, k);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('arp: the schema', () => {
  const doc = (patch: Record<string, unknown>) => makeDocument({ ...(arp(CEG(), 'up', 2, '8', '1/2') as object), ...patch } as PatternNode);

  it('30. a valid arp passes, and every bad field is named', () => {
    expect(validateDocument(doc({}))).toEqual([]);
    expect(validateDocument(doc({ gate: '0' }))).toEqual([{ nodeId: 'arp', field: 'gate', message: 'must be a rational above 0 and at most 1' }]);
    expect(validateDocument(doc({ gate: '3/2' }))).toEqual([{ nodeId: 'arp', field: 'gate', message: 'must be a rational above 0 and at most 1' }]);
    expect(validateDocument(doc({ rate: '0' }))).toEqual([{ nodeId: 'arp', field: 'rate', message: 'must be a rational > 0' }]);
    expect(validateDocument(doc({ octaves: 5 })).map((i) => i.field)).toEqual(['octaves']);
    expect(validateDocument(doc({ octaves: 0 })).map((i) => i.field)).toEqual(['octaves']);
    expect(validateDocument(doc({ mode: 'sideways' })).map((i) => i.field)).toEqual(['mode']);
    expect(validateDocument(doc({ seed: undefined })).map((i) => i.field)).toEqual(['seed']);
  });

  it('31. each control is one set-param operation', () => {
    let d = doc({});
    d = apply(d, { op: 'set-param', id: 'arp', param: 'mode', value: 'down' });
    d = apply(d, { op: 'set-param', id: 'arp', param: 'octaves', value: 1 });
    d = apply(d, { op: 'set-param', id: 'arp', param: 'rate', value: '3' });
    d = apply(d, { op: 'set-param', id: 'arp', param: 'gate', value: '1' });
    expect(values(d.root)).toEqual(['g', 'e', 'c']);
    expect(() => apply(d, { op: 'set-param', id: 'arp', param: 'octaves', value: 9 })).toThrow(/octaves/);
    expect(() => apply(d, { op: 'set-param', id: 'arp', param: 'mode', value: 'sideways' as ArpMode })).toThrow(/mode/);
  });
});

// arpRandom(0, k) * 2^32 for k = 0, 1, 2, -1 and 2^40, recorded once in Node; any engine must give these bits.
const PINNED = [2488251732, 3330041933, 2479321025, 3480450949, 2163831669];
