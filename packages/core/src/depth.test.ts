import { describe, expect, it } from 'vitest';
import { validateNames } from './allowlist.ts';
import { apply, OperationError } from './ops.ts';
import { query, queryNode } from './query.ts';
import { r } from './rational.ts';
import { ValidationError, validateDocument } from './schema.ts';
import { findNode, makeDocument, MAX_TREE_DEPTH, walk, type PatternNode } from './tree.ts';

// A chain of `depth` nodes, built without recursion: wrappers of each kind around one atom at the bottom.
function chain(depth: number, prefix = 'd'): PatternNode {
  let node: PatternNode = { id: `${prefix}${depth}`, type: 'atom', value: 'bd' };
  for (let level = depth - 1; level >= 1; level--) {
    const id = `${prefix}${level}`;
    switch (level % 4) {
      case 0: node = { id, type: 'seq', children: [node] }; break;
      case 1: node = { id, type: 'fast', factor: '1', child: node }; break;
      case 2: node = { id, type: 'stack', children: [node] }; break;
      default: node = { id, type: 'rev', child: node };
    }
  }
  return node;
}

const DEEP = 10_000;
const message = `the tree is more than ${MAX_TREE_DEPTH} levels deep (the maximum depth is ${MAX_TREE_DEPTH})`;
const depthIssue = { nodeId: `d${MAX_TREE_DEPTH + 1}`, field: '(node)', message };

// Runs `f` and returns what it threw, failing the test if it was a RangeError or nothing.
function thrown(f: () => unknown): Error {
  try { f(); } catch (e) {
    expect(e).not.toBeInstanceOf(RangeError);
    return e as Error;
  }
  throw new Error('expected a throw');
}

describe(`tree depth limit (MAX_TREE_DEPTH = ${MAX_TREE_DEPTH})`, () => {
  it('is a named limit of 256', () => {
    expect(MAX_TREE_DEPTH).toBe(256);
  });

  describe(`a tree ${DEEP} levels deep gets a readable issue naming the depth, never a RangeError`, () => {
    const doc = makeDocument(chain(DEEP));

    it('validateDocument', () => {
      expect(validateDocument(doc)).toEqual([depthIssue]);
    });

    it('validateNames, for a document, an operation, an operation list and options.doc', () => {
      const shallow = makeDocument(chain(2, 's'));
      const op = { op: 'replace', id: 's2', node: chain(DEEP) };
      for (const f of [
        () => validateNames(doc),
        () => validateNames(op),
        () => validateNames([{ op: 'delete', id: 's2' }, op]),
        () => validateNames([{ op: 'delete', id: 's2' }], { doc }),
      ]) {
        const e = thrown(f);
        expect(e).toBeInstanceOf(ValidationError);
        expect((e as ValidationError).issues).toEqual([depthIssue]);
        expect(e.message).toContain(message);
      }
      expect(validateNames(shallow)).toEqual([]);
    });

    it('apply, on a deep document and with a deep node in the operation', () => {
      const a = thrown(() => apply(doc, { op: 'delete', id: 'd2' }));
      expect(a).toBeInstanceOf(OperationError);
      expect((a as OperationError).issues).toEqual([depthIssue]);

      const shallow = makeDocument({ id: 'root', type: 'seq', children: [{ id: 'x', type: 'atom', value: 'hh' }] });
      const b = thrown(() => apply(shallow, { op: 'insert', parentId: 'root', index: 0, node: chain(DEEP) }));
      expect(b).toBeInstanceOf(OperationError);
      expect((b as OperationError).issues).toEqual([depthIssue]);
      expect(b.message).toContain(message);
    });

    it('apply rejects an edit that pushes a tree past the limit', () => {
      const atMax = makeDocument(chain(MAX_TREE_DEPTH));
      const e = thrown(() => apply(atMax, { op: 'replace', id: `d${MAX_TREE_DEPTH}`, node: chain(2, 'n') }));
      expect(e).toBeInstanceOf(OperationError);
      expect((e as OperationError).issues).toEqual([{ nodeId: 'n2', field: '(node)', message }]);
    });

    it('query and queryNode', () => {
      for (const f of [() => query(doc.root, r(0), r(1)), () => queryNode(doc.root, { begin: r(0), end: r(1) })]) {
        const e = thrown(f);
        expect(e).toBeInstanceOf(ValidationError);
        expect((e as ValidationError).issues).toEqual([depthIssue]);
      }
    });

    it('walk and findNode', () => {
      expect([...walk(doc.root)]).toHaveLength(DEEP);
      expect(findNode(doc.root, `d${DEEP}`)?.type).toBe('atom');
    });
  });

  describe('a tree exactly at the limit still works', () => {
    const doc = makeDocument(chain(MAX_TREE_DEPTH));

    it('validates', () => {
      expect(validateDocument(doc)).toEqual([]);
      expect(validateNames(doc)).toEqual([]);
    });

    it('queries', () => {
      const events = query(doc.root, r(0), r(2));
      expect(events.map((e) => [e.value, e.nodeId, e.whole.begin.toString()])).toEqual([
        ['bd', `d${MAX_TREE_DEPTH}`, '0'], ['bd', `d${MAX_TREE_DEPTH}`, '1'],
      ]);
    });

    it('applies an edit', () => {
      const next = apply(doc, { op: 'set-param', id: `d${MAX_TREE_DEPTH}`, param: 'value', value: 'sd' });
      expect(query(next.root, r(0), r(1))[0].value).toBe('sd');
    });
  });
});
