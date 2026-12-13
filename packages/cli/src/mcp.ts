// `cream mcp`: a Model Context Protocol server over stdio, so outside agents (Claude Code, Codex, ...) can build
// and render patterns headlessly with agent-brain's tools. JSON-RPC 2.0 is written by hand, one message per line,
// no SDK. It speaks both eras of the spec: 2026-07-28 (server/discover, the version in each request's _meta) and
// the earlier initialize handshake (2024-11-05 to 2025-11-25), which most clients still send.

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { tools as brainTools, runTool, type AgentTool, type StudioHost, type ToolResult } from '@creamymusic/agent-brain';
import { DEFAULT_CPS, encodeWav, render, type LoadedBank, type RenderResult } from '@creamymusic/audio-engine';
import { isValidCps, makeDocument, MAX_CPS, MIN_CPS, type PatternDocument } from '@creamymusic/core';

export const MODERN_VERSIONS = ['2026-07-28'];
export const LEGACY_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const VERSION_KEY = 'io.modelcontextprotocol/protocolVersion';
const SERVER_INFO = { name: 'creamymusic', version: '0.0.0' };
const NO_STUDIO = 'not available without the studio; this headless server can build, explain and render the pattern, but not play it';
const INSTRUCTIONS =
  'Creamymusic pattern tools. The song is a pattern tree; call get_tree for node ids, edit it with apply_operation ' +
  '(the first song is one silence node with id "root": replace it), check it with explain_events and render it to a WAV with render.';

/** The song kept in memory for the server's lifetime; play, stop and tempo changes need the studio. */
export class HeadlessHost implements StudioHost {
  doc: PatternDocument;
  /** The last render, so the render tool can write it to a WAV without rendering twice. */
  last?: RenderResult;
  readonly cps: number;
  /** The sample bank, decoded at audio-engine's default render rate; without it drum names render silent. */
  readonly bank: LoadedBank | undefined;
  constructor(doc: PatternDocument = makeDocument({ id: 'root', type: 'silence' }), cps = DEFAULT_CPS, bank?: LoadedBank) {
    if (!isValidCps(cps)) throw new RangeError(`cps must be a number from ${MIN_CPS} to ${MAX_CPS}, got ${cps}`);
    this.doc = doc;
    this.cps = cps;
    this.bank = bank;
  }
  getDocument() { return this.doc; }
  setDocument(doc: PatternDocument) { this.doc = doc; }
  play(): never { throw new Error(NO_STUDIO); }
  stop(): never { throw new Error(NO_STUDIO); }
  getTempo() { return this.cps; }
  setTempo(): never { throw new Error(NO_STUDIO); }
  listSamples() {
    return Object.entries(this.bank?.index.counts ?? {}).map(([name, variants]) => ({ name, variants }));
  }
  async render(doc: PatternDocument, spec: { cycles: number; cps: number }) {
    this.last = await render(doc, { ...spec, samples: this.bank?.samples, bank: this.bank?.index });
    return this.last;
  }
}

const noStudio = (name: string): AgentTool => {
  const base = brainTools.find((t) => t.name === name)!;
  return {
    ...base,
    async run(input) {
      if (name === 'set_tempo' && !isValidCps(input.cps)) {
        return { isError: true, content: `Error: cps must be a number from ${MIN_CPS} to ${MAX_CPS}, got ${JSON.stringify(input.cps)}` };
      }
      return { isError: true, content: `Error: ${name} is ${NO_STUDIO}.` };
    },
  };
};

/**
 * agent-brain's tools as the server offers them: render can also write the WAV, and the studio actions refuse.
 * The MIDI tools are left out, since this server has no MIDI connection to lend them.
 */
export function mcpTools(): AgentTool[] {
  return brainTools.filter((t) => !t.name.includes('midi')).map((t): AgentTool => {
    if (t.name === 'play' || t.name === 'stop' || t.name === 'set_tempo') return noStudio(t.name);
    if (t.name === 'list_samples') {
      return {
        ...t,
        async run(input, host) {
          const samples = await host.listSamples();
          if (samples.length) return t.run(input, host);
          return {
            isError: false,
            content: JSON.stringify({
              samples: [],
              note: 'No sample bank is loaded, so drum names (bd, hh, ...) render silent. Use note names such as "c3" or "e4".',
            }),
          };
        },
      };
    }
    if (t.name !== 'render') return t;
    const props = (t.inputSchema.properties ?? {}) as Record<string, unknown>;
    return {
      ...t,
      description: `${t.description} With "out", the render is also written to that path as a 16-bit stereo WAV.`,
      inputSchema: {
        ...t.inputSchema,
        properties: { ...props, out: { type: 'string', description: 'A file path for the WAV (relative to the server\'s working directory).' } },
      },
      async run(input, host) {
        const { out, ...rest } = input;
        if (out !== undefined && (typeof out !== 'string' || out.trim() === '')) {
          return { isError: true, content: `Error: out must be a file path, got ${JSON.stringify(out)}` };
        }
        const result = await t.run(rest, host);
        if (result.isError || out === undefined) return result;
        const last = (host as HeadlessHost).last;
        if (!last) return { isError: true, content: 'Error: the render produced no audio to write' };
        const path = resolve(out as string);
        try {
          writeFileSync(path, encodeWav(last.channels, last.sampleRate));
        } catch (e) {
          return { isError: true, content: `Error: could not write ${path}: ${e instanceof Error ? e.message : String(e)}` };
        }
        return { isError: false, content: JSON.stringify({ ...JSON.parse(result.content), wav: path, frames: last.frames, sampleRate: last.sampleRate }) };
      },
    };
  });
}

type Id = string | number | null;
type Message = { jsonrpc?: unknown; id?: Id; method?: unknown; params?: Record<string, unknown> };

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const UNSUPPORTED_VERSION = -32022;

class RpcError extends Error {
  readonly code: number;
  readonly data: unknown;
  constructor(code: number, message: string, data?: unknown) {
    super(message);
    this.code = code;
    this.data = data;
  }
}

const toolResult = (r: ToolResult) => ({ content: [{ type: 'text', text: r.content }], isError: r.isError });

/** Answers one parsed message; returns undefined for a notification. Exported for tests. */
export async function handle(msg: Message, host: StudioHost, toolset: AgentTool[]): Promise<object | undefined> {
  const isRequest = msg.id !== undefined && msg.id !== null;
  const reply = (result: object) => ({ jsonrpc: '2.0', id: msg.id, result: { resultType: 'complete', ...result } });
  try {
    if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') throw new RpcError(INVALID_REQUEST, 'not a JSON-RPC 2.0 request');
    if (!isRequest) return undefined; // notifications/initialized, notifications/cancelled, ...
    const params = msg.params ?? {};
    const meta = (params._meta ?? {}) as Record<string, unknown>;
    const requested = meta[VERSION_KEY];
    if (typeof requested === 'string' && !MODERN_VERSIONS.includes(requested)) {
      throw new RpcError(UNSUPPORTED_VERSION, 'Unsupported protocol version', { supported: MODERN_VERSIONS, requested });
    }
    switch (msg.method) {
      case 'initialize': {
        const asked = params.protocolVersion;
        const protocolVersion = typeof asked === 'string' && LEGACY_VERSIONS.includes(asked) ? asked : LEGACY_VERSIONS[0];
        return reply({ protocolVersion, capabilities: { tools: {} }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS });
      }
      case 'server/discover':
        return reply({
          supportedVersions: MODERN_VERSIONS, capabilities: { tools: {} }, instructions: INSTRUCTIONS,
          _meta: { 'io.modelcontextprotocol/serverInfo': SERVER_INFO }, ttlMs: 3600000, cacheScope: 'public',
        });
      case 'ping':
        return reply({});
      case 'tools/list':
        return reply({
          tools: toolset.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
          ttlMs: 3600000, cacheScope: 'public',
        });
      case 'tools/call': {
        if (typeof params.name !== 'string') throw new RpcError(INVALID_PARAMS, 'tools/call needs a "name"');
        return reply(toolResult(await runTool(params.name, params.arguments ?? {}, host, toolset)));
      }
      default:
        throw new RpcError(METHOD_NOT_FOUND, `unknown method "${msg.method}"`);
    }
  } catch (e) {
    if (!isRequest && msg.method !== undefined) return undefined; // never answer a notification
    const error = e instanceof RpcError
      ? { code: e.code, message: e.message, ...(e.data === undefined ? {} : { data: e.data }) }
      : { code: -32603, message: e instanceof Error ? e.message : String(e) };
    return { jsonrpc: '2.0', id: msg.id ?? null, error };
  }
}

/** Serves MCP on stdin/stdout until stdin closes. Logs go to stderr; stdout carries only protocol messages. */
export async function serve(host = new HeadlessHost(), input: NodeJS.ReadableStream = process.stdin, write = (s: string) => void process.stdout.write(s)) {
  const toolset = mcpTools();
  const lines = createInterface({ input, crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.trim()) continue;
    let msg: unknown;
    try {
      msg = JSON.parse(line);
    } catch {
      write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: PARSE_ERROR, message: 'invalid JSON' } })}\n`);
      continue;
    }
    if (Array.isArray(msg) || typeof msg !== 'object' || msg === null) {
      write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: INVALID_REQUEST, message: 'expected one JSON-RPC object per line' } })}\n`);
      continue;
    }
    // Requests run in order: each tool call sees the tree the previous one left.
    const answer = await handle(msg as Message, host, toolset);
    if (answer) write(`${JSON.stringify(answer)}\n`);
  }
}
