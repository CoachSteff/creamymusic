// B-091: deeply nested mini-notation fails with a readable MiniSyntaxError, never a stack overflow.

import { describe, expect, it } from 'vitest';
import { MAX_TREE_DEPTH, query, r } from '@creamymusic/core';
import { MiniSyntaxError, parseDocument } from './index.ts';

const nest = (open: string, close: string, n: number, inner = 'a') => open.repeat(n) + inner + close.repeat(n);

const thrown = (f: () => unknown): unknown => {
  try {
    f();
  } catch (e) {
    return e;
  }
  throw new Error('expected a throw');
};

const reason = `brackets are nested more than ${MAX_TREE_DEPTH} deep (the maximum is ${MAX_TREE_DEPTH})`;

describe(`bracket nesting limit (MAX_TREE_DEPTH = ${MAX_TREE_DEPTH})`, () => {
  for (const [open, close] of [['[', ']'], ['<', '>']]) {
    it(`10,000 nested "${open}" throw a MiniSyntaxError at the first bracket past the limit`, () => {
      const e = thrown(() => parseDocument(nest(open, close, 10_000)));
      expect(e).toBeInstanceOf(MiniSyntaxError);
      const err = e as MiniSyntaxError;
      expect(err.reason).toBe(reason);
      expect(err.offset).toBe(MAX_TREE_DEPTH);
      expect(err.line).toBe(1);
      expect(err.column).toBe(MAX_TREE_DEPTH + 1);
      expect(err.message).toBe(`${reason} at line 1, column ${MAX_TREE_DEPTH + 1}`);
    });

    it(`exactly MAX_TREE_DEPTH nested "${open}" still parse`, () => {
      expect(() => parseDocument(nest(open, close, MAX_TREE_DEPTH))).not.toThrow();
    });

    it(`MAX_TREE_DEPTH + 1 nested "${open}" throw`, () => {
      expect(() => parseDocument(nest(open, close, MAX_TREE_DEPTH + 1))).toThrow(MiniSyntaxError);
    });
  }

  it('"[[[a]]]" collapses: MAX_TREE_DEPTH nested "[" parse to one atom that plays', () => {
    const doc = parseDocument(nest('[', ']', MAX_TREE_DEPTH));
    expect(doc.root).toMatchObject({ type: 'atom', value: 'a' });
    expect(query(doc.root, r(0), r(1)).map((e) => e.value)).toEqual(['a']);
  });

  it('mixed [ and < nesting counts together, and the error names line and column across lines', () => {
    const deep = '[<'.repeat(5_000);
    const e = thrown(() => parseDocument(`a\n  ${deep}b`)) as MiniSyntaxError;
    expect(e).toBeInstanceOf(MiniSyntaxError);
    expect(e.reason).toBe(reason);
    expect(e.line).toBe(2);
    expect(e.column).toBe(2 + MAX_TREE_DEPTH + 1);
  });

  it('closed brackets give their depth back: many sibling groups at the limit parse', () => {
    const group = nest('[', ']', MAX_TREE_DEPTH);
    expect(() => parseDocument(Array(20).fill(group).join(' '))).not.toThrow();
  });

  it('10,000 nested "{" throw a MiniSyntaxError, never a RangeError ("{" is not mini-notation here)', () => {
    const e = thrown(() => parseDocument(nest('{', '}', 10_000)));
    expect(e).toBeInstanceOf(MiniSyntaxError);
    expect((e as MiniSyntaxError).line).toBe(1);
    expect((e as MiniSyntaxError).column).toBe(1);
  });
});
