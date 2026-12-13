import { describe, expect, it } from 'vitest';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { makeDocument, operationIssues, schema as treeSchema, validateDocument } from '@creamymusic/core';
import { applyOperationSchema, runTool, tools } from './index.ts';
import { createWebPlatform } from '@creamymusic/platform';
import { beat, fakeHost } from './fake-host.test-util.ts';
import { sampleList } from '@creamymusic/audio-engine';
import { FakeMidiPort, fakeMidiAccess, plugOutput } from '../../platform/src/fakes.test-util.ts';

const TOOL_NAMES = [
  'get_tree', 'apply_operation', 'render', 'play', 'stop', 'set_tempo', 'list_samples', 'explain_events', 'list_midi_outputs', 'send_midi_note',
  'send_midi_all_notes_off',
];

describe('tool schemas', () => {
  it('exports the eleven tools, each with a name, a description and an object schema', () => {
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

  it('list_samples reports each rooted sound\'s root as a MIDI number and note name, and none for the rest (B-163)', async () => {
    const index = {
      counts: { bd: 2, flbass: 2, sub: 1, pad: 2 }, gains: {},
      roots: { 'flbass:0': 36, 'flbass:1': 48, 'sub:0': 36, 'pad:0': 61, 'pad:1': 61 },
    };
    const host = { ...fakeHost(), listSamples: () => sampleList(index) };
    expect(JSON.parse((await runTool('list_samples', {}, host)).content).samples).toEqual([
      { name: 'bd', variants: 2 },
      { name: 'flbass', variants: 2, root: [{ midi: 36, note: 'C2' }, { midi: 48, note: 'C3' }] },
      { name: 'sub', variants: 1, root: { midi: 36, note: 'C2' } },
      { name: 'pad', variants: 2, root: { midi: 61, note: 'C#4' } },
    ]);
    // A sound with one rooted file and one at C4 lists both, by variant.
    expect(sampleList({ counts: { b: 2 }, gains: {}, roots: { 'b:1': 48 } })).toEqual([
      { name: 'b', variants: 2, root: [{ midi: 60, note: 'C4' }, { midi: 48, note: 'C3' }] },
    ]);
    expect(sampleList({ counts: { bd: 1 }, gains: {} })).toEqual([{ name: 'bd', variants: 1 }]);
    expect(tools.find((t) => t.name === 'list_samples')!.description).toMatch(/C4 = 60/);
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

describe('MIDI tools (B-151)', () => {
  // The platform's own web MIDI layer over a fake MIDIAccess, as the studio host wires it.
  function midiHost() {
    const synth = new FakeMidiPort('out-1', 'Fake synth');
    const drums = new FakeMidiPort('out-2', 'Fake drums', 'Test');
    const access = fakeMidiAccess([], [synth, drums]);
    const platform = createWebPlatform({ navigator: { requestMIDIAccess: async () => access } });
    return { host: { ...fakeHost(), midi: () => platform.midi.connect() }, access, synth, drums };
  }

  it('lists the connected outputs by id', async () => {
    const { host, access, drums } = midiHost();
    expect(JSON.parse((await runTool('list_midi_outputs', {}, host)).content)).toEqual({
      outputs: [{ id: 'out-1', name: 'Fake synth', manufacturer: 'Fake' }, { id: 'out-2', name: 'Fake drums', manufacturer: 'Test' }],
    });
    plugOutput(access, drums, false);
    expect(JSON.parse((await runTool('list_midi_outputs', {}, host)).content).outputs.map((o: { id: string }) => o.id)).toEqual(['out-1']);
  });

  it('sends a note-on and the matching note-off a duration later to the chosen output only', async () => {
    const { host, synth, drums } = midiHost();
    const result = await runTool('send_midi_note', { output: 'out-1', note: 64, velocity: 90, duration: 0.25 }, host);
    expect(result).toEqual({ isError: false, content: '{"output":"out-1","note":64,"velocity":90,"duration":0.25,"channel":1}' });
    expect(synth.sent.map((s) => s.data)).toEqual([[0x90, 64, 90], [0x80, 64, 0]]);
    expect(synth.sent[1].timestamp! - synth.sent[0].timestamp!).toBeCloseTo(250, 6);
    expect(drums.sent).toEqual([]);
    await runTool('send_midi_note', { output: 'out-2', note: 36 }, host);
    expect(drums.sent.map((s) => s.data)).toEqual([[0x90, 36, 100], [0x80, 36, 0]]);
    expect(drums.sent[1].timestamp! - drums.sent[0].timestamp!).toBeCloseTo(500, 6);
  });

  it('plays on the chosen channel 1..16 (B-164)', async () => {
    const { host, synth } = midiHost();
    const result = await runTool('send_midi_note', { output: 'out-1', note: 60, channel: 10 }, host);
    expect(JSON.parse(result.content)).toEqual({ output: 'out-1', note: 60, velocity: 100, duration: 0.5, channel: 10 });
    await runTool('send_midi_note', { output: 'out-1', note: 61, channel: 16 }, host);
    expect(synth.sent.map((s) => s.data)).toEqual([[0x99, 60, 100], [0x89, 60, 0], [0x9f, 61, 100], [0x8f, 61, 0]]);
  });

  it('sends all-notes-off (CC123) on one channel, or on all 16 without one, to the chosen output only (B-164)', async () => {
    const { host, synth, drums } = midiHost();
    expect(await runTool('send_midi_all_notes_off', { output: 'out-2', channel: 3 }, host)).toEqual({
      isError: false, content: '{"output":"out-2","channels":[3]}',
    });
    expect(drums.sent.map((s) => s.data)).toEqual([[0xb2, 123, 0]]);
    expect(JSON.parse((await runTool('send_midi_all_notes_off', { output: 'out-1' }, host)).content).channels).toHaveLength(16);
    expect(synth.sent.map((s) => s.data)).toEqual(Array.from({ length: 16 }, (_, i) => [0xb0 + i, 123, 0]));
    expect(drums.sent).toHaveLength(1);
  });

  it('answers an unknown or unplugged output id, no output, bad values and no MIDI with an error naming the problem', async () => {
    const { host, access, synth, drums } = midiHost();
    expect(await runTool('send_midi_note', { output: 'out-9', note: 60 }, host)).toEqual({
      isError: true,
      content: 'Error: there is no connected MIDI output with id "out-9"; the outputs are: "out-1" (Fake synth), "out-2" (Fake drums)',
    });
    plugOutput(access, drums, false);
    expect((await runTool('send_midi_note', { output: 'out-2', note: 60 }, host)).content)
      .toBe('Error: there is no connected MIDI output with id "out-2"; the outputs are: "out-1" (Fake synth)');
    plugOutput(access, synth, false);
    expect((await runTool('send_midi_note', { output: 'out-1', note: 60 }, host)).content)
      .toBe('Error: there is no connected MIDI output with id "out-1"; there are no MIDI outputs');
    expect((await runTool('send_midi_note', { note: 60 }, host)).content).toMatch(/^Error: send_midi_note needs an "output" id from list_midi_outputs/);
    expect((await runTool('send_midi_note', { output: 'out-1', note: 128 }, host)).content).toMatch(/note must be a whole number from 0 to 127, got 128/);
    expect((await runTool('send_midi_note', { output: 'out-1', note: 60, velocity: 0 }, host)).content).toMatch(/velocity must be a whole number from 1 to 127/);
    expect((await runTool('send_midi_note', { output: 'out-1', note: 60, duration: 0 }, host)).content).toMatch(/duration must be a number of seconds above 0/);
    for (const channel of [0, 17, 1.5, '2']) {
      expect((await runTool('send_midi_note', { output: 'out-1', note: 60, channel }, host)).content)
        .toBe(`Error: channel must be a whole number from 1 to 16, got ${JSON.stringify(channel)}`);
      expect((await runTool('send_midi_all_notes_off', { output: 'out-1', channel }, host)).content)
        .toBe(`Error: channel must be a whole number from 1 to 16, got ${JSON.stringify(channel)}`);
    }
    expect((await runTool('send_midi_all_notes_off', {}, host)).content).toMatch(/^Error: send_midi_all_notes_off needs an "output" id/);
    expect((await runTool('send_midi_all_notes_off', { output: 'out-9' }, host)).content).toMatch(/^Error: there is no connected MIDI output with id "out-9"/);
    expect(synth.sent).toEqual([]);
    expect(drums.sent).toEqual([]);
    expect(await runTool('list_midi_outputs', {}, fakeHost())).toEqual({
      isError: true, content: 'Error: there is no MIDI here, so no MIDI output can be listed or played',
    });
    const blocked = { ...fakeHost(), midi: () => createWebPlatform({ navigator: {} }).midi.connect() };
    expect((await runTool('list_midi_outputs', {}, blocked)).content).toBe('Error: list_midi_outputs failed: MIDI unavailable in this browser');
  });
});
