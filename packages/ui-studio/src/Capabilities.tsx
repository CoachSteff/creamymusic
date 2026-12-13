import { useEffect, useState } from 'react'
import type { Capability, CapabilityReport, Platform } from '@creamymusic/platform'
import type { OfflineState } from './offline.ts'

// What this browser can do, in the About dialog (B-210): plain words for a first-time visitor. The platform's own
// reasons stay as they are for the agent tools. The AI model is left out until the agent chat is built.
type Shown = Exclude<keyof CapabilityReport, 'llm'>

const labels: Record<Shown | 'offline', string> = {
  midi: 'MIDI',
  serial: 'USB devices',
  osc: 'OSC',
  storage: 'Saving',
  offline: 'Offline',
  sharedMemory: 'Audio',
}

export function describeCapability(key: Shown, c: Capability): string {
  const ok = c.status === 'available'
  switch (key) {
    case 'midi':
      if (ok) return 'Ready for keyboards and synths.'
      if (c.status === 'permission-needed')
        return /refused/i.test(c.reason)
          ? "Not allowed. Allow MIDI for this site in the browser's site settings, then reload the page."
          : 'Ready once you allow it: the browser asks the first time.'
      return 'Not in this browser. The desktop app has it.'
    case 'serial':
      if (ok) return 'Ready for devices on a USB cable, such as a microcontroller.'
      if (c.status === 'permission-needed') return 'Ready once you allow it: the browser asks the first time.'
      return 'Not in this browser.'
    case 'osc':
      return ok ? 'Ready to control other music apps on your network.' : 'Only in the desktop app.'
    case 'storage':
      return ok ? 'Your songs are kept in this browser.' : 'This browser does not let the studio save, so songs are lost when the page closes.'
    case 'sharedMemory':
      return ok ? 'Plays in its fastest mode.' : 'Plays normally. The fastest mode is not open to this page.'
  }
}

/** Whether the studio works without a connection: the service worker's state (offline.ts), or the desktop app. */
export function describeOffline(state: OfflineState | undefined, protocol: string): string {
  if (state === 'ready' || !/^https?:$/.test(protocol)) return 'Works without an internet connection.'
  if (state === 'pending') return 'Works without an internet connection once this first visit has loaded.'
  return 'Needs an internet connection.'
}

const order: Shown[] = ['midi', 'serial', 'osc', 'storage']

export function Capabilities({ platform }: { platform: Platform }) {
  const [report, setReport] = useState<CapabilityReport>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    let live = true
    platform.detectCapabilities().then(
      (r) => live && setReport(r),
      (e: unknown) => live && setError(String(e)),
    )
    return () => {
      live = false
    }
  }, [platform])

  if (error) return <p role="alert">Could not check this browser: {error}</p>
  if (!report) return <p>Checking what this browser can do…</p>

  const offline = window.__creamOffline?.state
  const row = (key: Shown | 'offline', status: string, text: string) => [
    <dt key={`${key}-label`}>{labels[key]}</dt>,
    <dd key={key} data-testid={`capability-${key}`} data-status={status}>
      {text}
    </dd>,
  ]
  return (
    <section aria-label="What this browser can do" data-testid="capabilities">
      <dl>
        {order.map((key) => row(key, report[key].status, describeCapability(key, report[key])))}
        {row('offline', offline ?? 'unsupported', describeOffline(offline, location.protocol))}
        {row('sharedMemory', report.sharedMemory.status, describeCapability('sharedMemory', report.sharedMemory))}
      </dl>
    </section>
  )
}
