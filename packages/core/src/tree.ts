// The song as a typed JSON tree, matching schema/pattern-tree.v1.json. Every node has a stable `id`;
// agents edit nodes by id through the operations in ops.ts, never by editing text.
// Rational quantities are stored as strings ("3/2", "0.25", "2") so the tree is plain JSON.

export const SCHEMA_ID = 'https://creamymusic.coachsteff.live/schema/pattern-tree/v1';
export const SCHEMA_VERSION = 1;

export type Value = string | number;
export type RationalString = string;
/** Half-open [start, end) offsets into the source text, in UTF-16 code units. */
export type SourceSpan = { start: number; end: number };

type Base<T extends string> = { id: string; type: T; span?: SourceSpan };

export type AtomNode = Base<'atom'> & { value: Value };
export type SilenceNode = Base<'silence'>;
/** Children share one cycle; `weights` (default 1 each) set their relative lengths. */
export type SeqNode = Base<'seq'> & { children: PatternNode[]; weights?: RationalString[] };
export type StackNode = Base<'stack'> & { children: PatternNode[] };
/** One child per cycle, in turn; each child keeps its own cycle count. */
export type AlternateNode = Base<'alternate'> & { children: PatternNode[] };
/** E(pulses, steps) as the Strudel REPL plays it, rotated right by `rotation` steps (ADR-009). */
export type EuclidNode = Base<'euclid'> & { pulses: number; steps: number; rotation: number; child: PatternNode };
export type FastNode = Base<'fast'> & { factor: RationalString; child: PatternNode };
export type SlowNode = Base<'slow'> & { factor: RationalString; child: PatternNode };
export type RevNode = Base<'rev'> & { child: PatternNode };
/** Applies `transform` on cycles where cycle mod n == 0 (cycle 0 first), else plays `child` as is. */
export type EveryNode = Base<'every'> & { n: number; transform: Transform; child: PatternNode };
/** Removes each event of `child` with probability `amount` (0..1), decided by `seed` and the event start. */
export type DegradeNode = Base<'degrade'> & { amount: RationalString; seed: number; child: PatternNode };
export const ARP_MODES = ['up', 'down', 'up-down', 'down-up', 'as-played', 'random'] as const;
export type ArpMode = (typeof ARP_MODES)[number];
/**
 * Plays the notes `child` holds one at a time (B-077): `rate` steps per cycle, each sounding for `gate` of its
 * step, over `octaves` octaves (1 to 4), in the order `mode` gives. `seed` drives the random mode. arp.ts has the spec.
 */
export type ArpNode = Base<'arp'> & {
  mode: ArpMode; octaves: number; rate: RationalString; gate: RationalString; seed: number; child: PatternNode;
};

/** Mixer strip nodes (B-033), one per control, so each control change is one operation. mixer.ts has the strips. */
/** Multiplies the gain of every event of `child` by `amount`, a linear factor (0 or more). */
export type GainNode = Base<'gain'> & { amount: RationalString; child: PatternNode };
/** Pans the events of `child` that have no pan of their own to `amount`: 0 left, 1/2 centre, 1 right. */
export type PanNode = Base<'pan'> & { amount: RationalString; child: PatternNode };
/** `child` plays no events. */
export type MuteNode = Base<'mute'> & { child: PatternNode };
/** In the stack that holds it, directly or under other strip nodes, only soloed layers play. */
export type SoloNode = Base<'solo'> & { child: PatternNode };

/** Arrangement nodes (B-035): a timeline of clips on tracks, in bars (one bar is one cycle). arrange.ts has the spec. */
/**
 * Plays its tracks side by side, like a stack (solo included), and loops them over its length: the end of its last
 * clip, in bars. Each child is a track, directly or under mixer strip nodes (^mute, ^solo, ^gain, ^pan).
 */
export type ArrangeNode = Base<'arrange'> & { children: PatternNode[] };
/** One lane of an arrangement: clips that never overlap. */
export type TrackNode = Base<'track'> & { children: ClipNode[] };
/**
 * Plays the pattern of another tab, `ref` (a tab id such as "t2", or a song and tab id such as "s1/t2"), from its
 * cycle 0, over bars `start` to `start + length`. Query resolves `ref` through QueryOptions.resolve.
 */
export type ClipNode = Base<'clip'> & { ref: string; start: number; length: number };

export type Transform =
  | { op: 'fast'; factor: RationalString }
  | { op: 'slow'; factor: RationalString }
  | { op: 'rev' };

export type PatternNode =
  | AtomNode | SilenceNode | SeqNode | StackNode | AlternateNode
  | EuclidNode | FastNode | SlowNode | RevNode | EveryNode | DegradeNode | ArpNode
  | GainNode | PanNode | MuteNode | SoloNode
  | ArrangeNode | TrackNode | ClipNode;

export type NodeType = PatternNode['type'];
export type ListNode = SeqNode | StackNode | AlternateNode | ArrangeNode | TrackNode;

/** What is stored and exchanged: the tree plus the schema version it follows. */
export type PatternDocument = { $schema?: typeof SCHEMA_ID; version: typeof SCHEMA_VERSION; root: PatternNode };

export const NODE_TYPES = [
  'atom', 'silence', 'seq', 'stack', 'alternate', 'euclid', 'fast', 'slow', 'rev', 'every', 'degrade', 'arp', 'gain', 'pan', 'mute', 'solo',
  'arrange', 'track', 'clip',
] as const satisfies readonly NodeType[];

export const isListNode = (node: PatternNode): node is ListNode => 'children' in node;

export function childrenOf(node: PatternNode): PatternNode[] {
  if ('children' in node) return node.children;
  if ('child' in node) return [node.child];
  return [];
}

/** Every node in the tree, depth first, with its parent (undefined for the root). */
export function* walk(root: PatternNode, parent?: PatternNode): Generator<{ node: PatternNode; parent?: PatternNode }> {
  // An explicit stack rather than recursion, so a deep tree cannot overflow the call stack.
  const stack: { node: PatternNode; parent?: PatternNode }[] = [{ node: root, parent }];
  while (stack.length) {
    const next = stack.pop()!;
    yield next;
    const children = childrenOf(next.node);
    for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], parent: next.node });
  }
}

/**
 * The deepest tree any core entry point accepts, counted in nodes from the root (a lone atom has depth 1).
 * Deeper trees are rejected up front with a readable issue, because the recursive passes (the schema check,
 * query) would otherwise overflow the call stack.
 */
export const MAX_TREE_DEPTH = 256;

/**
 * The first node, if any, that lies deeper than MAX_TREE_DEPTH, found without recursion. Accepts untrusted
 * data: it follows only `children` arrays and `child` objects, and never reads more than MAX_TREE_DEPTH + 1 levels.
 */
export function tooDeep(root: unknown): { node: unknown; depth: number } | undefined {
  const stack: [unknown, number][] = [[root, 1]];
  while (stack.length) {
    const [node, depth] = stack.pop()!;
    if (typeof node !== 'object' || node === null) continue;
    if (depth > MAX_TREE_DEPTH) return { node, depth };
    const { children, child } = node as { children?: unknown; child?: unknown };
    if (Array.isArray(children)) for (const c of children) stack.push([c, depth + 1]);
    if (child !== undefined) stack.push([child, depth + 1]);
  }
  return undefined;
}

export function findNode(root: PatternNode, id: string): PatternNode | undefined {
  for (const { node } of walk(root)) if (node.id === id) return node;
  return undefined;
}

export function findParent(root: PatternNode, id: string): PatternNode | undefined {
  for (const { node, parent } of walk(root)) if (node.id === id) return parent;
  return undefined;
}

export const makeDocument = (root: PatternNode): PatternDocument => ({ $schema: SCHEMA_ID, version: SCHEMA_VERSION, root });
