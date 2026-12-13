// The piano roll (B-023): the code of the active tab as notes on a pitch-by-step plane. Dragging a note, or an
// arrow key on the selected one (Shift+Up and Shift+Down for an octave), applies one operation to the tree through
// the same LiveCode store as the step grid (src/grid/live.ts), so the code shows it at once and a playing pattern
// swaps without stopping. Each note is a button; Tab goes from note to note in step order. A tree the roll cannot
// show opens read-only with the reason.

import { moveNote, noteName, treeToRoll, type RollNote, type RollView, type Value } from '@creamymusic/core'
import { useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react'
import type { LiveCode, LiveSnapshot } from '../grid/live.ts'
import './roll.css'

type Spot = { pitch: number; step: number }
const label = (value: Value) => String(value)
const BLACK = new Set([1, 3, 6, 8, 10])
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** The pitches to show: the notes with some room around them, at least an octave, inside MIDI 0 to 127. */
function rangeOf(pitches: number[]): { lo: number; hi: number } {
  if (pitches.length === 0) return { lo: 48, hi: 72 }
  let lo = Math.min(...pitches) - 2
  let hi = Math.max(...pitches) + 2
  while (hi - lo < 12) {
    hi++
    if (hi - lo < 12) lo--
  }
  return { lo: Math.max(0, lo), hi: Math.min(127, hi) }
}

type Drag = { note: RollNote; x: number; y: number; w: number; h: number; to: Spot }

export function PianoRoll({ live }: { live: LiveCode }) {
  const snap = useSyncExternalStore(live.subscribe, live.snapshot)
  const view: RollView = useMemo(
    () => (snap.evaluation.ok ? treeToRoll(snap.evaluation.node) : { ok: false, reason: 'The code has an error; fix it to edit the piano roll.' }),
    [snap],
  )
  const help = useId()
  const [selected, setSelected] = useState<Spot | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [ghost, setGhost] = useState<Spot | null>(null)
  const drag = useRef<Drag | null>(null)
  const refocus = useRef<Spot | null>(null)
  const plane = useRef<HTMLDivElement>(null)

  // The pitch range stays while the roll edits, so a note dragged to the edge does not make the rows jump.
  const range = useRef<{ snap?: LiveSnapshot; lo: number; hi: number }>({ lo: 48, hi: 72 })
  if (range.current.snap !== snap) {
    const next = rangeOf(view.ok ? view.roll.notes.map((n) => n.pitch) : [])
    const prev = range.current
    const keep = snap.source === 'roll' && prev.snap
    range.current = { snap, lo: keep ? Math.min(prev.lo, next.lo) : next.lo, hi: keep ? Math.max(prev.hi, next.hi) : next.hi }
  }
  const { lo, hi } = range.current

  // After an edit the moved note is a new button; give it the focus back.
  useLayoutEffect(() => {
    const to = refocus.current
    if (!to) return
    refocus.current = null
    plane.current?.querySelector<HTMLButtonElement>(`[data-note="${to.pitch}:${to.step}"]`)?.focus()
  })

  if (!view.ok) {
    return (
      <p data-testid="roll-readonly" className="cm-grid-readonly">
        <span className="cm-section-label">Read only</span> {view.reason}
      </p>
    )
  }

  const { steps, notes } = view.roll

  /** Moves `n` to `to` through one operation on the tree as it is now, or says why it cannot. */
  const commit = (n: RollNote, to: Spot) => {
    const { evaluation } = live.snapshot()
    if (!evaluation.ok) return
    const now = treeToRoll(evaluation.node)
    const from = now.ok && now.roll.notes.find((m) => m.pitch === n.pitch && m.step === n.step)
    if (!now.ok || !from) return
    const result = moveNote(evaluation.node, now, from, to)
    if (!result.ok) return setNote(result.reason)
    refocus.current = to
    setSelected(to)
    live.edit(result.op, 'roll')
    setNote(`Moved ${label(n.value)} to ${label(result.value)}, step ${to.step + 1}.`)
  }

  const onKeyDown = (e: KeyboardEvent, n: RollNote) => {
    const octave = e.shiftKey ? 12 : 1
    const by: Record<string, [number, number]> = {
      ArrowUp: [octave, 0],
      ArrowDown: [-octave, 0],
      ArrowRight: [0, 1],
      ArrowLeft: [0, -1],
    }
    const d = by[e.key]
    if (!d || e.altKey || e.ctrlKey || e.metaKey || (e.shiftKey && d[1] !== 0)) return
    e.preventDefault()
    commit(n, { pitch: n.pitch + d[0], step: n.step + d[1] })
  }

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>, n: RollNote) => {
    if (e.button !== 0) return
    const box = e.currentTarget.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
    drag.current = { note: n, x: e.clientX, y: e.clientY, w: box.width, h: box.height, to: { pitch: n.pitch, step: n.step } }
    setSelected({ pitch: n.pitch, step: n.step })
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const to = {
      pitch: clamp(d.note.pitch - Math.round((e.clientY - d.y) / d.h), lo, hi),
      step: clamp(d.note.step + Math.round((e.clientX - d.x) / d.w), 0, steps - 1),
    }
    if (to.pitch === d.to.pitch && to.step === d.to.step) return
    d.to = to
    setGhost(to)
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    setGhost(null)
    if (d && (d.to.pitch !== d.note.pitch || d.to.step !== d.note.step)) commit(d.note, d.to)
  }
  const onPointerCancel = () => {
    drag.current = null
    setGhost(null)
  }

  const pitches = Array.from({ length: hi - lo + 1 }, (_, i) => hi - i)
  const row = (pitch: number) => hi - pitch + 2
  const ordered = [...notes].sort((a, b) => a.step - b.step || b.pitch - a.pitch)
  const dragged = drag.current?.note

  return (
    <div className="cm-roll-wrap">
      <p id={help} className="cm-soft">
        Drag a note, or select it and press the arrow keys; Shift with Up or Down moves an octave.
      </p>
      <div
        ref={plane}
        role="group"
        aria-label={`Piano roll, ${steps} ${steps === 1 ? 'step' : 'steps'}, ${noteName(lo)} to ${noteName(hi)}`}
        aria-describedby={help}
        data-testid="piano-roll"
        className="cm-roll"
        style={{
          gridTemplateColumns: `minmax(2.5rem, max-content) repeat(${steps}, minmax(1.25rem, 2.75rem))`,
          gridTemplateRows: `auto repeat(${pitches.length}, var(--cm-roll-row))`,
        }}
      >
        {Array.from({ length: steps }, (_, s) => (
          <span key={`h${s}`} aria-hidden="true" className={`cm-grid-head${s % 4 === 0 ? ' cm-beat' : ''}`} style={{ gridRow: 1, gridColumn: s + 2 }}>
            {s + 1}
          </span>
        ))}
        {pitches.map((p) => (
          <span key={`k${p}`} aria-hidden="true" className={`cm-roll-key${BLACK.has(p % 12) ? ' cm-black' : ''}`} style={{ gridRow: row(p), gridColumn: 1 }}>
            {noteName(p)}
          </span>
        ))}
        {pitches.flatMap((p) =>
          Array.from({ length: steps }, (_, s) => (
            <span
              key={`c${p}:${s}`}
              aria-hidden="true"
              data-cell={`${p}:${s}`}
              className={`cm-roll-cell${BLACK.has(p % 12) ? ' cm-black' : ''}${s % 4 === 0 ? ' cm-beat' : ''}`}
              style={{ gridRow: row(p), gridColumn: s + 2 }}
            />
          )),
        )}
        {ordered.map((n) => {
          const at = ghost && dragged === n ? ghost : n
          const isSelected = selected?.pitch === n.pitch && selected.step === n.step
          const random = !!view.lanes[n.lane]?.cells[n.step]?.degrade
          return (
            <button
              key={`${n.lane}:${n.step}:${n.pitch}`}
              type="button"
              className="cm-note"
              data-note={`${n.pitch}:${n.step}`}
              data-selected={isSelected || undefined}
              data-dragging={(ghost && dragged === n) || undefined}
              data-random={random || undefined}
              aria-label={`${label(n.value)}, step ${n.step + 1}${random ? ', plays at random' : ''}`}
              // Explicit, because WebKit leaves buttons out of the Tab order otherwise.
              tabIndex={0}
              style={{ gridRow: row(at.pitch), gridColumn: at.step + 2 }}
              onFocus={() => !isSelected && setSelected({ pitch: n.pitch, step: n.step })}
              onKeyDown={(e) => onKeyDown(e, n)}
              onPointerDown={(e) => onPointerDown(e, n)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
            />
          )
        })}
      </div>
      {notes.length === 0 && <p className="cm-soft">No notes yet. Write notes such as "c3 e3 g3 ~" in the code.</p>}
      <span role="status" className="cm-soft">
        {note}
      </span>
    </div>
  )
}
