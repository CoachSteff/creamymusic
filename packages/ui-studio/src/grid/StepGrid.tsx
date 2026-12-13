// The step grid (B-022): the code of the active tab as rows per sound and 4, 8 or 16 steps. A click, Space or
// Enter on a cell applies one operation to the tree, which goes back into the code (src/grid/live.ts). Keys
// follow the WAI-ARIA APG grid pattern: arrows move, Home and End go to the start and end of a row, Ctrl+Home
// and Ctrl+End to the first and last cell. A tree the grid cannot show opens read-only with the reason. Layers of
// different step counts (polymeter, B-104) share the columns of the least common multiple of their counts; a
// coarser row has wider cells, one per step of its own. A sound the grid cannot edit at one place (at two step
// counts, or twice on a step) keeps its rows, drawn read only under the others with the reason (B-216).

import { toggleCell, type Value } from '@creamymusic/core'
import { printMini } from '@creamymusic/mini'
import { useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react'
import { chanceMark, chanceWords } from './chance.ts'
import type { LiveCode, LiveSnapshot } from './live.ts'
import { stepGridView, type StepGridView } from './view.ts'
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
  const view: StepGridView = useMemo(
    () => (snap.evaluation.ok ? stepGridView(snap.evaluation.node) : { ok: false, reason: 'The code has an error; fix it to edit the grid.' }),
    [snap],
  )
  const [focus, setFocus] = useState<[row: number, col: number]>([0, 0])
  const [name, setName] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [, rerender] = useState(0)
  const grid = useRef<HTMLDivElement>(null)

  // Rows stay while the grid edits, so a row whose last step was turned off is still there to turn back on, with
  // its cell width in polymeter. Typing, an undo or a tab switch shows the rows of the code as it is.
  const rows = useRef<{ snap?: LiveSnapshot; sounds: Value[]; spans: Map<Value, number> }>({ sounds: [], spans: new Map() })
  if (rows.current.snap !== snap) {
    const present = view.ok ? view.grid.rows.map((r) => r.sound) : []
    const keep = snap.source === 'grid'
    const kept = keep ? rows.current.sounds.filter((s) => !view.ok || !view.fixed.some((f) => f.sound === s)) : []
    const spans = new Map(keep ? rows.current.spans : [])
    if (view.ok) for (const r of view.grid.rows) spans.set(r.sound, r.span ?? 1)
    rows.current = { snap, sounds: [...kept, ...present.filter((s) => !kept.includes(s))], spans }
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
  const { fixed, reasons } = view
  // A row's cells are `span` columns wide: its sound plays in a layer of steps / span steps (polymeter).
  const spanOf = (sound: Value) => {
    const span = rows.current.spans.get(sound) ?? 1
    return steps % span === 0 ? span : 1
  }
  const polymeter = view.lanes.some((l) => l.cells.length !== steps) || sounds.some((s) => spanOf(s) !== 1)
  const on = (sound: Value, i: number) => view.grid.rows.find((r) => r.sound === sound && (r.span ?? 1) === spanOf(sound))?.cells[i] ?? false
  // A step written with ? (B-114), or in a row with a ? on it (B-136), plays on some cycles only.
  const random = (sound: Value, i: number) =>
    view.lanes.some((l) => l.cells.length * spanOf(sound) === steps && l.cells[i].value === sound && (l.cells[i].degrade || l.degrade))
  /** The amount of the ? on the whole row of `sound` (bd*4?), when it has one. */
  const rowChance = (sound: Value) => view.grid.rows.find((r) => r.sound === sound && (r.span ?? 1) === spanOf(sound))?.degrade
  /** The mixer settings of the row of `sound` (bd*4^gain(0.5), B-172), such as "gain 0.5, muted". */
  const rowMixer = (sound: Value) => view.grid.rows.find((r) => r.sound === sound && (r.span ?? 1) === spanOf(sound))?.mixer
  /** The first column of the cell of `sound` that covers column `col`. */
  const startOf = (sound: Value, col: number) => col - (col % spanOf(sound))
  const fr = Math.min(focus[0], sounds.length - 1)
  const fc = fr < 0 ? 0 : startOf(sounds[fr], Math.min(focus[1], steps - 1))

  const toggle = (row: number, step: number) => {
    const { evaluation } = live.snapshot()
    if (!evaluation.ok) return
    setFocus([row, step])
    live.edit(toggleCell(evaluation.node, view, sounds[row], step, spanOf(sounds[row])))
  }

  const move = (row: number, col: number) => {
    const r = Math.max(0, Math.min(sounds.length - 1, row))
    const c = startOf(sounds[r], Math.max(0, Math.min(steps - 1, col)))
    setFocus([r, c])
    grid.current?.querySelector<HTMLButtonElement>(`[data-cell="${r}:${c}"]`)?.focus()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const ctrl = e.ctrlKey || e.metaKey
    const to: Record<string, [number, number]> = {
      ArrowRight: [fr, fc + spanOf(sounds[fr])],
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
    if (sounds.includes(sound) || fixed.some((f) => f.sound === sound)) return setNote(`${label(sound)} already has a row.`)
    rows.current.sounds = [...sounds, sound]
    setNote(`Added a row for ${label(sound)}.`)
    rerender((n) => n + 1)
  }

  const columns = { gridTemplateColumns: `minmax(3.5rem, max-content) repeat(${steps}, minmax(1.25rem, var(--cm-step-max, 2.75rem)))` }

  return (
    <div className="cm-grid-wrap">
      {sounds.length === 0 ? (
        fixed.length === 0 && <p className="cm-soft">No sounds yet. Add a row to start.</p>
      ) : (
        <div
          ref={grid}
          role="grid"
          aria-label={`Step grid, ${steps} steps${polymeter ? ', polymeter' : ''}`}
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
              <span key={c} role="columnheader" className={`cm-grid-head cm-grid-step${c % 4 === 0 && !polymeter ? ' cm-beat' : ''}`}>
                {c + 1}
              </span>
            ))}
          </div>
          {sounds.map((sound, r) => {
            const span = spanOf(sound)
            const own = steps / span
            const chance = rowChance(sound)
            const mixer = rowMixer(sound)
            return (
              <div key={`${typeof sound}:${label(sound)}`} role="row" className="cm-grid-row" style={columns}>
                <span role="rowheader" className="cm-grid-sound">
                  {label(sound)}
                  {chance && (
                    <>
                      <span aria-hidden="true" className="cm-grid-chance" data-testid="row-chance">
                        {chanceMark(chance)}
                      </span>
                      <span className="sr-only">, {chanceWords(chance)}</span>
                    </>
                  )}
                  {mixer && (
                    <span className="cm-grid-mixer" data-testid="row-mixer">
                      <span className="sr-only">, </span>
                      {mixer}
                    </span>
                  )}
                </span>
                {Array.from({ length: own }, (_, i) => {
                  const c = i * span
                  return (
                    <span
                      key={c}
                      role="gridcell"
                      aria-colindex={polymeter ? c + 2 : undefined}
                      aria-colspan={span > 1 ? span : undefined}
                      className={c % 4 === 0 && !polymeter ? 'cm-beat' : undefined}
                      style={span > 1 ? { gridColumn: `${c + 2} / span ${span}` } : undefined}
                    >
                      <button
                        type="button"
                        className="cm-cell"
                        data-cell={`${r}:${c}`}
                        data-span={span > 1 ? span : undefined}
                        aria-pressed={on(sound, i)}
                        data-random={random(sound, i) || undefined}
                        aria-label={`${label(sound)}, step ${i + 1}${polymeter ? ` of ${own}` : ''}${random(sound, i) ? ', plays at random' : ''}`}
                        tabIndex={r === fr && c === fc ? 0 : -1}
                        onClick={() => toggle(r, c)}
                        onFocus={() => (r !== fr || c !== fc) && setFocus([r, c])}
                      />
                    </span>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
      {fixed.length > 0 && (
        <div className="cm-grid-fixed" data-testid="grid-readonly-rows">
          <p className="cm-grid-readonly">
            <span className="cm-section-label">Read only</span> {reasons.join(' ')}
          </p>
          <div role="table" aria-label="Read-only rows" className="cm-grid">
            {sounds.length === 0 && (
              <div role="row" className="cm-grid-row" style={columns}>
                <span role="columnheader" className="cm-grid-head">
                  Sound
                </span>
                {Array.from({ length: steps }, (_, c) => (
                  <span key={c} role="columnheader" className="cm-grid-head cm-grid-step">
                    {c + 1}
                  </span>
                ))}
              </div>
            )}
            {fixed.map(({ sound, span, cells }) => (
              <div key={`${typeof sound}:${label(sound)}:${span}`} role="row" className="cm-grid-row" style={columns}>
                <span role="rowheader" className="cm-grid-sound">
                  {label(sound)}
                </span>
                {cells.map((played, i) => (
                  <span
                    key={i}
                    role="cell"
                    className="cm-cell cm-cell-fixed"
                    data-on={played || undefined}
                    aria-label={`${label(sound)}, step ${i + 1} of ${cells.length}, ${played ? 'plays' : 'rests'}`}
                    style={{ gridColumn: `${i * span + 2} / span ${span}` }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      <form className="cm-grid-add" onSubmit={add}>
        <label className="cm-grid-field">
          <span className="cm-soft">Sound</span>
          <input className="cm-input" value={name} onChange={(e) => setName(e.target.value)} size={8} spellCheck={false} />
        </label>
        <button type="submit" className="cm-button btn btn--quiet btn--sm">
          Add row
        </button>
        <span role="status" className="cm-soft">
          {note}
        </span>
      </form>
    </div>
  )
}
