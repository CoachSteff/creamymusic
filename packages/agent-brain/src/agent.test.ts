import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createWebPlatform } from '@creamymusic/platform';
import { MAX_STEPS, runAgent } from './index.ts';
import { fakeHost, MemoryStorage } from './fake-host.test-util.ts';

// A model that calls get_tree on every turn and never answers (fixtures/openai-loop.json).
const loop = JSON.parse(readFileSync(new URL('../fixtures/openai-loop.json', import.meta.url), 'utf8'));

async function platformReplaying(response: unknown) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(response), { status: 200 }));
  const platform = createWebPlatform({ fetch, localStorage: new MemoryStorage() });
  await platform.llm.setKey('openai', 'placeholder-not-a-key');
  return { llm: platform.llm, fetch };
}

describe('runAgent', () => {
  it('stops at MAX_STEPS (8) when the model keeps calling tools', async () => {
    expect(MAX_STEPS).toBe(8);
    const { llm, fetch } = await platformReplaying(loop.response);
    const run = await runAgent({ provider: { id: 'openai', model: loop.model }, llm, host: fakeHost(), prompt: 'Keep going.' });
    expect(run.status).toBe('max-steps');
    expect(run.steps).toBe(8);
    expect(fetch).toHaveBeenCalledTimes(8);
    expect(run.messages.filter((m) => m.role === 'assistant')).toHaveLength(8);
    expect(run.messages.at(-1)).toMatchObject({ role: 'tool', results: [{ name: 'get_tree', isError: false }] });
  });

  it('takes a configurable maxSteps', async () => {
    for (const maxSteps of [1, 3]) {
      const { llm, fetch } = await platformReplaying(loop.response);
      const run = await runAgent({ provider: { id: 'openai', model: loop.model }, llm, host: fakeHost(), prompt: 'Keep going.', maxSteps });
      expect(run).toMatchObject({ status: 'max-steps', steps: maxSteps });
      expect(fetch).toHaveBeenCalledTimes(maxSteps);
    }
    const { llm } = await platformReplaying(loop.response);
    await expect(runAgent({ provider: { id: 'openai', model: 'm' }, llm, host: fakeHost(), prompt: 'x', maxSteps: 0 })).rejects.toThrow(RangeError);
  });

  it('reports a failed request as an error status instead of throwing', async () => {
    const platform = createWebPlatform({ fetch: vi.fn(), localStorage: new MemoryStorage() });
    const run = await runAgent({ provider: { id: 'anthropic', model: 'm' }, llm: platform.llm, host: fakeHost(), prompt: 'x' });
    expect(run).toMatchObject({ status: 'error', steps: 1, error: 'No API key stored for anthropic' });
    const garbled = { call: async () => ({ unexpected: true }) };
    expect(await runAgent({ provider: { id: 'openai', model: 'm' }, llm: garbled, host: fakeHost(), prompt: 'x' }))
      .toMatchObject({ status: 'error', error: 'Unexpected OpenAI response: no choices[0].message' });
  });

  it('sends requests only through the injected platform LLM call', async () => {
    const call = vi.fn(async () => ({ choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'Hello.' } }] }));
    const run = await runAgent({
      provider: { id: 'azure', model: 'my-deployment', endpoint: 'https://res.openai.azure.com' },
      llm: { call }, host: fakeHost(), prompt: 'Hi', maxTokens: 500,
    });
    expect(run).toMatchObject({ status: 'done', text: 'Hello.', steps: 1 });
    expect(call).toHaveBeenCalledWith(expect.objectContaining({
      provider: 'azure', endpoint: 'https://res.openai.azure.com',
      body: expect.objectContaining({ model: 'my-deployment', max_completion_tokens: 500 }),
    }));
  });
});
