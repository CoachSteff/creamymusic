import { describe, expect, it } from 'vitest';
import { parseMini } from '../src/mini.ts';
import { query } from '../src/query.ts';
import { r, Rational } from '../src/rational.ts';
import { validate } from '../src/validate.ts';
import { CASES } from './cases.ts';
import { show, sliced } from './helpers.ts';

describe(`mini-notation against hand-written events over 4 cycles (${CASES.length} cases)`, () => {
  it('has at least 20 cases, each citing a source', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(20);
    for (const c of CASES) expect(c.source).toMatch(/^(SMN|TMN|TOUS)[ :]/);
  });

  for (const c of CASES) {
    it(`"${c.mini}"  [${c.source}]`, () => {
      const tree = parseMini(c.mini);
      expect(validate(tree)).toEqual([]);
      expect(show(query(tree, r(0), r(4)))).toEqual([...c.expected].sort());
    });
  }
});

describe('split invariance: query(0,4) equals the joined slices', () => {
  for (const c of CASES) {
    it(`"${c.mini}"`, () => {
      const tree = parseMini(c.mini);
      const whole = show(query(tree, r(0), r(4)));
      expect(show(sliced(tree, 4, r(1)))).toEqual(whole); // query(0,1) .. query(3,4)
      expect(show(sliced(tree, 4, r(1, 3)))).toEqual(whole); // thirds, which cut events in half
      expect(show(sliced(tree, 4, r(3, 7)))).toEqual(whole); // an awkward step, crossing cycle edges
    });
  }
});

describe('exact time', () => {
  it('every event time is a Rational, never a float', () => {
    for (const c of CASES) {
      for (const e of query(parseMini(c.mini), r(0), r(4))) {
        for (const t of [e.whole.begin, e.whole.end, e.part.begin, e.part.end]) {
          expect(t).toBeInstanceOf(Rational);
          expect(typeof t.n).toBe('bigint');
        }
      }
    }
  });

  it('stays exact where floats drift: 1/3 steps over 3000 cycles', () => {
    const events = query(parseMini('a b c'), r(2999), r(3000));
    expect(events.map((e) => `${e.part.begin}`)).toEqual(['2999', '8998/3', '8999/3']);
    expect(events[2].part.end.eq(r(3000))).toBe(true);
  });
});

describe('the parser builds a tree with node ids', () => {
  it('"bd(3,8) [hh hh] <c e g>" becomes typed nodes with unique ids and source locations', () => {
    const tree = parseMini('bd(3,8) [hh hh] <c e g>');
    expect(validate(tree)).toEqual([]);
    expect(tree).toMatchObject({
      type: 'seq',
      children: [
        { type: 'euclid', pulses: 3, steps: 8, rotation: 0, child: { type: 'atom', value: 'bd', loc: [0, 2] } },
        { type: 'seq', children: [{ type: 'atom', value: 'hh' }, { type: 'atom', value: 'hh' }] },
        { type: 'alternate', children: [{ value: 'c' }, { value: 'e' }, { value: 'g' }] },
      ],
    });
  });

  it('every event names the atom node it came from', () => {
    const tree = parseMini('a [b c]');
    const ids = query(tree, r(0), r(1)).map((e) => e.nodeId);
    expect(ids).toEqual(['n1', 'n2', 'n3']);
  });

  it('rejects malformed input with an offset', () => {
    expect(() => parseMini('a [b c')).toThrow(/expected "\]"/);
    expect(() => parseMini('bd(9,8)')).toThrow(/bad euclid/);
    expect(() => parseMini('a ]')).toThrow(/unexpected/);
  });
});
