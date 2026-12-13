// A pattern is a pure function of time: query(tree, begin, end) returns the events active in [begin, end).
// Time is measured in cycles and is always an exact Rational.

import { queryArp } from './arp.ts';
import { parseRational, r, Rational } from './rational.ts';
import { depthIssue, trackUnder, ValidationError } from './schema.ts';
import type { ArrangeNode, ClipNode, PatternNode, Transform, Value } from './tree.ts';

export type Span = { begin: Rational; end: Rational };
/**
 * `whole` is the event's full extent; `part` is the fragment that falls inside the query. `gain` (a linear factor)
 * and `pan` (0 left to 1 right) are set by the mixer strip nodes above it (B-033), and left out when none is.
 */
export type Event = { whole: Span; part: Span; value: Value; nodeId: string; gain?: number; pan?: number };

/** The mixer strip node types (B-033): they wrap one layer and set how it sounds, not when. */
export const STRIP_TYPES = ['gain', 'pan', 'mute', 'solo'] as const satisfies readonly PatternNode['type'][];
export const isStripNode = (node: PatternNode): node is Extract<PatternNode, { type: (typeof STRIP_TYPES)[number] }> =>
  (STRIP_TYPES as readonly string[]).includes(node.type);

/** Whether `node` is soloed: a solo node on it, directly or under other strip nodes (gain, pan, mute). */
export function isSoloed(node: PatternNode): boolean {
  for (let n = node; isStripNode(n); n = n.child) if (n.type === 'solo') return true;
  return false;
}

const ONE = r(1);

/** Splits [begin, end) at cycle boundaries, giving each piece with its cycle number. */
function perCycle(span: Span): { cycle: bigint; span: Span }[] {
  const out: { cycle: bigint; span: Span }[] = [];
  let b = span.begin;
  while (b.lt(span.end)) {
    const cycle = b.floor();
    const next = new Rational(cycle + 1n).min(span.end);
    out.push({ cycle, span: { begin: b, end: next } });
    b = next;
  }
  return out;
}

const mapSpan = (s: Span, f: (t: Rational) => Rational): Span => ({ begin: f(s.begin), end: f(s.end) });
const mapEvent = (e: Event, f: (t: Rational) => Rational): Event => ({
  ...e, whole: mapSpan(e.whole, f), part: mapSpan(e.part, f),
});

/** Plays `children` side by side in each cycle, each squeezed into its weighted slot. */
function querySlots(children: PatternNode[], weights: Rational[], span: Span, ctx: Ctx): Event[] {
  const total = weights.reduce((a, w) => a.add(w), r(0));
  const out: Event[] = [];
  for (const { cycle, span: s } of perCycle(span)) {
    const c = new Rational(cycle);
    let offset = r(0);
    children.forEach((child, i) => {
      const slotBegin = c.add(offset.div(total));
      offset = offset.add(weights[i]);
      const slotEnd = c.add(offset.div(total));
      const begin = s.begin.max(slotBegin);
      const end = s.end.min(slotEnd);
      if (!begin.lt(end)) return;
      const width = slotEnd.sub(slotBegin);
      const toInner = (t: Rational) => c.add(t.sub(slotBegin).div(width));
      const toOuter = (t: Rational) => slotBegin.add(t.sub(c).mul(width));
      for (const e of queryTree(child, { begin: toInner(begin), end: toInner(end) }, ctx)) {
        out.push(mapEvent(e, toOuter));
      }
    });
  }
  return out;
}

/**
 * E(pulses, steps) as the Strudel REPL plays it (ADR-009): Bjorklund's algorithm as described by Toussaint
 * (2005), folding the remainder groups in until at most one is left. With one rest group from the start
 * there is no fold, so E(3,4) is xxx. and E(7,8) is xxxxxxx., not Toussaint's x.xx and x.xxxxxx.
 */
export function bjorklund(pulses: number, steps: number): boolean[] {
  if (pulses <= 0) return Array(steps).fill(false);
  if (pulses >= steps) return Array(steps).fill(true);
  let front: boolean[][] = Array.from({ length: pulses }, () => [true]);
  let rest: boolean[][] = Array.from({ length: steps - pulses }, () => [false]);
  while (rest.length > 1) {
    const pairs = Math.min(front.length, rest.length);
    const merged = front.slice(0, pairs).map((g, i) => [...g, ...rest[i]]);
    const leftover = front.length > pairs ? front.slice(pairs) : rest.slice(pairs);
    front = merged;
    rest = leftover;
  }
  return [...front, ...rest].flat();
}

/**
 * Rotates right by `k` steps, as the Strudel REPL does (ADR-009). A rotation of n steps or more either way
 * leaves the pattern as it is, rather than wrapping: the REPL plays (3,8,9) and (3,8,-9) like (3,8).
 */
function rotateRight<T>(xs: T[], k: number): T[] {
  const n = xs.length;
  if (Math.abs(k) >= n) return [...xs];
  const s = (n - k) % n;
  return [...xs.slice(s), ...xs.slice(0, s)];
}

/** A uniform number in [0, 1) that depends only on `seed` and the time `t` (FNV-1a, then a murmur3 finaliser). */
export function chance(seed: number, t: Rational): number {
  let h = 0x811c9dc5;
  for (const ch of `${seed}|${t}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 2 ** 32;
}

const SILENCE: PatternNode = { id: '', type: 'silence' };

/**
 * Finds the pattern a clip (B-035) plays. `ref` is the clip's ref and `base` the key of the tab whose tree holds the
 * clip (QueryOptions.base for the root), so a relative ref such as "t2" can mean that tab's song. Returns the tab's
 * own key (the same for every ref that names it) with its tree, or undefined when there is no such tab.
 */
export type Resolver = (ref: string, base: string | undefined) => { key: string; node: PatternNode } | undefined;

export type QueryOptions = {
  /** Resolves clip refs; without it every clip is silent. */
  resolve?: Resolver;
  /** The key of the tab the queried tree belongs to, so a clip naming that tab is a loop and stays silent. */
  base?: string;
};

/** The query's context: the resolver and the tabs being resolved, outermost first, to stop a clip loop. */
type Ctx = { resolve?: Resolver; chain: readonly (string | undefined)[] };

/** The length of an arrangement in bars (cycles): where its last clip ends. */
export function arrangementLength(node: ArrangeNode): number {
  let end = 0;
  for (const c of node.children) {
    const track = trackUnder(c);
    for (const clip of track?.children ?? []) end = Math.max(end, clip.start + clip.length);
  }
  return end;
}

/** The tracks side by side, as in a stack (solo included), looped over the arrangement's length. */
function queryArrange(node: ArrangeNode, span: Span, ctx: Ctx): Event[] {
  const length = BigInt(arrangementLength(node));
  if (length === 0n) return [];
  const soloed = node.children.filter(isSoloed);
  const tracks = soloed.length ? soloed : node.children;
  const out: Event[] = [];
  const L = new Rational(length);
  for (let k = span.begin.div(L).floor(); new Rational(k * length).lt(span.end); k++) {
    const shift = new Rational(k * length);
    const begin = span.begin.max(shift).sub(shift);
    const end = span.end.min(shift.add(L)).sub(shift);
    if (!begin.lt(end)) continue;
    for (const t of tracks) for (const e of queryTree(t, { begin, end }, ctx)) out.push(mapEvent(e, (x) => x.add(shift)));
  }
  return out;
}

/**
 * The clip's tab from its cycle 0, shifted to bar `start` and cut at the clip's end, whole events included, so a
 * note does not ring past it. Every event carries the clip's node id, so it sounds on the clip's track and
 * highlights the clip. A ref that resolves to no tab, or to a tab already being resolved (a loop), is silent.
 */
function queryClip(node: ClipNode, span: Span, ctx: Ctx): Event[] {
  const found = ctx.resolve?.(node.ref, ctx.chain[ctx.chain.length - 1]);
  if (!found || ctx.chain.includes(found.key)) return [];
  const start = r(node.start);
  const stop = r(node.start + node.length);
  const begin = span.begin.max(start);
  const end = span.end.min(stop);
  if (!begin.lt(end)) return [];
  const inner: Ctx = { resolve: ctx.resolve, chain: [...ctx.chain, found.key] };
  const deep = depthIssue(found.node);
  if (deep) throw new ValidationError([deep]);
  return queryTree(found.node, { begin: begin.sub(start), end: end.sub(start) }, inner).map((e) => {
    const shifted = mapEvent(e, (t) => t.add(start));
    return { ...shifted, whole: { begin: shifted.whole.begin, end: shifted.whole.end.min(stop) }, nodeId: node.id };
  });
}

function withTransform(t: Transform, child: PatternNode, id: string): PatternNode {
  return t.op === 'rev' ? { id, type: 'rev', child } : { id, type: t.op, factor: t.factor, child };
}

function queryTree(node: PatternNode, span: Span, ctx: Ctx): Event[] {
  if (!span.begin.lt(span.end)) return [];
  switch (node.type) {
    case 'silence':
      return [];

    case 'atom':
      return perCycle(span).map(({ cycle, span: part }) => ({
        whole: { begin: new Rational(cycle), end: new Rational(cycle + 1n) },
        part,
        value: node.value,
        nodeId: node.id,
      }));

    case 'seq':
      return querySlots(node.children, node.children.map((_, i) => parseRational(node.weights?.[i] ?? '1')), span, ctx);

    case 'stack': {
      // Solo (B-033): once any layer is soloed, only the soloed layers play.
      const soloed = node.children.filter(isSoloed);
      return (soloed.length ? soloed : node.children).flatMap((c) => queryTree(c, span, ctx));
    }

    case 'gain': {
      const amount = parseRational(node.amount).toNumber();
      return queryTree(node.child, span, ctx).map((e) => ({ ...e, gain: (e.gain ?? 1) * amount }));
    }

    case 'pan': {
      // The pan nearest the sound wins: a step's own pan stays when its whole layer is panned.
      const amount = parseRational(node.amount).toNumber();
      return queryTree(node.child, span, ctx).map((e) => (e.pan === undefined ? { ...e, pan: amount } : e));
    }

    case 'mute':
      return [];

    case 'solo':
      return queryTree(node.child, span, ctx);

    case 'arrange':
      return queryArrange(node, span, ctx);

    case 'track':
      return node.children.flatMap((c) => queryTree(c, span, ctx));

    case 'clip':
      return queryClip(node, span, ctx);

    case 'alternate': {
      const n = BigInt(node.children.length);
      return perCycle(span).flatMap(({ cycle, span: s }) => {
        const index = ((cycle % n) + n) % n;
        // The chosen child plays its own cycle number `own`, so nested alternations advance in turn.
        const own = (cycle - index) / n;
        const shift = new Rational(cycle - own);
        return queryTree(node.children[Number(index)], mapSpan(s, (t) => t.sub(shift)), ctx)
          .map((e) => mapEvent(e, (t) => t.add(shift)));
      });
    }

    case 'euclid': {
      const bits = rotateRight(bjorklund(node.pulses, node.steps), node.rotation);
      return querySlots(bits.map((on) => (on ? node.child : SILENCE)), bits.map(() => ONE), span, ctx);
    }

    case 'fast':
    case 'slow': {
      const k = parseRational(node.factor);
      const f = node.type === 'fast' ? k : ONE.div(k);
      return queryTree(node.child, mapSpan(span, (t) => t.mul(f)), ctx).map((e) => mapEvent(e, (t) => t.div(f)));
    }

    case 'rev':
      return perCycle(span).flatMap(({ cycle, span: s }) => {
        const mirror = new Rational(2n * cycle + 1n);
        const reflect = (t: Rational) => mirror.sub(t);
        return queryTree(node.child, { begin: reflect(s.end), end: reflect(s.begin) }, ctx).map((e) => ({
          ...e,
          whole: { begin: reflect(e.whole.end), end: reflect(e.whole.begin) },
          part: { begin: reflect(e.part.end), end: reflect(e.part.begin) },
        }));
      });

    case 'degrade': {
      const amount = parseRational(node.amount).toNumber();
      return queryTree(node.child, span, ctx).filter((e) => chance(node.seed, e.whole.begin) >= amount);
    }

    case 'arp':
      return queryArp(node, span, (s) => queryTree(node.child, s, ctx));

    case 'every': {
      const n = BigInt(node.n);
      const transformed = withTransform(node.transform, node.child, `${node.id}~t`);
      return perCycle(span).flatMap(({ cycle, span: s }) =>
        queryTree(((cycle % n) + n) % n === 0n ? transformed : node.child, s, ctx));
    }
  }
}

const cmpSpan = (a: Span, b: Span) => a.begin.cmp(b.begin) || a.end.cmp(b.end);

/** Sorted by part start, then whole, then node id: a canonical order for comparing results. */
export function sortEvents(events: Event[]): Event[] {
  return [...events].sort((a, b) =>
    cmpSpan(a.part, b.part) || cmpSpan(a.whole, b.whole) || (a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0));
}

/** Rejoins fragments of one event that a query boundary cut apart (same whole, value and node, touching parts). */
export function defragment(events: Event[]): Event[] {
  const out: Event[] = [];
  for (const e of sortEvents(events)) {
    const prev = out.findLast((p) =>
      p.nodeId === e.nodeId && p.value === e.value &&
      p.whole.begin.eq(e.whole.begin) && p.whole.end.eq(e.whole.end) && p.part.end.eq(e.part.begin));
    if (prev) prev.part = { begin: prev.part.begin, end: e.part.end };
    else out.push({ ...e, part: { ...e.part } });
  }
  return sortEvents(out);
}

/** Events of `node` in `span`, as fragments. Throws ValidationError if the tree is deeper than MAX_TREE_DEPTH. */
export function queryNode(node: PatternNode, span: Span, options: QueryOptions = {}): Event[] {
  const deep = depthIssue(node);
  if (deep) throw new ValidationError([deep]);
  return queryTree(node, span, { resolve: options.resolve, chain: [options.base] });
}

/** The public entry point. Fragments cut by internal cycle boundaries are rejoined. */
export function query(node: PatternNode, begin: Rational, end: Rational, options?: QueryOptions): Event[] {
  return defragment(queryNode(node, { begin, end }, options));
}

/** Onsets only: events whose start lies in the query (the ones a synth should trigger). */
export const onsets = (events: Event[]) => events.filter((e) => e.part.begin.eq(e.whole.begin));
