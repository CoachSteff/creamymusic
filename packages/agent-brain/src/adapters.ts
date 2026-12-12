// Translates the agent's provider-neutral conversation and tool list into each provider's wire shape, and the
// provider's reply back. Two shapes cover all five providers:
// - OpenAI Chat Completions, also spoken by Azure OpenAI (v1 API), LM Studio and Ollama;
// - Anthropic Messages, with tool_use and tool_result content blocks.
// The adapters only build and read JSON bodies; sending them is the platform layer's job (Llm.call), which adds
// the key and picks the host.

import type { LlmProviderId } from '@creamymusic/platform';
import type { JsonSchema } from './tools.ts';

export type ToolSpec = { name: string; description: string; inputSchema: JsonSchema };

export type ToolCall = {
  id: string;
  name: string;
  input: unknown;
  /** Set when the model's arguments could not be read (OpenAI sends them as a JSON string). */
  inputError?: string;
};

export type ToolResultMessage = { callId: string; name: string; content: string; isError: boolean };

export type AgentMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls: ToolCall[] }
  | { role: 'tool'; results: ToolResultMessage[] };

export type ModelTurn = {
  content: string;
  toolCalls: ToolCall[];
  /** The provider's own reason, such as "tool_calls" or "end_turn". */
  stopReason: string;
  usage?: { inputTokens: number; outputTokens: number };
};

export type RequestInput = { model: string; messages: AgentMessage[]; tools: ToolSpec[]; maxTokens?: number };

export interface ProviderAdapter {
  request(input: RequestInput): Record<string, unknown>;
  response(json: unknown): ModelTurn;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

class ResponseError extends Error {
  constructor(provider: string, what: string) {
    super(`Unexpected ${provider} response: ${what}`);
    this.name = 'ResponseError';
  }
}

// OpenAI Chat Completions: https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create

function readArguments(raw: unknown): { input: unknown; inputError?: string } {
  // OpenAI sends a JSON string; some local servers send the object itself.
  if (isObj(raw)) return { input: raw };
  if (raw === undefined || raw === '') return { input: {} };
  if (typeof raw !== 'string') return { input: {}, inputError: 'the tool arguments were not a JSON object' };
  try {
    const input: unknown = JSON.parse(raw);
    return isObj(input) ? { input } : { input: {}, inputError: 'the tool arguments were not a JSON object' };
  } catch {
    return { input: {}, inputError: `the tool arguments were not valid JSON: ${raw.slice(0, 200)}` };
  }
}

/** `tokenField`: OpenAI and Azure take max_completion_tokens; LM Studio and Ollama document only max_tokens. */
export function openAiChatAdapter(tokenField: 'max_completion_tokens' | 'max_tokens', label = 'OpenAI'): ProviderAdapter {
  return {
    request({ model, messages, tools, maxTokens }) {
      const wire: Obj[] = [];
      for (const m of messages) {
        if (m.role === 'system' || m.role === 'user') wire.push({ role: m.role, content: m.content });
        else if (m.role === 'assistant') {
          const out: Obj = { role: 'assistant', content: m.content || null };
          if (m.toolCalls.length) {
            out.tool_calls = m.toolCalls.map((c) => ({
              id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) },
            }));
          }
          wire.push(out);
        } else {
          for (const r of m.results) wire.push({ role: 'tool', tool_call_id: r.callId, content: r.content });
        }
      }
      const body: Obj = {
        model,
        messages: wire,
        tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.inputSchema } })),
      };
      if (maxTokens !== undefined) body[tokenField] = maxTokens;
      return body;
    },
    response(json) {
      const choice = isObj(json) && Array.isArray(json.choices) ? json.choices[0] : undefined;
      if (!isObj(choice) || !isObj(choice.message)) throw new ResponseError(label, 'no choices[0].message');
      const message = choice.message;
      const calls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
      const toolCalls: ToolCall[] = calls.filter(isObj).map((c, i) => {
        const fn = isObj(c.function) ? c.function : {};
        return {
          id: typeof c.id === 'string' && c.id ? c.id : `call_${i}`,
          name: typeof fn.name === 'string' ? fn.name : '',
          ...readArguments(fn.arguments),
        };
      });
      const usage = isObj(json) && isObj(json.usage) ? json.usage : undefined;
      return {
        content: typeof message.content === 'string' ? message.content : '',
        toolCalls,
        stopReason: typeof choice.finish_reason === 'string' ? choice.finish_reason : '',
        usage: usage && { inputTokens: Number(usage.prompt_tokens ?? 0), outputTokens: Number(usage.completion_tokens ?? 0) },
      };
    },
  };
}

// Anthropic Messages: https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview

/** Anthropic requires max_tokens on every request. */
export const ANTHROPIC_DEFAULT_MAX_TOKENS = 4096;

export const anthropicAdapter: ProviderAdapter = {
  request({ model, messages, tools, maxTokens }) {
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
    const wire: Obj[] = [];
    for (const m of messages) {
      if (m.role === 'user') wire.push({ role: 'user', content: m.content });
      else if (m.role === 'assistant') {
        const content: Obj[] = [];
        if (m.content) content.push({ type: 'text', text: m.content });
        for (const c of m.toolCalls) content.push({ type: 'tool_use', id: c.id, name: c.name, input: isObj(c.input) ? c.input : {} });
        wire.push({ role: 'assistant', content });
      } else if (m.role === 'tool') {
        wire.push({
          role: 'user',
          content: m.results.map((r) => ({
            type: 'tool_result', tool_use_id: r.callId, content: r.content, ...(r.isError ? { is_error: true } : {}),
          })),
        });
      }
    }
    const body: Obj = { model, max_tokens: maxTokens ?? ANTHROPIC_DEFAULT_MAX_TOKENS };
    if (system) body.system = system;
    body.messages = wire;
    body.tools = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
    return body;
  },
  response(json) {
    if (!isObj(json) || !Array.isArray(json.content)) throw new ResponseError('Anthropic', 'no content array');
    const blocks = json.content.filter(isObj);
    const usage = isObj(json.usage) ? json.usage : undefined;
    return {
      content: blocks.filter((b) => b.type === 'text').map((b) => String(b.text ?? '')).join(''),
      toolCalls: blocks.filter((b) => b.type === 'tool_use').map((b) => ({
        id: String(b.id ?? ''), name: String(b.name ?? ''), ...readArguments(b.input),
      })),
      stopReason: typeof json.stop_reason === 'string' ? json.stop_reason : '',
      usage: usage && { inputTokens: Number(usage.input_tokens ?? 0), outputTokens: Number(usage.output_tokens ?? 0) },
    };
  },
};

/** The adapter for each platform provider. */
export const adapters: Record<LlmProviderId, ProviderAdapter> = {
  openai: openAiChatAdapter('max_completion_tokens'),
  // Azure OpenAI v1 API: https://learn.microsoft.com/en-us/rest/api/microsoft-foundry/azureopenai/chat
  azure: openAiChatAdapter('max_completion_tokens', 'Azure OpenAI'),
  anthropic: anthropicAdapter,
  // LM Studio: https://lmstudio.ai/docs/developer/openai-compat/tools
  local: openAiChatAdapter('max_tokens', 'LM Studio'),
  // Ollama: https://docs.ollama.com/api/openai-compatibility
  ollama: openAiChatAdapter('max_tokens', 'Ollama'),
};
