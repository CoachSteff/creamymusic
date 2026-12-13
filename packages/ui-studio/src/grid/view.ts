// What the step grid draws of a tree (B-216). Most trees are core's treeToGrid as it is. When treeToGrid gives up
// only because a sound plays at two step counts (hh in a layer of 4 and one of 8) or twice on one step, the grid
// still draws every row: the other sounds stay editable, and the rows of those sounds are read only, with the
// reason above them. Editing such a row would have to pick one of its layers, so the grid leaves it to the code.

import {
  GRID_MAX_STEPS,
  GRID_STEPS,
  mixerWords,
  readLanes,
  spanOf,
  treeToGrid,
  type GridRow,
  type GridView,
  type PatternNode,
  type RationalString,
  type Value,
} from '@creamymusic/core'

/** A row the grid shows but cannot edit: one sound at one step count (`span` view steps per step). */
export type FixedRow = { sound: Value; span: number; cells: boolean[] }

export type StepGridView =
  | (Extract<GridView, { ok: true }> & {
      /** Read-only rows, in the order the code first plays them. */
      fixed: FixedRow[]
      /** Why the fixed rows are read only, one line per sound. */
      reasons: string[]
    })
  | { ok: false; reason: string }

/** Whether lanes of `counts` steps, `steps` together, are a step count treeToGrid takes. */
const fits = (steps: number, counts: number[]) =>
  (counts.length > 1 ? steps <= GRID_MAX_STEPS : (GRID_STEPS as readonly number[]).includes(steps)) ? undefined : 'misfit'

type Row = GridRow & { amounts: Set<RationalString | null>; mixers: Set<string>; twice?: number }

export function stepGridView(node: PatternNode): StepGridView {
  const view = treeToGrid(node)
  if (view.ok) return { ...view, fixed: [], reasons: [] }
  // treeToGrid's own reason stands for everything but a sound at two step counts or twice on a step.
  const read = readLanes(node, fits)
  if (!read.ok) return view
  const { lanes, steps } = read

  // One row per sound and step count, as treeToGrid would build it if every sound had one.
  const rows: Row[] = []
  for (const lane of lanes) {
    const span = spanOf(steps, lane)
    lane.cells.forEach((cell, i) => {
      if (cell.value === null) return
      let row = rows.find((r) => r.sound === cell.value && (r.span ?? 1) === span)
      if (!row) {
        row = { sound: cell.value, cells: Array(lane.cells.length).fill(false), ...(span === 1 ? {} : { span }), amounts: new Set(), mixers: new Set() }
        rows.push(row)
      }
      if (row.cells[i]) row.twice ??= i * span + 1
      row.cells[i] = true
      row.amounts.add(lane.degrade?.amount ?? null)
      row.mixers.add(mixerWords(lane))
    })
  }

  const reasons: string[] = []
  const fixedSounds = new Set<Value>()
  for (const row of rows) {
    if (fixedSounds.has(row.sound)) continue
    const all = rows.filter((r) => r.sound === row.sound)
    const twice = all.find((r) => r.twice)
    if (all.length > 1) {
      const counts = all.map((r) => r.cells.length).join(' and ')
      reasons.push(`${row.sound} plays in layers of ${counts} steps (polymeter), so its rows are read only; give it one step count in the code to edit it here.`)
    } else if (twice) {
      reasons.push(`${row.sound} plays twice on step ${twice.twice}, so its row is read only; the grid has one cell per sound and step.`)
    } else continue
    fixedSounds.add(row.sound)
  }
  if (fixedSounds.size === 0) return view

  const editable: GridRow[] = []
  const fixed: FixedRow[] = []
  for (const { amounts, mixers, twice: _twice, ...row } of rows) {
    if (fixedSounds.has(row.sound)) {
      fixed.push({ sound: row.sound, span: row.span ?? 1, cells: row.cells })
      continue
    }
    const [amount] = amounts
    const [mixer] = mixers
    if (amounts.size === 1 && amount) row.degrade = amount
    if (mixers.size === 1 && mixer) row.mixer = mixer
    editable.push(row)
  }
  return { ok: true, grid: { steps, rows: editable }, lanes, rootId: read.rootId, stacked: read.stacked, fixed, reasons }
}
