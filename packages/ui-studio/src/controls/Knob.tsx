import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { clamp, formatDb, snap } from './db.ts'
import { sliderKey } from './keys.ts'
import './controls.css'

export interface KnobProps {
  label: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step?: number
  defaultValue?: number
  format?: (value: number) => string
  dense?: boolean
  /** The accessible name when it should say more than the label on screen, e.g. "Track 1 pan" under "Pan". */
  name?: string
  /** The id of a label the caller shows and shares, with the value, elsewhere: the knob then shows only its dial. */
  labelledBy?: string
}

const SWEEP = 270 // degrees of travel, from -135 to +135
const DRAG_PX = 200 // pixels of vertical drag for the full range; Shift makes it ten times finer

export function Knob({ label, value, onChange, min, max, step = 1, defaultValue = 0, format = formatDb, dense, name, labelledBy }: KnobProps) {
  const labelId = useId()
  const drag = useRef<{ y: number; value: number } | null>(null)
  const set = (v: number) => onChange(clamp(snap(v, step / 10, min), min, max))

  function onKeyDown(e: KeyboardEvent) {
    const k = sliderKey(e)
    if (k === null) return
    e.preventDefault()
    set(k === 'min' ? min : k === 'max' ? max : value + k * step)
  }
  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
    drag.current = { y: e.clientY, value }
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const px = DRAG_PX * (e.shiftKey ? 10 : 1)
    set(d.value + ((d.y - e.clientY) / px) * (max - min))
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }

  const t = (clamp(value, min, max) - min) / (max - min)
  const origin = min < 0 && max > 0 ? -min / (max - min) : 0 // bipolar knobs fill from the centre
  const angle = (x: number) => -SWEEP / 2 + x * SWEEP
  const text = format(value)

  return (
    <div className={`cm-knob${dense ? ' cm-dense' : ''}`}>
      {!labelledBy && (
        <span className="cm-control-label" id={labelId}>
          {label}
        </span>
      )}
      <div
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-labelledby={name ? undefined : (labelledBy ?? labelId)}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(3))}
        aria-valuetext={text}
        className="cm-knob-dial"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => set(defaultValue)}
      >
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path className="cm-knob-track" d={arc(angle(0), angle(1))} />
          {t !== origin && <path className="cm-knob-value" d={arc(angle(Math.min(t, origin)), angle(Math.max(t, origin)))} />}
          <circle className="cm-knob-body" cx="24" cy="24" r="14" />
          <line className="cm-knob-pointer" x1="24" y1="24" x2="24" y2="12" transform={`rotate(${angle(t)} 24 24)`} />
        </svg>
      </div>
      {!labelledBy && (
        <output className="cm-control-value" aria-hidden="true">
          {text}
        </output>
      )}
    </div>
  )
}

function arc(fromDeg: number, toDeg: number, r = 20, c = 24): string {
  const p = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180
    return `${(c + r * Math.cos(rad)).toFixed(3)} ${(c + r * Math.sin(rad)).toFixed(3)}`
  }
  return `M ${p(fromDeg)} A ${r} ${r} 0 ${toDeg - fromDeg > 180 ? 1 : 0} 1 ${p(toDeg)}`
}
