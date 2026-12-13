// Layout state: which tool panels are open and how big each sized panel is, kept in localStorage.
// Bump the key's version when the shape changes; an old or broken value falls back to the defaults.

export const LAYOUT_KEY = 'creamymusic.layout.v1'

export const toolPanels = ['grid', 'pianoRoll', 'arp', 'keys', 'mixer'] as const
export type ToolPanel = (typeof toolPanels)[number]
export type SizeKey = 'chat' | 'library' | ToolPanel

export interface LayoutState {
  open: Record<ToolPanel, boolean>
  /** The library column (B-075): false shows it as a narrow rail. */
  library: boolean
  sizes: Record<SizeKey, number>
}

// Pixels: the widths of the chat panel and the library column, and the heights of the tool panels.
export const limits: Record<SizeKey, readonly [min: number, max: number]> = {
  chat: [240, 720],
  library: [180, 480],
  grid: [96, 600],
  pianoRoll: [96, 600],
  arp: [96, 600],
  keys: [96, 600],
  mixer: [96, 600],
}

// Design spec, "Notebook, not a cockpit": a new session shows code and agent chat only, the library as a rail.
// Until the agent chat is built the studio hides its column (B-210); its width is kept for when it comes, at the app
// framework's panel width, 20rem (B-079).
export const defaultLayout: LayoutState = {
  open: { grid: false, pianoRoll: false, arp: false, keys: false, mixer: false },
  library: false,
  sizes: { chat: 320, library: 240, grid: 220, pianoRoll: 200, arp: 200, keys: 264, mixer: 272 },
}

// Defaults a panel had before, which a stored layout still holds when the user never resized it. Such a value
// loads as today's default (B-211: the mixer grew from 200 px so each strip shows whole; B-214: the keyboard grew
// from 240 px so its keys show whole; B-079: the hidden Agent column went from 360 px to the framework's 20rem).
const formerDefaults: Partial<Record<SizeKey, number>> = { mixer: 200, keys: 240, chat: 360 }

export function clampSize(key: SizeKey, px: number): number {
  const [min, max] = limits[key]
  return Math.round(Math.min(max, Math.max(min, px)))
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function loadLayout(store: Store | undefined): LayoutState {
  const fallback = structuredClone(defaultLayout)
  let raw: unknown
  try {
    raw = JSON.parse(store?.getItem(LAYOUT_KEY) ?? 'null')
  } catch {
    return fallback
  }
  if (!raw || typeof raw !== 'object') return fallback
  const { open, sizes, library } = raw as Partial<Record<'open' | 'sizes', Record<string, unknown>>> & { library?: unknown }
  for (const p of toolPanels) if (typeof open?.[p] === 'boolean') fallback.open[p] = open[p] as boolean
  if (typeof library === 'boolean') fallback.library = library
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
