// A hand-written recursive-descent parser for mini-notation, written from the public user documentation
// (strudel.cc/learn/mini-notation, read as behaviour only) under docs/clean-room.md. It turns text into
// pattern-tree nodes (packages/core, schema v1); every node it makes carries its [start, end) source span
// in UTF-16 code units. It never evaluates code.
//
//   pattern  := layer (',' layer)*              layers play at the same time (a stack)
//   layer    := group ('.' group)*              a standalone '.' splits a layer into equal groups
//   group    := (step | '_' | '!')+             '_' lengthens the step before it, '!' repeats it
//   step     := term modifier*
//   modifier := '*' n | '/' n | '(' k ',' n [',' r] ')' | '@' w | '!' [n] | '?' [p] | arp | strip
//   strip    := '^gain(' amount ')' | '^pan(' amount ')' | '^mute' | '^solo'
//              Creamymusic's mixer strip (B-033): gain is a linear factor (0 or more), pan 0 (left) to 1 (right);
//              amounts may be written as fractions, as in 1/2
//   arp      := '^arp(' mode ',' octaves ',' rate ',' gate [',' seed] ')'
//              Creamymusic's own arpeggiator (B-077, not in Strudel): mode is up, down, up-down, down-up,
//              as-played or random; rate (steps per cycle) and gate may be written as fractions, as in 3/2
//              @ and _ inside <> stretch a step over n cycles of the alternation
//   term     := '[' pattern ']' | '<' pattern '>' | '~' | '-' | word | arrange
//   arrange  := '^arrange(' [track (',' track)*] ')'
//   track    := '^track(' clip+ ')' strip*      a track is only read inside ^arrange, with only strip modifiers
//   clip     := '^clip(' ref ',' start ',' length ')'
//              Creamymusic's arrangement (B-035): a clip plays tab `ref` (a tab id such as t2, or a song and tab
//              id such as s1/t2) from bar `start` (0 or more) for `length` bars (1 or more), whole numbers both;
//              the clips of one track may not overlap

import {
  ARP_MODES, makeDocument, MAX_TREE_DEPTH, parseRational, trackUnder,
  type ArpMode, type ClipNode, type PatternDocument, type PatternNode, type RationalString, type SourceSpan,
} from '@creamymusic/core';

/** A syntax error, located by 0-based `offset` and 1-based `line` and `column` (UTF-16 code units). */
export class MiniSyntaxError extends SyntaxError {
  readonly offset: number;
  readonly line: number;
  readonly column: number;
  readonly reason: string;
  constructor(reason: string, source: string, offset: number) {
    const { line, column } = lineColumn(source, offset);
    super(`${reason} at line ${line}, column ${column}`);
    this.name = 'MiniSyntaxError';
    this.reason = reason;
    this.offset = offset;
    this.line = line;
    this.column = column;
  }
}

export function lineColumn(source: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < offset && i < source.length; i++) {
    if (source.charCodeAt(i) === 10) {
      line++;
      lineStart = i + 1;
    }
  }
  return { line, column: offset - lineStart + 1 };
}

export type ParseOptions = {
  /** Prefix for generated node ids: `n1`, `n2`, ... by default. */
  idPrefix?: string;
  /** Seed of the first `?`; each further `?` in the text takes the next integer. Default 0. */
  seed?: number;
};

/**
 * The most steps one sequence may hold, counting copies made by '!' (B-099). A larger count fails with a
 * MiniSyntaxError instead of building a huge tree or overflowing the call stack.
 */
export const MAX_STEPS = 4096;

type Step = { node: PatternNode; weight: RationalString; start: number; end: number };

const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === 13;
const isDigit = (c: number) => c >= 48 && c <= 57;
// Letters, digits and # . : _ ' - (note names like c#4, sample indices like bd:3, numbers like -0.5),
// plus any non-ASCII code unit, so names like "café" work.
const isWordChar = (c: number) => c >= 128 ||
  (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || isDigit(c) || c === 35 || c === 46 || c === 58 || c === 95 || c === 39 || c === 45;
const NUMBER = /^-?(\d+(\.\d*)?|\.\d+)$/;
/** The longest a clip may start at or last, in bars, as the schema allows (B-035). */
const MAX_BARS = 4096;
// The characters of a clip ref: those of a node id, plus one '/' between a song id and a tab id.
const isRefChar = (c: number) =>
  (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || isDigit(c) || c === 95 || c === 46 || c === 58 || c === 126 || c === 45;
/** The longest clip ref, as the schema allows. */
const MAX_REF = 128;
const REF = /^[A-Za-z0-9_.:~-]+(?:\/[A-Za-z0-9_.:~-]+)?$/;

/** Parses mini-notation into one pattern node. Throws MiniSyntaxError. */
export function parseMini(source: string, options: ParseOptions = {}): PatternNode {
  const prefix = options.idPrefix ?? 'n';
  let seed = options.seed ?? 0;
  let counter = 0;
  let pos = 0;
  // How many '[' and '<' are open at `pos`. Capped at MAX_TREE_DEPTH so deep nesting fails with a
  // MiniSyntaxError instead of overflowing the call stack ("[[[a]]]" collapses, so this counts brackets).
  let depth = 0;
  const id = () => `${prefix}${++counter}`;
  const at = (i = pos) => (i < source.length ? source.charCodeAt(i) : -1);
  const ch = (i = pos) => source[i] as string | undefined;
  const fail = (reason: string, offset = pos): never => {
    throw new MiniSyntaxError(reason, source, offset);
  };
  const describe = (i = pos) => (i < source.length ? `"${source[i]}"` : 'end of input');
  const skipSpace = () => {
    while (isSpace(at())) pos++;
  };
  const expect = (c: string) => {
    skipSpace();
    if (ch() !== c) fail(`expected "${c}" but found ${describe()}`);
    pos++;
  };
  // A standalone character: followed by whitespace, a closer, a comma or the end of input.
  const standalone = (i: number) => {
    const c = at(i + 1);
    return c === -1 || isSpace(c) || c === 93 || c === 62 || c === 44;
  };

  const readNumber = (what: string): string => {
    const start = pos;
    if (ch() === '-') pos++;
    while (isDigit(at()) || ch() === '.') pos++;
    const text = source.slice(start, pos);
    if (!NUMBER.test(text)) {
      if (ch(start) === '<' || ch(start) === '[') fail(`patterned ${what} is not supported; use a number`, start);
      fail(`expected ${what} as a number but found ${describe(start)}`, start);
    }
    return text;
  };
  const readPositive = (what: string): RationalString => {
    const start = pos;
    const q = parseRational(readNumber(what));
    if (q.n <= 0n) fail(`${what} must be greater than 0`, start);
    return q.toString();
  };
  const readInt = (what: string): number => {
    skipSpace();
    const start = pos;
    const text = readNumber(what);
    if (!/^-?\d+$/.test(text)) fail(`${what} must be a whole number, got "${text}"`, start);
    return Number(text);
  };

  // A number or a fraction such as 3/2, exactly.
  const readFraction = (what: string) => {
    skipSpace();
    const start = pos;
    let q = parseRational(readNumber(what));
    if (ch() === '/') {
      pos++;
      const d = parseRational(readNumber(what));
      if (d.n === 0n) fail(`${what} cannot divide by 0`, start);
      q = q.div(d);
    }
    return { q, start };
  };

  const span = (start: number, end: number): SourceSpan => ({ start, end });

  // True just before parseStep reads a track inside ^arrange(...): the one place a ^track term is read.
  let trackHere = false;
  const keyword = () => {
    const s = pos;
    while (isWordChar(at())) pos++;
    return source.slice(s, pos);
  };
  const open = (name: string, start: number) => {
    if (ch() !== '(') fail(`expected "^${name}("`, start);
    pos++;
  };

  // arrange := '^arrange(' [track (',' track)*] ')', with `pos` after the word.
  const parseArrange = (start: number): PatternNode => {
    open('arrange', start);
    const children: PatternNode[] = [];
    skipSpace();
    // An arrangement with no tracks yet (B-194).
    if (ch() === ')') {
      pos++;
      return { id: id(), type: 'arrange', span: span(start, pos), children };
    }
    for (;;) {
      skipSpace();
      const stepAt = pos;
      trackHere = true;
      const made = parseStep();
      trackHere = false;
      const node = made[0].node;
      if (made.length > 1 || made[0].weight !== '1' || !trackUnder(node)) {
        fail('each part of ^arrange(...) must be a ^track(...), with only ^mute, ^solo, ^gain or ^pan after it', stepAt);
      }
      children.push(node);
      skipSpace();
      if (ch() === ',') {
        pos++;
        continue;
      }
      if (ch() === ')') break;
      fail(`expected "," or ")" in ^arrange(...) but found ${describe()}`);
    }
    pos++;
    return { id: id(), type: 'arrange', span: span(start, pos), children };
  };

  // track := '^track(' clip+ ')', with `pos` after the word.
  const parseTrack = (start: number): PatternNode => {
    open('track', start);
    const children: ClipNode[] = [];
    for (;;) {
      skipSpace();
      if (ch() === ')' && children.length) break;
      const clipAt = pos;
      if (ch() !== '^') fail(children.length ? `expected "^clip(" or ")" but found ${describe()}` : 'a ^track(...) needs at least one ^clip(...)');
      pos++;
      if (keyword() !== 'clip') fail('expected "^clip(": a track holds only clips', clipAt);
      const clip = parseClip(clipAt);
      const hit = children.find((c) => clip.start < c.start + c.length && c.start < clip.start + clip.length);
      if (hit) fail(`this clip (bars ${clip.start} to ${clip.start + clip.length}) overlaps the clip of ${hit.ref} (bars ${hit.start} to ${hit.start + hit.length}) on the same track`, clipAt);
      children.push(clip);
    }
    pos++;
    return { id: id(), type: 'track', span: span(start, pos), children };
  };

  // clip := '^clip(' ref ',' start ',' length ')', with `pos` after the word.
  const parseClip = (start: number): ClipNode => {
    open('clip', start);
    skipSpace();
    const refAt = pos;
    while (isRefChar(at()) || ch() === '/') pos++;
    const ref = source.slice(refAt, pos);
    if (ref.length > MAX_REF) fail(`a clip ref can be at most ${MAX_REF} characters long, this one has ${ref.length}`, refAt);
    if (!REF.test(ref)) fail(`expected a tab id such as t2, or a song and tab id such as s1/t2, but found ${ref ? `"${ref}"` : describe(refAt)}`, refAt);
    expect(',');
    skipSpace();
    const startAt = pos;
    const bar = readInt('the clip start bar');
    if (bar < 0 || bar > MAX_BARS) fail(`the clip start bar must be from 0 to ${MAX_BARS}`, startAt);
    expect(',');
    skipSpace();
    const lengthAt = pos;
    const length = readInt('the clip length in bars');
    if (length < 1 || length > MAX_BARS) fail(`the clip length must be from 1 to ${MAX_BARS} bars`, lengthAt);
    expect(')');
    return { id: id(), type: 'clip', span: span(start, pos), ref, start: bar, length };
  };

  // pattern := layer (',' layer)*, ended by `close` or the end of input.
  const parsePattern = (close: '>' | ']' | undefined, start: number): PatternNode => {
    const layers: Step[][][] = [parseLayer(close)];
    while (ch() === ',') {
      pos++;
      layers.push(parseLayer(close));
    }
    const nodes = layers.map((groups) => (close === '>' ? toAlternate(groups) : toSeq(groups)));
    if (nodes.length === 1) return nodes[0];
    return { id: id(), type: 'stack', span: span(start, nodes[nodes.length - 1].span!.end), children: nodes };
  };

  const stepsSpan = (steps: Step[]) => span(steps[0].start, steps[steps.length - 1].end);

  const seqOf = (steps: Step[]): PatternNode => {
    if (steps.length === 1 && steps[0].weight === '1') return steps[0].node;
    const node: PatternNode = { id: id(), type: 'seq', span: stepsSpan(steps), children: steps.map((s) => s.node) };
    if (steps.some((s) => s.weight !== '1')) node.weights = steps.map((s) => s.weight);
    return node;
  };

  // Groups split by '.' become equal slots of one sequence.
  const toSeq = (groups: Step[][]): PatternNode => {
    if (groups.length === 1) return seqOf(groups[0]);
    const all = groups.flat();
    return { id: id(), type: 'seq', span: stepsSpan(all), children: groups.map(seqOf) };
  };

  const toAlternate = (groups: Step[][]): PatternNode => {
    const steps = groups.length === 1 ? groups[0] : groups.map((g): Step => ({ ...g[0], node: seqOf(g), weight: '1', end: g[g.length - 1].end }));
    if (steps.every((s) => s.weight === '1')) {
      return { id: id(), type: 'alternate', span: stepsSpan(steps), children: steps.map((s) => s.node) };
    }
    // A step weighted n lasts n cycles of the alternation: the steps play as one weighted sequence
    // stretched over as many cycles as their weights add up to.
    const total = steps.reduce((sum, s) => sum.add(parseRational(s.weight)), parseRational('0'));
    const seq: PatternNode = { id: id(), type: 'seq', span: stepsSpan(steps), children: steps.map((s) => s.node), weights: steps.map((s) => s.weight) };
    return { id: id(), type: 'slow', span: stepsSpan(steps), factor: total.toString(), child: seq };
  };

  const tooManySteps = `a sequence can have at most ${MAX_STEPS} steps`;

  // layer := group ('.' group)*; group := (step | '_' | '!')+
  const parseLayer = (close: string | undefined): Step[][] => {
    const groups: Step[][] = [];
    let steps: Step[] = [];
    for (;;) {
      skipSpace();
      const c = ch();
      if (c === undefined || c === ',' || c === close) break;
      if (c === ']' || c === '>') fail(`unexpected "${c}"`);
      if ((c === '_' || c === '!' || c === '.') && standalone(pos)) {
        if (!steps.length) fail(`"${c}" needs a step before it`);
        if (c === '!' && steps.length >= MAX_STEPS) fail(tooManySteps);
        pos++;
        const last = steps[steps.length - 1];
        if (c === '_') last.weight = parseRational(last.weight).add(parseRational('1')).toString();
        else if (c === '!') steps.push(copyStep(last));
        else {
          groups.push(steps);
          steps = [];
        }
        continue;
      }
      const stepAt = pos;
      const made = parseStep();
      if (steps.length + made.length > MAX_STEPS) fail(tooManySteps, stepAt);
      for (const s of made) steps.push(s);
    }
    if (!steps.length) fail(groups.length ? '"." needs a step after it' : 'empty sequence');
    groups.push(steps);
    return groups;
  };

  // A copy made by '!' gets fresh ids throughout, so ids stay unique; spans still point at the original text.
  const copyStep = (s: Step): Step => ({ ...s, node: reId(s.node) });
  const reId = (n: PatternNode): PatternNode => {
    const fresh = { ...n, id: id() } as PatternNode;
    if (fresh.span) fresh.span = { ...fresh.span };
    if ('children' in fresh) fresh.children = fresh.children.map(reId);
    if ('child' in fresh) fresh.child = reId(fresh.child);
    return fresh;
  };

  const parseTerm = (): PatternNode => {
    const start = pos;
    const c = ch();
    const trackOk = trackHere;
    trackHere = false;
    if (c === '^') {
      if (depth >= MAX_TREE_DEPTH) fail(`brackets are nested more than ${MAX_TREE_DEPTH} deep (the maximum is ${MAX_TREE_DEPTH})`);
      pos++;
      const name = keyword();
      depth++;
      let node: PatternNode;
      if (name === 'arrange') node = parseArrange(start);
      else if (name === 'track' && trackOk) node = parseTrack(start);
      else if (name === 'track') fail('^track(...) belongs inside ^arrange(...)', start);
      else if (name === 'clip') fail('^clip(...) belongs inside ^track(...)', start);
      else fail('expected a step, or "^arrange(" to start an arrangement', start);
      depth--;
      return node!;
    }
    if (c === '[' || c === '<') {
      if (depth >= MAX_TREE_DEPTH) fail(`brackets are nested more than ${MAX_TREE_DEPTH} deep (the maximum is ${MAX_TREE_DEPTH})`);
      depth++;
      pos++;
      const close = c === '[' ? ']' : '>';
      const inner = parsePattern(close, start);
      if (ch() !== close) fail(`expected "${close}" to close the "${c}" at line ${lineColumn(source, start).line}, column ${lineColumn(source, start).column} but found ${describe()}`);
      pos++;
      depth--;
      if (inner.type !== 'atom' && inner.type !== 'silence') inner.span = span(start, pos);
      return inner;
    }
    if (c === '~' || (c === '-' && !isDigit(at(pos + 1)) && ch(pos + 1) !== '.')) {
      pos++;
      return { id: id(), type: 'silence', span: span(start, pos) };
    }
    while (isWordChar(at())) pos++;
    const text = source.slice(start, pos);
    if (!text) fail(`unexpected ${describe()}`);
    // A number becomes a number only if it prints back the same way, so the span always equals String(value).
    const value = NUMBER.test(text) && String(Number(text)) === text ? Number(text) : text;
    return { id: id(), type: 'atom', value, span: span(start, pos) };
  };

  const parseStep = (): Step[] => {
    const start = pos;
    let node = parseTerm();
    let weight: RationalString = '1';
    let copies = 1;
    for (;;) {
      const c = ch();
      if (c === '*' || c === '/') {
        pos++;
        const factor = readPositive(c === '*' ? 'the "*" factor' : 'the "/" factor');
        node = { id: id(), type: c === '*' ? 'fast' : 'slow', span: span(start, pos), factor, child: node };
      } else if (c === '(') {
        const open = pos;
        pos++;
        const pulses = readInt('the pulse count');
        expect(',');
        const steps = readInt('the step count');
        let rotation = 0;
        skipSpace();
        if (ch() === ',') {
          pos++;
          rotation = readInt('the rotation');
        }
        expect(')');
        if (steps < 1) fail('a euclidean rhythm needs at least 1 step', open);
        if (pulses < 0 || pulses > steps) fail(`pulses must be from 0 to ${steps}`, open);
        node = { id: id(), type: 'euclid', span: span(start, pos), pulses, steps, rotation, child: node };
      } else if (c === '@') {
        pos++;
        weight = readPositive('the "@" weight');
      } else if (c === '!') {
        const bang = pos;
        pos++;
        if (isDigit(at())) {
          const s = pos;
          const n = readInt('the "!" count');
          if (n < 1) fail('the "!" count must be at least 1', s);
          if (n > MAX_STEPS) fail(`the "!" count must be at most ${MAX_STEPS}`, s);
          copies = n;
        } else if (copies >= MAX_STEPS) fail(tooManySteps, bang);
        else copies++;
      } else if (c === '^') {
        const open = pos;
        pos++;
        const word = () => {
          const s = pos;
          while (isWordChar(at())) pos++;
          return source.slice(s, pos);
        };
        const name = word();
        if (name === 'mute' || name === 'solo') {
          node = { id: id(), type: name, span: span(start, pos), child: node };
          continue;
        }
        if (name === 'gain' || name === 'pan') {
          if (ch() !== '(') fail(`expected "^${name}(" (the mixer ${name === 'gain' ? 'level' : 'pan'})`, open);
          pos++;
          const amount = readFraction(`the ${name} amount`);
          if (amount.q.n < 0n) fail(`the ${name} amount must be 0 or more`, amount.start);
          if (name === 'pan' && amount.q.n > amount.q.d) fail('the pan amount must be from 0 (left) to 1 (right)', amount.start);
          expect(')');
          node = { id: id(), type: name, span: span(start, pos), amount: amount.q.toString(), child: node };
          continue;
        }
        if (name !== 'arp' || ch() !== '(') fail('expected "^arp(", "^gain(", "^pan(", "^mute" or "^solo"', open);
        pos++;
        skipSpace();
        const modeAt = pos;
        const mode = word();
        if (!(ARP_MODES as readonly string[]).includes(mode)) {
          fail(`the arp mode must be one of ${ARP_MODES.join(', ')}${mode ? `, got "${mode}"` : ''}`, modeAt);
        }
        expect(',');
        skipSpace();
        const octAt = pos;
        const octaves = readInt('the arp octave count');
        if (octaves < 1 || octaves > 4) fail('the arp octave count must be from 1 to 4', octAt);
        expect(',');
        const rate = readFraction('the arp rate');
        if (rate.q.n <= 0n) fail('the arp rate must be greater than 0', rate.start);
        expect(',');
        const gate = readFraction('the arp gate');
        if (gate.q.n <= 0n || gate.q.n > gate.q.d) fail('the arp gate must be above 0 and at most 1', gate.start);
        let arpSeed = 0;
        skipSpace();
        if (ch() === ',') {
          pos++;
          skipSpace();
          const seedAt = pos;
          arpSeed = readInt('the arp seed');
          if (arpSeed < 0) fail('the arp seed must be 0 or more', seedAt);
        }
        expect(')');
        node = {
          id: id(), type: 'arp', span: span(start, pos), mode: mode as ArpMode, octaves,
          rate: rate.q.toString(), gate: gate.q.toString(), seed: arpSeed, child: node,
        };
      } else if (c === '?') {
        pos++;
        let amount = '0.5';
        if (isDigit(at()) || ch() === '.') {
          const s = pos;
          const q = parseRational(readNumber('the "?" probability'));
          if (q.n > q.d) fail('the "?" probability must be from 0 to 1', s);
          amount = q.toString();
        }
        node = { id: id(), type: 'degrade', span: span(start, pos), amount, seed: seed++, child: node };
      } else break;
    }
    const first: Step = { node, weight, start, end: pos };
    const out = [first];
    for (let i = 1; i < copies; i++) out.push(copyStep(first));
    return out;
  };

  skipSpace();
  if (pos >= source.length) return { id: id(), type: 'silence' };
  const tree = parsePattern(undefined, pos);
  if (pos < source.length) fail(`unexpected ${describe()}`);
  return tree;
}

/** Parses mini-notation into a versioned pattern document (schema v1). */
export const parseDocument = (source: string, options?: ParseOptions): PatternDocument => makeDocument(parseMini(source, options));
