// The desktop implementation of the platform contract (ADR-005, B-012). The Electron preload exposes a
// DesktopBridge on `window.creamymusicDesktop`; OSC and LLM calls cross it to the main process, while MIDI
// and storage use Chromium's own Web MIDI and localStorage inside the app.

import { browserEnv, type WebEnv } from './env.ts'
import { sharedMemoryCapability } from './shared-memory.ts'
import type { DesktopBridge } from './bridge.ts'
import type { Capability, Platform } from './types.ts'
import { UnavailableError } from './types.ts'
import { webMidi, webStorage } from './web.ts'

const available: Capability = { status: 'available' }
const serialReason = 'Serial is not wired into the desktop app yet'

export function createDesktopPlatform(bridge: DesktopBridge, env: WebEnv = browserEnv()): Platform {
  const storage = webStorage(env)
  const platform: Platform = {
    kind: 'desktop',
    // The main process grants the midi permission to the app's own origin, so this never prompts.
    midi: webMidi(env),
    serial: {
      capability: async () => ({ status: 'unavailable', reason: serialReason }),
      connect: async () => {
        throw new UnavailableError('serial', serialReason)
      },
    },
    osc: {
      capability: async () => available,
      send: (target, message) => bridge.osc.send(target, message),
    },
    llm: {
      capability: async () => available,
      setKey: (p, key) => bridge.llm.setKey(p, key),
      hasKey: (p) => bridge.llm.hasKey(p),
      forgetKey: (p) => bridge.llm.forgetKey(p),
      complete: (request) => bridge.llm.complete(request),
      call: (request) => bridge.llm.call(request),
    },
    storage,
    async detectCapabilities() {
      const [midi, serial, osc, llm, storageCap] = await Promise.all([
        platform.midi.capability(),
        platform.serial.capability(),
        platform.osc.capability(),
        platform.llm.capability(),
        storage.capability(),
      ])
      return { midi, serial, osc, llm, storage: storageCap, sharedMemory: sharedMemoryCapability(env) }
    },
  }
  return platform
}
