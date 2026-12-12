// The song as a typed JSON tree. Every node has a stable `id`; agents edit nodes by id, never text.
// Rational quantities are stored as strings ("3/2", "0.25", "2") so the tree is plain JSON.

export type Value = string | number;
export type RationalString = string;

export type AtomNode = { id: string; type: 'atom'; value: Value; loc?: [number, number] };
export type SilenceNode = { id: string; type: 'silence' };
/** Children share one cycle; `weights` (default 1 each) set their relative lengths. */
export type SeqNode = { id: string; type: 'seq'; children: PatternNode[]; weights?: RationalString[] };
export type StackNode = { id: string; type: 'stack'; children: PatternNode[] };
/** One child per cycle, in turn; each child keeps its own cycle count. */
export type AlternateNode = { id: string; type: 'alternate'; children: PatternNode[] };
/** Bjorklund/Toussaint E(pulses, steps), rotated left by `rotation` steps. */
export type EuclidNode = {
  id: string; type: 'euclid'; pulses: number; steps: number; rotation: number; child: PatternNode;
};
export type FastNode = { id: string; type: 'fast'; factor: RationalString; child: PatternNode };
export type SlowNode = { id: string; type: 'slow'; factor: RationalString; child: PatternNode };
export type RevNode = { id: string; type: 'rev'; child: PatternNode };
/** Applies `transform` on cycles where cycle mod n == 0 (cycle 0 first), else plays `child` as is. */
export type EveryNode = { id: string; type: 'every'; n: number; transform: Transform; child: PatternNode };

export type Transform =
  | { op: 'fast'; factor: RationalString }
  | { op: 'slow'; factor: RationalString }
  | { op: 'rev' };

export type PatternNode =
  | AtomNode | SilenceNode | SeqNode | StackNode | AlternateNode
  | EuclidNode | FastNode | SlowNode | RevNode | EveryNode;

export const NODE_TYPES = [
  'atom', 'silence', 'seq', 'stack', 'alternate', 'euclid', 'fast', 'slow', 'rev', 'every',
] as const;

export function childrenOf(node: PatternNode): PatternNode[] {
  if ('children' in node) return node.children;
  if ('child' in node) return [node.child];
  return [];
}

export function findNode(root: PatternNode, id: string): PatternNode | undefined {
  if (root.id === id) return root;
  for (const c of childrenOf(root)) {
    const hit = findNode(c, id);
    if (hit) return hit;
  }
  return undefined;
}

/** Returns a new tree with the node `id` replaced. The input tree is not mutated. */
export function replaceNode(root: PatternNode, id: string, next: PatternNode): PatternNode {
  if (root.id === id) return next;
  if ('children' in root) return { ...root, children: root.children.map((c) => replaceNode(c, id, next)) };
  if ('child' in root) return { ...root, child: replaceNode(root.child, id, next) };
  return root;
}
