// The tree is the source of truth. These tests build trees as plain JSON, the way an agent would.

import { describe, expect, it } from 'vitest';
import { parseMini } from '../src/mini.ts';
import { bjorklund, query } from '../src/query.ts';
import { parseRational, r } from '../src/rational.ts';
import { findNode, replaceNode, type PatternNode } from '../src/tree.ts';
import { validate } from '../src/validate.ts';
import { show, sliced } from './helpers.ts';

const atom = (id: string, value: string): PatternNode => ({ id, type: 'atom', value });
const ab: PatternNode = { id: 's', type: 'seq', children: [atom('a', 'a'), atom('b', 'b')] };

describe('node types from JSON', () => {
  it('every: applies the transform on cycle 0, then every n cycles (TMN conditions #every-1: "cycles 0,3,6")', () => {
    const tree: PatternNode = { id: 'e', type: 'every', n: 2, transform: { op: 'fast', factor: '2' }, child: ab };
    expect(validate(tree)).toEqual([]);
    expect(show(query(tree, r(0), r(4)))).toEqual([
      '0 1/4 a', '1/4 1/2 b', '1/2 3/4 a', '3/4 1 b',
      '1 3/2 a', '3/2 2 b',
      '2 9/4 a', '9/4 5/2 b', '5/2 11/4 a', '11/4 3 b',
      '3 7/2 a', '7/2 4 b',
    ].sort());
  });

  it('every 3 with rev (strudel.cc/learn/time-modifiers #rev: "Reverse all cycles")', () => {
    const tree: PatternNode = { id: 'e', type: 'every', n: 3, transform: { op: 'rev' }, child: parseMini('a b c') };
    expect(show(query(tree, r(0), r(4)))).toEqual([
      '0 1/3 c', '1/3 2/3 b', '2/3 1 a',
      '1 4/3 a', '4/3 5/3 b', '5/3 2 c',
      '2 7/3 a', '7/3 8/3 b', '8/3 3 c',
      '3 10/3 c', '10/3 11/3 b', '11/3 4 a',
    ].sort());
  });

  it('fast, slow, stack, alternate and euclid compose', () => {
    const tree: PatternNode = {
      id: 'root', type: 'stack', children: [
        { id: 'f', type: 'fast', factor: '3/2', child: ab },
        { id: 'sl', type: 'slow', factor: '2', child: { id: 'alt', type: 'alternate', children: [atom('x', 'x'), atom('y', 'y')] } },
        { id: 'eu', type: 'euclid', pulses: 1, steps: 2, rotation: 1, child: atom('h', 'h') },
      ],
    };
    expect(validate(tree)).toEqual([]);
    const got = show(query(tree, r(0), r(2)));
    expect(got).toEqual([
      // fast 3/2 of "a b": each step lasts 1/3; the third step is cut by the cycle edge at 1
      '0 1/3 a', '1/3 2/3 b', '2/3 1 a', '1 4/3 b', '4/3 5/3 a', '5/3 2 b',
      // slow 2 of <x y>: x lasts two cycles
      '0 2 x',
      // (1,2,1) is "~ x"
      '1/2 1 h', '3/2 2 h',
    ].sort());
    expect(show(sliced(tree, 2, r(1, 4)))).toEqual(got);
  });

  it('a fragment keeps its whole span when the query cuts it', () => {
    const tree = parseMini('a/2');
    expect(show(query(tree, r(1), r(3, 2)))).toEqual(['1 3/2 a (whole 0 2)']);
  });

  it('nested alternation advances each inner child in turn (design choice; not shown in the docs)', () => {
    expect(show(query(parseMini('<a <b c>>'), r(0), r(4)))).toEqual(['0 1 a', '1 2 b', '2 3 a', '3 4 c']);
  });
});

describe('agent edits on node ids', () => {
  it('replacing one node changes only its events, and the tree survives a JSON round trip', () => {
    const tree = parseMini('bd(3,8) [hh hh] <c e g>');
    const hh = (tree as Extract<PatternNode, { type: 'seq' }>).children[1];
    const edit = JSON.parse(JSON.stringify({ id: hh.id, type: 'euclid', pulses: 3, steps: 4, rotation: 0, child: { id: 'new1', type: 'atom', value: 'cp' } }));
    expect(validate(edit)).toEqual([]);
    const next = replaceNode(tree, hh.id, edit);
    expect(findNode(next, 'new1')).toMatchObject({ value: 'cp' });
    expect(findNode(tree, 'new1')).toBeUndefined(); // the original is untouched
    const events = query(JSON.parse(JSON.stringify(next)), r(0), r(1));
    expect(events.filter((e) => e.value === 'cp').map((e) => `${e.part.begin}`)).toEqual(['1/3', '1/2', '7/12']);
    expect(events.filter((e) => e.value === 'hh')).toEqual([]);
  });

  it('the schema check rejects bad edits before they are applied', () => {
    expect(validate({ id: 'x', type: 'eval', code: 'process.exit()' })).toEqual(['$: unknown type eval']);
    expect(validate({ id: 'x', type: 'fast', factor: 0.5, child: { id: 'y', type: 'atom', value: 'a' } }))
      .toEqual(['$.factor: factor must be a rational string']);
    expect(validate({ id: 'x', type: 'euclid', pulses: 9, steps: 8, rotation: 0, child: { id: 'x', type: 'atom', value: 'a' } }))
      .toEqual(['$: pulses must be an integer in 0..steps', '$.child: duplicate id x']);
  });
});

describe('rational and Bjorklund basics', () => {
  it('parses decimals exactly', () => {
    expect(parseRational('0.1').add(parseRational('0.2')).eq(parseRational('3/10'))).toBe(true);
    expect(r(-7, 2).floor()).toBe(-4n);
  });
  it('Bjorklund matches Toussaint 2005 table entries', () => {
    const s = (k: number, n: number) => bjorklund(k, n).map((b) => (b ? 'x' : '.')).join('');
    expect(s(3, 8)).toBe('x..x..x.');
    expect(s(5, 8)).toBe('x.xx.xx.');
    expect(s(2, 5)).toBe('x.x..');
    expect(s(4, 12)).toBe('x..x..x..x..');
    expect(s(7, 16)).toBe('x..x.x.x..x.x.x.');
  });
});
