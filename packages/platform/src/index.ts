export const name = '@creamymusic/platform'

export * from './types.ts'
export { browserEnv, type WebEnv, type WebNavigator, type WebSerial, type WebSerialPort } from './env.ts'
export { createBuffer, sharedMemoryCapability, type AudioBufferMemory } from './shared-memory.ts'
export { checkLlmCall, createWebPlatform, isLlmProvider, LLM_PROVIDERS, llmUrl, providers } from './web.ts'
export { createDesktopPlatform } from './desktop.ts'
export { desktopBridge, DESKTOP_BRIDGE_KEY, type DesktopBridge } from './bridge.ts'

import { desktopBridge } from './bridge.ts'
import { createDesktopPlatform } from './desktop.ts'
import { createWebPlatform } from './web.ts'
import type { CapabilityReport, Platform } from './types.ts'

/** The platform this page runs on: the desktop app when its preload bridge is present, else the web. */
export function createPlatform(): Platform {
  const bridge = desktopBridge()
  return bridge ? createDesktopPlatform(bridge) : createWebPlatform()
}

/** Detects what this browser or app can do, without prompting for any permission. */
export function detectCapabilities(): Promise<CapabilityReport> {
  return createPlatform().detectCapabilities()
}
