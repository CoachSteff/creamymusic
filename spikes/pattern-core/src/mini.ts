// A parser for a subset of mini-notation, written from the public user documentation
// (strudel.cc/learn/mini-notation, tidalcycles.org/docs/reference/mini_notation).
// It produces a typed tree with node ids; it never evaluates code.
//
// Supported:  a b c   [a b]   <a b>   a, b   ~ or -   a*2   a/2   a(3,8)   a(3,8,2)   a@3   a _ _   a!3   a!   a ! !

import { parseRational } from './rational.ts';
import type { PatternNode, RationalString } from './tree.ts';

type Step = { node: PatternNode; weight: RationalString };

export class MiniSyntaxError extends SyntaxError {
  readonly offset: number;
  constructor(message: string, offset: number) {
    super(`${message} at offset ${offset}`);
    this.offset = offset;
  }
}

const WORD = /[A-Za-z0-9#.:_'-]/;
const NUMBER = /^-?(\d+(\.\d*)?|\.\d+)$/;

export function parseMini(source: string, idPrefix = 'n'): PatternNode {
  let pos = 0;
  let counter = 0;
  const id = () => `${idPrefix}${++counter}`;

  const peek = () => source[pos];
  const skipSpace = () => {
    while (pos < source.length && /\s/.test(source[pos])) pos++;
  };
  const fail = (msg: string): never => {
    throw new MiniSyntaxError(msg, pos);
  };
  const expect = (ch: string) => {
    skipSpace();
    if (peek() !== ch) fail(`expected "${ch}"`);
    pos++;
  };

  const readNumber = (): string => {
    const start = pos;
    while (pos < source.length && /[0-9./-]/.test(source[pos])) pos++;
    const text = source.slice(start, pos);
    if (!text) fail('expected a number');
    return text;
  };
  const readInt = (): number => {
    skipSpace();
    const text = readNumber();
    if (!/^-?\d+$/.test(text)) fail(`expected an integer, got "${text}"`);
    return Number(text);
  };

  // stack := sequence (',' sequence)*      -- inside [] or at top level
  const parseStack = (close: string | undefined): PatternNode => {
    const layers: Step[][] = [parseSequence(close)];
    while (peek() === ',') {
      pos++;
      layers.push(parseSequence(close));
    }
    const seqs = layers.map(toSeq);
    return seqs.length === 1 ? seqs[0] : { id: id(), type: 'stack', children: seqs };
  };

  // Inside <>: each comma layer is its own alternation, and the layers are stacked.
  const parseAlternate = (): PatternNode => {
    const layers: Step[][] = [parseSequence('>')];
    while (peek() === ',') {
      pos++;
      layers.push(parseSequence('>'));
    }
    const alts = layers.map((steps): PatternNode => {
      if (steps.some((s) => s.weight !== '1')) fail('"@" and "_" are not supported inside <>');
      return { id: id(), type: 'alternate', children: steps.map((s) => s.node) };
    });
    return alts.length === 1 ? alts[0] : { id: id(), type: 'stack', children: alts };
  };

  const toSeq = (steps: Step[]): PatternNode => {
    if (steps.length === 1 && steps[0].weight === '1') return steps[0].node;
    const node: PatternNode = { id: id(), type: 'seq', children: steps.map((s) => s.node) };
    if (steps.some((s) => s.weight !== '1')) node.weights = steps.map((s) => s.weight);
    return node;
  };

  const addWeight = (w: RationalString, extra: RationalString) =>
    parseRational(w).add(parseRational(extra)).toString();

  // sequence := step+, separated by whitespace, ended by `close`, ',' or end of input
  const parseSequence = (close: string | undefined): Step[] => {
    const steps: Step[] = [];
    for (;;) {
      skipSpace();
      const ch = peek();
      if (ch === undefined || ch === ',' || ch === close) break;
      if (ch === ']' || ch === '>') fail(`unexpected "${ch}"`);
      if (ch === '_' && (source[pos + 1] === undefined || /[\s\],>]/.test(source[pos + 1]))) {
        pos++;
        if (!steps.length) fail('"_" needs a step before it');
        const last = steps[steps.length - 1];
        last.weight = addWeight(last.weight, '1');
        continue;
      }
      if (ch === '!') {
        pos++;
        if (!steps.length) fail('"!" needs a step before it');
        steps.push(copyStep(steps[steps.length - 1]));
        continue;
      }
      steps.push(...parseStep());
    }
    if (!steps.length) fail('empty sequence');
    return steps;
  };

  // A copy for replication gets fresh ids throughout, so ids stay unique in the tree.
  const copyStep = (s: Step): Step => ({ node: reId(s.node), weight: s.weight });
  const reId = (n: PatternNode): PatternNode => {
    const fresh = { ...n, id: id() } as PatternNode;
    if ('children' in fresh) fresh.children = fresh.children.map(reId);
    if ('child' in fresh) fresh.child = reId(fresh.child);
    return fresh;
  };

  const parseTerm = (): PatternNode => {
    skipSpace();
    const start = pos;
    const ch = peek();
    if (ch === '[') {
      pos++;
      const inner = parseStack(']');
      expect(']');
      return inner;
    }
    if (ch === '<') {
      pos++;
      const inner = parseAlternate();
      expect('>');
      return inner;
    }
    if (ch === '~' || (ch === '-' && !/[0-9.]/.test(source[pos + 1] ?? ''))) {
      pos++;
      return { id: id(), type: 'silence' };
    }
    while (pos < source.length && WORD.test(source[pos])) pos++;
    const text = source.slice(start, pos);
    if (!text) fail(`unexpected "${ch ?? 'end of input'}"`);
    return { id: id(), type: 'atom', value: NUMBER.test(text) ? Number(text) : text, loc: [start, pos] };
  };

  // step := term ( '*' n | '/' n | '(' k ',' n [',' r] ')' | '@' w | '!' [n] )*
  const parseStep = (): Step[] => {
    let node = parseTerm();
    let weight: RationalString = '1';
    let copies = 1;
    for (;;) {
      const ch = peek();
      if (ch === '*' || ch === '/') {
        pos++;
        const factor = parseRational(readNumber()).toString();
        node = { id: id(), type: ch === '*' ? 'fast' : 'slow', factor, child: node };
      } else if (ch === '(') {
        pos++;
        const pulses = readInt();
        expect(',');
        const steps = readInt();
        let rotation = 0;
        skipSpace();
        if (peek() === ',') {
          pos++;
          rotation = readInt();
        }
        expect(')');
        if (steps < 1 || pulses < 0 || pulses > steps) fail(`bad euclid (${pulses},${steps})`);
        node = { id: id(), type: 'euclid', pulses, steps, rotation, child: node };
      } else if (ch === '@') {
        pos++;
        weight = parseRational(readNumber()).toString();
      } else if (ch === '!') {
        pos++;
        copies = /[0-9]/.test(peek() ?? '') ? Number(readNumber()) : copies + 1;
      } else break;
    }
    const first: Step = { node, weight };
    return [first, ...Array.from({ length: copies - 1 }, () => copyStep(first))];
  };

  const tree = parseStack(undefined);
  if (pos < source.length) fail(`unexpected "${peek()}"`);
  return tree;
}
