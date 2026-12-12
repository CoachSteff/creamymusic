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

export type Transform =
  | { op: 'fast'; factor: RationalString }
  | { op: 'slow'; factor: RationalString }
  | { op: 'rev' };

export type PatternNode =
  | AtomNode | SilenceNode | SeqNode | StackNode | AlternateNode
  | EuclidNode | FastNode | SlowNode | RevNode | EveryNode | DegradeNode;

export type NodeType = PatternNode['type'];
export type ListNode = SeqNode | StackNode | AlternateNode;

/** What is stored and exchanged: the tree plus the schema version it follows. */
export type PatternDocument = { $schema?: typeof SCHEMA_ID; version: typeof SCHEMA_VERSION; root: PatternNode };

export const NODE_TYPES = [
  'atom', 'silence', 'seq', 'stack', 'alternate', 'euclid', 'fast', 'slow', 'rev', 'every', 'degrade',
] as const satisfies readonly NodeType[];

export const isListNode = (node: PatternNode): node is ListNode => 'children' in node;

export function childrenOf(node: PatternNode): PatternNode[] {
  if ('children' in node) return node.children;
  if ('child' in node) return [node.child];
  return [];
}

/** Every node in the tree, depth first, with its parent (undefined for the root). */
export function* walk(root: PatternNode, parent?: PatternNode): Generator<{ node: PatternNode; parent?: PatternNode }> {
  yield { node: root, parent };
  for (const c of childrenOf(root)) yield* walk(c, root);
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
