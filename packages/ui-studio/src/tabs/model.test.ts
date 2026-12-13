import { describe, expect, it } from 'vitest'
import { ClosedTabs, closeTab, defaultTabs, loadTabs, moveTab, newTab, reopenTab, saveTabs, TABS_KEY } from './model.ts'

function memory(initial?: string) {
  const m = new Map<string, string>(initial === undefined ? [] : [[TABS_KEY, initial]])
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('tabs model', () => {
  it('starts with one tab holding the fallback code', () => {
    expect(loadTabs(memory(), '"bd"')).toEqual(defaultTabs('"bd"'))
  })

  it('round-trips through storage', () => {
    const store = memory()
    const state = { active: 't2', tabs: [{ id: 't1', name: 'Drums', code: '"bd"' }, { id: 't2', name: 'Bass', code: '"c2"' }] }
    saveTabs(store, state)
    expect(loadTabs(store, '')).toEqual(state)
  })

  it('falls back on broken or foreign values', () => {
    expect(loadTabs(memory('{nope'), 'x')).toEqual(defaultTabs('x'))
    expect(loadTabs(memory('{"tabs":[{"id":1}]}'), 'x')).toEqual(defaultTabs('x'))
    expect(loadTabs(memory('{"active":"zz","tabs":[{"id":"a","name":" ","code":""}]}'), 'x')).toEqual({
      active: 'a',
      tabs: [{ id: 'a', name: 'Untitled', code: '' }],
    })
  })

  it('names and numbers new tabs without clashes', () => {
    const s = { active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: '' }, { id: 't3', name: 'Tab 3', code: '' }] }
    expect(newTab(s)).toEqual({ id: 't4', name: 'Tab 2', code: '' })
  })

  const three = () => ({
    active: 't2',
    tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: `"bd*${n}"` })),
  })
  const ids = (s: { tabs: { id: string }[] }) => s.tabs.map((t) => t.id)

  it('closing the active tab activates its right neighbour, or the left one when it was last', () => {
    expect(closeTab(three(), 't2')).toEqual({ index: 1, state: { active: 't3', tabs: [three().tabs[0], three().tabs[2]], seq: 4 } })
    expect(closeTab({ ...three(), active: 't3' }, 't3')!.state.active).toBe('t2')
    expect(closeTab(three(), 't1')!.state.active).toBe('t2')
  })

  it('never closes the last tab or one that does not exist', () => {
    expect(closeTab(defaultTabs(''), 't1')).toBeUndefined()
    expect(closeTab(three(), 'zz')).toBeUndefined()
  })

  it('reopens a tab at its old position, active', () => {
    const { state, index } = closeTab(three(), 't2')!
    expect(reopenTab(state, three().tabs[1], index)).toEqual({ ...three(), seq: 4 })
    // The strip got shorter meanwhile: the tab goes last.
    expect(ids(reopenTab(defaultTabs(''), three().tabs[2], 2))).toEqual(['t1', 't3'])
    // Its id was taken by a new tab meanwhile: it gets a fresh one.
    const back = reopenTab(defaultTabs(''), { id: 't1', name: 'Old', code: '' }, 0)
    expect(ids(back)).toEqual(['t2', 't1'])
    expect(back.active).toBe('t2')
  })

  it('moves a tab and keeps the active one', () => {
    expect(ids(moveTab(three(), 't1', 2))).toEqual(['t2', 't3', 't1'])
    expect(ids(moveTab(three(), 't3', 0))).toEqual(['t3', 't1', 't2'])
    expect(ids(moveTab(three(), 't3', 9))).toEqual(['t1', 't2', 't3'])
    expect(moveTab(three(), 't2', 0).active).toBe('t2')
  })

  it('stores the new order, which loads back unchanged', () => {
    const store = memory()
    saveTabs(store, moveTab(three(), 't1', 2))
    expect(ids(loadTabs(store, ''))).toEqual(['t2', 't3', 't1'])
  })

  it('keeps one closed-tabs stack per song, even when tab ids repeat across songs (B-112)', () => {
    const closed = new ClosedTabs<{ tab: { id: string; name: string; code: string }; index: number }>()
    const a = { active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: 'a1' }, { id: 't2', name: 'Tab 2', code: 'a2' }, { id: 't3', name: 'Tab 3', code: 'a3' }] }
    const b = { active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: 'b1' }, { id: 't2', name: 'Tab 2', code: 'b2' }, { id: 't3', name: 'Tab 3', code: 'b3' }] }
    const shut = (song: string, state: typeof a, id: string) => {
      const r = closeTab(state, id)!
      closed.push(song, { tab: state.tabs.find((t) => t.id === id)!, index: r.index })
      return r.state
    }
    // Interleaved closes: A, B, A, B.
    let sa = shut('A', a, 't2')
    let sb = shut('B', b, 't3')
    sa = shut('A', sa, 't1')
    sb = shut('B', sb, 't2')

    const back = (song: string, state: typeof a) => {
      const e = closed.pop(song)!
      return reopenTab(state, e.tab, e.index)
    }
    sa = back('A', sa)
    expect(sa.tabs.map((t) => t.code)).toEqual(['a1', 'a3'])
    sb = back('B', sb)
    expect(sb.tabs.map((t) => t.code)).toEqual(['b1', 'b2'])
    sa = back('A', sa)
    expect(sa).toEqual({ active: 't2', tabs: a.tabs, seq: 4 })
    expect(closed.pop('A')).toBeUndefined()
    sb = back('B', sb)
    expect(sb).toEqual({ active: 't3', tabs: b.tabs, seq: 4 })
    expect(closed.pop('B')).toBeUndefined()
    expect(closed.pop('C')).toBeUndefined()
  })
})
