import { useEffect, useState } from 'react'
import type { Capability, CapabilityReport, Platform } from '@creamymusic/platform'

const labels: Record<keyof CapabilityReport, string> = {
  midi: 'MIDI',
  serial: 'Serial',
  osc: 'OSC',
  llm: 'AI model',
  storage: 'Storage',
  sharedMemory: 'Shared memory',
}

export function describeCapability(label: string, c: Capability): string {
  if (c.status === 'available') return `${label} available`
  if (c.status === 'permission-needed') return `${label} permission needed: ${c.reason}`
  return c.reason
}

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

  return (
    <section aria-label="Capabilities" data-testid="capabilities">
      <h2 className="mt-6 text-lg font-semibold">What this browser can do</h2>
      <ul className="mt-2 space-y-1">
        {(Object.keys(labels) as (keyof CapabilityReport)[]).map((key) => (
          <li key={key} data-testid={`capability-${key}`} data-status={report[key].status}>
            {describeCapability(labels[key], report[key])}
          </li>
        ))}
      </ul>
    </section>
  )
}
