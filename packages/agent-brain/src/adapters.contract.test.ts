// Contract tests: each provider's recorded exchange is replayed through the real platform LLM layer
// (createWebPlatform's llm.call) with a stubbed fetch. No network, no key: the key is a placeholder string.
// Each fixture in ../fixtures names the public doc pages its response shapes come from.
//
// The request bodies in the fixtures are recorded from the adapters and were checked by hand against those
// docs. After a deliberate change to the wire shape, re-record with:
//   RECORD_FIXTURES=1 npx vitest run packages/agent-brain/src/adapters.contract.test.ts
// and review the diff.

import { readFileSync, writeFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWebPlatform, type LlmProviderId } from '@creamymusic/platform';
import { runAgent, tools } from './index.ts';
import { fakeHost, MemoryStorage } from './fake-host.test-util.ts';

type Exchange = { request?: Record<string, unknown>; response: unknown };
type Fixture = {
  docs: string[];
  provider: LlmProviderId;
  model: string;
  endpoint?: string;
  prompt: string;
  url: string;
  headers: Record<string, string>;
  toolExample?: Record<string, unknown>;
  exchanges: Exchange[];
  expect: { status: string; steps: number; text: string; root: unknown };
};

const RECORD = process.env.RECORD_FIXTURES === '1';
const PLACEHOLDER_KEY = 'placeholder-not-a-key';
const FIXTURES = ['openai', 'azure', 'anthropic', 'lmstudio', 'ollama'];
const fixtureUrl = (name: string) => new URL(`../fixtures/${name}.json`, import.meta.url);
const load = (name: string): Fixture => JSON.parse(readFileSync(fixtureUrl(name), 'utf8'));

/** The play tool is small and fixed, so each fixture pins its exact wire form. */
const exampleTool = (provider: LlmProviderId, wireTools: Record<string, unknown>[]) =>
  wireTools.find((t) => (provider === 'anthropic' ? t.name : (t.function as { name: string }).name) === 'play');

beforeEach(() => {
  vi.stubGlobal('fetch', () => { throw new Error('network access in a contract test'); });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each(FIXTURES)('%s contract', (name) => {
  it('cites the public doc pages its shapes come from', () => {
    const f = load(name);
    expect(f.docs.length).toBeGreaterThan(0);
    for (const url of f.docs) expect(url).toMatch(/^https:\/\/(developers\.openai\.com|learn\.microsoft\.com|platform\.claude\.com|lmstudio\.ai|docs\.ollama\.com|github\.com)\//);
  });

  it('replays the recorded exchange through the platform LLM call', async () => {
    const f = load(name);
    const sent: Record<string, unknown>[] = [];
    let turn = 0;
    const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const exchange = f.exchanges[turn++];
      if (!exchange) throw new Error(`unexpected request ${turn}`);
      expect(String(url)).toBe(f.url);
      expect(init?.method).toBe('POST');
      expect(init?.headers).toMatchObject({ 'content-type': 'application/json', ...f.headers });
      const { tools: wireTools, ...body } = JSON.parse(String(init?.body)) as Record<string, unknown> & { tools: Record<string, unknown>[] };
      sent.push(body);
      // Every request carries the full tool set, in the provider's own tool shape.
      expect(wireTools.map((t) => (f.provider === 'anthropic' ? t.name : (t.function as { name: string }).name))).toEqual(tools.map((t) => t.name));
      if (RECORD) {
        exchange.request = body;
        f.toolExample = exampleTool(f.provider, wireTools);
      } else {
        expect(body).toEqual(exchange.request);
        expect(exampleTool(f.provider, wireTools)).toEqual(f.toolExample);
      }
      return new Response(JSON.stringify(exchange.response), { status: 200, headers: { 'content-type': 'application/json' } });
    });

    const platform = createWebPlatform({ fetch, localStorage: new MemoryStorage() });
    if (f.headers.authorization || f.headers['api-key'] || f.headers['x-api-key']) await platform.llm.setKey(f.provider, PLACEHOLDER_KEY);
    const host = fakeHost();
    const run = await runAgent({
      provider: { id: f.provider, model: f.model, endpoint: f.endpoint }, llm: platform.llm, host, prompt: f.prompt,
    });

    expect(run.error).toBeUndefined();
    expect(run).toMatchObject({ status: f.expect.status, steps: f.expect.steps, text: f.expect.text });
    expect(host.doc.root).toEqual(f.expect.root);
    expect(fetch).toHaveBeenCalledTimes(f.exchanges.length);
    expect(run.usage.inputTokens).toBeGreaterThan(0);
    if (RECORD) writeFileSync(fixtureUrl(name), `${JSON.stringify(f, null, 2)}\n`);

    // Shape checks that hold whatever the recording: each tool result answers the call before it, by id.
    for (let i = 1; i < sent.length; i++) {
      const messages = sent[i].messages as Record<string, unknown>[];
      const previous = f.exchanges[i - 1].response as Record<string, unknown>;
      if (f.provider === 'anthropic') {
        const uses = (previous.content as Record<string, unknown>[]).filter((b) => b.type === 'tool_use');
        const last = messages.at(-1)!;
        expect(last.role).toBe('user');
        expect((last.content as Record<string, unknown>[]).map((b) => [b.type, b.tool_use_id])).toEqual(uses.map((u) => ['tool_result', u.id]));
        expect(messages.at(-2)).toEqual({ role: 'assistant', content: previous.content });
      } else {
        const calls = ((previous.choices as Record<string, Record<string, unknown>>[])[0].message.tool_calls as Record<string, unknown>[]);
        const results = messages.slice(-calls.length);
        expect(results.map((m) => [m.role, m.tool_call_id])).toEqual(calls.map((c) => ['tool', c.id]));
        const assistant = messages.at(-calls.length - 1)!;
        expect(assistant.role).toBe('assistant');
        expect(assistant.tool_calls).toEqual(calls.map(({ id, type, function: fn }) => ({ id, type, function: fn })));
      }
    }
  });
});

describe('provider specifics', () => {
  it('Anthropic gets the invalid edit back as a tool_result with is_error, then the corrected edit applies', () => {
    const f = load('anthropic');
    const third = f.exchanges[2].request!.messages as { content: Record<string, unknown>[] }[];
    const result = third.at(-1)!.content[0];
    expect(result).toMatchObject({ type: 'tool_result', tool_use_id: 'toolu_01B', is_error: true });
    expect(result.content).toMatch(/unknown param "sound" for atom.*did you mean "span"/);
    expect(f.exchanges[0].request).toMatchObject({ max_tokens: 4096, system: expect.stringContaining('pattern tree') });
  });

  it('OpenAI-shaped providers send the system prompt as a message and tool results as role "tool"', () => {
    for (const name of ['openai', 'azure', 'lmstudio', 'ollama']) {
      const messages = load(name).exchanges[1].request!.messages as Record<string, unknown>[];
      expect(messages[0]).toMatchObject({ role: 'system' });
      expect(messages[1]).toEqual({ role: 'user', content: 'Swap the hi-hat for a snare.' });
      expect(messages.find((m) => m.role === 'tool')).toMatchObject({ content: expect.stringContaining('"id":"a2"') });
    }
    // Ollama answered two calls in one turn: both results follow, in order.
    const ollama = load('ollama').exchanges[1].request!.messages as Record<string, unknown>[];
    expect(ollama.slice(-2).map((m) => m.tool_call_id)).toEqual(['call_qx1', 'call_qx2']);
  });

  it('reads arguments that are not valid JSON as an error for the model instead of throwing', async () => {
    const reply = (args: unknown, step: number) => ({
      choices: [{ index: 0, finish_reason: step ? 'stop' : 'tool_calls', message: step
        ? { role: 'assistant', content: 'ok' }
        : { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'set_tempo', arguments: args } }] } }],
    });
    let step = 0;
    const llm = { call: vi.fn(async () => reply('{"cps": 0.7', step++)) };
    const run = await runAgent({ provider: { id: 'local', model: 'm' }, llm, host: fakeHost(), prompt: 'faster' });
    expect(run.status).toBe('done');
    expect(run.messages.at(-2)).toEqual({
      role: 'tool', results: [{ callId: 'c1', name: 'set_tempo', isError: true, content: 'Error: the tool arguments were not valid JSON: {"cps": 0.7' }],
    });
  });
});
