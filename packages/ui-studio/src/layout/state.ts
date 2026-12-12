// Layout state: which tool panels are open and how big each sized panel is, kept in localStorage.
// Bump the key's version when the shape changes; an old or broken value falls back to the defaults.

export const LAYOUT_KEY = 'creamymusic.layout.v1'

export const toolPanels = ['grid', 'pianoRoll', 'arp', 'mixer', 'timeline'] as const
export type ToolPanel = (typeof toolPanels)[number]
export type SizeKey = 'chat' | ToolPanel

export interface LayoutState {
  open: Record<ToolPanel, boolean>
  sizes: Record<SizeKey, number>
}

// Pixels: the chat panel's width, and the heights of the tool panels.
export const limits: Record<SizeKey, readonly [min: number, max: number]> = {
  chat: [240, 720],
  grid: [96, 600],
  pianoRoll: [96, 600],
  arp: [96, 600],
  timeline: [96, 600],
  mixer: [96, 600],
}

// Design spec, "Notebook, not a cockpit": a new session shows code and agent chat only.
export const defaultLayout: LayoutState = {
  open: { grid: false, pianoRoll: false, arp: false, mixer: false, timeline: false },
  sizes: { chat: 360, grid: 220, pianoRoll: 200, arp: 200, timeline: 160, mixer: 200 },
}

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
  const { open, sizes } = raw as Partial<Record<keyof LayoutState, Record<string, unknown>>>
  for (const p of toolPanels) if (typeof open?.[p] === 'boolean') fallback.open[p] = open[p] as boolean
  for (const k of Object.keys(limits) as SizeKey[]) {
    const v = sizes?.[k]
    if (typeof v === 'number' && Number.isFinite(v)) fallback.sizes[k] = clampSize(k, v)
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
