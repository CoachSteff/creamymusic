import { describe, expect, it } from 'vitest';
import { chance, query, r, validateDocument, makeDocument, type PatternNode } from './index.ts';

const degrade = (amount: string, seed = 0): PatternNode => ({
  id: 'd', type: 'degrade', amount, seed, child: { id: 'f', type: 'fast', factor: '64', child: { id: 'a', type: 'atom', value: 'x' } },
});

describe('degrade', () => {
  it('chance is in [0, 1) and depends only on seed and time', () => {
    for (let i = 0; i < 100; i++) {
      const c = chance(3, r(i, 7));
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThan(1);
      expect(chance(3, r(i, 7))).toBe(c);
    }
    expect(chance(1, r(1, 2))).not.toBe(chance(2, r(1, 2)));
  });
  it('removes roughly `amount` of the events, deterministically', () => {
    const kept = query(degrade('1/2'), r(0), r(1)).length;
    expect(kept).toBeGreaterThan(16);
    expect(kept).toBeLessThan(48);
    expect(query(degrade('1/2'), r(0), r(1))).toEqual(query(degrade('1/2'), r(0), r(1)));
    expect(query(degrade('0'), r(0), r(1))).toHaveLength(64);
    expect(query(degrade('1'), r(0), r(1))).toHaveLength(0);
  });
  it('validates amounts from 0 to 1 only', () => {
    expect(validateDocument(makeDocument(degrade('0.25')))).toEqual([]);
    expect(validateDocument(makeDocument(degrade('3/2')))).toEqual([{ nodeId: 'd', field: 'amount', message: 'must be a rational from 0 to 1' }]);
  });
});
