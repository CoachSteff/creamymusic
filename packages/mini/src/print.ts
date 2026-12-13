// Prints a pattern tree back as mini-notation (B-022), so an edit made on the tree (the step grid, later an agent)
// reaches the code view. It covers what the grid writes: atoms, silences, sequences (with weights), stacks,
// alternations, fast, slow, euclid, arp (B-077), degrade (B-114), the mixer strip nodes (B-033) and the arrangement
// (B-035: ^arrange, ^track, ^clip), so every tree parse.ts makes prints back to the
// same tree. Every printed node gets the source span the parser would give it, so the printed tree can play and
// highlight without parsing the text again. Trees it cannot print (rev and every have no mini-notation) throw PrintError.
//
// Seeds of `?`: the parser numbers each `?` in text order from 0, and a copy made by `!` keeps the seed of the step it
// copies. The printer writes a step equal to the one before it (seeds included) as `!` when it holds a `?`, and
// renumbers the other `?` seeds in text order, so the printed tree always is what the printed text parses to. After an
// edit that adds or removes a `?`, the later `?` seeds shift, exactly as they would when the code is read again.

import { parseRational, walk, type GainNode, type MuteNode, type PanNode, type PatternNode, type RationalString, type SoloNode } from '@creamymusic/core';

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
  /** The seed of the first `?`, as given to parseMini. Default 0. */
  seed?: number;
};

/** The tree without ids and spans, for telling whether a step is a copy of the one before it. */
const shape = (node: PatternNode): string =>
  JSON.stringify(node, (key, value) => (key === 'id' || key === 'span' ? undefined : value));

const hasDegrade = (node: PatternNode) => [...walk(node)].some(({ node: n }) => n.type === 'degrade');

/** `printed` (a printed copy of a step equal to `input`) with the ids of `input`, node for node. */
function adopt(printed: PatternNode, input: PatternNode): PatternNode {
  const out = { ...printed, id: input.id } as PatternNode;
  if ('children' in out && 'children' in input) out.children = out.children.map((c, i) => adopt(c, input.children[i]));
  if ('child' in out && 'child' in input) out.child = adopt(out.child, input.child);
  return out;
}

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

/** An exact rational as the parser reads it: a decimal when it has one, else a fraction such as 1/3. */
function amountText(value: RationalString): string {
  const q = parseRational(value);
  try {
    return decimal('', value);
  } catch {
    return q.toString();
  }
}

/** The modifier a mixer strip node (B-033) adds after its step: ^gain(0.5), ^pan(0.25), ^mute or ^solo. */
export function stripSuffix(node: GainNode | PanNode | MuteNode | SoloNode): string {
  if (node.type === 'mute' || node.type === 'solo') return `^${node.type}`;
  return `^${node.type}(${amountText(node.amount)})`;
}

/** The text of `root` and a copy of it whose nodes carry their spans in that text. */
export function printMini(root: PatternNode, options: PrintOptions = {}): { text: string; root: PatternNode } {
  const separator = options.layerSeparator ?? ', ';
  if (!/^\s*,\s*$/.test(separator)) throw new RangeError('layerSeparator must be a comma with optional whitespace');
  let out = '';
  let seed = options.seed ?? 0;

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
      case 'gain':
      case 'pan':
      case 'mute':
      case 'solo': {
        const child = step(node.child);
        out += stripSuffix(node);
        return { ...node, child, span: { start, end: out.length } };
      }
      case 'degrade': {
        const child = step(node.child);
        // The parser reads a bare ? as the string "0.5", and ?0.5 as the rational "1/2".
        const amount = parseRational(node.amount);
        if (amount.n < 0n || amount.n > amount.d) throw new PrintError(node.id, `the "?" probability ${node.amount} is not from 0 to 1`);
        out += node.amount === '0.5' ? '?' : `?${decimal(node.id, node.amount)}`;
        return { ...node, child, seed: seed++, span: { start, end: out.length } };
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
        const children: PatternNode[] = [];
        node.children.forEach((c, i) => {
          if (i > 0 && isCopy(c, node.children[i - 1])) {
            out += '!';
            children.push(adopt(children[i - 1], c));
            return;
          }
          if (i > 0) out += ' ';
          children.push(step(c));
        });
        out += '>';
        return { ...node, children, span: { start, end: out.length } };
      }
      case 'arrange': {
        // One track per line, indented, so the code reads as the timeline does (B-035).
        out += '^arrange(';
        if (node.children.length === 0) {
          out += ')';
          return { ...node, span: { start, end: out.length } };
        }
        const children = node.children.map((c, i) => {
          out += i > 0 ? ',\n  ' : '\n  ';
          return step(c);
        });
        out += '\n)';
        return { ...node, children, span: { start, end: out.length } };
      }
      case 'track': {
        out += '^track(';
        const children = node.children.map((c, i) => {
          if (i > 0) out += ' ';
          const at = out.length;
          out += `^clip(${c.ref},${c.start},${c.length})`;
          return { ...c, span: { start: at, end: out.length } };
        });
        out += ')';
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
        throw new PrintError(node.id, `a ${node.type} node has no mini-notation form, so it cannot be written into the code`);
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
    // The parser ends a stack where its last layer ends, which is before a trailing '_'.
    return { ...node, children, span: { start, end: children[children.length - 1].span!.end } };
  };

  /** Steps separated by spaces; a node that is not a sequence is a layer of one step. */
  const layer = (node: PatternNode): PatternNode => {
    if (node.type !== 'seq') return step(node);
    const start = out.length;
    const weight = (i: number) => node.weights?.[i] ?? '1';
    const children: PatternNode[] = [];
    // Where the last step ends: a '_' after it lengthens it but is not part of its span, as in the parser.
    let end = start;
    node.children.forEach((c, i) => {
      // A copy whose weight is that of the step before it plus a whole number k: '!' then k times '_'.
      const extra = i > 0 ? parseRational(weight(i)).sub(parseRational(weight(i - 1))) : undefined;
      if (extra && extra.d === 1n && extra.n >= 0n && isCopy(c, node.children[i - 1])) {
        // Right after a step '!' is one of its modifiers and the step's end moves past it; after a '_' it stands
        // alone and copies the step before, end and all.
        if (out.endsWith('_') || out.endsWith(' !')) out += ' !';
        else {
          out += '!';
          end = out.length;
        }
        out += ' _'.repeat(Number(extra.n));
        children.push(adopt(children[i - 1], c));
        return;
      }
      if (i > 0) out += ' ';
      children.push(step(c));
      const w = weight(i);
      if (w !== '1') out += `@${decimal(node.id, w)}`;
      end = out.length;
    });
    return { ...node, children, span: { start, end } };
  };

  /** A step holding a `?` that equals the step before it, seeds and all: a copy made by `!`, printed as `!`. */
  const isCopy = (node: PatternNode, before: PatternNode) => hasDegrade(node) && shape(node) === shape(before);

  const printed = pattern(root, separator);
  return { text: out, root: printed };
}
