// Editor tabs (B-018): names, code and the active tab, kept in localStorage. Undo history is not stored;
// it lives in each tab's CodeMirror EditorState for as long as the page is open.

export const TABS_KEY = 'creamymusic.tabs.v1'

export interface Tab {
  id: string
  name: string
  code: string
}

export interface TabsState {
  active: string
  tabs: Tab[]
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function defaultTabs(code: string): TabsState {
  return { active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code }] }
}

export function loadTabs(store: Store | undefined, fallbackCode: string): TabsState {
  let raw: unknown
  try {
    raw = JSON.parse(store?.getItem(TABS_KEY) ?? 'null')
  } catch {
    return defaultTabs(fallbackCode)
  }
  const r = raw as Partial<TabsState> | null
  const tabs = Array.isArray(r?.tabs)
    ? r.tabs.filter(
        (t): t is Tab =>
          !!t && typeof t.id === 'string' && t.id !== '' && typeof t.name === 'string' && typeof t.code === 'string',
      )
    : []
  const unique = tabs.filter((t, i) => tabs.findIndex((u) => u.id === t.id) === i)
  if (unique.length === 0) return defaultTabs(fallbackCode)
  const active = unique.some((t) => t.id === r?.active) ? (r!.active as string) : unique[0].id
  return { active, tabs: unique.map(({ id, name, code }) => ({ id, name: name.trim() || 'Untitled', code })) }
}

export function saveTabs(store: Store | undefined, state: TabsState): void {
  try {
    store?.setItem(TABS_KEY, JSON.stringify(state))
  } catch {
    // Storage full or blocked: the tabs still work, they just will not survive a reload.
  }
}

/** A tab named "Tab N" with the smallest N not in use, and an id not in use. */
export function newTab(state: TabsState, code = ''): Tab {
  const names = new Set(state.tabs.map((t) => t.name))
  const ids = new Set(state.tabs.map((t) => t.id))
  let n = 1
  while (names.has(`Tab ${n}`)) n++
  let i = state.tabs.length + 1
  while (ids.has(`t${i}`)) i++
  return { id: `t${i}`, name: `Tab ${n}`, code }
}
