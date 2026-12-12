// The agent loop: ask the model, run the tools it calls, hand the results back, until it answers without a
// tool call or the step budget runs out. One step is one model request.

import type { Llm, LlmProviderId } from '@creamymusic/platform';
import { adapters, type AgentMessage, type ToolResultMessage } from './adapters.ts';
import { runTool, tools as defaultTools, type AgentTool, type StudioHost } from './tools.ts';

/** The default number of model requests one run may make. */
export const MAX_STEPS = 8;

export const SYSTEM_PROMPT =
  'You are the agent inside Creamymusic, a live-coding music studio. The song is a pattern tree whose nodes have ids. ' +
  'Read it with get_tree and change it only with apply_operation, one typed edit at a time, by node id. ' +
  'If a tool returns an error, read it, fix the call and try again.';

export type AgentProvider = {
  id: LlmProviderId;
  /** The model name; for Azure OpenAI, the deployment name. */
  model: string;
  /** Azure OpenAI only: the resource endpoint. */
  endpoint?: string;
};

export type RunAgentOptions = {
  provider: AgentProvider;
  /** The platform's LLM interface (createPlatform().llm); it holds the key and sends the request. */
  llm: Pick<Llm, 'call'>;
  host: StudioHost;
  prompt: string;
  /** Default MAX_STEPS. */
  maxSteps?: number;
  maxTokens?: number;
  /** Default SYSTEM_PROMPT; an empty string sends none. */
  system?: string;
  tools?: AgentTool[];
  /** Earlier turns of the same conversation, without the system prompt. */
  history?: AgentMessage[];
};

export type AgentRun = {
  /** done: the model answered without a tool call. max-steps: the budget ran out. error: a request failed. */
  status: 'done' | 'max-steps' | 'error';
  /** The model's last text. */
  text: string;
  steps: number;
  messages: AgentMessage[];
  error?: string;
  usage: { inputTokens: number; outputTokens: number };
};

export async function runAgent(options: RunAgentOptions): Promise<AgentRun> {
  const { provider, llm, host, prompt } = options;
  const maxSteps = options.maxSteps ?? MAX_STEPS;
  if (!Number.isInteger(maxSteps) || maxSteps < 1) throw new RangeError(`maxSteps must be a positive whole number, got ${maxSteps}`);
  const toolset = options.tools ?? defaultTools;
  const specs = toolset.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
  const adapter = adapters[provider.id];
  const system = options.system ?? SYSTEM_PROMPT;
  const messages: AgentMessage[] = [
    ...(system ? [{ role: 'system' as const, content: system }] : []),
    ...(options.history ?? []),
    { role: 'user', content: prompt },
  ];
  const usage = { inputTokens: 0, outputTokens: 0 };
  let text = '';

  for (let step = 1; step <= maxSteps; step++) {
    let turn;
    try {
      const body = adapter.request({ model: provider.model, messages, tools: specs, maxTokens: options.maxTokens });
      turn = adapter.response(await llm.call({ provider: provider.id, endpoint: provider.endpoint, body }));
    } catch (e) {
      return { status: 'error', text, steps: step, messages, usage, error: e instanceof Error ? e.message : String(e) };
    }
    if (turn.usage) {
      usage.inputTokens += turn.usage.inputTokens;
      usage.outputTokens += turn.usage.outputTokens;
    }
    text = turn.content;
    messages.push({ role: 'assistant', content: turn.content, toolCalls: turn.toolCalls });
    if (!turn.toolCalls.length) return { status: 'done', text, steps: step, messages, usage };

    const results: ToolResultMessage[] = [];
    for (const call of turn.toolCalls) {
      const result = call.inputError
        ? { isError: true, content: `Error: ${call.inputError}` }
        : await runTool(call.name, call.input, host, toolset);
      results.push({ callId: call.id, name: call.name, ...result });
    }
    messages.push({ role: 'tool', results });
  }
  return { status: 'max-steps', text, steps: maxSteps, messages, usage };
}
