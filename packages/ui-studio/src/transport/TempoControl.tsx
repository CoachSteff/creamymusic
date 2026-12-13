// The tempo in the transport bar (B-109): a BPM number field and the B-016 knob, both on the same value. One
// "Tempo" label names both and the field alone shows the number (B-215), so the value is on screen once.
// BPM is cps × 240 (four beats per cycle). The range is the agent's set_tempo range, MIN_CPS..MAX_CPS; a typed
// value outside it, zero, negative or not a number is refused and the field says so, and the tempo stays.

import { bpmToCps, cpsToBpm, isValidCps, MAX_CPS, MIN_CPS } from '@creamymusic/core'
import { useId, useState } from 'react'
import { Knob } from '../controls/Knob.tsx'

const MIN_BPM = cpsToBpm(MIN_CPS)
const MAX_BPM = cpsToBpm(MAX_CPS)

/** BPM with at most one decimal, as the field and the knob show it. */
export const formatBpm = (cps: number) => String(Math.round(cpsToBpm(cps) * 10) / 10)

/** The cps for a typed BPM, or undefined when it is not a number within range. */
export function parseBpm(text: string): number | undefined {
  if (!/^\s*[+]?(\d+\.?\d*|\.\d+)\s*$/.test(text)) return undefined
  const cps = bpmToCps(Number(text))
  return isValidCps(cps) ? cps : undefined
}

export function TempoControl({ cps, onCps }: { cps: number; onCps: (cps: number) => void }) {
  const id = useId()
  // What is typed, while the field has focus; null shows the current tempo.
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && parseBpm(draft) === undefined

  return (
    <div role="group" aria-label="Tempo" className="flex items-center gap-2" data-testid="tempo">
      <label id={`${id}-label`} htmlFor={id} className="cm-control-label">
        Tempo
      </label>
      <input
        id={id}
        aria-labelledby={`${id}-label ${id}-unit`}
        type="number"
        inputMode="decimal"
        min={MIN_BPM}
        max={MAX_BPM}
        step="any"
        value={draft ?? formatBpm(cps)}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(e) => {
          const text = e.currentTarget.value
          setDraft(text)
          const next = parseBpm(text)
          if (next !== undefined && next !== cps) onCps(next)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') {
            setDraft(null)
            e.currentTarget.select()
          }
        }}
        onBlur={() => setDraft(null)}
        className="min-h-8 w-20 rounded-md border border-[var(--cm-fg-faint)] bg-[var(--cm-surface)] px-2 text-sm tabular-nums text-[var(--cm-fg)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cm-playhead)]"
      />
      <span id={`${id}-unit`} className="text-sm text-[var(--cm-fg-soft)]">
        BPM
      </span>
      <Knob
        dense
        label="Tempo"
        labelledBy={`${id}-label`}
        min={MIN_BPM}
        max={MAX_BPM}
        step={1}
        defaultValue={120}
        value={cpsToBpm(cps)}
        format={(bpm) => `${formatBpm(bpmToCps(bpm))} BPM`}
        onChange={(bpm) => {
          const next = bpmToCps(bpm)
          if (isValidCps(next) && next !== cps) onCps(next)
        }}
      />
      {invalid && (
        <span id={`${id}-error`} role="status" className="text-sm text-[var(--cm-error)]">
          {MIN_BPM} to {MAX_BPM} BPM
        </span>
      )}
    </div>
  )
}
