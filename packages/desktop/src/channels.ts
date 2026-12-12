// The IPC channel names. The preload and the main process both import this, so they cannot drift apart.

export const CHANNELS = {
  oscSend: 'osc:send',
  llmRequest: 'llm:request',
  llmSetKey: 'llm:set-key',
  llmHasKey: 'llm:has-key',
  llmForgetKey: 'llm:forget-key',
} as const
