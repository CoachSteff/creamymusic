// The mixer (B-033): one channel strip per track, a track being one layer of the shown tab's top-level stack.
// A strip has a meter that follows the track's own signal (the worklet's per-track peak), a level fader, a pan
// knob and Mute and Solo toggles. Every control change is one tree operation through LiveCode (core/src/mixer.ts),
// written into the code as ^gain(...), ^pan(...), ^mute and ^solo on the layer.

import { setGain, setMute, setPan, setSolo, stripGain, stripPan, stripsOf, type Operation, type PatternNode, type Strip } from '@creamymusic/core'
import { printMini } from '@creamymusic/mini'
import { useEffect, useMemo, useSyncExternalStore, type CSSProperties } from 'react'
import { Fader } from '../controls/Fader.tsx'
import { Knob } from '../controls/Knob.tsx'
import { Meter } from '../controls/Meter.tsx'
import type { MeterSource } from '../controls/ballistics.ts'
import { dbToGain, gainToDb } from '../controls/db.ts'
import type { LiveCode } from '../grid/live.ts'
import './mixer.css'

const TRACK_COLOURS = 8

/** A strip level as the code keeps it: a linear factor to four decimals, as an exact decimal. */
export function gainText(db: number): string {
  const gain = Math.round(dbToGain(db) * 10000) / 10000
  return String(gain)
}

/** Pan as a musician reads it: L50, C, R25 (percent of the way to one side). */
export function panLabel(pan: number): string {
  const side = Math.round((pan - 0.5) * 200)
  return side === 0 ? 'C' : side < 0 ? `L${-side}` : `R${side}`
}

/** The track's levels, read by every strip's meter: one request to the worklet per animation frame. */
function useLevels(live: LiveCode) {
  const levels = useMemo(() => ({ peaks: {} as Record<number, number> }), [])
  useEffect(() => {
    let raf = 0
    let waiting = false
    const tick = () => {
      if (!waiting && live.mixer) {
        waiting = true
        live.mixer.levels().then(
          (peaks) => {
            levels.peaks = peaks
            waiting = false
          },
          () => (waiting = false),
        )
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [live, levels])
  return levels
}

function stripName(strip: Strip): string {
  try {
    return printMini(strip.body).text
  } catch {
    return `Track ${strip.index + 1}`
  }
}

export function MixerPanel({ live }: { live: LiveCode }) {
  const snap = useSyncExternalStore(live.subscribe, live.snapshot)
  const levels = useLevels(live)
  const sources = useMemo(() => {
    const cache = new Map<number, MeterSource>()
    return (index: number) => {
      let s = cache.get(index)
      if (!s) cache.set(index, (s = { read: () => gainToDb(levels.peaks[index] ?? 0) }))
      return s
    }
  }, [levels])

  const view = useMemo(() => {
    if (!snap.evaluation.ok) return { ok: false as const, reason: 'The code has an error; fix it to use the mixer.' }
    try {
      printMini(snap.evaluation.node)
    } catch {
      return { ok: false as const, reason: 'The code holds something the mixer cannot write back yet, such as rev or every.' }
    }
    return { ok: true as const, strips: stripsOf(snap.evaluation.node) }
  }, [snap])

  if (!view.ok) {
    return (
      <p data-testid="mixer-readonly" className="cm-grid-readonly">
        <span className="cm-section-label">Read only</span> {view.reason}
      </p>
    )
  }

  /** One operation on the current tree, only when the control really changes something. */
  const edit = (make: (root: PatternNode, strip: Strip) => Operation | undefined, index: number) => {
    const { evaluation } = live.snapshot()
    if (!evaluation.ok) return
    const strip = stripsOf(evaluation.node)[index]
    const op = strip && make(evaluation.node, strip)
    if (op) live.edit(op, 'mixer')
  }

  return (
    <div className="cm-mixer" data-testid="mixer-panel" role="group" aria-label="Mixer">
      {view.strips.map((strip) => {
        const i = strip.index
        const name = `Track ${i + 1}`
        const gain = stripGain(strip)
        const pan = stripPan(strip)
        return (
          <section
            key={i}
            className="cm-strip"
            data-testid={`strip-${i}`}
            aria-label={name}
            style={{ '--cm-strip-colour': `var(--cm-track-${(i % TRACK_COLOURS) + 1})` } as CSSProperties}
          >
            <header className="cm-strip-head">
              <h3 className="cm-strip-name">{name}</h3>
              <code className="cm-strip-code" title={stripName(strip)}>
                {stripName(strip)}
              </code>
            </header>
            <div className="cm-strip-level">
              <span className="cm-control-label" aria-hidden="true">
                Level
              </span>
              <div className="cm-strip-levels">
                <Meter dense label="" name={name} source={sources(i)} />
                <Fader
                  dense
                  label=""
                  name={`${name} level`}
                  value={gainToDb(gain)}
                  onChange={(db) => edit((root, s) => setGain(root, s, gainText(db)), i)}
                />
              </div>
            </div>
            <div className="cm-strip-side">
              <Knob
                dense
                label="Pan"
                name={`${name} pan`}
                min={0}
                max={1}
                step={0.05}
                defaultValue={0.5}
                value={pan}
                format={panLabel}
                onChange={(v) => edit((root, s) => setPan(root, s, String(Math.round(v * 1000) / 1000)), i)}
              />
              <button
                type="button"
                className="cm-toggle"
                aria-pressed={!!strip.mute}
                aria-label={`Mute ${name}`}
                onClick={() => edit((root, s) => setMute(root, s, !s.mute), i)}
              >
                Mute
              </button>
              <button
                type="button"
                className="cm-toggle"
                aria-pressed={!!strip.solo}
                aria-label={`Solo ${name}`}
                onClick={() => edit((root, s) => setSolo(root, s, !s.solo), i)}
              >
                Solo
              </button>
            </div>
          </section>
        )
      })}
    </div>
  )
}
