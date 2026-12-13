// The piano roll (B-023): the code of the active tab as notes on a pitch-by-step plane. Dragging a note, or an
// arrow key on the selected one (Shift+Up and Shift+Down for an octave), applies one operation to the tree through
// the same LiveCode store as the step grid (src/grid/live.ts), so the code shows it at once and a playing pattern
// swaps without stopping. Each note is a button; Tab goes from note to note in step order. A tree the roll cannot
// show opens read-only with the reason. Since B-103 a click on an empty cell adds a note, Delete or Backspace removes
// the selected one, and dragging a note's right end (or Shift+Right and Shift+Left) changes how many steps it lasts;
// each is one operation and one undo step too. Layers of different step counts (polymeter, B-104) share the steps
// of the least common multiple of their counts, so a note of a coarser layer moves and grows by its layer's step.
// A roll wider than its panel scrolls sideways, and while the shown code plays a playhead marks the step heard now
// and the roll scrolls to keep it in view. Since B-218 a tab without notes leads with "Try a melody", which writes a
// short tune into a new tab (or into this one, when it is empty) through one replace operation. Since B-235 a
// black-key row is named as the code writes its notes (eb5, not d#5), and since B-222 each layer's notes carry its
// track colour, as the layer's strip does in the mixer.

import {
  addNote, deleteNote, mixerWords, moveNote, resizeNote, treeToRoll, type RollMove, type RollNote, type RollView, type Value,
} from '@creamymusic/core'
import type { PatternNode } from '@creamymusic/core'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { chanceMark, chanceWords } from '../grid/chance.ts'
import type { LiveCode, LiveSnapshot } from '../grid/live.ts'
import { hasNotes, melodyOp } from './melody.ts'
import { rowNamer } from './names.ts'
import './roll.css'

type Spot = { pitch: number; step: number }
const label = (value: Value) => String(value)
const BLACK = new Set([1, 3, 6, 8, 10])
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
/** Layer `i`'s track colour, the one its strip has in the mixer (docs/design.md, Track colours). */
const TRACK_COLOURS = 8
const colour = (i: number) => ({ '--cm-note-colour': `var(--cm-track-${(i % TRACK_COLOURS) + 1})` }) as CSSProperties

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

type Shown = Extract<RollView, { ok: true }>
/** A drag of a note (`move`) or of its right end (`length`); `w` is the width of one step. */
type Drag = { mode: 'move' | 'length'; note: RollNote; x: number; y: number; w: number; h: number; to: Spot; length: number }
const steps = (n: number) => `${n} ${n === 1 ? 'step' : 'steps'}`
/** The first note of Try a melody (c4 on step 1), which takes the focus. */
const FIRST: Spot = { pitch: 60, step: 0 }

export function PianoRoll({ live }: { live: LiveCode }) {
  const snap = useSyncExternalStore(live.subscribe, live.snapshot)
  const view: RollView = useMemo(
    () => (snap.evaluation.ok ? treeToRoll(snap.evaluation.node) : { ok: false, reason: 'The code has an error; fix it to edit the piano roll.' }),
    [snap],
  )
  const help = useId()
  const emptyHelp = useId()
  const [selected, setSelected] = useState<Spot | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [ghost, setGhost] = useState<(Spot & { length: number }) | null>(null)
  const drag = useRef<Drag | null>(null)
  const refocus = useRef<Spot | null>(null)
  const refocusPanel = useRef(false)
  const plane = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [head, setHead] = useState<number | null>(null)
  const count = view.ok ? view.roll.steps : 0

  // The playhead: the step heard now, read once per animation frame while the shown code plays.
  useEffect(() => {
    if (!count) return
    let frame = 0
    const tick = () => {
      const cycle = live.playhead?.()
      const step = cycle === undefined ? null : Math.min(count - 1, Math.floor((cycle - Math.floor(cycle)) * count))
      setHead(step)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      setHead(null)
    }
  }, [live, count])

  // A playhead that leaves the visible part of a wide roll brings the steps from it on into view (not mid-drag).
  useLayoutEffect(() => {
    const box = scroller.current
    const mark = box?.querySelector<HTMLElement>('.cm-roll-playhead')
    if (!box || !mark || drag.current) return
    // Measured in the scroll box's content, not from the mark's offset parent, which sits inset in the box (B-210).
    const left = mark.getBoundingClientRect().left - box.getBoundingClientRect().left - box.clientLeft + box.scrollLeft
    if (left >= box.scrollLeft && left + mark.offsetWidth <= box.scrollLeft + box.clientWidth) return
    const key = box.querySelector<HTMLElement>('.cm-roll-key')?.offsetWidth ?? 0
    box.scrollLeft = Math.max(0, left - key)
  }, [head])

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
    if (refocusPanel.current) {
      refocusPanel.current = false
      plane.current?.closest<HTMLElement>('[role="region"]')?.focus()
    }
    const to = refocus.current
    if (!to) return
    refocus.current = null
    plane.current?.querySelector<HTMLButtonElement>(`[data-note="${to.pitch}:${to.step}"]`)?.focus()
  })

  /** Writes the tune into the shown tab when it is empty, else into a new tab, and puts the focus on its first note. */
  const tryMelody = () => {
    const { code, evaluation } = live.snapshot()
    if (!evaluation.ok) return
    if (code.trim() === '') {
      refocus.current = FIRST
      setSelected(FIRST)
      live.edit(melodyOp(evaluation.node), 'roll')
      return setNote('Added a short melody. Press Play to hear it.')
    }
    // Opening a tab never changes what plays (B-204), so the tune waits for Play, as New arrangement does.
    const name = live.arrange?.openTab('Melody', (n) => `Opened ${n}, a short melody. Press Play to hear it.`)
    const { evaluation: now } = live.snapshot()
    if (!name || !now.ok) return
    refocus.current = FIRST
    setSelected(FIRST)
    setNote(null)
    live.edit(melodyOp(now.node), 'roll', { keep: true })
  }
  const melodyButton = (
    <button type="button" className="cm-button btn btn--quiet btn--sm" aria-describedby={emptyHelp} onClick={tryMelody}>
      Try a melody
    </button>
  )

  // Code of sounds only, or no code at all (B-218): the button first, the code for notes only as a second way in.
  if (!view.ok && snap.evaluation.ok && !hasNotes(snap.evaluation.node)) {
    return (
      <div className="cm-roll-empty" data-testid="roll-empty">
        {melodyButton}
        <p id={emptyHelp} className="cm-soft">
          {snap.code.trim() === ''
            ? 'This tab is empty. Try a melody writes a short tune into it, to play and change here.'
            : 'This tab has no notes for the piano roll to show. Try a melody opens a new tab with a short tune, to play and change here.'}
        </p>
        <p className="cm-soft">
          Or write notes in the code, such as <code>c3 e3 g3 c4</code>.
        </p>
      </div>
    )
  }

  if (!view.ok) {
    return (
      <p data-testid="roll-readonly" className="cm-grid-readonly">
        <span className="cm-section-label">Read only</span> {view.reason}
      </p>
    )
  }

  const { notes } = view.roll
  /** How many steps one step of the note's layer lasts: more than 1 in a coarser layer of a polymeter. */
  const unit = (n: RollNote) => count / view.lanes[n.lane].cells.length
  const ordered = [...notes].sort((a, b) => a.step - b.step || b.pitch - a.pitch)
  const name = rowNamer(notes)

  /**
   * Applies one edit, made on the tree as it is now (with `n`, the note `n` stands for there), and says what it did
   * or why it cannot; `focus` is the note to give the focus to afterwards.
   */
  const run = (
    n: RollNote | null,
    edit: (root: PatternNode, now: Shown, from: RollNote) => RollMove,
    done: (value: Value) => string,
    focus: Spot | null,
  ) => {
    const { evaluation } = live.snapshot()
    if (!evaluation.ok) return
    const now = treeToRoll(evaluation.node)
    if (!now.ok) return
    const from = n ? now.roll.notes.find((m) => m.pitch === n.pitch && m.step === n.step) : undefined
    if (n && !from) return
    const result = edit(evaluation.node, now, from!)
    if (!result.ok) return setNote(result.reason)
    refocus.current = focus
    setSelected(focus)
    live.edit(result.op, 'roll')
    setNote(done(result.value))
  }

  /** Moves `n` to `to` through one operation on the tree as it is now, or says why it cannot. */
  const commit = (n: RollNote, to: Spot) =>
    run(n, (root, now, from) => moveNote(root, now, from, to), (v) => `Moved ${label(n.value)} to ${label(v)}, step ${to.step + 1}.`, to)
  const resize = (n: RollNote, length: number) =>
    run(n, (root, now, from) => resizeNote(root, now, from, length), (v) => `${label(v)} now lasts ${steps(length)}.`, n)
  const add = (to: Spot) =>
    run(null, (root, now) => addNote(root, now, to), (v) => `Added ${label(v)}, step ${to.step + 1}.`, to)
  const remove = (n: RollNote) => {
    // The focus goes on to the next note in Tab order, else the one before, else the panel.
    const i = ordered.indexOf(n)
    const next = ordered[i + 1] ?? ordered[i - 1]
    if (!next) refocusPanel.current = true
    run(n, (root, now, from) => deleteNote(root, now, from), (v) => `Deleted ${label(v)}, step ${n.step + 1}.`, next ?? null)
  }

  const onKeyDown = (e: KeyboardEvent, n: RollNote) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      return remove(n)
    }
    if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault()
      return resize(n, n.length + (e.key === 'ArrowRight' ? unit(n) : -unit(n)))
    }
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
    commit(n, { pitch: n.pitch + d[0], step: n.step + d[1] * unit(n) })
  }

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>, n: RollNote) => {
    if (e.button !== 0) return
    const box = e.currentTarget.getBoundingClientRect()
    // One step is as wide as a cell; the button spans `length` of them.
    const cell = plane.current?.querySelector('[data-cell]')?.getBoundingClientRect()
    const mode = (e.target as Element).closest('.cm-note-end') ? 'length' : 'move'
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
    const to = { pitch: n.pitch, step: n.step }
    drag.current = { mode, note: n, x: e.clientX, y: e.clientY, w: cell?.width || box.width / n.length, h: cell?.height || box.height, to, length: n.length }
    setSelected(to)
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (d.mode === 'length') {
      const u = unit(d.note)
      const length = clamp(d.note.length + Math.round((e.clientX - d.x) / (d.w * u)) * u, u, count - d.note.step)
      if (length === d.length) return
      d.length = length
      return setGhost({ ...d.to, length })
    }
    const to = {
      pitch: clamp(d.note.pitch - Math.round((e.clientY - d.y) / d.h), lo, hi),
      step: clamp(d.note.step + Math.round((e.clientX - d.x) / (d.w * unit(d.note))) * unit(d.note), 0, count - d.note.length),
    }
    if (to.pitch === d.to.pitch && to.step === d.to.step) return
    d.to = to
    setGhost({ ...to, length: d.length })
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    setGhost(null)
    if (!d) return
    if (d.mode === 'length' && d.length !== d.note.length) resize(d.note, d.length)
    if (d.mode === 'move' && (d.to.pitch !== d.note.pitch || d.to.step !== d.note.step)) commit(d.note, d.to)
  }
  const onPointerCancel = () => {
    drag.current = null
    setGhost(null)
  }

  const pitches = Array.from({ length: hi - lo + 1 }, (_, i) => hi - i)
  const row = (pitch: number) => hi - pitch + 2
  const dragged = drag.current?.note

  return (
    <div className="cm-roll-wrap">
      <p id={help} className="cm-soft">
        Click an empty cell to add a note. Drag a note, or select it and press the arrow keys; Shift with Up or Down
        moves an octave. Drag a note's right end, or press Shift with Right or Left, to make it longer or shorter;
        Delete removes it.
      </p>
      <div ref={scroller} className="cm-roll-scroll" data-testid="roll-scroll">
        <div
          ref={plane}
          role="group"
          aria-label={`Piano roll, ${steps(count)}, ${name(lo)} to ${name(hi)}`}
          aria-describedby={help}
          data-testid="piano-roll"
          className="cm-roll"
          style={{
            gridTemplateColumns: `minmax(2.5rem, max-content) repeat(${count}, minmax(1.25rem, var(--cm-step-max, 2.75rem)))`,
            gridTemplateRows: `auto repeat(${pitches.length}, var(--cm-roll-row))`,
            ['--cm-roll-rows' as string]: pitches.length,
          }}
        >
          {Array.from({ length: count }, (_, s) => (
            <span key={`h${s}`} aria-hidden="true" data-head={s} className={`cm-roll-head${s % 4 === 0 ? ' cm-beat' : ''}`} style={{ gridRow: 1, gridColumn: s + 2 }}>
              {s + 1}
            </span>
          ))}
          {pitches.map((p) => (
            <span key={`k${p}`} aria-hidden="true" className={`cm-roll-key${BLACK.has(p % 12) ? ' cm-black' : ''}`} style={{ gridRow: row(p), gridColumn: 1 }}>
              {name(p)}
            </span>
          ))}
          {pitches.flatMap((p) =>
            Array.from({ length: count }, (_, s) => (
              // A click adds a note; by keyboard, notes are added in the code (the cells are not in the Tab order).
              <span
                key={`c${p}:${s}`}
                aria-hidden="true"
                data-cell={`${p}:${s}`}
                className={`cm-roll-cell${BLACK.has(p % 12) ? ' cm-black' : ''}${s % 4 === 0 ? ' cm-beat' : ''}`}
                style={{ gridRow: row(p), gridColumn: s + 2 }}
                onClick={() => add({ pitch: p, step: s })}
              />
            )),
          )}
          {ordered.map((n) => {
            const at = ghost && dragged === n ? ghost : n
            const isSelected = selected?.pitch === n.pitch && selected.step === n.step
            const random = !!(view.lanes[n.lane]?.cells[n.step / unit(n)]?.degrade || view.lanes[n.lane]?.degrade)
            return (
              <button
                key={`${n.lane}:${n.step}:${n.pitch}`}
                type="button"
                className="cm-note"
                data-note={`${n.pitch}:${n.step}`}
                data-selected={isSelected || undefined}
                data-dragging={(ghost && dragged === n) || undefined}
                data-random={random || undefined}
                data-lane={n.lane}
                aria-label={`${label(n.value)}, step ${n.step + 1}${n.length > 1 ? `, ${steps(n.length)}` : ''}${random ? ', plays at random' : ''}`}
                // Explicit, because WebKit leaves buttons out of the Tab order otherwise.
                tabIndex={0}
                data-length={n.length}
                style={{ ...colour(n.lane), gridRow: row(at.pitch), gridColumn: `${at.step + 2} / span ${at.length}` }}
                onFocus={() => !isSelected && setSelected({ pitch: n.pitch, step: n.step })}
                onKeyDown={(e) => onKeyDown(e, n)}
                onPointerDown={(e) => onPointerDown(e, n)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
              >
                <span aria-hidden="true" className="cm-note-end" />
              </button>
            )
          })}
          {head !== null && (
            <span
              aria-hidden="true"
              data-testid="roll-playhead"
              data-step={head}
              className="cm-roll-playhead"
              style={{ gridRow: `2 / span ${pitches.length}`, gridColumn: head + 2 }}
            />
          )}
        </div>
      </div>
      {view.lanes.map((l, i) =>
        l.degrade ? (
          // A ? on a whole row (B-136): the roll has a row per pitch, so its amount is said per layer here.
          <p key={l.id} className="cm-soft" data-testid="roll-chance">
            {view.lanes.length > 1 ? `Layer ${i + 1}` : 'The pattern'} has <code>{chanceMark(l.degrade.amount)}</code>: it {chanceWords(l.degrade.amount)}.
          </p>
        ) : null,
      )}
      {view.lanes.map((l, i) => {
        // Mixer settings on a whole layer (B-172), as the Mixer panel has them.
        const words = mixerWords(l)
        return words ? (
          <p key={`m${l.id}`} className="cm-soft" data-testid="roll-mixer">
            {view.lanes.length > 1 ? `Layer ${i + 1}` : 'The pattern'} mixer: {words}.
          </p>
        ) : null
      })}
      {notes.length === 0 && (
        <div className="cm-roll-empty" data-testid="roll-empty">
          {melodyButton}
          <p id={emptyHelp} className="cm-soft">
            No notes yet. Click a cell to add one, or try a melody in a new tab.
          </p>
          <p className="cm-soft">
            Or write notes in the code, such as <code>c3 e3 g3 c4</code>.
          </p>
        </div>
      )}
      <span role="status" className="cm-soft">
        {note}
      </span>
    </div>
  )
}
