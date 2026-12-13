import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decodeWav } from '@creamymusic/audio-engine';
import { MAX_CPS, MIN_CPS } from '@creamymusic/core';

const cli = new URL('../src/cli.ts', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'cream-mcp-'));

/** A minimal MCP client: one JSON-RPC message per line over the child's stdio. */
class Client {
  private next = 1;
  private waiting = new Map<number, (msg: any) => void>();
  readonly lines: string[] = [];
  constructor(readonly child: ChildProcessWithoutNullStreams) {
    createInterface({ input: child.stdout }).on('line', (line) => {
      this.lines.push(line);
      const msg = JSON.parse(line);
      this.waiting.get(msg.id)?.(msg);
      this.waiting.delete(msg.id);
    });
  }
  request(method: string, params?: object): Promise<any> {
    const id = this.next++;
    return new Promise((resolve) => {
      this.waiting.set(id, resolve);
      this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  }
  notify(method: string) {
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method })}\n`);
  }
  async call(name: string, args: object = {}) {
    const { result } = await this.request('tools/call', { name, arguments: args });
    return { isError: result.isError as boolean, text: result.content[0].text as string };
  }
}

let client: Client;
let stderr = '';

beforeAll(() => {
  const child = spawn(process.execPath, [cli, 'mcp'], { cwd: dir });
  child.stderr.on('data', (d) => { stderr += d; });
  client = new Client(child);
});

afterAll(() => {
  client.child.kill();
  rmSync(dir, { recursive: true, force: true });
});

function stats(channels: Float32Array[]) {
  let sum = 0;
  let n = 0;
  for (const ch of channels) for (const s of ch) { sum += s * s; n++; }
  return { rmsDb: 10 * Math.log10(sum / n) };
}

describe('cream mcp', () => {
  it('initializes, lists the tools, builds a 4-cycle pattern by operations and renders it to a WAV', async () => {
    const init = await client.request('initialize', {
      protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'vitest', version: '0' },
    });
    expect(init.result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'creamymusic' } });
    client.notify('notifications/initialized');

    const { result } = await client.request('tools/list');
    expect(result.tools.map((t: { name: string }) => t.name).sort()).toEqual(
      ['apply_operation', 'explain_events', 'get_tree', 'list_samples', 'play', 'render', 'set_tempo', 'stop'],
    );
    expect(result.tools.find((t: { name: string }) => t.name === 'render').inputSchema.properties).toHaveProperty('out');

    expect(JSON.parse((await client.call('get_tree')).text).root).toEqual({ id: 'root', type: 'silence' });
    // A melody that changes every cycle for four cycles: "<[c3 e3 g3] [d3 f3 a3] [e3 g3 b3] [c4 g3 e3]>".
    const bar = (k: number, notes: string[]) => ({
      id: `b${k}`, type: 'seq', children: notes.map((value, i) => ({ id: `n${k}${i}`, type: 'atom', value })),
    });
    const steps: object[] = [
      { op: 'replace', id: 'root', node: { id: 'alt', type: 'alternate', children: [bar(0, ['c3', 'e3', 'g3'])] } },
      { op: 'insert', parentId: 'alt', index: 1, node: bar(1, ['d3', 'f3', 'a3']) },
      { op: 'insert', parentId: 'alt', index: 2, node: bar(2, ['e3', 'g3', 'b3']) },
      { op: 'insert', parentId: 'alt', index: 3, node: bar(3, ['c4', 'g3', 'e3']) },
    ];
    for (const operation of steps) {
      const r = await client.call('apply_operation', { operation });
      expect(r.isError, r.text).toBe(false);
    }
    const explained = JSON.parse((await client.call('explain_events', { cycles: 4 })).text);
    expect(explained.summary.events).toBe(12);
    expect(new Set(explained.events.map((e: { nodeId: string }) => e.nodeId.slice(0, 2))).size).toBe(4);

    const rendered = await client.call('render', { cycles: 4, out: 'four.wav' });
    expect(rendered.isError, rendered.text).toBe(false);
    const report = JSON.parse(rendered.text);
    expect(report).toMatchObject({ cycles: 4, cps: 0.5, seconds: 8, frames: 8 * 44100, sampleRate: 44100, silent: false });
    expect(report.wav).toMatch(/cream-mcp-.*\/four\.wav$/); // resolved against the server's cwd

    const wav = decodeWav(readFileSync(join(dir, 'four.wav')));
    expect(wav.channels).toHaveLength(2);
    expect(wav.channels[0].length).toBe(8 * 44100);
    const { rmsDb } = stats(wav.channels);
    expect(rmsDb).toBeGreaterThan(-40);
    expect(report.rmsDb).toBeCloseTo(rmsDb, 0);
    expect(stderr).toBe('');
  }, 30_000);

  it('refuses play, stop and set_tempo without the studio and keeps the tree', async () => {
    for (const [name, args] of [['play', {}], ['stop', {}], ['set_tempo', { cps: 1 }]] as const) {
      const r = await client.call(name, args);
      expect(r.isError).toBe(true);
      expect(r.text).toContain('not available without the studio');
    }
    expect(JSON.parse((await client.call('get_tree')).text).root.id).toBe('alt');
  });

  it('set_tempo refuses a cps outside MIN_CPS..MAX_CPS with the range, and one inside it for want of the studio (B-134)', async () => {
    for (const cps of [MIN_CPS - 0.001, MAX_CPS + 0.001, 0, 'fast']) {
      const r = await client.call('set_tempo', { cps });
      expect(r.isError).toBe(true);
      expect(r.text).toBe(`Error: cps must be a number from ${MIN_CPS} to ${MAX_CPS}, got ${JSON.stringify(cps)}`);
    }
    for (const cps of [MIN_CPS, MAX_CPS]) {
      const r = await client.call('set_tempo', { cps });
      expect(r.isError).toBe(true);
      expect(r.text).toContain('not available without the studio');
    }
  });

  it('serves at --cps MAX_CPS and renders at that tempo (B-134)', async () => {
    const child = spawn(process.execPath, [cli, 'mcp', '--cps', String(MAX_CPS)], { cwd: dir });
    const fast = new Client(child);
    try {
      await fast.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'vitest', version: '0' } });
      fast.notify('notifications/initialized');
      const r = await fast.call('render', { cycles: 1 });
      expect(r.isError).toBe(false);
      expect(JSON.parse(r.text)).toMatchObject({ cps: MAX_CPS, seconds: 1 / MAX_CPS });
    } finally {
      child.kill();
    }
  }, 30_000);

  it('reports an invalid edit as a tool error the model can read, and leaves the tree as it was', async () => {
    const r = await client.call('apply_operation', { operation: { op: 'delete', id: 'nope' } });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/^Error: /);
    expect(JSON.parse((await client.call('get_tree')).text).root.id).toBe('alt');
  });

  it('lists every sound in the bank manifest and renders "bd sd" from the samples (B-117)', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../../ui-studio/public/samples/manifest.json', import.meta.url), 'utf8'));
    const s = JSON.parse((await client.call('list_samples')).text);
    // flbass is the one pitched sound: its files are recorded at C2 and C3 (B-087), and list_samples says so (B-163).
    const roots: Record<string, object> = { flbass: { root: [{ midi: 36, note: 'C2' }, { midi: 48, note: 'C3' }] } };
    expect(s.samples).toEqual(manifest.sounds.map((m: { name: string; files: unknown[] }) => ({ name: m.name, variants: m.files.length, ...roots[m.name] })));

    const node = { id: 'drums', type: 'seq', children: [{ id: 'k', type: 'atom', value: 'bd' }, { id: 's', type: 'atom', value: 'sd' }] };
    expect((await client.call('apply_operation', { operation: { op: 'replace', id: 'alt', node } })).isError).toBe(false);
    const rendered = await client.call('render', { cycles: 2, out: 'drums.wav' });
    expect(rendered.isError, rendered.text).toBe(false);
    expect(stats(decodeWav(readFileSync(join(dir, 'drums.wav'))).channels).rmsDb).toBeGreaterThan(-40);
    expect(stderr).toBe('');
  }, 30_000);

  it('speaks the 2026-07-28 era too: server/discover, and -32022 for an unknown version', async () => {
    const meta = (v: string) => ({ _meta: { 'io.modelcontextprotocol/protocolVersion': v } });
    const d = await client.request('server/discover', meta('2026-07-28'));
    expect(d.result).toMatchObject({ resultType: 'complete', supportedVersions: ['2026-07-28'], capabilities: { tools: {} } });
    const bad = await client.request('tools/list', meta('1900-01-01'));
    expect(bad.error).toMatchObject({ code: -32022, data: { supported: ['2026-07-28'], requested: '1900-01-01' } });
    const unknown = await client.request('resources/list');
    expect(unknown.error.code).toBe(-32601);
  });

  it('answers malformed input with JSON-RPC errors and never answers a notification', async () => {
    const before = client.lines.length;
    client.child.stdin.write('not json\n');
    client.notify('notifications/cancelled');
    await client.request('ping');
    const fresh = client.lines.slice(before).map((l) => JSON.parse(l));
    expect(fresh).toHaveLength(2);
    expect(fresh[0]).toMatchObject({ id: null, error: { code: -32700 } });
    expect(fresh[1]).toMatchObject({ result: { resultType: 'complete' } });
  });
});
