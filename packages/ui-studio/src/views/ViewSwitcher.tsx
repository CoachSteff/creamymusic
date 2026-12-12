// The canvas view control (B-076): a segmented control that is a WAI-ARIA radio group. Tab reaches the checked
// view; the arrow keys, Home and End move and select; Cmd/Ctrl+1..9 select the views in order from anywhere.

import { useEffect, useRef, type KeyboardEvent } from 'react'
import { shortcutView, type ViewEntry } from './views.ts'

export function ViewSwitcher({
  views,
  active,
  controls,
  onSelect,
}: {
  /** The shown views, in order. */
  views: readonly ViewEntry[]
  active: string
  /** The id of the element the views fill. */
  controls?: string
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
    <div role="radiogroup" aria-label="Canvas view" className="cm-segmented">
      {views.map((v, i) => (
        <button
          key={v.id}
          ref={(el) => void (el ? buttons.current.set(v.id, el) : buttons.current.delete(v.id))}
          type="button"
          role="radio"
          aria-checked={v.id === active}
          aria-controls={controls}
          tabIndex={v.id === active ? 0 : -1}
          title={i < 9 ? `Ctrl+${i + 1}, or Cmd+${i + 1} on macOS` : undefined}
          className="cm-segment"
          onClick={() => onSelect(v.id)}
          onKeyDown={onKeyDown}
        >
          {v.label}
        </button>
      ))}
    </div>
  )
}
