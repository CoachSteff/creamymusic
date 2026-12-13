import { useEffect, useRef, useState } from 'react'
import { METER_FLOOR_DB, createBallistics, meterDbToPos, type MeterSource, type MeterState } from './ballistics.ts'
import { formatDb } from './db.ts'
import './controls.css'

export interface MeterProps {
  label: string
  source: MeterSource
  dense?: boolean
  /** The name in the meter's accessible names when the label on screen says less; an empty label then shows none. */
  name?: string
  // Run the meter for this many milliseconds of simulated time, draw once and stop (screenshots, reduced motion).
  stillAt?: number
}

const SCALE = [6, 0, -6, -12, -24, -36, -60]
const MAX_DB = 6
const ZONES = [
  { from: METER_FLOOR_DB, to: -12, token: '--cm-meter-safe' },
  { from: -12, to: -3, token: '--cm-meter-warn' },
  { from: -3, to: MAX_DB, token: '--cm-meter-hot' },
]

export function Meter({ label, source, dense, name = label, stillAt }: MeterProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const ballistics = useRef<ReturnType<typeof createBallistics> | null>(null)
  const [clipped, setClipped] = useState(false)
  const [peakText, setPeakText] = useState(formatDb(-Infinity))

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    let colours = readColours(el)
    let coloursAt = 0
    const report = (s: MeterState) => {
      el.dataset.level = s.level.toFixed(1)
      el.dataset.peak = s.peak.toFixed(1)
      setClipped(s.clipped)
      setPeakText(formatDb(s.peak <= METER_FLOOR_DB ? -Infinity : s.peak))
    }

    if (stillAt !== undefined) {
      let t = 0
      const b = createBallistics(() => t)
      ballistics.current = b
      for (; t <= stillAt; t += 16) b.update(source.read(t))
      draw(el, b.state, colours)
      report(b.state)
      return
    }

    const b = createBallistics()
    ballistics.current = b
    let frame = 0
    let raf = 0
    const tick = (now: number) => {
      if (now - coloursAt > 500) {
        colours = readColours(el) // follows a theme switch within half a second
        coloursAt = now
      }
      const s = b.update(source.read(now))
      draw(el, s, colours)
      if (frame++ % 6 === 0) report(s) // the readout and lamp update at 10 Hz, the bar at frame rate
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [source, stillAt])

  return (
    <div className={`cm-meter${dense ? ' cm-dense' : ''}`}>
      {label && <span className="cm-control-label">{label}</span>}
      <div className="cm-meter-body">
        <canvas ref={canvas} className="cm-meter-canvas" role="img" aria-label={`${name} level meter`} />
        <ol className="cm-meter-scale" aria-hidden="true">
          {SCALE.map((db) => (
            <li key={db} style={{ bottom: `${meterDbToPos(db) * 100}%` }}>
              {db > 0 ? `+${db}` : db}
            </li>
          ))}
        </ol>
      </div>
      <output className="cm-control-value" aria-label={`${name} peak`}>
        {peakText}
      </output>
      <button
        type="button"
        className="cm-clip-lamp"
        data-lit={clipped}
        aria-label={clipped ? `${name} clipped; reset clip` : `${name} clip lamp, not clipped`}
        onClick={() => {
          ballistics.current?.resetClip()
          setClipped(false)
        }}
      >
        CLIP
      </button>
    </div>
  )
}

type Colours = Record<'well' | 'peak' | '--cm-meter-safe' | '--cm-meter-warn' | '--cm-meter-hot', string>

function readColours(el: HTMLElement): Colours {
  const cs = getComputedStyle(el)
  const v = (name: string) => cs.getPropertyValue(name).trim()
  return {
    well: v('--cm-meter-well'),
    peak: v('--cm-meter-peak'),
    '--cm-meter-safe': v('--cm-meter-safe'),
    '--cm-meter-warn': v('--cm-meter-warn'),
    '--cm-meter-hot': v('--cm-meter-hot'),
  }
}

function draw(el: HTMLCanvasElement, s: MeterState, c: Colours) {
  const dpr = window.devicePixelRatio || 1
  const w = Math.round(el.clientWidth * dpr)
  const h = Math.round(el.clientHeight * dpr)
  if (el.width !== w || el.height !== h) {
    el.width = w
    el.height = h
  }
  const ctx = el.getContext('2d')
  if (!ctx || !w || !h) return
  const y = (db: number) => h - meterDbToPos(db) * h
  ctx.fillStyle = c.well
  ctx.fillRect(0, 0, w, h)
  const pad = Math.max(1, Math.round(2 * dpr))
  for (const z of ZONES) {
    if (s.level <= z.from) break
    const top = y(Math.min(s.level, z.to))
    ctx.fillStyle = c[z.token as keyof Colours]
    ctx.fillRect(pad, top, w - 2 * pad, y(z.from) - top)
  }
  if (s.peak > METER_FLOOR_DB) {
    const line = Math.max(2, Math.round(2 * dpr))
    ctx.fillStyle = c.peak
    ctx.fillRect(pad, Math.min(h - line, Math.max(0, y(s.peak) - line / 2)), w - 2 * pad, line)
  }
}
