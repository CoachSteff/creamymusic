// The Arrange view (B-035): the shown tab as a timeline. Each track is a lane with a header (its name, its colour,
// Mute and Solo), a bar ruler runs above the lanes, every clip sits at its bar with the name of the tab it plays,
// and while the tab plays a playhead follows the transport. Every edit is one tree operation through LiveCode
// (core/src/arrange.ts): clicking a lane, or the New clip form, places a clip; dragging a clip or Alt+Left/Right
// moves it by whole bars; Delete removes it. Mute and Solo are the mixer's ^mute and ^solo on the track.
// B-194: New arrangement, here and in the read-only hint, opens a new tab holding an empty arrangement (one
// operation, printed as ^arrange()), announced in the tab strip's notice, and puts the focus on the New clip form.
// B-204: whatever is playing goes on playing; Play then plays the new arrangement.
// B-227: on a pattern tab the hint also opens the song's arrangement tabs by name, beside New arrangement.

import {
  arrangementLength, arrangementOf, canArrange, moveClip, newArrangement, placeClip, removeClip, setMute, setSolo, stripsOf,
  type ClipNode, type Operation, type PatternNode, type Strip, type TrackNode,
} from '@creamymusic/core'
import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import type { ViewProps } from '../views/views.ts'
import './arrange.css'

const TRACK_COLOURS = 8
/** The fewest bars the timeline shows; it always shows four empty bars after the last clip. */
const MIN_BARS = 16
const MAX_LENGTH = 64

const colour = (i: number) => ({ '--cm-track-colour': `var(--cm-track-${(i % TRACK_COLOURS) + 1})` }) as CSSProperties

type Drag = { id: string; pointer: number; x: number; bar: number; delta: number }

export function ArrangeView({ live }: ViewProps) {
  const snap = useSyncExternalStore(live.subscribe, live.snapshot)
  const [source, setSource] = useState<string>()
  const [length, setLength] = useState(4)
  const [placeTrack, setPlaceTrack] = useState(0)
  const [placeBar, setPlaceBar] = useState(1)
  const [notice, setNotice] = useState('')
  const [drag, setDrag] = useState<Drag>()
  const lanes = useRef<HTMLDivElement>(null)
  const playhead = useRef<HTMLDivElement>(null)
  const clipOf = useRef<HTMLSelectElement>(null)
  const [opened, setOpened] = useState(false)
  const span = useRef(0)
  const ids = useId()

  const evaluation = snap.evaluation
  const root = evaluation.ok ? evaluation.node : undefined
  const arrangement = root && arrangementOf(root)
  const strips = arrangement ? stripsOf(arrangement) : []
  const total = arrangement ? arrangementLength(arrangement) : 0
  span.current = total
  const bars = Math.max(MIN_BARS, total + 4)
  const sources = live.arrange?.sources() ?? []
  const chosen = sources.find((s) => s.ref === source) ?? sources[0]

  // The playhead: the bar heard now, looped over the arrangement, read once per animation frame.
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const el = playhead.current
      if (el) {
        const cycle = live.playhead?.()
        const L = span.current
        if (cycle === undefined || L === 0) el.hidden = true
        else {
          const at = cycle % L
          el.hidden = false
          el.style.setProperty('--cm-at', String(at))
          el.dataset.bar = at.toFixed(3)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [live])

  // After New arrangement the hint (or nothing) gave way to the form: what to do next is to add a clip.
  useEffect(() => {
    if (!opened) return
    setOpened(false)
    clipOf.current?.focus()
  }, [opened])

  /** Opens a new tab and makes its empty tree an empty arrangement, as one operation. */
  const create = () => {
    const name = live.arrange?.openTab('Arrangement', (n) => `Opened ${n}, an empty arrangement. Add a clip to it.`)
    if (!name) return
    const { evaluation: now } = live.snapshot()
    const op = now.ok ? newArrangement(now.node) : undefined
    if (!op) return
    setNotice('')
    // Opening a tab never changes what plays (B-204): the new, silent arrangement waits for Play.
    live.edit(op, 'arrange', { keep: true })
    setOpened(true)
  }
  const newButton = (
    <button type="button" className="cm-button btn btn--quiet btn--sm" data-testid="arrange-new" onClick={create}>
      New arrangement
    </button>
  )

  if (!root) {
    return <ReadOnly reason="The code has an error; fix it to use the arrangement." />
  }
  if (!canArrange(root)) {
    const existing = live.arrange?.arrangements() ?? []
    return (
      <ReadOnly
        reason={
          existing.length
            ? 'This tab holds a pattern. An arrangement goes in a tab of its own: open one to place clips of this pattern there, or start a new arrangement.'
            : 'This tab holds a pattern. An arrangement goes in a tab of its own: start a new arrangement, then place clips of this one there.'
        }
      >
        <div className="cm-arrange-actions">
          {existing.map((a) => (
            <button key={a.ref} type="button" className="cm-button btn btn--quiet btn--sm" data-testid="arrange-open" onClick={() => live.arrange?.showTab(a.ref)}>
              Open {a.name}
            </button>
          ))}
          {newButton}
        </div>
      </ReadOnly>
    )
  }

  /** One operation on the current tree; `make` returns undefined when the edit cannot be made, and says why. */
  const edit = (make: (root: PatternNode) => Operation | undefined, why: string, source: 'arrange' | 'mixer' = 'arrange') => {
    const { evaluation: now } = live.snapshot()
    if (!now.ok) return false
    const op = make(now.node)
    if (!op) {
      setNotice(why)
      return false
    }
    setNotice('')
    live.edit(op, source)
    return true
  }

  const place = (track: number, bar: number) => {
    if (!chosen) {
      setNotice('Add another tab first: a clip plays the pattern of another tab.')
      return
    }
    const name = track < strips.length ? `Track ${track + 1}` : 'a new track'
    edit(
      (r) => placeClip(r, { ref: chosen.ref, track, start: bar, length }),
      `A ${length}-bar clip at bar ${bar + 1} overlaps a clip on ${name}.`,
    )
  }

  const move = (clip: ClipNode, to: number) =>
    edit((r) => moveClip(r, clip.id, to), to < 0 ? 'A clip cannot start before bar 1.' : `Bar ${to + 1} is taken by another clip on this track.`)

  const barWidth = () => {
    const lane = lanes.current?.querySelector<HTMLElement>('.cm-arrange-lane')
    return lane ? lane.getBoundingClientRect().width / bars : 40
  }

  const onLaneClick = (track: number) => (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    place(track, Math.max(0, Math.floor((e.clientX - box.left) / (box.width / bars))))
  }

  const onClipKey = (clip: ClipNode) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      move(clip, clip.start + (e.key === 'ArrowLeft' ? -1 : 1))
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      edit((r) => removeClip(r, clip.id), 'This clip is gone already.')
    }
  }

  const onPointerDown = (clip: ClipNode) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id: clip.id, pointer: e.pointerId, x: e.clientX, bar: barWidth(), delta: 0 })
  }
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag || e.pointerId !== drag.pointer) return
    const delta = Math.round((e.clientX - drag.x) / drag.bar)
    if (delta !== drag.delta) setDrag({ ...drag, delta })
  }
  const onPointerUp = (clip: ClipNode) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!drag || e.pointerId !== drag.pointer) return
    setDrag(undefined)
    if (drag.delta !== 0) move(clip, Math.max(0, clip.start + drag.delta))
  }

  const clipName = (clip: ClipNode) => live.arrange?.name(clip.ref) ?? `${clip.ref} (missing)`

  const trackRow = (strip: Strip | undefined, index: number) => {
    const track = strip?.body as TrackNode | undefined
    const name = strip ? `Track ${index + 1}` : 'New track'
    return (
      <div key={index} className="cm-arrange-row" role="group" aria-label={name} data-testid={strip ? `track-${index}` : 'track-new'} style={colour(index)}>
        <div className="cm-arrange-head">
          {strip ? <span className="cm-arrange-swatch" aria-hidden="true" /> : <span className="cm-arrange-swatch cm-arrange-swatch-new" aria-hidden="true" />}
          <span className="cm-arrange-name">{name}</span>
          {strip && (
            <span className="cm-arrange-buttons">
              <button
                type="button"
                className="cm-toggle cm-arrange-toggle"
                aria-pressed={!!strip.mute}
                aria-label={`Mute ${name}`}
                onClick={() => edit((r) => setMute(r, stripsOf(r)[index], !stripsOf(r)[index].mute), '', 'mixer')}
              >
                M
              </button>
              <button
                type="button"
                className="cm-toggle cm-arrange-toggle"
                aria-pressed={!!strip.solo}
                aria-label={`Solo ${name}`}
                onClick={() => edit((r) => setSolo(r, stripsOf(r)[index], !stripsOf(r)[index].solo), '', 'mixer')}
              >
                S
              </button>
            </span>
          )}
        </div>
        <div className="cm-arrange-lane" data-testid={`lane-${index}`} onClick={onLaneClick(index)} title="Click to place the chosen clip here">
          {track?.children.map((clip) => {
            const shift = drag?.id === clip.id ? drag.delta : 0
            const label = `${clipName(clip)}, bars ${clip.start + 1} to ${clip.start + clip.length}, ${name}`
            return (
              <button
                key={clip.id}
                type="button"
                className="cm-clip"
                data-clip={clip.id}
                data-dragging={shift !== 0 || undefined}
                aria-label={label}
                aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Delete"
                title={`${label}. Drag or press Alt+Left/Right to move, Delete to remove.`}
                style={{ '--cm-start': Math.max(0, clip.start + shift), '--cm-length': clip.length } as CSSProperties}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={onClipKey(clip)}
                onPointerDown={onPointerDown(clip)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp(clip)}
                onPointerCancel={() => setDrag(undefined)}
              >
                {clipName(clip)}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="cm-arrange" data-testid="arrange-view">
      <form
        className="cm-arrange-form"
        aria-label="New clip"
        onSubmit={(e) => {
          e.preventDefault()
          place(Math.min(placeTrack, strips.length), placeBar - 1)
        }}
      >
        <label className="cm-arrange-field">
          <span className="cm-control-label">Clip of</span>
          <select ref={clipOf} className="cm-select select" value={chosen?.ref ?? ''} disabled={!chosen} onChange={(e) => setSource(e.target.value)}>
            {sources.length === 0 && <option value="">No other tab</option>}
            {sources.map((s) => (
              <option key={s.ref} value={s.ref}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="cm-arrange-field">
          <span className="cm-control-label">Bars</span>
          <input
            className="input cm-arrange-number"
            type="number"
            min={1}
            max={MAX_LENGTH}
            value={length}
            onChange={(e) => setLength(Math.min(MAX_LENGTH, Math.max(1, Math.round(Number(e.target.value)) || 1)))}
          />
        </label>
        <label className="cm-arrange-field">
          <span className="cm-control-label">On</span>
          <select className="cm-select select" value={Math.min(placeTrack, strips.length)} onChange={(e) => setPlaceTrack(Number(e.target.value))}>
            {strips.map((_, i) => (
              <option key={i} value={i}>
                Track {i + 1}
              </option>
            ))}
            <option value={strips.length}>New track</option>
          </select>
        </label>
        <label className="cm-arrange-field">
          <span className="cm-control-label">At bar</span>
          <input
            className="input cm-arrange-number"
            type="number"
            min={1}
            value={placeBar}
            onChange={(e) => setPlaceBar(Math.max(1, Math.round(Number(e.target.value)) || 1))}
          />
        </label>
        <button type="submit" className="cm-button btn btn--quiet btn--sm">
          Place clip
        </button>
        {newButton}
      </form>
      <p className="cm-arrange-notice" role="status" data-testid="arrange-notice">
        {notice || (sources.length === 0 ? 'Add another tab first: a clip plays the pattern of another tab.' : '')}
      </p>
      {strips.length === 0 && (
        <p className="cm-arrange-empty" data-testid="arrange-empty">
          <span className="cm-section-label">Empty arrangement</span> Add a clip: choose a tab under Clip of and press Place clip, or click
          the New track lane at the bar where it should start. Play plays the arrangement as it grows.
        </p>
      )}
      {/* Focusable, so the keyboard can scroll the timeline when it overflows (axe: scrollable-region-focusable). */}
      <div className="cm-arrange-scroll" tabIndex={0} role="region" aria-label="Timeline">
        <div ref={lanes} className="cm-arrange-rows" role="group" aria-label={`Arrangement, ${strips.length} ${strips.length === 1 ? 'track' : 'tracks'}, ${total} bars`} aria-describedby={`${ids}-help`} style={{ '--cm-bars': bars } as CSSProperties}>
          <div className="cm-arrange-row cm-arrange-ruler" aria-hidden="true" data-testid="arrange-ruler">
            <div className="cm-arrange-head" />
            <div className="cm-arrange-lane">
              {Array.from({ length: bars }, (_, i) => (
                <span key={i} className="cm-arrange-bar" style={{ '--cm-start': i } as CSSProperties}>
                  {i + 1}
                </span>
              ))}
            </div>
          </div>
          {strips.map((s, i) => trackRow(s, i))}
          {trackRow(undefined, strips.length)}
          <div ref={playhead} className="cm-arrange-playhead" data-testid="arrange-playhead" aria-hidden="true" hidden />
        </div>
      </div>
      <p id={`${ids}-help`} className="cm-soft cm-arrange-help">
        Click a lane to place the chosen clip at that bar. Drag a clip, or focus it and press Alt+Left or Alt+Right, to move it by a bar; Delete removes it.
      </p>
    </div>
  )
}

function ReadOnly({ reason, children }: { reason: string; children?: ReactNode }) {
  return (
    <div className="cm-arrange-readonly">
      <p data-testid="arrange-readonly" className="cm-grid-readonly">
        <span className="cm-section-label">Read only</span> {reason}
      </p>
      {children}
    </div>
  )
}

