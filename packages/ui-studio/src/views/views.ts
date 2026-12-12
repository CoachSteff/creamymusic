// The canvas views (B-076): what the middle canvas can show as its one main view. The list is plain data so a
// new view is one entry in registry.tsx; the control, the Cmd/Ctrl+1..9 order and the stored per-song view all
// follow from it. A view that is not built yet stays in the list with `built: false` and is not shown.

import type { ComponentType } from 'react'
import type { LiveCode } from '../grid/live.ts'

export type ViewProps = { live: LiveCode }

export type ViewEntry = {
  id: string
  label: string
  /** null for Code: the live panel keeps the code editor mounted at all times, so it only has to be shown. */
  component: ComponentType<ViewProps> | null
  built: boolean
}

export const CODE_VIEW = 'code'

/** The views the control shows, in order. */
export const shownViews = (list: readonly ViewEntry[]) => list.filter((v) => v.built)

/** The stored view of a song, or Code when there is none or it is not shown. */
export function resolveView(list: readonly ViewEntry[], id: string | undefined): ViewEntry {
  const shown = shownViews(list)
  return shown.find((v) => v.id === id) ?? shown.find((v) => v.id === CODE_VIEW) ?? shown[0]
}

/** The view Cmd/Ctrl+`key` selects: 1 to 9 pick the shown views in order. */
export function shortcutView(list: readonly ViewEntry[], key: string): ViewEntry | undefined {
  if (!/^[1-9]$/.test(key)) return undefined
  return shownViews(list)[Number(key) - 1]
}
