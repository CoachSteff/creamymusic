// Layout state: which tool panels are open and how big each sized panel is, kept in localStorage.
// Bump the key's version when the shape changes; an old or broken value falls back to the defaults.

// v2 (B-249): the tool panels sit on the right, so their sizes are widths; the Assistant panel's open state is kept.
export const LAYOUT_KEY = 'creamymusic.layout.v2'

export const toolPanels = ['grid', 'pianoRoll', 'arp', 'keys', 'mixer'] as const
export type ToolPanel = (typeof toolPanels)[number]
export type SizeKey = 'chat' | 'library' | ToolPanel

export interface LayoutState {
  open: Record<ToolPanel, boolean>
  /** The sidebar (B-249; the library column of B-075 before it): false folds it to its rail. */
  library: boolean
  /** The Assistant panel, on the far right; closed, it is a rail. */
  assistant: boolean
  /** The Projects pane at the left of the view (the library column of B-075 before B-249). */
  projects: boolean
  sizes: Record<SizeKey, number>
}

// Pixels: the widths of the Assistant, the sidebar and the tool panels on the right.
export const limits: Record<SizeKey, readonly [min: number, max: number]> = {
  chat: [240, 720],
  library: [180, 480],
  grid: [240, 960],
  pianoRoll: [240, 960],
  arp: [240, 960],
  keys: [240, 960],
  mixer: [240, 960],
}

// Design spec, "Notebook, not a cockpit": a new session shows code and agent chat only, the library as a rail.
// Until the agent chat is built the studio hides its column (B-210); its width is kept for when it comes, at the app
// framework's panel width, 20rem (B-079).
// B-249: the sidebar is open and the Assistant a rail, as the template opens; a tool panel is the template's 20rem
// and can be widened by its splitter. The mixer opens at 45rem, room for four whole strips (B-211) on the demo screen, the keyboard at 22.5rem, room
// for its keys whole (B-214).
export const defaultLayout: LayoutState = {
  open: { grid: false, pianoRoll: false, arp: false, keys: false, mixer: false },
  library: true,
  assistant: false,
  projects: false,
  sizes: { chat: 320, library: 240, grid: 320, pianoRoll: 320, arp: 320, keys: 448, mixer: 720 },
}

// Defaults a panel had before, which a stored layout still holds when the user never resized it. Such a value
// loads as today's default (B-079: the hidden Agent column went from 360 px to the framework's 20rem). The v1 heights
// of the tool panels are not read: v2 stores widths.
const formerDefaults: Partial<Record<SizeKey, number>> = { chat: 360 }

export function clampSize(key: SizeKey, px: number): number {
  const [min, max] = limits[key]
  return Math.round(Math.min(max, Math.max(min, px)))
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

/** The v1 key (before B-249): which panels were open and whether the library was open carry over; its heights do not. */
export const LAYOUT_KEY_V1 = 'creamymusic.layout.v1'

export function loadLayout(store: Store | undefined): LayoutState {
  const fallback = structuredClone(defaultLayout)
  let raw: unknown
  try {
    raw = JSON.parse(store?.getItem(LAYOUT_KEY) ?? 'null')
    if (raw === null) {
      // v1's open library column is v2's open Projects pane.
      const v1 = JSON.parse(store?.getItem(LAYOUT_KEY_V1) ?? 'null') as { open?: unknown; library?: unknown } | null
      if (v1 && typeof v1 === 'object') raw = { open: v1.open, projects: v1.library }
    }
  } catch {
    return fallback
  }
  if (!raw || typeof raw !== 'object') return fallback
  const { open, sizes, library } = raw as Partial<Record<'open' | 'sizes', Record<string, unknown>>> & { library?: unknown }
  for (const p of toolPanels) if (typeof open?.[p] === 'boolean') fallback.open[p] = open[p] as boolean
  if (typeof library === 'boolean') fallback.library = library
  const { assistant, projects } = raw as { assistant?: unknown; projects?: unknown }
  if (typeof assistant === 'boolean') fallback.assistant = assistant
  if (typeof projects === 'boolean') fallback.projects = projects
  for (const k of Object.keys(limits) as SizeKey[]) {
    const v = sizes?.[k]
    if (typeof v === 'number' && Number.isFinite(v) && v !== formerDefaults[k]) fallback.sizes[k] = clampSize(k, v)
  }
  return fallback
}

export function saveLayout(store: Store | undefined, layout: LayoutState): void {
  try {
    store?.setItem(LAYOUT_KEY, JSON.stringify(layout))
  } catch {
    // Storage full or blocked: the layout still works, it just will not survive a reload.
  }
}
