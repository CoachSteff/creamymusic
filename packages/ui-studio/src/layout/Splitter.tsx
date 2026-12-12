import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

// A splitter that resizes the panel after it (to its right, or below it), or with `before` the one before it.
// `orientation` is the line's own direction, as in ARIA: "vertical" sits between two columns.
export function Splitter({
  label,
  controls,
  orientation,
  before = false,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  controls: string
  orientation: 'vertical' | 'horizontal'
  before?: boolean
  value: number
  min: number
  max: number
  onChange: (px: number) => void
}) {
  const drag = useRef<{ start: number; value: number } | null>(null)
  const axis = (e: PointerEvent) => (orientation === 'vertical' ? e.clientX : e.clientY)

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
    drag.current = { start: axis(e), value }
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    // Moving the line towards the panel it controls makes that panel smaller.
    const moved = axis(e) - drag.current.start
    onChange(drag.current.value + (before ? moved : -moved))
  }
  function onPointerEnd(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 64 : 16
    let grow = orientation === 'vertical' ? 'ArrowLeft' : 'ArrowUp'
    let shrink = orientation === 'vertical' ? 'ArrowRight' : 'ArrowDown'
    if (before) [grow, shrink] = [shrink, grow]
    let next: number | undefined
    if (e.key === grow) next = value + step
    else if (e.key === shrink) next = value - step
    else if (e.key === 'Home') next = min
    else if (e.key === 'End') next = max
    if (next === undefined) return
    e.preventDefault()
    onChange(next)
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-controls={controls}
      aria-orientation={orientation}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      className={`cm-splitter cm-splitter-${orientation}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={onKeyDown}
    />
  )
}
