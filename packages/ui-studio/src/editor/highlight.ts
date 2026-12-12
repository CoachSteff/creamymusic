// B-019: the token that is sounding now gets --cm-accent-soft behind it and a 2 px --cm-playhead underline
// (docs/design.md, Code). Each animation frame asks the source which pattern nodes are heard and marks their
// source spans. The spans are taken from the code that was run and mapped through later edits, so typing
// while a pattern plays keeps the marks on the right tokens.

import { StateEffect, StateField, type Extension } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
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

// The spans belong to one run of the code. Each tab has its own state, so only the tab whose text was run
// holds them; every other tab draws nothing while that run plays (B-018).
const setSpans = StateEffect.define<PlayingCode>()
const setActive = StateEffect.define<{ code: PlayingCode | undefined; ids: string[] }>()

const mark = Decoration.mark({ class: 'cm-sounding' })

type Sounding = {
  code: PlayingCode | undefined
  spans: Map<string, Range>
  playing: PlayingCode | undefined
  active: string[]
  deco: DecorationSet
}

function decorate(v: Omit<Sounding, 'deco'>): DecorationSet {
  if (!v.code || v.code !== v.playing) return Decoration.none
  const seen = new Set<string>()
  const ranges = []
  for (const id of v.active) {
    const r = v.spans.get(id)
    if (!r || r.from >= r.to || seen.has(`${r.from}:${r.to}`)) continue
    seen.add(`${r.from}:${r.to}`)
    ranges.push(mark.range(r.from, r.to))
  }
  return Decoration.set(ranges, true)
}

const sounding = StateField.define<Sounding>({
  create: () => ({ code: undefined, spans: new Map(), playing: undefined, active: [], deco: Decoration.none }),
  update(value, tr) {
    let { code, spans, playing, active } = value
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
      if (e.is(setSpans)) (code = e.value), (spans = e.value.spans), (changed = true)
      if (e.is(setActive)) (playing = e.value.code), (active = e.value.ids), (changed = true)
    }
    if (!changed) return value
    const next = { code, spans, playing, active }
    return { ...next, deco: decorate(next) }
  },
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
  // The plugin draws the field's marks only while they belong to the run that is playing. It is made again
  // when a tab switch swaps in another state, so that state's old marks never show, not even for a frame.
  const pick = (view: EditorView) => {
    const f = view.state.field(sounding)
    return f.code && f.code === source.code() ? f.deco : Decoration.none
  }
  const loop = ViewPlugin.define(
    (view) => {
      // Compared with the state's own field, not with a copy here: a tab switch swaps in another state.
      let checked: { doc: unknown; code: PlayingCode } | undefined
      let frame = requestAnimationFrame(function tick() {
        const effects: StateEffect<unknown>[] = []
        const code = source.code()
        const field = view.state.field(sounding)
        // Spans only fit the text they came from, so a tab with other text keeps none for this run.
        const doc = view.state.doc
        if (code && field.code !== code && (checked?.doc !== doc || checked.code !== code)) {
          checked = { doc, code }
          if (doc.toString() === code.text) effects.push(setSpans.of(code))
        }
        const ids = source.active()
        if (field.playing !== code || field.active.join(' ') !== ids.join(' ')) effects.push(setActive.of({ code, ids }))
        if (effects.length) view.dispatch({ effects })
        frame = requestAnimationFrame(tick)
      })
      return {
        decorations: pick(view),
        update(u: ViewUpdate) {
          this.decorations = pick(u.view)
        },
        destroy: () => cancelAnimationFrame(frame),
      }
    },
    { decorations: (p) => p.decorations },
  )
  return [sounding, theme, loop]
}
