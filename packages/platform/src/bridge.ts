// The shape of the desktop preload bridge. Kept free of runtime imports, so the Electron preload can bundle
// it without pulling in the web implementation.

import type { LlmCall, LlmProviderId, LlmRequest, OscMessage } from './types.ts'

/** The name the preload uses for `contextBridge.exposeInMainWorld`. */
export const DESKTOP_BRIDGE_KEY = 'creamymusicDesktop'

/** Everything the renderer can reach in the main process. Nothing else crosses the bridge. */
export interface DesktopBridge {
  versions: { electron: string; chrome: string }
  osc: {
    send(target: { host: string; port: number }, message: OscMessage): Promise<void>
  }
  llm: {
    complete(request: LlmRequest): Promise<string>
    call(request: LlmCall): Promise<unknown>
    setKey(provider: LlmProviderId, key: string): Promise<void>
    hasKey(provider: LlmProviderId): Promise<boolean>
    forgetKey(provider: LlmProviderId): Promise<void>
  }
}

/** The bridge the desktop preload exposed, or undefined in a plain browser. */
export function desktopBridge(): DesktopBridge | undefined {
  return (globalThis as Record<string, unknown>)[DESKTOP_BRIDGE_KEY] as DesktopBridge | undefined
}
