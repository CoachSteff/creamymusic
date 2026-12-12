import { onsets, query, r, toggleCell, treeToGrid, type GridView } from '@creamymusic/core'
import { describe, expect, it, vi } from 'vitest'
import { LiveCode } from './live.ts'

const ok = (live: LiveCode) => {
  const { evaluation } = live.snapshot()
  if (!evaluation.ok) throw new Error('does not evaluate')
  return { node: evaluation.node, view: treeToGrid(evaluation.node) as Extract<GridView, { ok: true }> }
}

describe('LiveCode', () => {
  it('a grid edit applies one operation, writes the code, keeps the quotes and hands on the new tree', () => {
    const live = new LiveCode('  "bd hh sd hh"\n')
    const write = vi.fn()
    const onEdit = vi.fn()
    live.write = write
    live.onEdit = onEdit
    const { node, view } = ok(live)
    live.edit(toggleCell(node, view, 'bd', 1))
    const code = '  "bd hh sd hh,\n ~ bd ~ ~"\n'
    expect(live.applied).toHaveLength(1)
    expect(write).toHaveBeenCalledExactlyOnceWith(code, 'step')
    expect(live.snapshot()).toMatchObject({ code, source: 'grid' })
    const edit = onEdit.mock.calls[0][0]
    expect(edit.code).toBe(code)
    // The spans of the new tree point into the new code.
    const bd = onsets(query(edit.node, r(0), r(1))).filter((e) => e.value === 'bd')
    expect(bd).toHaveLength(2)
    // The ids of the old tree are kept, so the grid's next click targets the same nodes.
    expect(ok(live).view.lanes[0].id).toBe(view.lanes[0].id)
  })

  it('typing replaces the snapshot; the same text again changes nothing', () => {
    const live = new LiveCode()
    const listener = vi.fn()
    live.subscribe(listener)
    live.setCode('bd sd')
    live.setCode('bd sd')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(live.snapshot().source).toBe('code')
  })

  it('code without quotes gets one row per line', () => {
    const live = new LiveCode('bd ~ ~ ~')
    const { node, view } = ok(live)
    live.edit(toggleCell(node, view, 'sd', 0))
    expect(live.snapshot().code).toBe('bd ~ ~ ~,\nsd ~ ~ ~')
  })
})
