// The only path from the page to the main process (ADR-005). It exposes one typed object, the
// DesktopBridge, and no ipcRenderer, require or Node.js API.

import { contextBridge, ipcRenderer } from 'electron'
import { DESKTOP_BRIDGE_KEY, type DesktopBridge } from '@creamymusic/platform/desktop-bridge'
import { CHANNELS } from './channels.ts'

const bridge: DesktopBridge = {
  versions: { electron: process.versions.electron ?? '', chrome: process.versions.chrome ?? '' },
  osc: {
    send: (target, message) => ipcRenderer.invoke(CHANNELS.oscSend, target, message),
  },
  llm: {
    complete: (request) => ipcRenderer.invoke(CHANNELS.llmRequest, request),
    call: (request) => ipcRenderer.invoke(CHANNELS.llmCall, request),
    setKey: (provider, key) => ipcRenderer.invoke(CHANNELS.llmSetKey, provider, key),
    hasKey: (provider) => ipcRenderer.invoke(CHANNELS.llmHasKey, provider),
    forgetKey: (provider) => ipcRenderer.invoke(CHANNELS.llmForgetKey, provider),
  },
}

contextBridge.exposeInMainWorld(DESKTOP_BRIDGE_KEY, bridge)
