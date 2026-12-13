export const name = '@creamymusic/agent-brain'

export { tools, runTool, applyOperationSchema } from './tools.ts'
export type { AgentTool, JsonSchema, SampleInfo, SampleRoot, StudioHost, ToolResult } from './tools.ts'
export { adapters, anthropicAdapter, openAiChatAdapter, ANTHROPIC_DEFAULT_MAX_TOKENS } from './adapters.ts'
export type { AgentMessage, ModelTurn, ProviderAdapter, RequestInput, ToolCall, ToolResultMessage, ToolSpec } from './adapters.ts'
export { runAgent, MAX_STEPS, SYSTEM_PROMPT } from './agent.ts'
export type { AgentProvider, AgentRun, RunAgentOptions } from './agent.ts'
