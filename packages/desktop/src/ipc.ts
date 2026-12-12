// IPC handlers. Each one checks that the call comes from the app's own page before it does anything.

import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import type { OscMessage } from '@creamymusic/platform'
import { CHANNELS } from './channels.ts'
import type { LlmProxy } from './llm.ts'
import type { OscBridge, OscTarget } from './osc-bridge.ts'
import { APP_ORIGIN } from './window.ts'

export function fromApp(event: IpcMainInvokeEvent): boolean {
  const url = event.senderFrame?.url ?? ''
  return url.startsWith(`${APP_ORIGIN}/`)
}

export function registerIpc(ipc: IpcMain, deps: { osc: OscBridge; llm: LlmProxy }) {
  const handle = <A extends unknown[], R>(channel: string, fn: (...args: A) => R) =>
    ipc.handle(channel, (event, ...args) => {
      if (!fromApp(event)) throw new Error('IPC refused: the sender is not the Creamymusic page')
      return fn(...(args as A))
    })
  handle(CHANNELS.oscSend, (target: OscTarget, message: OscMessage) => deps.osc.send(target, message))
  handle(CHANNELS.llmRequest, (request: unknown) => deps.llm.complete(request))
  handle(CHANNELS.llmCall, (request: unknown) => deps.llm.call(request))
  handle(CHANNELS.llmSetKey, (provider: unknown, key: unknown) => deps.llm.setKey(provider, key))
  handle(CHANNELS.llmHasKey, (provider: unknown) => deps.llm.hasKey(provider))
  handle(CHANNELS.llmForgetKey, (provider: unknown) => deps.llm.forgetKey(provider))
}
