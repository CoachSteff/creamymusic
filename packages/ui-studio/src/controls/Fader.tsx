import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { FADER_MAX_DB, clampFaderDb, faderDbToPos, faderPosToDb, formatDb, snap, stepFaderDb } from './db.ts'
import { sliderKey } from './keys.ts'
import './controls.css'

export interface FaderProps {
  label: string
  value: number // dB; -Infinity is the bottom stop
  onChange: (db: number) => void
  step?: number // dB per arrow key
  defaultValue?: number
  dense?: boolean
}

// aria-valuenow is the position along the travel (0-100), because the bottom stop is -Infinity dB,
// which aria-valuenow cannot hold. aria-valuetext carries the level in dB.
export function Fader({ label, value, onChange, step = 1, defaultValue = 0, dense }: FaderProps) {
  const track = useRef<HTMLDivElement>(null)
  const labelId = useId()
  const drag = useRef<{ y: number; pos: number } | null>(null)
  const pos = faderDbToPos(value)
  const text = formatDb(value)

  function onKeyDown(e: KeyboardEvent) {
    const k = sliderKey(e)
    if (k === null) return
    e.preventDefault()
    if (k === 'min') onChange(-Infinity)
    else if (k === 'max') onChange(FADER_MAX_DB)
    else onChange(stepFaderDb(value, k * step))
  }
  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
    drag.current = { y: e.clientY, pos }
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const h = track.current?.clientHeight || 1
    const p = d.pos + (d.y - e.clientY) / (h * (e.shiftKey ? 10 : 1))
    const db = faderPosToDb(p)
    onChange(db === -Infinity ? db : clampFaderDb(snap(db, 0.1)))
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }

  return (
    <div className={`cm-fader${dense ? ' cm-dense' : ''}`}>
      <span className="cm-control-label" id={labelId}>
        {label}
      </span>
      <div
        role="slider"
        tabIndex={0}
        aria-labelledby={labelId}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Number((pos * 100).toFixed(1))}
        aria-valuetext={text}
        className="cm-fader-body"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => onChange(defaultValue)}
      >
        <div className="cm-fader-track" ref={track}>
          <span className="cm-fader-unity" style={{ bottom: `${faderDbToPos(0) * 100}%` }} />
          <span className="cm-fader-thumb" style={{ bottom: `${pos * 100}%` }} />
        </div>
      </div>
      <output className="cm-control-value" aria-hidden="true">
        {text}
      </output>
    </div>
  )
}
