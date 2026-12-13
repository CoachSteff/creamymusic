// The tools an LLM agent drives Creamymusic with. Every tool works on the pattern tree by node id; the studio
// actions (play, stop, tempo, the sample list) are delegated to an injected StudioHost, so this package has no
// UI and runs the same in Node, the browser and tests. A tool never throws: every failure becomes a readable
// error result that goes back to the model, so it can correct itself.

import {
  apply, formatIssue, operationIssues, OperationError, query, onsets, r, schema as treeSchema,
  validateNames, ValidationError, isValidCps, MAX_CPS, MIN_CPS, type Operation, type PatternDocument,
} from '@creamymusic/core';
import { render as renderDocument, type RenderResult } from '@creamymusic/audio-engine';
import { analyseBuffer, analyseTree } from '@creamymusic/mir-analyzer';
import type { MidiConnection } from '@creamymusic/platform';

/** A JSON Schema (draft 2020-12) object. */
export type JsonSchema = Record<string, unknown>;

/** A sound's root note (B-163): the MIDI note its file was recorded at and that note's name, C4 being 60. */
export type SampleRoot = { midi: number; note: string };
/** `root` is one root when every variant shares it, else one per variant; a sound recorded at C4 has none. */
export type SampleInfo = { name: string; variants?: number; root?: SampleRoot | SampleRoot[] };

/** What the studio (or a test, or a headless runner) lends the agent. */
export interface StudioHost {
  getDocument(): PatternDocument | Promise<PatternDocument>;
  /** Called with a document that has already passed validation. */
  setDocument(doc: PatternDocument): void | Promise<void>;
  play(): void | Promise<void>;
  stop(): void | Promise<void>;
  /** Tempo in cycles per second. */
  getTempo(): number | Promise<number>;
  setTempo(cps: number): void | Promise<void>;
  listSamples(): SampleInfo[] | Promise<SampleInfo[]>;
  /** Renders offline. The browser passes its worklet and sample bank here; without it, audio-engine's render runs in-process. */
  render?(doc: PatternDocument, spec: { cycles: number; cps: number }): Promise<RenderResult>;
  /** The platform's MIDI connection (platform.midi.connect()). Without it the MIDI tools answer that there is no MIDI here. */
  midi?(): MidiConnection | Promise<MidiConnection>;
}

/** A tool's outcome as the model sees it: `content` is JSON on success and a plain sentence on error. */
export type ToolResult = { isError: boolean; content: string };

export interface AgentTool {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  run(input: Record<string, unknown>, host: StudioHost): Promise<ToolResult>;
}

/** Thrown inside a tool for a bad argument; runTool turns it into an error result. */
class ToolInputError extends Error {}

const ok = (value: unknown): ToolResult => ({ isError: false, content: JSON.stringify(value) });
const fail = (message: string): ToolResult => ({ isError: true, content: `Error: ${message}` });

const noArgs: JsonSchema = { type: 'object', properties: {}, additionalProperties: false };

const MAX_CYCLES = 16;
const MAX_LISTED_EVENTS = 64;

const cyclesSchema = (what: string): JsonSchema => ({
  type: 'integer', minimum: 1, maximum: MAX_CYCLES, default: 1, description: `Whole cycles to ${what}, from cycle 0.`,
});

function cyclesArg(input: Record<string, unknown>): number {
  const c = input.cycles ?? 1;
  if (typeof c !== 'number' || !Number.isInteger(c) || c < 1 || c > MAX_CYCLES) {
    throw new ToolInputError(`cycles must be a whole number from 1 to ${MAX_CYCLES}, got ${JSON.stringify(c)}`);
  }
  return c;
}

/** The apply-operation input: { operation }, where `operation` is the core schema's own operation definition. */
export const applyOperationSchema: JsonSchema = {
  type: 'object',
  properties: {
    operation: {
      $ref: '#/$defs/operation',
      description: 'One typed edit of the pattern tree, addressed by node id (insert, replace, set-param, move or delete).',
    },
  },
  required: ['operation'],
  additionalProperties: false,
  // Derived, not copied: the very object the core validators are generated from, so the two cannot drift.
  $defs: treeSchema.$defs,
};

const MAX_NOTE_SECONDS = 10;

async function midiOf(host: StudioHost): Promise<MidiConnection> {
  if (!host.midi) throw new ToolInputError('there is no MIDI here, so no MIDI output can be listed or played');
  return host.midi();
}

/** The connection, once `output` is among its connected outputs; otherwise a ToolInputError naming the outputs there are. */
async function connectedOutput(host: StudioHost, output: string): Promise<MidiConnection> {
  const midi = await midiOf(host);
  // An unplugged port is not among the outputs (the platform drops 'disconnected' ones), so both read the same.
  const outputs = midi.outputs();
  if (!outputs.some((o) => o.id === output)) {
    const known = outputs.length ? `the outputs are: ${outputs.map((o) => `"${o.id}" (${o.name})`).join(', ')}` : 'there are no MIDI outputs';
    throw new ToolInputError(`there is no connected MIDI output with id "${output}"; ${known}`);
  }
  return midi;
}

const channelSchema = (description: string): JsonSchema => ({ type: 'integer', minimum: 1, maximum: 16, description });

function intArg(input: Record<string, unknown>, name: string, min: number, max: number, fallback?: number): number {
  const v = input[name] ?? fallback;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
    throw new ToolInputError(`${name} must be a whole number from ${min} to ${max}, got ${JSON.stringify(v)}`);
  }
  return v;
}

function finite(x: number): number | null {
  return Number.isFinite(x) ? Math.round(x * 100) / 100 : null;
}

export const tools: AgentTool[] = [
  {
    name: 'get_tree',
    description: 'Returns the current song as a pattern tree (JSON). Every node has an id; edit nodes by id with apply_operation.',
    inputSchema: noArgs,
    async run(_input, host) {
      return ok(await host.getDocument());
    },
  },
  {
    name: 'apply_operation',
    description:
      'Applies one edit to the pattern tree and, if it is valid, makes it the current song. Refer to nodes by the ids get_tree returns. ' +
      'An invalid edit is not applied; the error says which node and field is wrong and, for an unknown name, the closest valid one.',
    inputSchema: applyOperationSchema,
    async run(input, host) {
      // Accept an operation sent bare, without the { operation } wrapper; models do that often.
      const op = 'operation' in input ? input.operation : 'op' in input ? input : undefined;
      if (op === undefined) return fail('apply_operation needs an "operation" object, such as {"operation": {"op": "delete", "id": "a1"}}');
      const extra = Object.keys(input).filter((k) => k !== 'operation');
      if ('operation' in input && extra.length) return fail(`unknown argument ${extra.map((k) => `"${k}"`).join(', ')}; pass only "operation"`);
      const doc = await host.getDocument();
      let names;
      try {
        names = validateNames(op, { doc });
      } catch (e) {
        if (e instanceof ValidationError) return fail(`the operation was not applied.\n${e.issues.map(formatIssue).join('\n')}`);
        throw e;
      }
      if (names.length) return fail(`the operation was not applied.\n${names.map((i) => i.message).join('\n')}`);
      const shape = operationIssues(op);
      if (shape.length) return fail(`the operation was not applied.\n${shape.map(formatIssue).join('\n')}`);
      let next: PatternDocument;
      try {
        next = apply(doc, op as Operation);
      } catch (e) {
        if (e instanceof OperationError) return fail(`the operation was not applied.\n${e.issues.map(formatIssue).join('\n')}`);
        throw e;
      }
      await host.setDocument(next);
      return ok({ applied: (op as Operation).op, root: next.root });
    },
  },
  {
    name: 'render',
    description: 'Renders the current song offline (no sound plays) and reports its level and brightness: RMS and peak in dBFS, spectral centroid in Hz.',
    inputSchema: {
      type: 'object',
      properties: { cycles: cyclesSchema('render') },
      additionalProperties: false,
    },
    async run(input, host) {
      const cycles = cyclesArg(input);
      const doc = await host.getDocument();
      const cps = await host.getTempo();
      const result = host.render ? await host.render(doc, { cycles, cps }) : await renderDocument(doc, { cycles, cps });
      const a = analyseBuffer(result.channels, result.sampleRate);
      return ok({
        cycles,
        cps,
        seconds: finite(result.frames / result.sampleRate),
        rmsDb: finite(a.rmsDb),
        peakDb: finite(a.peakDb),
        spectralCentroidHz: finite(a.spectralCentroid),
        silent: a.peak === 0,
      });
    },
  },
  {
    name: 'play',
    description: 'Starts playing the current song in the studio, looping, at the current tempo.',
    inputSchema: noArgs,
    async run(_input, host) {
      await host.play();
      return ok({ playing: true });
    },
  },
  {
    name: 'stop',
    description: 'Stops playback in the studio.',
    inputSchema: noArgs,
    async run(_input, host) {
      await host.stop();
      return ok({ playing: false });
    },
  },
  {
    name: 'set_tempo',
    description: `Sets the tempo in cycles per second (cps). 0.5 cps is one cycle every two seconds; at four beats per cycle, bpm = cps × 240.`,
    inputSchema: {
      type: 'object',
      properties: { cps: { type: 'number', minimum: MIN_CPS, maximum: MAX_CPS, description: 'Cycles per second.' } },
      required: ['cps'],
      additionalProperties: false,
    },
    async run(input, host) {
      const { cps } = input;
      if (!isValidCps(cps)) {
        return fail(`cps must be a number from ${MIN_CPS} to ${MAX_CPS}, got ${JSON.stringify(cps)}`);
      }
      await host.setTempo(cps);
      return ok({ cps });
    },
  },
  {
    name: 'list_samples',
    description:
      'Lists the sample names an atom can play (for example "bd" or "hh"), with how many variants each has. A pitched ' +
      'sample also has `root`, the note it was recorded at as a MIDI number and name (C4 = 60, so {"midi":36,"note":"C2"}): ' +
      'one root, or a list by variant when its files differ. A note on it is transposed from that root; a sample ' +
      'without `root` is taken to be at C4.',
    inputSchema: noArgs,
    async run(_input, host) {
      return ok({ samples: await host.listSamples() });
    },
  },
  {
    name: 'explain_events',
    description:
      'Lists the events the current song plays, each with the id of the node that made it, its value and its start and end in cycles ' +
      '(exact fractions), plus a summary: event count, density per cycle, key and register.',
    inputSchema: {
      type: 'object',
      properties: { cycles: cyclesSchema('explain') },
      additionalProperties: false,
    },
    async run(input, host) {
      const cycles = cyclesArg(input);
      const doc = await host.getDocument();
      const events = onsets(query(doc.root, r(0), r(cycles)));
      const a = analyseTree(doc, { cycles });
      return ok({
        cycles,
        events: events.slice(0, MAX_LISTED_EVENTS).map((e) => ({
          nodeId: e.nodeId, value: e.value, begin: e.whole.begin.toString(), end: e.whole.end.toString(),
        })),
        omitted: Math.max(0, events.length - MAX_LISTED_EVENTS),
        summary: {
          events: a.events,
          density: a.density,
          key: a.key ? a.key.name : null,
          register: a.register,
        },
      });
    },
  },
  {
    name: 'list_midi_outputs',
    description: 'Lists the connected MIDI outputs, each with the id send_midi_note takes.',
    inputSchema: noArgs,
    async run(_input, host) {
      const midi = await midiOf(host);
      return ok({ outputs: midi.outputs().map(({ id, name, manufacturer }) => ({ id, name, manufacturer })) });
    },
  },
  {
    name: 'send_midi_note',
    description: 'Plays one note on a MIDI output and channel: a note-on now and the matching note-off after the duration.',
    inputSchema: {
      type: 'object',
      properties: {
        output: { type: 'string', description: 'The output id, from list_midi_outputs.' },
        note: { type: 'integer', minimum: 0, maximum: 127, description: 'MIDI note number; 60 is middle C.' },
        velocity: { type: 'integer', minimum: 1, maximum: 127, default: 100, description: 'How hard the note is struck.' },
        duration: { type: 'number', exclusiveMinimum: 0, maximum: MAX_NOTE_SECONDS, default: 0.5, description: 'Seconds until the note-off.' },
        channel: channelSchema('The MIDI channel to play on.'),
      },
      required: ['output', 'note'],
      additionalProperties: false,
    },
    async run(input, host) {
      const { output } = input;
      // No output chosen is an error, not a guess at one (B-148 picks an output in the studio).
      if (typeof output !== 'string' || output === '') {
        return fail(`send_midi_note needs an "output" id from list_midi_outputs, got ${JSON.stringify(output)}`);
      }
      const note = intArg(input, 'note', 0, 127);
      const velocity = intArg(input, 'velocity', 1, 127, 100);
      const duration = input.duration ?? 0.5;
      if (typeof duration !== 'number' || !(duration > 0) || duration > MAX_NOTE_SECONDS) {
        return fail(`duration must be a number of seconds above 0 and at most ${MAX_NOTE_SECONDS}, got ${JSON.stringify(duration)}`);
      }
      const channel = intArg(input, 'channel', 1, 16, 1);
      const midi = await connectedOutput(host, output);
      // The note-off goes out at once with a timestamp, so the browser schedules it and no note is left hanging.
      const now = performance.now();
      midi.send(output, [0x90 | (channel - 1), note, velocity], now);
      midi.send(output, [0x80 | (channel - 1), note, 0], now + duration * 1000);
      return ok({ output, note, velocity, duration, channel });
    },
  },
  {
    name: 'send_midi_all_notes_off',
    description: 'Silences a MIDI output: sends all-notes-off (CC123) on one channel, or on all 16 when no channel is given.',
    inputSchema: {
      type: 'object',
      properties: {
        output: { type: 'string', description: 'The output id, from list_midi_outputs.' },
        channel: channelSchema('The one MIDI channel to silence; leave it out for all 16.'),
      },
      required: ['output'],
      additionalProperties: false,
    },
    async run(input, host) {
      const { output } = input;
      if (typeof output !== 'string' || output === '') {
        return fail(`send_midi_all_notes_off needs an "output" id from list_midi_outputs, got ${JSON.stringify(output)}`);
      }
      const channels = input.channel == null ? Array.from({ length: 16 }, (_, i) => i + 1) : [intArg(input, 'channel', 1, 16)];
      const midi = await connectedOutput(host, output);
      for (const channel of channels) midi.send(output, [0xb0 | (channel - 1), 123, 0]);
      return ok({ output, channels });
    },
  },
];

const byName = new Map(tools.map((t) => [t.name, t]));

/**
 * Runs one tool call. Never throws: an unknown tool, bad arguments, an invalid edit or a host failure all come
 * back as an error result the model can read.
 */
export async function runTool(name: string, input: unknown, host: StudioHost, toolset: AgentTool[] = tools): Promise<ToolResult> {
  const tool = toolset === tools ? byName.get(name) : toolset.find((t) => t.name === name);
  if (!tool) return fail(`there is no tool "${name}". The tools are: ${toolset.map((t) => t.name).join(', ')}`);
  const args = input ?? {};
  if (typeof args !== 'object' || Array.isArray(args)) return fail(`${name} takes a JSON object of arguments, got ${JSON.stringify(input)}`);
  try {
    if (tool.name !== 'apply_operation') {
      const allowed = Object.keys((tool.inputSchema.properties ?? {}) as object);
      const extra = Object.keys(args).filter((k) => !allowed.includes(k));
      if (extra.length) {
        const takes = allowed.length ? `it takes ${allowed.map((k) => `"${k}"`).join(', ')}` : 'it takes no arguments';
        return fail(`${name} has no argument ${extra.map((k) => `"${k}"`).join(', ')}; ${takes}`);
      }
    }
    return await tool.run(args as Record<string, unknown>, host);
  } catch (e) {
    if (e instanceof ToolInputError) return fail(e.message);
    if (e instanceof ValidationError) return fail(e.issues.map(formatIssue).join('\n'));
    return fail(`${name} failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
