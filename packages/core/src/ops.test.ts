import { describe, expect, it } from 'vitest';
import { fixture } from './fixture.ts';
import { apply, applyAll, OperationError, type Operation } from './ops.ts';
import { query } from './query.ts';
import { r } from './rational.ts';
import { load, serialise, validateDocument } from './schema.ts';
import { findNode, walk, type PatternDocument, type PatternNode } from './tree.ts';

/** A node's own fields, without its subtree. */
const own = (n: PatternNode) => {
  const { children: _c, child: _k, ...rest } = n as PatternNode & { children?: unknown; child?: unknown };
  return rest;
};
const nodes = (doc: PatternDocument) => new Map([...walk(doc.root)].map(({ node }) => [node.id, node]));
const subtreeIds = (doc: PatternDocument, id: string) => [...walk(findNode(doc.root, id)!)].map(({ node }) => node.id);
const events = (doc: PatternDocument) => JSON.stringify(query(doc.root, r(0), r(8)));

/** Valid operations, with the node ids each one targets (whose own fields or presence may change). */
const VALID: { name: string; op: Operation; targets: (doc: PatternDocument) => string[] }[] = [
  { name: 'insert an atom into a seq', op: { op: 'insert', parentId: 'q1', index: 1, node: { id: 'n1', type: 'atom', value: 'sd', span: { start: 3, end: 5 } } }, targets: () => ['q1'] },
  { name: 'insert at the end of a weighted seq', op: { op: 'insert', parentId: 'q2', index: 2, node: { id: 'n2', type: 'silence' }, weight: '1/2' }, targets: () => ['q2'] },
  { name: 'insert a subtree into the root stack', op: { op: 'insert', parentId: 's0', index: 0, node: { id: 'n3', type: 'fast', factor: '4', child: { id: 'n4', type: 'atom', value: 'hh' } } }, targets: () => ['s0'] },
  { name: 'replace an atom', op: { op: 'replace', id: 'a1', node: { id: 'a1', type: 'atom', value: 'kick' } }, targets: () => ['a1'] },
  { name: 'replace a subtree, reusing its ids', op: { op: 'replace', id: 'sl1', node: { id: 'sl1', type: 'fast', factor: '2', child: { id: 'a6', type: 'atom', value: 'sn' } } }, targets: (d) => subtreeIds(d, 'sl1') },
  { name: 'replace the root', op: { op: 'replace', id: 's0', node: { id: 'root2', type: 'atom', value: 'bd' } }, targets: (d) => subtreeIds(d, 's0') },
  { name: 'set an atom value', op: { op: 'set-param', id: 'a1', param: 'value', value: 'sd' }, targets: () => ['a1'] },
  { name: 'set euclid pulses', op: { op: 'set-param', id: 'e1', param: 'pulses', value: 5 }, targets: () => ['e1'] },
  { name: 'set euclid rotation', op: { op: 'set-param', id: 'e1', param: 'rotation', value: -2 }, targets: () => ['e1'] },
  { name: 'set a fast factor', op: { op: 'set-param', id: 'f1', param: 'factor', value: '3/2' }, targets: () => ['f1'] },
  { name: 'set seq weights', op: { op: 'set-param', id: 'q2', param: 'weights', value: ['3', '1'] }, targets: () => ['q2'] },
  { name: 'set every n', op: { op: 'set-param', id: 'v1', param: 'n', value: 2 }, targets: () => ['v1'] },
  { name: 'set an every transform', op: { op: 'set-param', id: 'v1', param: 'transform', value: { op: 'fast', factor: '2' } }, targets: () => ['v1'] },
  { name: 'set a source span', op: { op: 'set-param', id: 'z1', param: 'span', value: { start: 7, end: 8 } }, targets: () => ['z1'] },
  { name: 'move within a seq', op: { op: 'move', id: 'a1', parentId: 'q1', index: 2 }, targets: () => ['a1', 'q1'] },
  { name: 'move from a weighted seq to a stack', op: { op: 'move', id: 'a5', parentId: 's0', index: 4 }, targets: () => ['a5', 'q2', 's0'] },
  { name: 'move a subtree into an alternate', op: { op: 'move', id: 'e1', parentId: 'alt1', index: 0 }, targets: () => ['e1', 'q1', 'alt1'] },
  { name: 'delete an atom', op: { op: 'delete', id: 'a4' }, targets: () => ['a4', 'alt1'] },
  { name: 'delete from a weighted seq', op: { op: 'delete', id: 'a5' }, targets: () => ['a5', 'q2'] },
  { name: 'delete a subtree', op: { op: 'delete', id: 'r1' }, targets: (d) => [...subtreeIds(d, 'r1'), 's0'] },
];

describe('valid operations', () => {
  for (const { name, op, targets } of VALID) {
    it(`${name}: keeps the tree valid, leaves the input alone, keeps untargeted ids`, () => {
      const before = fixture();
      const after = apply(before, op);
      expect(validateDocument(after)).toEqual([]);
      expect(before).toEqual(fixture());

      const touched = new Set(targets(before));
      const afterNodes = nodes(after);
      for (const [id, node] of nodes(before)) {
        if (touched.has(id)) continue;
        expect(afterNodes.get(id), `node ${id} after ${op.op}`).toBeDefined();
        expect(own(afterNodes.get(id)!)).toEqual(own(node));
      }
    });
  }

  it('applies what it says', () => {
    const d = fixture();
    expect((findNode(apply(d, VALID[0].op).root, 'q1') as any).children.map((c: PatternNode) => c.id)).toEqual(['a1', 'n1', 'e1', 'alt1']);
    expect((findNode(apply(d, VALID[1].op).root, 'q2') as any).weights).toEqual(['1', '2', '1/2']);
    expect((findNode(apply(d, VALID[14].op).root, 'q1') as any).children.map((c: PatternNode) => c.id)).toEqual(['e1', 'alt1', 'a1']);
    const moved = apply(d, VALID[15].op);
    expect((findNode(moved.root, 'q2') as any).weights).toEqual(['2']);
    expect((moved.root as any).children.at(-1).id).toBe('a5');
    expect((findNode(apply(d, VALID[18].op).root, 'q2') as any).weights).toEqual(['2']);
    expect(apply(d, VALID[5].op).root).toEqual({ id: 'root2', type: 'atom', value: 'bd' });
  });

  it('changes the events only where it should', () => {
    const d = fixture();
    const sped = apply(d, { op: 'set-param', id: 'f1', param: 'factor', value: '4' });
    const count = (doc: PatternDocument, nodeId: string) => query(doc.root, r(0), r(8)).filter((e) => e.nodeId === nodeId).length;
    expect(count(sped, 'a5')).toBe(2 * count(d, 'a5'));
    expect(count(sped, 'a1')).toBe(count(d, 'a1'));
  });

  it('chains operations, and the result survives serialise then load with the same events over 8 cycles', () => {
    // Skip the root replace, which discards everything, and the weights set, which no longer fits q2 after the insert.
    const skip = ['replace the root', 'set seq weights'];
    const doc = applyAll(fixture(), VALID.filter(({ name }) => !skip.includes(name)).map((v) => v.op));
    expect(validateDocument(doc)).toEqual([]);
    const loaded = load(serialise(doc));
    expect(loaded).toEqual(doc);
    expect(events(loaded)).toBe(events(doc));
  });
});

describe('invalid operations are rejected, naming the node id and the field', () => {
  const CASES: { name: string; op: unknown; nodeId: string; field: string; before?: Operation[] }[] = [
    { name: 'insert into an unknown parent', op: { op: 'insert', parentId: 'nope', index: 0, node: { id: 'n1', type: 'silence' } }, nodeId: 'nope', field: 'parentId' },
    { name: 'replace an unknown node', op: { op: 'replace', id: 'ghost', node: { id: 'n1', type: 'silence' } }, nodeId: 'ghost', field: 'id' },
    { name: 'set-param on an unknown node', op: { op: 'set-param', id: 'ghost', param: 'value', value: 'x' }, nodeId: 'ghost', field: 'id' },
    { name: 'move an unknown node', op: { op: 'move', id: 'ghost', parentId: 'q1', index: 0 }, nodeId: 'ghost', field: 'id' },
    { name: 'move to an unknown parent', op: { op: 'move', id: 'a1', parentId: 'nope', index: 0 }, nodeId: 'nope', field: 'parentId' },
    { name: 'delete an unknown node', op: { op: 'delete', id: 'ghost' }, nodeId: 'ghost', field: 'id' },
    { name: 'factor as a number', op: { op: 'set-param', id: 'f1', param: 'factor', value: 2 }, nodeId: 'f1', field: 'factor' },
    { name: 'factor of zero', op: { op: 'set-param', id: 'f1', param: 'factor', value: '0' }, nodeId: 'f1', field: 'factor' },
    { name: 'pulses as a string', op: { op: 'set-param', id: 'e1', param: 'pulses', value: 'three' }, nodeId: 'e1', field: 'pulses' },
    { name: 'pulses above steps', op: { op: 'set-param', id: 'e1', param: 'pulses', value: 9 }, nodeId: 'e1', field: 'pulses' },
    { name: 'steps as a fraction', op: { op: 'set-param', id: 'e1', param: 'steps', value: 8.5 }, nodeId: 'e1', field: 'steps' },
    { name: 'atom value as an object', op: { op: 'set-param', id: 'a1', param: 'value', value: { note: 'c' } }, nodeId: 'a1', field: 'value' },
    { name: 'weights of the wrong length', op: { op: 'set-param', id: 'q2', param: 'weights', value: ['1'] }, nodeId: 'q2', field: 'weights' },
    { name: 'a param the node type lacks', op: { op: 'set-param', id: 'a1', param: 'factor', value: '2' }, nodeId: 'a1', field: 'factor' },
    { name: 'an unknown param', op: { op: 'set-param', id: 'a1', param: 'colour', value: 'red' }, nodeId: 'a1', field: 'param' },
    { name: 'a bad transform', op: { op: 'set-param', id: 'v1', param: 'transform', value: { op: 'fast' } }, nodeId: 'v1', field: 'transform.factor' },
    { name: 'delete the root', op: { op: 'delete', id: 's0' }, nodeId: 's0', field: 'id' },
    { name: 'move the root', op: { op: 'move', id: 's0', parentId: 'q1', index: 0 }, nodeId: 's0', field: 'id' },
    { name: 'delete the only child of a fast', op: { op: 'delete', id: 'q2' }, nodeId: 'f1', field: 'child' },
    { name: 'delete the child of a euclid', op: { op: 'delete', id: 'a2' }, nodeId: 'e1', field: 'child' },
    { name: 'delete the last child of a list', op: { op: 'delete', id: 'a9' }, nodeId: 'q4', field: 'children', before: [{ op: 'delete', id: 'a7' }] },
    { name: 'move the last child out of a list', op: { op: 'move', id: 'a9', parentId: 's0', index: 0 }, nodeId: 'q4', field: 'children', before: [{ op: 'delete', id: 'a7' }] },
    { name: 'move a node into its own subtree', op: { op: 'move', id: 'q1', parentId: 'alt1', index: 0 }, nodeId: 'q1', field: 'parentId' },
    { name: 'move into a non-list node', op: { op: 'move', id: 'a1', parentId: 'f1', index: 0 }, nodeId: 'f1', field: 'parentId' },
    { name: 'insert into a non-list node', op: { op: 'insert', parentId: 'a1', index: 0, node: { id: 'n1', type: 'silence' } }, nodeId: 'a1', field: 'parentId' },
    { name: 'insert past the end', op: { op: 'insert', parentId: 'q1', index: 9, node: { id: 'n1', type: 'silence' } }, nodeId: 'q1', field: 'index' },
    { name: 'insert a duplicate id', op: { op: 'insert', parentId: 'q1', index: 0, node: { id: 'a3', type: 'silence' } }, nodeId: 'a3', field: 'id' },
    { name: 'replace with an id used elsewhere', op: { op: 'replace', id: 'a1', node: { id: 'a2', type: 'silence' } }, nodeId: 'a2', field: 'id' },
    { name: 'insert a malformed node', op: { op: 'insert', parentId: 'q1', index: 0, node: { id: 'n1', type: 'fast', factor: '2' } }, nodeId: 'n1', field: 'child' },
    { name: 'a negative index', op: { op: 'insert', parentId: 'q1', index: -1, node: { id: 'n1', type: 'silence' } }, nodeId: 'q1', field: 'index' },
    { name: 'an unknown operation', op: { op: 'explode', id: 'a1' }, nodeId: 'a1', field: 'op' },
  ];

  for (const { name, op, nodeId, field, before: setup = [] } of CASES) {
    it(name, () => {
      const before = applyAll(fixture(), setup);
      const snapshot = structuredClone(before);
      let error: unknown;
      try { apply(before, op as Operation); } catch (e) { error = e; }
      expect(error).toBeInstanceOf(OperationError);
      const e = error as OperationError;
      expect({ nodeId: e.nodeId, field: e.field }).toEqual({ nodeId, field });
      expect(e.message).toContain(`node ${nodeId}`);
      expect(e.message).toContain(`field ${field}`);
      expect(before).toEqual(snapshot);
    });
  }
});
