// Typed edit operations on a pattern document. Each one is pure: it returns a new document and never
// mutates its input. Each is checked before and after it is applied; a bad operation throws an
// OperationError that names the node id and the field, and the document is left unchanged.

import { depthIssue, formatIssue, operationIssues, validateDocument, type Issue } from './schema.ts';
import {
  findNode, findParent, isListNode, walk,
  type ArpMode, type ListNode, type PatternDocument, type PatternNode, type RationalString, type SourceSpan, type Transform, type Value,
} from './tree.ts';

export type InsertOp = { op: 'insert'; parentId: string; index: number; node: PatternNode; weight?: RationalString };
export type ReplaceOp = { op: 'replace'; id: string; node: PatternNode };
export type SetParamOp = { op: 'set-param'; id: string } & ParamValue;
export type MoveOp = { op: 'move'; id: string; parentId: string; index: number };
export type DeleteOp = { op: 'delete'; id: string };
export type Operation = InsertOp | ReplaceOp | SetParamOp | MoveOp | DeleteOp;

export type ParamValue =
  | { param: 'value'; value: Value }
  | { param: 'weights'; value: RationalString[] }
  | { param: 'pulses' | 'steps' | 'rotation' | 'n' | 'seed' | 'octaves' | 'start' | 'length'; value: number }
  | { param: 'ref'; value: string }
  | { param: 'factor' | 'amount' | 'rate' | 'gate'; value: RationalString }
  | { param: 'mode'; value: ArpMode }
  | { param: 'transform'; value: Transform }
  | { param: 'span'; value: SourceSpan };
export type Param = ParamValue['param'];

/** Which params each node type has. `span` is on every node. */
export const PARAMS: Record<PatternNode['type'], Param[]> = {
  atom: ['value', 'span'],
  silence: ['span'],
  seq: ['weights', 'span'],
  stack: ['span'],
  alternate: ['span'],
  euclid: ['pulses', 'steps', 'rotation', 'span'],
  fast: ['factor', 'span'],
  slow: ['factor', 'span'],
  rev: ['span'],
  every: ['n', 'transform', 'span'],
  degrade: ['amount', 'seed', 'span'],
  arp: ['mode', 'octaves', 'rate', 'gate', 'seed', 'span'],
  gain: ['amount', 'span'],
  pan: ['amount', 'span'],
  mute: ['span'],
  solo: ['span'],
  arrange: ['span'],
  track: ['span'],
  clip: ['ref', 'start', 'length', 'span'],
};

export class OperationError extends Error {
  readonly nodeId: string | undefined;
  readonly field: string;
  readonly issues: Issue[];
  constructor(issues: Issue[]) {
    super(issues.map(formatIssue).join('\n'));
    this.name = 'OperationError';
    this.issues = issues;
    this.nodeId = issues[0].nodeId;
    this.field = issues[0].field;
  }
}

const fail = (nodeId: string | undefined, field: string, message: string): never => {
  throw new OperationError([{ nodeId, field, message }]);
};

function mustFind(root: PatternNode, id: string, field: string): PatternNode {
  return findNode(root, id) ?? fail(id, field, 'no node with this id');
}

/** A list node, its children read as any node: the schema check after the operation catches a wrong child type. */
type List = ListNode & { children: PatternNode[] };

function mustBeList(node: PatternNode, field: string): List {
  if (!isListNode(node)) fail(node.id, field, `a ${node.type} node has no children list`);
  return node as List;
}

function checkIndex(parent: List, index: number, length: number): void {
  if (index > length) fail(parent.id, 'index', `must be in 0..${length}`);
}

/** The new subtree's ids must be unique among themselves and absent from `taken`. */
function checkFreshIds(node: PatternNode, taken: Set<string>): void {
  const seen = new Set<string>();
  for (const { node: n } of walk(node)) {
    if (taken.has(n.id) || seen.has(n.id)) fail(n.id, 'id', 'id is already used in the tree');
    seen.add(n.id);
  }
}

const idsOf = (node: PatternNode) => new Set([...walk(node)].map(({ node: n }) => n.id));

/** Applies one operation. Throws OperationError and leaves `doc` untouched if it is invalid. */
export function apply(doc: PatternDocument, op: Operation): PatternDocument {
  const deep = depthIssue(doc.root);
  if (deep) throw new OperationError([deep]);
  const shape = operationIssues(op);
  if (shape.length) throw new OperationError(shape);

  const next = structuredClone(doc);
  let root = next.root;

  switch (op.op) {
    case 'insert': {
      const parent = mustBeList(mustFind(root, op.parentId, 'parentId'), 'parentId');
      checkIndex(parent, op.index, parent.children.length);
      checkFreshIds(op.node, idsOf(root));
      parent.children.splice(op.index, 0, structuredClone(op.node));
      if (parent.type === 'seq' && parent.weights) parent.weights.splice(op.index, 0, op.weight ?? '1');
      else if (op.weight !== undefined) fail(parent.id, 'weight', 'parent has no weights');
      break;
    }

    case 'replace': {
      const target = mustFind(root, op.id, 'id');
      const outside = idsOf(root);
      for (const id of idsOf(target)) outside.delete(id);
      checkFreshIds(op.node, outside);
      const parent = findParent(root, op.id);
      const fresh = structuredClone(op.node);
      if (!parent) root = fresh;
      else if (isListNode(parent)) (parent as List).children[parent.children.indexOf(target as never)] = fresh;
      else (parent as { child: PatternNode }).child = fresh;
      break;
    }

    case 'set-param': {
      const target = mustFind(root, op.id, 'id');
      if (!PARAMS[target.type].includes(op.param)) fail(op.id, op.param, `a ${target.type} node has no param ${op.param}`);
      (target as Record<string, unknown>)[op.param] = structuredClone(op.value);
      break;
    }

    case 'move': {
      const target = mustFind(root, op.id, 'id');
      const from = findParent(root, op.id);
      if (!from) fail(op.id, 'id', 'the root cannot be moved');
      const to = mustBeList(mustFind(root, op.parentId, 'parentId'), 'parentId');
      if (idsOf(target).has(to.id)) fail(op.id, 'parentId', `cannot move a node into itself (${to.id})`);
      const source = mustBeList(from!, 'id');
      if (source.children.length === 1) fail(source.id, 'children', `moving ${op.id} would leave it empty`);
      const at = source.children.indexOf(target);
      checkIndex(to, op.index, to.children.length - (to === source ? 1 : 0));
      source.children.splice(at, 1);
      const weight = source.type === 'seq' && source.weights ? source.weights.splice(at, 1)[0] : undefined;
      to.children.splice(op.index, 0, target);
      if (to.type === 'seq' && to.weights) to.weights.splice(op.index, 0, weight ?? '1');
      break;
    }

    case 'delete': {
      const target = mustFind(root, op.id, 'id');
      const parent = findParent(root, op.id);
      if (!parent) fail(op.id, 'id', 'the root cannot be deleted');
      const list = isListNode(parent!) ? (parent as List) : fail(parent!.id, 'child', `a ${parent!.type} node needs its child; replace ${op.id} instead`);
      if (list.children.length === 1) fail(list.id, 'children', `deleting ${op.id} would leave it empty`);
      const at = list.children.indexOf(target);
      list.children.splice(at, 1);
      if (list.type === 'seq' && list.weights) list.weights.splice(at, 1);
      break;
    }
  }

  next.root = root;
  const issues = validateDocument(next);
  if (issues.length) throw new OperationError(issues);
  return next;
}

/** Applies operations in order; all or nothing. */
export const applyAll = (doc: PatternDocument, ops: Operation[]): PatternDocument => ops.reduce(apply, doc);
