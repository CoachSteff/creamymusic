export const name = '@creamymusic/platform'

export * from './types.ts'
export { browserEnv, type WebEnv, type WebNavigator, type WebSerial, type WebSerialPort } from './env.ts'
export { createBuffer, sharedMemoryCapability, type AudioBufferMemory } from './shared-memory.ts'
export { createWebPlatform, providers } from './web.ts'

import { createWebPlatform } from './web.ts'
import type { CapabilityReport } from './types.ts'

/** Detects what this browser can do, without prompting for any permission. */
export function detectCapabilities(): Promise<CapabilityReport> {
  return createWebPlatform().detectCapabilities()
}
