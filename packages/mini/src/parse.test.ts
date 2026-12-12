// Unit tests for the parser. Expected events follow the behaviour described at
// strudel.cc/learn/mini-notation (read as behaviour only; docs/clean-room.md).

import { describe, expect, it } from 'vitest';
import { query, r, validateDocument, walk, type PatternNode } from '@creamymusic/core';
import { MiniSyntaxError, parseDocument, parseMini } from './index.ts';

/** Events over cycles 0..2 as "begin-end value", sorted; onsets only, one entry per whole event. */
const ev = (src: string, cycles = 2) =>
  query(parseMini(src), r(0), r(cycles)).map((e) => `${e.whole.begin}-${e.whole.end} ${e.value}`);

const count = (src: string, cycles = 2) => ev(src, cycles).length;

describe('sequences', () => {
  it('splits a cycle evenly between steps', () => {
    expect(ev('a b c', 1)).toEqual(['0-1/3 a', '1/3-2/3 b', '2/3-1 c']);
  });
  it('repeats every cycle', () => {
    expect(ev('a b')).toEqual(['0-1/2 a', '1/2-1 b', '1-3/2 a', '3/2-2 b']);
  });
  it('treats extra whitespace and newlines as one separator', () => {
    expect(ev('  a \n\t b  ', 1)).toEqual(['0-1/2 a', '1/2-1 b']);
  });
  it('turns plain numbers into numbers and keeps names as text', () => {
    const vals = query(parseMini('0 -2 c#4 bd:3'), r(0), r(1)).map((e) => e.value);
    expect(vals).toEqual([0, -2, 'c#4', 'bd:3']);
  });
});

describe('[] subsequence', () => {
  it('squeezes a group into one step', () => {
    expect(ev('[a b] c', 1)).toEqual(['0-1/4 a', '1/4-1/2 b', '1/2-1 c']);
  });
  it('nests', () => {
    expect(ev('a [b [c d]]', 1)).toEqual(['0-1/2 a', '1/2-3/4 b', '3/4-7/8 c', '7/8-1 d']);
  });
  it('over two cycles', () => {
    expect(ev('[a b]')).toEqual(['0-1/2 a', '1/2-1 b', '1-3/2 a', '3/2-2 b']);
  });
});

describe('<> alternation', () => {
  it('plays one step per cycle', () => {
    expect(ev('<a b>')).toEqual(['0-1 a', '1-2 b']);
  });
  it('wraps around', () => {
    expect(ev('<a b c>', 4)).toEqual(['0-1 a', '1-2 b', '2-3 c', '3-4 a']);
  });
  it('alternates inside a sequence', () => {
    expect(ev('a <b c>')).toEqual(['0-1/2 a', '1/2-1 b', '1-3/2 a', '3/2-2 c']);
  });
  it('stacks comma layers', () => {
    expect(ev('<a b, c>')).toEqual(['0-1 a', '0-1 c', '1-2 b', '1-2 c']);
  });
});

describe(', stack', () => {
  it('plays layers at the same time', () => {
    expect(ev('a, b', 1)).toEqual(['0-1 a', '0-1 b']);
  });
  it('each layer keeps its own subdivision', () => {
    expect(ev('[a b, c d e]', 1)).toEqual(['0-1/3 c', '0-1/2 a', '1/3-2/3 d', '1/2-1 b', '2/3-1 e']);
  });
  it('repeats over two cycles', () => {
    expect(count('a b, c')).toBe(6);
  });
});

describe('*n fast', () => {
  it('repeats a step n times in its slot', () => {
    expect(ev('a*2', 1)).toEqual(['0-1/2 a', '1/2-1 a']);
  });
  it('speeds up a group', () => {
    expect(ev('[a b]*2 c', 1)).toEqual(['0-1/8 a', '1/8-1/4 b', '1/4-3/8 a', '3/8-1/2 b', '1/2-1 c']);
  });
  it('accepts fractional factors', () => {
    expect(ev('a*1.5')).toEqual(['0-2/3 a', '2/3-4/3 a', '4/3-2 a']);
  });
  it('advances an alternation within one cycle', () => {
    expect(ev('<a b>*2', 1)).toEqual(['0-1/2 a', '1/2-1 b']);
  });
});

describe('/n slow', () => {
  it('stretches a step over n cycles', () => {
    expect(ev('a/2')).toEqual(['0-2 a']);
  });
  it('plays one half of a group per cycle', () => {
    expect(ev('[a b]/2')).toEqual(['0-1 a', '1-2 b']);
  });
  it('slows a step inside a sequence', () => {
    expect(ev('a [b c]/2')).toEqual(['0-1/2 a', '1/2-1 b', '1-3/2 a', '3/2-2 c']);
  });
});

describe('(k,n,r) euclid', () => {
  it('spreads k pulses over n steps', () => {
    expect(ev('a(3,8)', 1)).toEqual(['0-1/8 a', '3/8-1/2 a', '3/4-7/8 a']);
  });
  it('rotates right by r steps (ADR-009)', () => {
    expect(ev('a(3,8,2)', 1)).toEqual(['0-1/8 a', '1/4-3/8 a', '5/8-3/4 a']);
  });
  it('allows spaces and repeats each cycle', () => {
    expect(count('a( 3 , 8 )')).toBe(6);
  });
  it('k = n fills every step', () => {
    expect(count('a(4,4)', 1)).toBe(4);
  });
});

describe('~ rest', () => {
  it('leaves its step empty', () => {
    expect(ev('a ~ b', 1)).toEqual(['0-1/3 a', '2/3-1 b']);
  });
  it('a lone rest has no events', () => {
    expect(ev('~')).toEqual([]);
  });
  it('rests inside groups and alternations', () => {
    expect(ev('[~ a] <~ b>')).toEqual(['1/4-1/2 a', '5/4-3/2 a', '3/2-2 b']);
  });
  it('"-" is a rest too, but "-1" is a number', () => {
    expect(ev('a - -1', 1)).toEqual(['0-1/3 a', '2/3-1 -1']);
  });
});

describe('! replicate', () => {
  it('!n repeats a step n times as separate steps', () => {
    expect(ev('a!3 b', 1)).toEqual(['0-1/4 a', '1/4-1/2 a', '1/2-3/4 a', '3/4-1 b']);
  });
  it('a lone ! repeats the step before it', () => {
    expect(ev('a ! b', 1)).toEqual(['0-1/3 a', '1/3-2/3 a', '2/3-1 b']);
  });
  it('a trailing ! adds one copy, and copies get their own ids', () => {
    const tree = parseMini('[a b]! c');
    expect(ev('[a b]! c', 1)).toEqual(['0-1/6 a', '1/6-1/3 b', '1/3-1/2 a', '1/2-2/3 b', '2/3-1 c']);
    const ids = [...walk(tree)].map(({ node }) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('@n weight', () => {
  it('gives a step n slots', () => {
    expect(ev('a@3 b', 1)).toEqual(['0-3/4 a', '3/4-1 b']);
  });
  it('accepts fractional weights', () => {
    expect(ev('a@1.5 b', 1)).toEqual(['0-3/5 a', '3/5-1 b']);
  });
  it('works with "_" elongation and over two cycles', () => {
    expect(ev('a _ _ b')).toEqual(['0-3/4 a', '3/4-1 b', '1-7/4 a', '7/4-2 b']);
    expect(ev('a@3 b')).toEqual(ev('a _ _ b'));
  });
});

describe('@n and _ inside <>', () => {
  it('a weighted step lasts n cycles of the alternation', () => {
    expect(ev('<a@2 b>', 3)).toEqual(['0-2 a', '2-3 b']);
  });
  it('"_" does the same', () => {
    expect(ev('<a _ b c>', 4)).toEqual(ev('<a@2 b c>', 4));
  });
  it('combines with *n', () => {
    expect(ev('<a@2 b c>*2')).toEqual(['0-1 a', '1-3/2 b', '3/2-2 c']);
  });
});

describe('? degrade', () => {
  it('removes about half of the events, the same way every time', () => {
    const n = count('a*16?', 2);
    expect(n).toBeGreaterThan(8);
    expect(n).toBeLessThan(24);
    expect(ev('a*16?')).toEqual(ev('a*16?'));
  });
  it('?0 keeps every event and ?1 removes them all', () => {
    expect(count('a*8?0')).toBe(16);
    expect(count('a*8?1')).toBe(0);
  });
  it('a higher probability removes at least as many events', () => {
    expect(count('a*32?0.8')).toBeLessThan(count('a*32?0.2'));
  });
  it('each ? in the text gets its own seed', () => {
    const tree = parseMini('a? b?', { seed: 7 });
    const seeds = [...walk(tree)].flatMap(({ node }) => (node.type === 'degrade' ? [node.seed] : []));
    expect(seeds).toEqual([7, 8]);
  });
});

describe('. grouping', () => {
  it('splits a layer into equal groups', () => {
    expect(ev('a b . c', 1)).toEqual(['0-1/4 a', '1/4-1/2 b', '1/2-1 c']);
  });
  it('is the same as brackets', () => {
    expect(ev('a . b c . d e f')).toEqual(ev('a [b c] [d e f]'));
  });
  it('works inside brackets, next to decimals', () => {
    expect(ev('[0.5 1 . 2]', 1)).toEqual(['0-1/4 0.5', '1/4-1/2 1', '1/2-1 2']);
  });
});

// A corpus that uses every operator, for the span and schema checks.
const CORPUS = [
  'a b c', '[a b] c', '<a b>', 'a, b', 'a*2', 'a/2', 'a(3,8)', 'a(3,8,2)', 'a ~ b', 'a!3 b', 'a ! b',
  'a@3 b', 'a? b?0.3', 'a b . c', 'bd*2 [~ sn] <hh oh>(3,8,1)',
  '<[a b]!2 c?, d e>*1.5', '[a@2 b]? <c d>/2', '<[a,b]@2 c _>', '  [a\n  b , c . d]  ', '0 -1 0.50 .5 c#4 bd:3', 'a _ _ [b c]/2!', '- ~ x',
];

const leaves = (node: PatternNode) => [...walk(node)].map(({ node: n }) => n).filter((n) => n.type === 'atom' || n.type === 'silence');

describe('source spans', () => {
  it.each(CORPUS)('every leaf of %j spans exactly its token', (src) => {
    for (const leaf of leaves(parseMini(src))) {
      expect(leaf.span).toBeDefined();
      const text = src.slice(leaf.span!.start, leaf.span!.end);
      expect(text).toBe(leaf.type === 'atom' ? String(leaf.value) : text === '-' ? '-' : '~');
    }
  });
  it.each(CORPUS)('every node of %j has a span inside the source', (src) => {
    for (const { node } of walk(parseMini(src))) {
      expect(node.span).toBeDefined();
      expect(node.span!.start).toBeLessThan(node.span!.end);
      expect(node.span!.end).toBeLessThanOrEqual(src.length);
    }
  });
  it('spans wrappers from the term to the end of the modifier', () => {
    const src = 'x [a b]*2';
    const fast = [...walk(parseMini(src))].find(({ node }) => node.type === 'fast')!.node;
    expect(src.slice(fast.span!.start, fast.span!.end)).toBe('[a b]*2');
  });
  it('counts UTF-16 code units', () => {
    const src = '\u{1F941} café';
    const [drum, cafe] = leaves(parseMini(src));
    expect(drum.span).toEqual({ start: 0, end: 2 });
    expect(cafe.span).toEqual({ start: 3, end: 7 });
  });
});

describe('schema', () => {
  it.each(CORPUS)('the tree for %j validates against packages/core/schema', (src) => {
    expect(validateDocument(parseDocument(src))).toEqual([]);
  });
  it('an empty pattern is silence', () => {
    expect(parseMini('  ')).toEqual({ id: 'n1', type: 'silence' });
  });
});

describe('syntax errors', () => {
  const error = (src: string) => {
    try {
      parseMini(src);
    } catch (e) {
      expect(e).toBeInstanceOf(MiniSyntaxError);
      expect(e).toBeInstanceOf(SyntaxError);
      return e as MiniSyntaxError;
    }
    throw new Error(`no error for ${JSON.stringify(src)}`);
  };
  const where = (src: string) => {
    const e = error(src);
    return [e.line, e.column];
  };

  it('an unclosed bracket', () => {
    expect(where('a [b c')).toEqual([1, 7]);
    expect(error('a [b c').reason).toMatch(/expected "\]"/);
  });
  it('a stray closer', () => {
    expect(where('a b]')).toEqual([1, 4]);
  });
  it('a euclid with one argument, on a later line', () => {
    expect(where('a b\n  c(3)')).toEqual([2, 6]);
  });
  it('a factor that is missing or zero', () => {
    expect(where('a*')).toEqual([1, 3]);
    expect(where('a b*0')).toEqual([1, 5]);
  });
  it('a mismatched closer after a newline', () => {
    const e = error('<a b\n\n c]');
    expect([e.line, e.column]).toEqual([3, 3]);
    expect(e.message).toMatch(/line 3, column 3/);
  });
  it('more malformed inputs', () => {
    expect(where('a(5,3)')).toEqual([1, 2]);
    expect(where('[]')).toEqual([1, 2]);
    expect(where('! a')).toEqual([1, 1]);
    expect(where('a . ')).toEqual([1, 5]);
    expect(error('a*<2 3>').reason).toMatch(/patterned/);
  });
});
