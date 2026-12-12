// Catches names an agent invented: a node type, operation, transform, param or field the schema does not
// have. Each issue names the unknown name, its JSON path and the closest allowed name, so the agent can
// correct itself instead of the edit failing silently or with a generic schema error.

import allowlist from './allowlist.json' with { type: 'json' };
import { depthIssue, ValidationError, type Issue } from './schema.ts';

export { allowlist };

export type NameKind = 'node type' | 'operation' | 'transform' | 'param' | 'field';

/** An Issue plus the parts of the message, for agents that act on them. */
export type NameIssue = Issue & { kind: NameKind; name: string; path: string; suggestion: string };

/** Edit distance (insert, delete, substitute; each costs 1). */
export function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** The allowed name nearest to `name`. A shared prefix of 3+ letters ("sequence" / "seq") counts as near. */
export function closest(name: string, allowed: readonly string[]): string {
  const n = name.toLowerCase();
  const score = (c: string) => {
    const d = levenshtein(n, c.toLowerCase());
    const prefix = Math.min(n.length, c.length) >= 3 && (n.startsWith(c.toLowerCase()) || c.toLowerCase().startsWith(n));
    return [prefix ? Math.min(d, 1) : d, d];
  };
  let best = allowed[0];
  let bestScore = score(best);
  for (const c of allowed.slice(1)) {
    const s = score(c);
    if (s[0] < bestScore[0] || (s[0] === bestScore[0] && s[1] < bestScore[1])) [best, bestScore] = [c, s];
  }
  return best;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const ptr = (path: string, key: string | number) => `${path}/${String(key).replace(/~/g, '~0').replace(/\//g, '~1')}`;
const has = (list: readonly string[], x: unknown): x is string => typeof x === 'string' && list.includes(x);

const nodeTypes: readonly string[] = allowlist.nodeTypes;
const operations: readonly string[] = allowlist.operations;
const params = allowlist.params as Record<string, string[]>;
const nodeFields = allowlist.nodeFields as Record<string, string[]>;
const operationFields = allowlist.operationFields as Record<string, string[]>;
const allParams = [...new Set(Object.values(params).flat())];

export type ValidateNamesOptions = {
  /** The document an operation list applies to; lets set-param check a param against its node's type. */
  doc?: unknown;
};

/**
 * Checks the names in a pattern document, one operation or an operation list. Only names are checked;
 * shapes and values are validateDocument's and operationIssues' job. An empty list means every name is known.
 * Throws ValidationError if a tree in `input` or `options.doc` is deeper than MAX_TREE_DEPTH.
 */
export function validateNames(input: unknown, options: ValidateNamesOptions = {}): NameIssue[] {
  const rootOf = (x: unknown) => (isObj(x) ? ('op' in x ? x.node : x.root) : undefined);
  for (const tree of [...(Array.isArray(input) ? input : [input]).map(rootOf), rootOf(options.doc)]) {
    const deep = depthIssue(tree);
    if (deep) throw new ValidationError([deep]);
  }
  const out: NameIssue[] = [];
  const report = (kind: NameKind, name: string, path: string, allowed: readonly string[], nodeId: string | undefined, field: string, owner?: string) => {
    const suggestion = closest(name, allowed);
    const where = owner ? ` for ${owner}` : '';
    out.push({
      kind, name, path, suggestion, nodeId, field,
      message: `unknown ${kind} "${name}"${where} at ${path || '/'}; did you mean "${suggestion}"?`,
    });
  };

  const typeOf = new Map<string, string>();
  const collectTypes = (n: unknown) => {
    if (!isObj(n)) return;
    if (typeof n.id === 'string' && typeof n.type === 'string') typeOf.set(n.id, n.type);
    if (Array.isArray(n.children)) n.children.forEach(collectTypes);
    collectTypes(n.child);
  };
  if (isObj(options.doc)) collectTypes(options.doc.root);

  const node = (n: unknown, path: string) => {
    if (!isObj(n)) return;
    const id = typeof n.id === 'string' ? n.id : undefined;
    if (typeof n.type === 'string' && !has(nodeTypes, n.type)) {
      report('node type', n.type, path, nodeTypes, id, 'type');
    } else if (has(nodeTypes, n.type)) {
      for (const key of Object.keys(n)) {
        if (!nodeFields[n.type].includes(key)) report('param', key, ptr(path, key), nodeFields[n.type], id, key, n.type);
      }
      if (n.type === 'every' && isObj(n.transform) && typeof n.transform.op === 'string' && !has(allowlist.transforms, n.transform.op)) {
        report('transform', n.transform.op, ptr(ptr(path, 'transform'), 'op'), allowlist.transforms, id, 'transform.op');
      }
    }
    if (Array.isArray(n.children)) n.children.forEach((c, i) => node(c, ptr(ptr(path, 'children'), i)));
    if ('child' in n) node(n.child, ptr(path, 'child'));
  };

  const operation = (o: unknown, path: string) => {
    if (!isObj(o)) return;
    const target = typeof o.id === 'string' ? o.id : typeof o.parentId === 'string' ? o.parentId : undefined;
    if (typeof o.op === 'string' && !has(operations, o.op)) {
      report('operation', o.op, ptr(path, 'op'), operations, target, 'op');
    } else if (has(operations, o.op)) {
      for (const key of Object.keys(o)) {
        if (!operationFields[o.op].includes(key)) report('field', key, ptr(path, key), operationFields[o.op], target, key, o.op);
      }
      if (o.op === 'set-param' && typeof o.param === 'string') {
        const type = target === undefined ? undefined : typeOf.get(target);
        const allowed = type && params[type] ? params[type] : allParams;
        if (!allowed.includes(o.param)) report('param', o.param, ptr(path, 'param'), allowed, target, 'param', type);
      }
    }
    if ('node' in o) node(o.node, ptr(path, 'node'));
  };

  if (Array.isArray(input)) {
    input.forEach((o, i) => operation(o, `/${i}`));
  } else if (isObj(input) && 'op' in input) {
    operation(input, '');
  } else if (isObj(input)) {
    for (const key of Object.keys(input)) {
      if (!allowlist.documentFields.includes(key)) report('field', key, ptr('', key), allowlist.documentFields, undefined, key, 'the document');
    }
    node(input.root, '/root');
  }
  return out;
}
