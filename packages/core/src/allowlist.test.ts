import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { closest, levenshtein, validateNames } from './allowlist.ts';
import { buildAllowlist, serialiseAllowlist } from './allowlist-build.ts';
import { fixture } from './fixture.ts';
import { PARAMS } from './ops.ts';
import { schema } from './schema.ts';
import { makeDocument } from './tree.ts';

describe('allowlist.json', () => {
  it('is current with the schema and PARAMS (run npm run gen:allowlist -w @creamymusic/core)', () => {
    const committed = readFileSync(new URL('./allowlist.json', import.meta.url), 'utf8');
    expect(committed).toBe(serialiseAllowlist(buildAllowlist(schema, PARAMS)));
  });

  it('lists every node type, operation and param', () => {
    const a = buildAllowlist(schema, PARAMS);
    expect(a.nodeTypes).toHaveLength(19);
    expect(a.params.clip).toEqual(['span', 'ref', 'start', 'length']);
    expect(a.params.track).toEqual(['span']);
    expect(a.params.gain).toEqual(['span', 'amount']);
    expect(a.params.solo).toEqual(['span']);
    expect(a.params.arp).toEqual(['span', 'mode', 'octaves', 'rate', 'gate', 'seed']);
    expect(a.operations).toEqual(['insert', 'replace', 'set-param', 'move', 'delete']);
    expect(a.params.euclid).toEqual(['span', 'pulses', 'steps', 'rotation']);
  });

  it('refuses to build when PARAMS and the schema disagree', () => {
    expect(() => buildAllowlist(schema, { ...PARAMS, euclid: ['pulses', 'span'] })).toThrow(/params of "euclid" differ/);
  });
});

describe('levenshtein and closest', () => {
  it('counts edits', () => {
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('pulse', 'pulses')).toBe(1);
  });
  it('prefers a shared prefix', () => {
    expect(closest('sequence', ['atom', 'silence', 'seq'])).toBe('seq');
    expect(closest('insrt', ['insert', 'replace'])).toBe('insert');
  });
});

describe('validateNames', () => {
  it('finds exactly one issue per invented name (4 node types, 3 operations, 3 params)', () => {
    const doc = makeDocument({
      id: 'root', type: 'stack', children: [
        { id: 'n1', type: 'sequnce', children: [{ id: 'a1', type: 'atom', value: 'bd' }] },
        { id: 'n2', type: 'euclidean', pulses: 3, steps: 8, rotation: 0, child: { id: 'a2', type: 'atom', value: 'hh' } },
        { id: 'n3', type: 'fast', factor: '2', child: { id: 'n4', type: 'reverse', child: { id: 'a3', type: 'atom', value: 'sd' } } },
        { id: 'n5', type: 'silense' },
        { id: 'e1', type: 'euclid', pulse: 3, steps: 8, rotation: 0, child: { id: 'a4', type: 'atom', value: 'lt' } },
        { id: 'd1', type: 'degrade', amount: '1/2', seed: 0, probability: '1/2', child: { id: 'a5', type: 'atom', value: 'ht' } },
      ],
    } as never);
    const docIssues = validateNames(doc);
    expect(docIssues.map((i) => i.message)).toEqual([
      'unknown node type "sequnce" at /root/children/0; did you mean "seq"?',
      'unknown node type "euclidean" at /root/children/1; did you mean "euclid"?',
      'unknown node type "reverse" at /root/children/2/child; did you mean "rev"?',
      'unknown node type "silense" at /root/children/3; did you mean "silence"?',
      'unknown param "pulse" for euclid at /root/children/4/pulse; did you mean "pulses"?',
      'unknown param "probability" for degrade at /root/children/5/probability; did you mean "amount"?',
    ]);

    const ops = [
      { op: 'insrt', parentId: 'root', index: 0, node: { id: 'x1', type: 'atom', value: 'bd' } },
      { op: 'set-parameter', id: 'e1', param: 'pulses', value: 5 },
      { op: 'delte', id: 'a1' },
      { op: 'set-param', id: 'e1', param: 'rotate', value: 1 },
    ];
    const opIssues = validateNames(ops, { doc: fixture() });
    expect(opIssues.map((i) => i.message)).toEqual([
      'unknown operation "insrt" at /0/op; did you mean "insert"?',
      'unknown operation "set-parameter" at /1/op; did you mean "set-param"?',
      'unknown operation "delte" at /2/op; did you mean "delete"?',
      'unknown param "rotate" for euclid at /3/param; did you mean "rotation"?',
    ]);

    const all = [...docIssues, ...opIssues];
    expect(all).toHaveLength(10);
    expect(all.filter((i) => i.kind === 'node type')).toHaveLength(4);
    expect(all.filter((i) => i.kind === 'operation')).toHaveLength(3);
    expect(all.filter((i) => i.kind === 'param')).toHaveLength(3);
    expect(all[0]).toMatchObject({ nodeId: 'n1', field: 'type', name: 'sequnce', path: '/root/children/0', suggestion: 'seq' });
  });

  it('checks transforms, operation fields, nodes inside operations and document keys', () => {
    expect(validateNames({ op: 'insert', parent: 'q1', index: 0, node: { id: 'x', type: 'atm', value: 1 } }).map((i) => i.message)).toEqual([
      'unknown field "parent" for insert at /parent; did you mean "parentId"?',
      'unknown node type "atm" at /node; did you mean "atom"?',
    ]);
    const doc = { ...makeDocument({ id: 'v', type: 'every', n: 2, transform: { op: 'fsat', factor: '2' } as never, child: { id: 'a', type: 'atom', value: 1 } }), versoin: 1 };
    expect(validateNames(doc).map((i) => i.message)).toEqual([
      'unknown field "versoin" for the document at /versoin; did you mean "version"?',
      'unknown transform "fsat" at /root/transform/op; did you mean "fast"?',
    ]);
  });

  it('checks set-param against all params when no document is given', () => {
    expect(validateNames([{ op: 'set-param', id: 'zz', param: 'pulses', value: 1 }])).toEqual([]);
    expect(validateNames([{ op: 'set-param', id: 'zz', param: 'speed', value: 1 }])[0].message).toMatch(/^unknown param "speed" at \/0\/param; did you mean "/);
  });

  it('passes the core fixture', () => {
    expect(validateNames(fixture())).toEqual([]);
  });
});
