// Editor tabs (B-018): names, code and the active tab, kept in localStorage. Undo history is not stored;
// it lives in each tab's CodeMirror EditorState for as long as the page is open.
// B-073 added closing and reordering. The stored shape is unchanged: the order is the order of `tabs`.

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

/** Closes a tab. The active tab hands over to its right neighbour, or the left one when it was last. */
export function closeTab(state: TabsState, id: string): { state: TabsState; index: number } | undefined {
  const index = state.tabs.findIndex((t) => t.id === id)
  if (index < 0 || state.tabs.length < 2) return undefined
  const tabs = state.tabs.filter((t) => t.id !== id)
  const active = state.active === id ? tabs[Math.min(index, tabs.length - 1)].id : state.active
  return { state: { active, tabs }, index }
}

/** Puts a closed tab back at its old position (or the end, if the strip got shorter) and makes it active. */
export function reopenTab(state: TabsState, tab: Tab, index: number): TabsState {
  const free = state.tabs.some((t) => t.id === tab.id) ? newTab(state).id : tab.id
  const tabs = [...state.tabs]
  tabs.splice(Math.min(Math.max(index, 0), tabs.length), 0, { ...tab, id: free })
  return { active: free, tabs }
}

/** Moves a tab to position `to`, clamped to the strip. */
export function moveTab(state: TabsState, id: string, to: number): TabsState {
  const from = state.tabs.findIndex((t) => t.id === id)
  const target = Math.min(Math.max(to, 0), state.tabs.length - 1)
  if (from < 0 || from === target) return state
  const tabs = [...state.tabs]
  tabs.splice(target, 0, ...tabs.splice(from, 1))
  return { ...state, tabs }
}

/**
 * The closed tabs that Ctrl/Cmd+Shift+T can bring back, newest last, one stack per song (B-112). Tab ids repeat
 * across songs, so a song id keys each stack. Kept for as long as the page is open, not across a reload.
 */
export class ClosedTabs<T> {
  private readonly stacks = new Map<string, T[]>()

  push(song: string, entry: T): void {
    const stack = this.stacks.get(song)
    if (stack) stack.push(entry)
    else this.stacks.set(song, [entry])
  }

  /** The song's last closed tab, taken off its stack; undefined when the song has none. */
  pop(song: string): T | undefined {
    return this.stacks.get(song)?.pop()
  }
}
