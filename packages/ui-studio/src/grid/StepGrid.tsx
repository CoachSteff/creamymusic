// The step grid (B-022): the code of the active tab as rows per sound and 4, 8 or 16 steps. A click, Space or
// Enter on a cell applies one operation to the tree, which goes back into the code (src/grid/live.ts). Keys
// follow the WAI-ARIA APG grid pattern: arrows move, Home and End go to the start and end of a row, Ctrl+Home
// and Ctrl+End to the first and last cell. A tree the grid cannot show opens read-only with the reason.

import { toggleCell, treeToGrid, type GridView, type Value } from '@creamymusic/core'
import { printMini } from '@creamymusic/mini'
import { useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react'
import type { LiveCode, LiveSnapshot } from './live.ts'
import './grid.css'

const NUMBER = /^-?(\d+(\.\d*)?|\.\d+)$/
const label = (sound: Value) => String(sound)

/** A typed sound name as the parser would read it, or the reason it cannot be one. */
function soundOf(text: string): { sound: Value } | { error: string } {
  const t = text.trim()
  if (!t) return { error: 'Type a sound name, such as cp.' }
  const value = NUMBER.test(t) && String(Number(t)) === t ? Number(t) : t
  try {
    printMini({ id: 'x', type: 'atom', value })
    return { sound: value }
  } catch {
    return { error: `"${t}" is not a sound name the code can hold.` }
  }
}

export function StepGrid({ live }: { live: LiveCode }) {
  const snap = useSyncExternalStore(live.subscribe, live.snapshot)
  const view: GridView = useMemo(
    () => (snap.evaluation.ok ? treeToGrid(snap.evaluation.node) : { ok: false, reason: 'The code has an error; fix it to edit the grid.' }),
    [snap],
  )
  const [focus, setFocus] = useState<[row: number, col: number]>([0, 0])
  const [name, setName] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [, rerender] = useState(0)
  const grid = useRef<HTMLDivElement>(null)

  // Rows stay while the grid edits, so a row whose last step was turned off is still there to turn back on.
  // Typing, an undo or a tab switch shows the rows of the code as it is.
  const rows = useRef<{ snap?: LiveSnapshot; sounds: Value[] }>({ sounds: [] })
  if (rows.current.snap !== snap) {
    const present = view.ok ? view.grid.rows.map((r) => r.sound) : []
    const kept = snap.source === 'grid' ? rows.current.sounds : []
    rows.current = { snap, sounds: [...kept, ...present.filter((s) => !kept.includes(s))] }
  }
  const sounds = rows.current.sounds

  if (!view.ok) {
    return (
      <p data-testid="grid-readonly" className="cm-grid-readonly">
        <span className="cm-section-label">Read only</span> {view.reason}
      </p>
    )
  }

  const { steps } = view.grid
  const on = (sound: Value, step: number) => view.grid.rows.find((r) => r.sound === sound)?.cells[step] ?? false
  // A step written with ? (B-114) plays on some cycles only.
  const random = (sound: Value, step: number) => view.lanes.some((l) => l.cells[step].value === sound && l.cells[step].degrade)
  const [fr, fc] = [Math.min(focus[0], sounds.length - 1), Math.min(focus[1], steps - 1)]

  const toggle = (row: number, step: number) => {
    const { evaluation } = live.snapshot()
    if (!evaluation.ok) return
    setFocus([row, step])
    live.edit(toggleCell(evaluation.node, view, sounds[row], step))
  }

  const move = (row: number, col: number) => {
    const r = Math.max(0, Math.min(sounds.length - 1, row))
    const c = Math.max(0, Math.min(steps - 1, col))
    setFocus([r, c])
    grid.current?.querySelector<HTMLButtonElement>(`[data-cell="${r}:${c}"]`)?.focus()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const ctrl = e.ctrlKey || e.metaKey
    const to: Record<string, [number, number]> = {
      ArrowRight: [fr, fc + 1],
      ArrowLeft: [fr, fc - 1],
      ArrowDown: [fr + 1, fc],
      ArrowUp: [fr - 1, fc],
      Home: ctrl ? [0, 0] : [fr, 0],
      End: ctrl ? [sounds.length - 1, steps - 1] : [fr, steps - 1],
    }
    const target = to[e.key]
    if (!target || e.altKey || e.shiftKey) return
    e.preventDefault()
    move(...target)
  }

  const add = (e: FormEvent) => {
    e.preventDefault()
    const read = soundOf(name)
    if ('error' in read) return setNote(read.error)
    const { sound } = read
    setName('')
    if (sounds.includes(sound)) return setNote(`${label(sound)} already has a row.`)
    rows.current.sounds = [...sounds, sound]
    setNote(`Added a row for ${label(sound)}.`)
    rerender((n) => n + 1)
  }

  const columns = { gridTemplateColumns: `minmax(3.5rem, max-content) repeat(${steps}, minmax(1.25rem, 2.75rem))` }

  return (
    <div className="cm-grid-wrap">
      {sounds.length === 0 ? (
        <p className="cm-soft">No sounds yet. Add a row to start.</p>
      ) : (
        <div
          ref={grid}
          role="grid"
          aria-label={`Step grid, ${steps} steps`}
          aria-rowcount={sounds.length + 1}
          aria-colcount={steps + 1}
          data-testid="step-grid"
          className="cm-grid"
          onKeyDown={onKeyDown}
        >
          <div role="row" className="cm-grid-row" style={columns}>
            <span role="columnheader" className="cm-grid-head">
              Sound
            </span>
            {Array.from({ length: steps }, (_, c) => (
              <span key={c} role="columnheader" className={`cm-grid-head cm-grid-step${c % 4 === 0 ? ' cm-beat' : ''}`}>
                {c + 1}
              </span>
            ))}
          </div>
          {sounds.map((sound, r) => (
            <div key={`${typeof sound}:${label(sound)}`} role="row" className="cm-grid-row" style={columns}>
              <span role="rowheader" className="cm-grid-sound">
                {label(sound)}
              </span>
              {Array.from({ length: steps }, (_, c) => (
                <span key={c} role="gridcell" className={c % 4 === 0 ? 'cm-beat' : undefined}>
                  <button
                    type="button"
                    className="cm-cell"
                    data-cell={`${r}:${c}`}
                    aria-pressed={on(sound, c)}
                    data-random={random(sound, c) || undefined}
                    aria-label={`${label(sound)}, step ${c + 1}${random(sound, c) ? ', plays at random' : ''}`}
                    tabIndex={r === fr && c === fc ? 0 : -1}
                    onClick={() => toggle(r, c)}
                    onFocus={() => (r !== fr || c !== fc) && setFocus([r, c])}
                  />
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
      <form className="cm-grid-add" onSubmit={add}>
        <label className="cm-grid-field">
          <span className="cm-soft">Sound</span>
          <input className="cm-input" value={name} onChange={(e) => setName(e.target.value)} size={8} spellCheck={false} />
        </label>
        <button type="submit" className="cm-button">
          Add row
        </button>
        <span role="status" className="cm-soft">
          {note}
        </span>
      </form>
    </div>
  )
}
