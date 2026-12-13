// B-035: a clip names its tab by id, so a tab id is never given out twice in a song. A closed tab's clips go silent,
// a new tab never takes them over (also after a reload), and the reopened tab gets its own id back, so its clips
// play it again. Saves from before seq load with their ids as they were.

import { parseMini } from '@creamymusic/mini'
import { query, r } from '@creamymusic/core'
import { describe, expect, it } from 'vitest'
import { addTab, closeTab, defaultTabs, loadTabs, newTab, reopenTab, saveTabs, type TabsState } from '../tabs/model.ts'
import { tabResolver } from './resolve.ts'

const ARRANGEMENT = '^arrange(^track(^clip(t2,0,1)))'

/** What the arrangement in the first tab plays over one bar. */
function heard(state: TabsState) {
  const resolve = tabResolver((_, id) => state.tabs.find((t) => t.id === id)?.code, 's1')
  return query(parseMini(state.tabs[0].code), r(0), r(1), { resolve, base: 's1/t1' }).map((e) => e.value)
}

/** Saved and loaded again, as a reload does. */
function reload(state: TabsState): TabsState {
  const kept = new Map<string, string>()
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
  saveTabs(store, state)
  return loadTabs(store, '')
}

/** The arrangement in t1, its source "bd" in t2, and t2 closed again. */
function closedSource() {
  const start = defaultTabs(ARRANGEMENT)
  const source = newTab(start, 'bd')
  expect(source.id).toBe('t2')
  const withSource = addTab(start, source)
  expect(heard(withSource)).toEqual(['bd'])
  const closed = closeTab(withSource, source.id)!
  return { source, closed }
}

describe('tab ids and the clips that name them (B-035)', () => {
  it('a clip of a closed tab is silent', () => {
    expect(heard(closedSource().closed.state)).toEqual([])
  })

  it('a new tab after the last one closed gets a fresh id, so it does not take over the clip', () => {
    const { closed } = closedSource()
    const other = newTab(closed.state, 'hh')
    expect(other.id).toBe('t3')
    expect(heard(addTab(closed.state, other))).toEqual([])
  })

  it('the same holds after a reload', () => {
    const { closed } = closedSource()
    const loaded = reload(closed.state)
    expect(loaded.seq).toBe(3)
    const other = newTab(loaded, 'hh')
    expect(other.id).toBe('t3')
    expect(heard(addTab(loaded, other))).toEqual([])
  })

  it('reopening the closed tab gives it its own id back, and the clip plays it again', () => {
    const { source, closed } = closedSource()
    const withOther = addTab(closed.state, newTab(closed.state, 'hh'))
    const back = reopenTab(withOther, source, closed.index)
    expect(back.tabs.map((t) => t.id)).toEqual(['t1', 't2', 't3'])
    expect(heard(back)).toEqual(['bd'])
    // And a tab made after that still takes an id never used.
    expect(newTab(back).id).toBe('t4')
  })

  it('loads a save from before seq with its ids, and numbers new tabs past them', () => {
    const old = { active: 't5', tabs: [{ id: 't1', name: 'A', code: ARRANGEMENT }, { id: 't5', name: 'B', code: '"bd"' }] }
    const loaded = reload(old as TabsState)
    expect(loaded).toEqual(old)
    expect(newTab(loaded).id).toBe('t6')
  })

  it('ignores a seq that is not a positive whole number', () => {
    const loaded = reload({ ...defaultTabs(''), seq: -2 })
    expect(loaded.seq).toBeUndefined()
    expect(newTab(loaded).id).toBe('t2')
  })
})
