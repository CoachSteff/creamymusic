// B-019: the token that is sounding now gets --cm-accent-soft behind it and a 2 px --cm-playhead underline
// (docs/design.md, Code). Each animation frame asks the source which pattern nodes are heard and marks their
// source spans. The spans are taken from the code that was run and mapped through later edits, so typing
// while a pattern plays keeps the marks on the right tokens.

import { StateEffect, StateField, type Extension } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet } from '@codemirror/view'
import { walk, type PatternNode } from '@creamymusic/core'

export type Range = { from: number; to: number }

/** The code that is playing: its text and where each pattern node sits in it. */
export type PlayingCode = { text: string; spans: Map<string, Range> }

export type SoundingSource = {
  /** The code that was last run, or undefined. A new object means new code. */
  code: () => PlayingCode | undefined
  /** The ids of the nodes heard right now. */
  active: () => string[]
}

/** Every node with a source span, shifted by `offset` (where the mini-notation starts in the editor text). */
export function spanIndex(root: PatternNode, offset = 0): Map<string, Range> {
  const spans = new Map<string, Range>()
  for (const { node } of walk(root)) {
    if (node.span) spans.set(node.id, { from: node.span.start + offset, to: node.span.end + offset })
  }
  return spans
}

const setSpans = StateEffect.define<Map<string, Range>>()
const setActive = StateEffect.define<string[]>()

const mark = Decoration.mark({ class: 'cm-sounding' })

type Sounding = { spans: Map<string, Range>; active: string[]; deco: DecorationSet }

function decorate(spans: Map<string, Range>, active: string[]): DecorationSet {
  const seen = new Set<string>()
  const ranges = []
  for (const id of active) {
    const r = spans.get(id)
    if (!r || r.from >= r.to || seen.has(`${r.from}:${r.to}`)) continue
    seen.add(`${r.from}:${r.to}`)
    ranges.push(mark.range(r.from, r.to))
  }
  return Decoration.set(ranges, true)
}

const sounding = StateField.define<Sounding>({
  create: () => ({ spans: new Map(), active: [], deco: Decoration.none }),
  update(value, tr) {
    let { spans, active } = value
    if (tr.docChanged) {
      const mapped = new Map<string, Range>()
      for (const [id, r] of spans) {
        const from = tr.changes.mapPos(r.from, 1)
        const to = tr.changes.mapPos(r.to, -1)
        if (from < to) mapped.set(id, { from, to })
      }
      spans = mapped
    }
    let changed = tr.docChanged
    for (const e of tr.effects) {
      if (e.is(setSpans)) (spans = e.value), (changed = true)
      if (e.is(setActive)) (active = e.value), (changed = true)
    }
    return changed ? { spans, active, deco: decorate(spans, active) } : value
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
})

const theme = EditorView.theme({
  '.cm-sounding': {
    backgroundColor: 'var(--cm-accent-soft)',
    boxShadow: 'inset 0 -2px 0 var(--cm-playhead)',
    animation: 'cm-sounding-in 60ms ease-out',
  },
  '@keyframes cm-sounding-in': { from: { opacity: '0.4' }, to: { opacity: '1' } },
  '@media (prefers-reduced-motion: reduce)': { '.cm-sounding': { animation: 'none' } },
})

/** The highlight, driven by `source` once per animation frame while the editor exists. */
export function soundingHighlight(source: SoundingSource): Extension {
  const loop = ViewPlugin.define((view) => {
    let code: PlayingCode | undefined
    let key = ''
    let frame = requestAnimationFrame(function tick() {
      const effects: StateEffect<unknown>[] = []
      const next = source.code()
      if (next !== code) {
        code = next
        // Spans only fit the text they came from; Play with other text in the editor marks nothing.
        const fits = next && view.state.doc.toString() === next.text
        effects.push(setSpans.of(fits ? next.spans : new Map()))
      }
      const active = source.active()
      const k = active.join(' ')
      if (k !== key) (key = k), effects.push(setActive.of(active))
      if (effects.length) view.dispatch({ effects })
      frame = requestAnimationFrame(tick)
    })
    return { destroy: () => cancelAnimationFrame(frame) }
  })
  return [sounding, theme, loop]
}
