import { describe, expect, it } from 'vitest'
import { defaultTabs, loadTabs, newTab, saveTabs, TABS_KEY } from './model.ts'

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
})
