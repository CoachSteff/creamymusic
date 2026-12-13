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
  /**
   * The number of the next new tab id (B-035): every id `t<n>` with n below it has been given out, so an id is never
   * used again in the song, not even after its tab is closed and the page reloads. A clip names its tab by id, so a
   * new tab must never take over a closed one's clips. Left out by older saves; read from the ids then.
   */
  seq?: number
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
  const seq = Number.isSafeInteger(r?.seq) && (r!.seq as number) > 0 ? { seq: r!.seq as number } : {}
  return { active, tabs: unique.map(({ id, name, code }) => ({ id, name: name.trim() || 'Untitled', code })), ...seq }
}

const idNumber = (id: string) => {
  const m = /^t(\d+)$/.exec(id)
  return m ? Number(m[1]) : 0
}

/** The number of the next new tab id: past `seq` and every id in use (an older save has no seq). */
export const nextSeq = (state: TabsState) => Math.max(state.seq ?? 1, state.tabs.length + 1, ...state.tabs.map((t) => idNumber(t.id) + 1))

export function saveTabs(store: Store | undefined, state: TabsState): void {
  try {
    store?.setItem(TABS_KEY, JSON.stringify(state))
  } catch {
    // Storage full or blocked: the tabs still work, they just will not survive a reload.
  }
}

/**
 * A tab named "Tab N" (or `base` N, as "Arrangement 1", B-194) with the smallest N not in use, and an id never given
 * out in this song (see seq).
 */
export function newTab(state: TabsState, code = '', base = 'Tab'): Tab {
  const names = new Set(state.tabs.map((t) => t.name))
  const ids = new Set(state.tabs.map((t) => t.id))
  let n = 1
  while (names.has(`${base} ${n}`)) n++
  let i = nextSeq(state)
  while (ids.has(`t${i}`)) i++
  return { id: `t${i}`, name: `${base} ${n}`, code }
}

/** `state` with `tab` (made by newTab) added at the end, its id counted as given out. */
export const addTab = (state: TabsState, tab: Tab): TabsState =>
  ({ ...state, tabs: [...state.tabs, tab], seq: Math.max(nextSeq(state), idNumber(tab.id) + 1) })

/**
 * Closes a tab. The active tab hands over to its right neighbour, or the left one when it was last. The closed id
 * stays given out (seq), so no new tab takes it and the closed tab can come back with it.
 */
export function closeTab(state: TabsState, id: string): { state: TabsState; index: number } | undefined {
  const index = state.tabs.findIndex((t) => t.id === id)
  if (index < 0 || state.tabs.length < 2) return undefined
  const tabs = state.tabs.filter((t) => t.id !== id)
  const active = state.active === id ? tabs[Math.min(index, tabs.length - 1)].id : state.active
  return { state: { active, tabs, seq: nextSeq(state) }, index }
}

/**
 * Puts a closed tab back at its old position (or the end, if the strip got shorter) and makes it active, with its
 * own id, so the clips that name it play it again. Only an id taken meanwhile (an older save) gets a new one.
 */
export function reopenTab(state: TabsState, tab: Tab, index: number): TabsState {
  const free = state.tabs.some((t) => t.id === tab.id) ? newTab(state).id : tab.id
  const tabs = [...state.tabs]
  tabs.splice(Math.min(Math.max(index, 0), tabs.length), 0, { ...tab, id: free })
  return { active: free, tabs, seq: Math.max(nextSeq(state), idNumber(free) + 1) }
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
