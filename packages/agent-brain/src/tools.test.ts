import { describe, expect, it } from 'vitest';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { makeDocument, operationIssues, schema as treeSchema, validateDocument } from '@creamymusic/core';
import { applyOperationSchema, runTool, tools } from './index.ts';
import { beat, fakeHost } from './fake-host.test-util.ts';

const TOOL_NAMES = ['get_tree', 'apply_operation', 'render', 'play', 'stop', 'set_tempo', 'list_samples', 'explain_events'];

describe('tool schemas', () => {
  it('exports the eight tools, each with a name, a description and an object schema', () => {
    expect(tools.map((t) => t.name)).toEqual(TOOL_NAMES);
    for (const t of tools) {
      expect(t.name).toMatch(/^[a-z_]{1,64}$/);
      expect(t.description.length).toBeGreaterThan(10);
      expect(t.inputSchema.type).toBe('object');
    }
  });

  it('every tool schema passes the JSON Schema 2020-12 meta-schema and compiles in strict mode', () => {
    const ajv = new Ajv2020({ strict: true, allowUnionTypes: true });
    for (const t of tools) {
      expect(ajv.validateSchema(t.inputSchema), `${t.name}: ${ajv.errorsText(ajv.errors)}`).toBe(true);
      expect(() => new Ajv2020({ strict: true, allowUnionTypes: true }).compile(t.inputSchema), t.name).not.toThrow();
    }
  });

  it('derives the apply-operation schema from the core operation schema instead of copying it', () => {
    // The very same $defs object, not a copy: a schema change in core reaches the tool with nothing to sync.
    expect(applyOperationSchema.$defs).toBe(treeSchema.$defs);
    const operation = (applyOperationSchema.properties as Record<string, { $ref: string }>).operation;
    const resolved = operation.$ref.replace('#/$defs/', '');
    expect((applyOperationSchema.$defs as Record<string, unknown>)[resolved]).toEqual(treeSchema.$defs.operation);
    expect(resolved).toBe('operation');
  });

  it('accepts and rejects exactly the operations the core operation check does', () => {
    const check = new Ajv2020({ strict: true, allowUnionTypes: true }).compile(applyOperationSchema);
    const ops: unknown[] = [
      { op: 'delete', id: 'a1' },
      { op: 'set-param', id: 'a1', param: 'value', value: 'sd' },
      { op: 'insert', parentId: 'q1', index: 0, node: { id: 'n1', type: 'atom', value: 'cp' } },
      { op: 'move', id: 'a1', parentId: 'q1', index: 1 },
      { op: 'replace', id: 'a2', node: { id: 'n2', type: 'silence' } },
      { op: 'remove', id: 'a1' },
      { op: 'delete' },
      { op: 'insert', parentId: 'q1', index: -1, node: { id: 'n1', type: 'atom', value: 'cp' } },
      { op: 'replace', id: 'a2', node: { id: 'n2', type: 'sequence', children: [] } },
      { op: 'set-param', id: 'a1', param: 'factor', value: 2 },
    ];
    for (const op of ops) expect(check({ operation: op }), JSON.stringify(op)).toBe(operationIssues(op).length === 0);
  });
});

describe('tool calls', () => {
  it('applies a valid operation by node id and hands the host the new song', async () => {
    const host = fakeHost();
    const result = await runTool('apply_operation', { operation: { op: 'set-param', id: 'a2', param: 'value', value: 'sd' } }, host);
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.content).applied).toBe('set-param');
    expect(host.doc.root).toMatchObject({ children: [{ value: 'bd' }, { id: 'a2', value: 'sd' }] });
    expect(validateDocument(host.doc)).toEqual([]);
  });

  it('returns a readable error and never throws for 10 invalid calls, leaving the song unchanged', async () => {
    const host = fakeHost();
    const before = structuredClone(host.doc);
    const calls: [string, unknown, RegExp][] = [
      ['apply_operation', { operation: { op: 'remove', id: 'a1' } }, /unknown operation "remove" at \/op; did you mean "move"\?/],
      ['apply_operation', { operation: { op: 'replace', id: 'a1', node: { id: 'n1', type: 'sequence', children: [] } } }, /unknown node type "sequence".*did you mean "seq"/],
      ['apply_operation', { operation: { op: 'set-param', id: 'a1', param: 'pitch', value: 3 } }, /unknown param "pitch" for atom/],
      ['apply_operation', { operation: { op: 'delete', id: 'nope' } }, /node nope, field id: no node with this id/],
      ['apply_operation', { operation: { op: 'delete' } }, /must have required property 'id'/],
      ['apply_operation', { operation: { op: 'insert', parentId: 'q1', index: 9, node: { id: 'n1', type: 'atom', value: 'cp' } } }, /node q1, field index: must be in 0\.\.2/],
      ['apply_operation', { operation: { op: 'insert', parentId: 'q1', index: 0, node: { id: 'a1', type: 'atom', value: 'cp' } } }, /node a1, field id: id is already used/],
      ['apply_operation', { operation: { op: 'delete', id: 'q1' } }, /the root cannot be deleted/],
      ['apply_operation', { operaton: { op: 'delete', id: 'a1' } }, /needs an "operation" object/],
      ['set_tempo', { cps: -1 }, /cps must be a number from 0\.05 to 4/],
    ];
    expect(calls).toHaveLength(10);
    for (const [name, input, message] of calls) {
      const result = await runTool(name, input, host);
      expect(result.isError, JSON.stringify(input)).toBe(true);
      expect(result.content).toMatch(/^Error: /);
      expect(result.content).toMatch(message);
      expect(result.content).not.toMatch(/\[object |at .*\.ts:\d+/);
    }
    expect(host.doc).toEqual(before);
    expect(host.actions).toEqual([]);
  });

  it('turns unknown tools, bad argument types, extra arguments and host failures into errors too', async () => {
    const host = fakeHost();
    expect((await runTool('delete_everything', {}, host)).content).toMatch(/there is no tool "delete_everything". The tools are: get_tree/);
    expect((await runTool('play', 'now', host)).content).toMatch(/play takes a JSON object/);
    expect((await runTool('play', { loud: true }, host)).content).toMatch(/play has no argument "loud"; it takes no arguments/);
    expect((await runTool('render', { cycles: 99 }, host)).content).toMatch(/cycles must be a whole number from 1 to 16/);
    const deep = { op: 'replace', id: 'a1', node: { id: 'd0', type: 'rev', child: {} as Record<string, unknown> } };
    let cursor = deep.node.child;
    for (let i = 1; i < 300; i++) cursor = Object.assign(cursor, { id: `d${i}`, type: 'rev', child: {} }).child as Record<string, unknown>;
    Object.assign(cursor, { id: 'leaf', type: 'atom', value: 'bd' });
    expect((await runTool('apply_operation', { operation: deep }, host)).content).toMatch(/more than 256 levels deep/);
    const broken = { ...host, play: () => { throw new Error('audio device lost'); } };
    expect(await runTool('play', {}, broken)).toEqual({ isError: true, content: 'Error: play failed: audio device lost' });
  });

  it('delegates play, stop, tempo and the sample list to the host', async () => {
    const host = fakeHost();
    expect(await runTool('play', {}, host)).toEqual({ isError: false, content: '{"playing":true}' });
    expect(await runTool('set_tempo', { cps: 0.75 }, host)).toEqual({ isError: false, content: '{"cps":0.75}' });
    expect(await runTool('stop', undefined, host)).toEqual({ isError: false, content: '{"playing":false}' });
    expect(host.actions).toEqual(['play', 'tempo 0.75', 'stop']);
    expect(JSON.parse((await runTool('list_samples', {}, host)).content).samples).toEqual([{ name: 'bd', variants: 4 }, { name: 'hh', variants: 2 }]);
    expect(JSON.parse((await runTool('get_tree', {}, host)).content)).toEqual(beat());
  });

  it('explains events by node id with exact times', async () => {
    const result = JSON.parse((await runTool('explain_events', { cycles: 2 }, fakeHost())).content);
    expect(result.events).toEqual([
      { nodeId: 'a1', value: 'bd', begin: '0', end: '1/2' },
      { nodeId: 'a2', value: 'hh', begin: '1/2', end: '1' },
      { nodeId: 'a1', value: 'bd', begin: '1', end: '3/2' },
      { nodeId: 'a2', value: 'hh', begin: '3/2', end: '2' },
    ]);
    expect(result.summary).toMatchObject({ events: 4, density: 2, key: null, register: null });
  });

  it('renders offline at the host tempo and reports level and brightness', async () => {
    const host = fakeHost(makeDocument({ id: 'q1', type: 'seq', children: [{ id: 'n1', type: 'atom', value: 'c3' }, { id: 'n2', type: 'atom', value: 'e3' }] }));
    host.cps = 1;
    const result = JSON.parse((await runTool('render', { cycles: 1 }, host)).content);
    expect(result).toMatchObject({ cycles: 1, cps: 1, seconds: 1, silent: false });
    expect(result.peakDb).toBeLessThanOrEqual(0);
    expect(result.rmsDb).toBeLessThan(result.peakDb);
  });
});
