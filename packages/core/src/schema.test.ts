import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { fixture } from './fixture.ts';
import { query } from './query.ts';
import { r } from './rational.ts';
import { load, schema, serialise, validateDocument } from './schema.ts';
import { SCHEMA_ID, type PatternDocument } from './tree.ts';

const events = (doc: PatternDocument) => JSON.stringify(query(doc.root, r(0), r(8)));

describe('pattern tree schema v1', () => {
  it('is itself valid JSON Schema 2020-12', () => {
    const meta = new Ajv2020({ strict: true, allowUnionTypes: true });
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(meta.validateSchema(schema)).toBe(true);
    expect(meta.errors).toBeNull();
    expect(() => meta.compile(schema)).not.toThrow();
  });

  it('carries a versioned $id', () => {
    expect(schema.$id).toBe(SCHEMA_ID);
    expect(schema.$id).toMatch(/\/v1$/);
  });

  it('defines every node type, source spans and the five operations', () => {
    for (const t of ['atom', 'silence', 'seq', 'stack', 'alternate', 'euclid', 'fast', 'slow', 'rev', 'every', 'degrade']) {
      expect(schema.$defs).toHaveProperty(t);
      expect(schema.$defs[t as 'atom'].properties).toHaveProperty('span');
    }
    for (const op of ['insert', 'replace', 'set-param', 'move', 'delete']) expect(schema.$defs).toHaveProperty(`op-${op}`);
  });

  it('accepts the fixture', () => {
    expect(validateDocument(fixture())).toEqual([]);
  });

  it('rejects bad documents and names the node and field', () => {
    const bad = (mutate: (d: any) => void) => {
      const d: any = fixture();
      mutate(d);
      return validateDocument(d);
    };
    expect(bad((d) => { d.root.children[1].factor = 2; })).toContainEqual(expect.objectContaining({ nodeId: 'f1', field: 'factor' }));
    expect(bad((d) => { d.root.children[1].factor = '0'; })).toContainEqual(expect.objectContaining({ nodeId: 'f1', field: 'factor' }));
    expect(bad((d) => { d.root.children[0].children[1].pulses = 9; })).toContainEqual(expect.objectContaining({ nodeId: 'e1', field: 'pulses' }));
    expect(bad((d) => { d.root.children[0].children[0].colour = 'red'; })).toContainEqual(expect.objectContaining({ nodeId: 'a1', field: 'colour' }));
    expect(bad((d) => { delete d.root.children[0].children[0].value; })).toContainEqual(expect.objectContaining({ nodeId: 'a1', field: 'value' }));
    expect(bad((d) => { d.root.children[0].children[0].id = 'a2'; })).toContainEqual(expect.objectContaining({ nodeId: 'a2', field: 'id' }));
    expect(bad((d) => { d.root.children[1].child.weights = ['1']; })).toContainEqual(expect.objectContaining({ nodeId: 'q2', field: 'weights' }));
    expect(bad((d) => { d.root.children[0].span = { start: 5, end: 1 }; })).toContainEqual(expect.objectContaining({ nodeId: 'q1', field: 'span' }));
    expect(bad((d) => { d.root.children[0].type = 'loop'; })).not.toEqual([]);
    expect(bad((d) => { d.version = 2; })).not.toEqual([]);
  });

  it('serialise then load gives the same tree and the same events over 8 cycles', () => {
    const doc = fixture();
    const loaded = load(serialise(doc));
    expect(loaded).toEqual(doc);
    expect(query(loaded.root, r(0), r(8)).length).toBeGreaterThan(50);
    expect(events(loaded)).toBe(events(doc));
  });

  it('load throws on an invalid document', () => {
    expect(() => load('{"version":1,"root":{"id":"x","type":"fast","factor":"2"}}')).toThrow(/node x, field child/);
  });
});
