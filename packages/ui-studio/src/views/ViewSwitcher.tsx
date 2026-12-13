// The canvas view control (B-076): the sidebar's sections since B-249, nav items with an icon, and still a WAI-ARIA
// radio group. Tab reaches the checked
// view; the arrow keys, Home and End move and select; Cmd/Ctrl+1..9 select the views in order from anywhere.

import { useEffect, useRef, type KeyboardEvent } from 'react'
import { shortcutView, type ViewEntry } from './views.ts'
import { Icon } from '../layout/Icon.tsx'
import type { IconName } from '../layout/icons.ts'

export function ViewSwitcher({
  views,
  active,
  controls,
  icons = {},
  onSelect,
}: {
  /** The shown views, in order. */
  views: readonly ViewEntry[]
  active: string
  /** The id of the element the views fill. */
  controls?: string
  icons?: Record<string, IconName>
  onSelect: (id: string) => void
}) {
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const latest = useRef({ views, onSelect })
  latest.current = { views, onSelect }

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
      const view = shortcutView(latest.current.views, e.key)
      if (!view) return
      e.preventDefault()
      latest.current.onSelect(view.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const at = views.findIndex((v) => v.id === active)
    const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: views.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const next = views[(to + views.length) % views.length]
    onSelect(next.id)
    buttons.current.get(next.id)?.focus()
  }

  return (
    <div role="radiogroup" aria-label="Canvas view" className="cm-sections">
      {views.map((v, i) => (
        <button
          key={v.id}
          ref={(el) => void (el ? buttons.current.set(v.id, el) : buttons.current.delete(v.id))}
          type="button"
          role="radio"
          aria-checked={v.id === active}
          aria-current={v.id === active ? 'page' : undefined}
          aria-controls={controls}
          tabIndex={v.id === active || (!views.some((w) => w.id === active) && i === 0) ? 0 : -1}
          title={i < 9 ? `Ctrl+${i + 1}, or Cmd+${i + 1} on macOS` : undefined}
          className="nav-item"
          onClick={() => onSelect(v.id)}
          onKeyDown={onKeyDown}
        >
          {icons[v.id] && <Icon name={icons[v.id]} />}
          <span className="nav-item__label">{v.label}</span>
        </button>
      ))}
    </div>
  )
}
