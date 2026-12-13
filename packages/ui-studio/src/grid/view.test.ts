import { apply, makeDocument, toggleCell, treeToGrid, type PatternNode } from '@creamymusic/core'
import { printMini } from '@creamymusic/mini'
import { describe, expect, it } from 'vitest'
import { evaluate } from '../transport/evaluate.ts'
import { stepGridView } from './view.ts'

const tree = (code: string): PatternNode => {
  const e = evaluate(code)
  if (!e.ok) throw new Error(e.reason)
  return e.node
}

describe('stepGridView (B-216)', () => {
  it('draws every row when one sound plays at two step counts, only that sound read only, with the reason', () => {
    const node = tree('"bd hh sd hh, ~ cp bd cp, hh*8"')
    expect(treeToGrid(node).ok).toBe(false)
    const view = stepGridView(node)
    if (!view.ok) throw new Error(view.reason)
    expect(view.grid.steps).toBe(8)
    expect(view.grid.rows).toEqual([
      { sound: 'bd', cells: [true, false, true, false], span: 2 },
      { sound: 'sd', cells: [false, false, true, false], span: 2 },
      { sound: 'cp', cells: [false, true, false, true], span: 2 },
    ])
    expect(view.fixed).toEqual([
      { sound: 'hh', span: 2, cells: [false, true, false, true] },
      { sound: 'hh', span: 1, cells: Array(8).fill(true) },
    ])
    expect(view.reasons).toEqual([
      'hh plays in layers of 4 and 8 steps (polymeter), so its rows are read only; give it one step count in the code to edit it here.',
    ])
  })

  it('a click on an editable row is one operation that leaves the read-only sound as written', () => {
    const node = tree('"bd hh sd hh, ~ cp bd cp, hh*8"')
    const view = stepGridView(node)
    if (!view.ok) throw new Error(view.reason)
    const op = toggleCell(node, view, 'sd', 0, 2)
    const next = apply(makeDocument(node), op).root
    // Step 1 of the first layer holds bd, so sd goes into the second layer's rest there.
    expect(printMini(next).text).toBe('bd hh sd hh, sd cp bd cp, hh*8')
    const after = stepGridView(next)
    if (!after.ok) throw new Error(after.reason)
    expect(after.grid.rows.find((r) => r.sound === 'sd')?.cells).toEqual([true, false, true, false])
    expect(after.fixed.map((r) => r.sound)).toEqual(['hh', 'hh'])
  })

  it('keeps a row\'s ? and mixer settings on the editable rows', () => {
    const view = stepGridView(tree('"bd*4?0.25, [~ cp ~ cp]^gain(0.5), hh*4, hh*8"'))
    if (!view.ok) throw new Error(view.reason)
    expect(view.grid.rows).toEqual([
      { sound: 'bd', cells: [true, true, true, true], span: 2, degrade: '1/4' },
      { sound: 'cp', cells: [false, true, false, true], span: 2, mixer: 'gain 0.5' },
    ])
    expect(view.fixed.map((r) => [r.sound, r.cells.length])).toEqual([['hh', 4], ['hh', 8]])
  })

  it('a sound twice on one step is read only on its own row; the other rows stay editable', () => {
    const view = stepGridView(tree('"bd sd ~ ~, bd ~ hh ~"'))
    if (!view.ok) throw new Error(view.reason)
    expect(view.grid.rows.map((r) => r.sound)).toEqual(['sd', 'hh'])
    expect(view.fixed).toEqual([{ sound: 'bd', span: 1, cells: [true, false, false, false] }])
    expect(view.reasons).toEqual(['bd plays twice on step 1, so its row is read only; the grid has one cell per sound and step.'])
  })

  it('every sound read only still draws its rows, with no editable row', () => {
    const view = stepGridView(tree('"hh*4, hh*8"'))
    if (!view.ok) throw new Error(view.reason)
    expect(view.grid.rows).toEqual([])
    expect(view.fixed).toHaveLength(2)
  })

  it('a tree treeToGrid shows is unchanged, and one it cannot read keeps its reason', () => {
    const node = tree('"bd*4, hh*8"')
    expect(stepGridView(node)).toEqual({ ...treeToGrid(node), fixed: [], reasons: [] })
    for (const code of ['"<bd sd> hh hh hh"', '"bd*5, hh*16"', '"bd sd [hh hh] cp"', '"bd*3"']) {
      const n = tree(code)
      expect(stepGridView(n)).toEqual(treeToGrid(n))
    }
  })
})
