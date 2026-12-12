// Prints a pattern tree back as mini-notation (B-022), so an edit made on the tree (the step grid, later an agent)
// reaches the code view. It covers what the grid writes: atoms, silences, sequences (with weights), stacks,
// alternations, fast, slow, euclid and arp (B-077). Every printed node gets the source span the parser would give
// it, so the printed tree can play and highlight without parsing the text again. Trees it cannot print throw PrintError.

import { parseRational, type PatternNode, type RationalString } from '@creamymusic/core';

export class PrintError extends Error {
  readonly nodeId: string;
  constructor(nodeId: string, message: string) {
    super(`node ${nodeId}: ${message}`);
    this.name = 'PrintError';
    this.nodeId = nodeId;
  }
}

export type PrintOptions = {
  /** Between the layers of a top-level stack. Default ", "; ",\n " puts one row per line. */
  layerSeparator?: string;
};

// The parser's word characters (see parse.ts), so a printed name reads back as the same single atom.
const WORD = /^[A-Za-z0-9#.:_'\-\u0080-￿]+$/;
const NUMBER = /^-?(\d+(\.\d*)?|\.\d+)$/;

/**
 * A factor or weight as the parser reads it: a decimal. The tree stores "1/2" for *0.5, so a fraction is
 * written out in decimals when it has an exact one (denominator 2^a 5^b), and refused otherwise.
 */
function decimal(nodeId: string, value: RationalString): string {
  const q = parseRational(value);
  let d = q.d;
  let twos = 0;
  let fives = 0;
  while (d % 2n === 0n) { d /= 2n; twos++; }
  while (d % 5n === 0n) { d /= 5n; fives++; }
  const digits = Math.max(twos, fives);
  if (d !== 1n) throw new PrintError(nodeId, `${value} has no exact decimal form`);
  if (digits === 0) return q.n.toString();
  const scaled = (q.n * 10n ** BigInt(digits)) / q.d;
  const sign = scaled < 0n ? '-' : '';
  const abs = (scaled < 0n ? -scaled : scaled).toString().padStart(digits + 1, '0');
  return `${sign}${abs.slice(0, -digits)}.${abs.slice(-digits)}`;
}

/** The text of `root` and a copy of it whose nodes carry their spans in that text. */
export function printMini(root: PatternNode, options: PrintOptions = {}): { text: string; root: PatternNode } {
  const separator = options.layerSeparator ?? ', ';
  if (!/^\s*,\s*$/.test(separator)) throw new RangeError('layerSeparator must be a comma with optional whitespace');
  let out = '';

  const atomText = (node: PatternNode & { type: 'atom' }): string => {
    const text = String(node.value);
    const ok = typeof node.value === 'number'
      ? NUMBER.test(text)
      : WORD.test(text) && !(NUMBER.test(text) && String(Number(text)) === text) && !/^[_.]$/.test(text) && !/^-(?![\d.])/.test(text);
    if (!ok) throw new PrintError(node.id, `the value ${JSON.stringify(node.value)} has no mini-notation form`);
    return text;
  };

  /** One step: a term with its modifiers. */
  const step = (node: PatternNode): PatternNode => {
    const start = out.length;
    switch (node.type) {
      case 'fast':
      case 'slow': {
        const child = step(node.child);
        out += `${node.type === 'fast' ? '*' : '/'}${decimal(node.id, node.factor)}`;
        return { ...node, child, span: { start, end: out.length } };
      }
      case 'euclid': {
        const child = step(node.child);
        out += `(${node.pulses},${node.steps}${node.rotation ? `,${node.rotation}` : ''})`;
        return { ...node, child, span: { start, end: out.length } };
      }
      case 'arp': {
        const child = step(node.child);
        out += `^arp(${node.mode},${node.octaves},${node.rate},${node.gate}${node.seed ? `,${node.seed}` : ''})`;
        return { ...node, child, span: { start, end: out.length } };
      }
      default:
        return term(node);
    }
  };

  const term = (node: PatternNode): PatternNode => {
    const start = out.length;
    switch (node.type) {
      case 'atom':
        out += atomText(node);
        return { ...node, span: { start, end: out.length } };
      case 'silence':
        out += '~';
        return { ...node, span: { start, end: out.length } };
      case 'alternate': {
        out += '<';
        const children = node.children.map((c, i) => {
          if (i > 0) out += ' ';
          return step(c);
        });
        out += '>';
        return { ...node, children, span: { start, end: out.length } };
      }
      case 'seq':
      case 'stack': {
        out += '[';
        const inner = pattern(node, ', ');
        out += ']';
        return { ...inner, span: { start, end: out.length } };
      }
      default:
        throw new PrintError(node.id, `a ${node.type} node has no mini-notation form`);
    }
  };

  /** A whole pattern: a stack's layers, or one layer. */
  const pattern = (node: PatternNode, sep: string): PatternNode => {
    if (node.type !== 'stack') return layer(node);
    const start = out.length;
    const children = node.children.map((c, i) => {
      if (i > 0) out += sep;
      return layer(c);
    });
    return { ...node, children, span: { start, end: out.length } };
  };

  /** Steps separated by spaces; a node that is not a sequence is a layer of one step. */
  const layer = (node: PatternNode): PatternNode => {
    if (node.type !== 'seq') return step(node);
    const start = out.length;
    const children = node.children.map((c, i) => {
      if (i > 0) out += ' ';
      const printed = step(c);
      const w = node.weights?.[i];
      if (w !== undefined && w !== '1') out += `@${decimal(node.id, w)}`;
      return printed;
    });
    return { ...node, children, span: { start, end: out.length } };
  };

  const printed = pattern(root, separator);
  return { text: out, root: printed };
}
