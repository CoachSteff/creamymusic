// Checks untrusted JSON (a loaded song, an agent's edit) against schema/pattern-tree.v1.json, plus the rules
// a JSON Schema cannot express: unique ids, factors > 0, pulses <= steps, one weight per child, amounts <= 1,
// arp gates <= 1, gains >= 0, pans from 0 to 1, and the arrangement rules (B-035): an arrangement holds tracks,
// a track sits only in an arrangement, a clip only on a track, and a track's clips never overlap.

import type { ErrorObject } from 'ajv/dist/2020.js';
import schema from '../schema/pattern-tree.v1.json' with { type: 'json' };
import { parseRational } from './rational.ts';
import { MAX_TREE_DEPTH, tooDeep, walk, type PatternDocument, type PatternNode, type TrackNode } from './tree.ts';
import * as generated from './validators.generated.ts';

export { schema };

/** One problem, located by the id of the nearest node and the field inside it. */
export type Issue = { nodeId: string | undefined; field: string; message: string };

export class ValidationError extends Error {
  readonly issues: Issue[];
  constructor(issues: Issue[]) {
    super(`Invalid pattern document:\n${issues.map(formatIssue).join('\n')}`);
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

export const formatIssue = (i: Issue) => `node ${i.nodeId ?? '(none)'}, field ${i.field}: ${i.message}`;

// Precompiled by scripts/gen-validators.ts (B-063): compiling here would need new Function, so 'unsafe-eval'.
type Validator = ((data: unknown) => boolean) & { errors?: ErrorObject[] | null };
const validateDoc: Validator = generated.validateDocument;
const validateOp: Validator = generated.validateOperation;

/** Maps an ajv error to the nearest enclosing node id and the field path below it. */
function toIssue(data: unknown, e: ErrorObject): Issue {
  const segments = e.instancePath.split('/').slice(1).map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cursor: unknown = data;
  let nodeId: string | undefined;
  let fieldStart = 0;
  segments.forEach((s, i) => {
    cursor = (cursor as Record<string, unknown> | undefined)?.[s];
    const id = (cursor as { id?: unknown } | undefined)?.id;
    if (cursor && typeof cursor === 'object' && typeof id === 'string' && 'type' in cursor) {
      nodeId = id;
      fieldStart = i + 1;
    }
  });
  if (nodeId === undefined) {
    const id = (data as { id?: unknown } | undefined)?.id;
    if (typeof id === 'string') nodeId = id;
  }
  const extra = (e.params as { missingProperty?: string; additionalProperty?: string });
  const path = [...segments.slice(fieldStart), extra.missingProperty ?? extra.additionalProperty]
    .filter((s) => s !== undefined);
  return { nodeId, field: path.join('.') || '(node)', message: e.message ?? e.keyword };
}

const schemaIssues = (data: unknown, errors: ErrorObject[] | null | undefined): Issue[] =>
  (errors ?? []).filter((e) => e.keyword !== 'if').map((e) => toIssue(data, e));

const isPositive = (x: string) => {
  try { return parseRational(x).n > 0n; } catch { return false; }
};

/** Checks one node's semantic rules (not its children). */
export function nodeIssues(node: PatternNode): Issue[] {
  const out: Issue[] = [];
  const add = (field: string, message: string) => out.push({ nodeId: node.id, field, message });
  if (node.span && node.span.end < node.span.start) add('span', 'end must be >= start');
  switch (node.type) {
    case 'seq':
      if (node.weights) {
        if (node.weights.length !== node.children.length) add('weights', 'must have one weight per child');
        node.weights.forEach((w, i) => { if (!isPositive(w)) add(`weights.${i}`, 'must be a rational > 0'); });
      }
      break;
    case 'euclid':
      if (node.pulses > node.steps) add('pulses', 'must be <= steps');
      break;
    case 'fast':
    case 'slow':
      if (!isPositive(node.factor)) add('factor', 'must be a rational > 0');
      break;
    case 'degrade': {
      let ok = false;
      try { const a = parseRational(node.amount); ok = a.n >= 0n && a.n <= a.d; } catch { /* reported below */ }
      if (!ok) add('amount', 'must be a rational from 0 to 1');
      break;
    }
    case 'arp': {
      if (!isPositive(node.rate)) add('rate', 'must be a rational > 0');
      let ok = false;
      try { const g = parseRational(node.gate); ok = g.n > 0n && g.n <= g.d; } catch { /* reported below */ }
      if (!ok) add('gate', 'must be a rational above 0 and at most 1');
      break;
    }
    case 'gain': {
      let ok = false;
      try { ok = parseRational(node.amount).n >= 0n; } catch { /* reported below */ }
      if (!ok) add('amount', 'must be a rational of 0 or more');
      break;
    }
    case 'pan': {
      let ok = false;
      try { const a = parseRational(node.amount); ok = a.n >= 0n && a.n <= a.d; } catch { /* reported below */ }
      if (!ok) add('amount', 'must be a rational from 0 to 1');
      break;
    }
    case 'arrange':
      node.children.forEach((c, i) => {
        if (!trackUnder(c)) add(`children.${i}`, 'must be a track (^track), directly or under ^mute, ^solo, ^gain or ^pan');
      });
      break;
    case 'track': {
      const clips = [...node.children].sort((a, b) => a.start - b.start);
      for (let i = 1; i < clips.length; i++) {
        const before = clips[i - 1];
        if (clips[i].start < before.start + before.length) {
          add(`children.${node.children.indexOf(clips[i])}`, `overlaps clip ${before.id} (bars ${before.start} to ${before.start + before.length})`);
        }
      }
      break;
    }
    case 'every':
      if (node.transform.op !== 'rev' && !isPositive(node.transform.factor)) add('transform.factor', 'must be a rational > 0');
      break;
  }
  return out;
}

const STRIPS = new Set(['gain', 'pan', 'mute', 'solo']);

/** The track `node` is, directly or under mixer strip nodes, else undefined. */
export function trackUnder(node: PatternNode): TrackNode | undefined {
  let n = node;
  while (STRIPS.has(n.type)) n = (n as { child: PatternNode }).child;
  return n.type === 'track' ? n : undefined;
}

/**
 * An issue if the tree under `root` is deeper than MAX_TREE_DEPTH, else undefined. Checked without recursion,
 * before any recursive pass, so a malformed or hostile tree gets this issue instead of a stack overflow.
 */
export function depthIssue(root: unknown): Issue | undefined {
  const deep = tooDeep(root);
  if (!deep) return undefined;
  const id = (deep.node as { id?: unknown }).id;
  return {
    nodeId: typeof id === 'string' ? id : undefined,
    field: '(node)',
    message: `the tree is more than ${MAX_TREE_DEPTH} levels deep (the maximum depth is ${MAX_TREE_DEPTH})`,
  };
}

/** All problems with a document; an empty list means it is valid. */
export function validateDocument(data: unknown): Issue[] {
  const deep = depthIssue((data as { root?: unknown } | null | undefined)?.root);
  if (deep) return [deep];
  if (!validateDoc(data)) return schemaIssues(data, validateDoc.errors);
  const out: Issue[] = [];
  const seen = new Set<string>();
  const placed = new Set<PatternNode>();
  const tracks: PatternNode[] = [];
  for (const { node, parent } of walk((data as PatternDocument).root)) {
    // A clip has a time only on a track (B-035), and only there can the code write it.
    if (node.type === 'clip' && parent?.type !== 'track') out.push({ nodeId: node.id, field: '(node)', message: 'a clip belongs on a track (^track)' });
    if (seen.has(node.id)) out.push({ nodeId: node.id, field: 'id', message: 'duplicate id' });
    seen.add(node.id);
    out.push(...nodeIssues(node));
    if (node.type === 'arrange') for (const c of node.children) { const t = trackUnder(c); if (t) placed.add(t); }
    if (node.type === 'track') tracks.push(node);
  }
  for (const t of tracks) {
    if (!placed.has(t)) out.push({ nodeId: t.id, field: '(node)', message: 'a track belongs in an arrangement (^arrange)' });
  }
  return out;
}

export function assertDocument(data: unknown): asserts data is PatternDocument {
  const issues = validateDocument(data);
  if (issues.length) throw new ValidationError(issues);
}

/** Schema check of an operation's shape; per-node checks happen when it is applied. */
export function operationIssues(data: unknown): Issue[] {
  const op = (data ?? {}) as { id?: unknown; parentId?: unknown; node?: unknown };
  const target = typeof op.id === 'string' ? op.id : typeof op.parentId === 'string' ? op.parentId : undefined;
  const deep = depthIssue(op.node);
  if (deep) return [{ ...deep, nodeId: deep.nodeId ?? target }];
  if (validateOp(data)) return [];
  return schemaIssues(data, validateOp.errors).map((i) => ({ ...i, nodeId: i.nodeId ?? target }));
}

/** Text form of a document, stable and human-readable. */
export const serialise = (doc: PatternDocument): string => `${JSON.stringify(doc, null, 2)}\n`;

/** Parses and validates; throws ValidationError on any problem. */
export function load(text: string): PatternDocument {
  const data: unknown = JSON.parse(text);
  assertDocument(data);
  return data;
}
