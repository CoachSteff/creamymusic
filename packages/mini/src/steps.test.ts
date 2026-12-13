// B-099: replicating a step with "!" past the limit fails with a readable MiniSyntaxError, never a RangeError.

import { describe, expect, it } from 'vitest';
import { query, r } from '@creamymusic/core';
import { MAX_STEPS, MiniSyntaxError, parseDocument } from './index.ts';

const thrown = (f: () => unknown): MiniSyntaxError => {
  try {
    f();
  } catch (e) {
    expect(e).toBeInstanceOf(MiniSyntaxError);
    return e as MiniSyntaxError;
  }
  throw new Error('expected a throw');
};

const countReason = `the "!" count must be at most ${MAX_STEPS}`;
const stepsReason = `a sequence can have at most ${MAX_STEPS} steps`;

describe(`step replication limit (MAX_STEPS = ${MAX_STEPS})`, () => {
  it('MAX_STEPS is 4096', () => expect(MAX_STEPS).toBe(4096));

  it('"a!4096" parses to 4096 steps that all play', () => {
    const doc = parseDocument('a!4096');
    expect(doc.root.type).toBe('seq');
    expect((doc.root as { children: unknown[] }).children).toHaveLength(4096);
    expect(query(doc.root, r(0), r(1))).toHaveLength(4096);
  });

  for (const n of [4097, 200_000, 10_000_000]) {
    it(`"a!${n}" throws a MiniSyntaxError at the count`, () => {
      const e = thrown(() => parseDocument(`a!${n}`));
      expect(e.reason).toBe(countReason);
      expect(e.offset).toBe(2);
      expect(e.line).toBe(1);
      expect(e.column).toBe(3);
      expect(e.message).toBe(`${countReason} at line 1, column 3`);
    });
  }

  it('the error names line and column across lines', () => {
    const e = thrown(() => parseDocument('a b\n  c!200000'));
    expect(e.reason).toBe(countReason);
    expect(e.line).toBe(2);
    expect(e.column).toBe(5);
  });

  it('copies in one sequence add up: "b a!4096" throws at the second step', () => {
    const e = thrown(() => parseDocument('b a!4096'));
    expect(e.reason).toBe(stepsReason);
    expect(e.column).toBe(3);
    expect(() => parseDocument('b a!4095')).not.toThrow();
  });

  it('a bare "!" past the limit throws at that "!"', () => {
    expect(() => parseDocument('a!4095 !')).not.toThrow();
    const e = thrown(() => parseDocument('a!4096 !'));
    expect(e.reason).toBe(stepsReason);
    expect(e.column).toBe(8);
  });

  it('"!" modifiers past the limit throw at the "!" that goes over', () => {
    expect(() => parseDocument('a!4095!')).not.toThrow();
    const e = thrown(() => parseDocument('a!4096!'));
    expect(e.reason).toBe(stepsReason);
    expect(e.column).toBe(7);
  });

  it('the limit is per sequence: groups, layers and brackets each get their own', () => {
    expect(() => parseDocument('a!4096 . b!4096')).not.toThrow();
    expect(() => parseDocument('a!4096, b!4096')).not.toThrow();
    expect(() => parseDocument('[a!4096] [b!4096]')).not.toThrow();
    expect(() => parseDocument('<a!4096>')).not.toThrow();
  });
});
