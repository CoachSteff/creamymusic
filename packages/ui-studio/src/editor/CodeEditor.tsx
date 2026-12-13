// The code editor: CodeMirror 6 with history and the default keys, plus Ctrl+Enter (run) and Ctrl+. (stop).
// On macOS Cmd works as well as Ctrl.

import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { EditorState, Prec, type Extension } from '@codemirror/state'
import { EditorView, keymap, lineNumbers } from '@codemirror/view'
import { useEffect, useRef } from 'react'

export type CodeEditorProps = {
  initial: string
  onRun: (code: string) => void
  onStop: () => void
  /** Called with the new text after every change to the document. */
  onChange?: (code: string) => void
  /** Hands out the view and a factory for more states with the same setup (one per tab, B-018). */
  onReady?: (api: EditorApi) => void
  /** More extensions for every state, read once when the editor is made. */
  extensions?: Extension[]
}

export type EditorApi = { view: EditorView; createState: (doc: string) => EditorState }

// docs/design.md: --cm-font-mono. tokens.css does not define it yet, so the spec's stack is the fallback.
export const MONO = 'var(--cm-font-mono, ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, "Liberation Mono", monospace)'

const theme = EditorView.theme({
  // The editor fills its host, which takes the canvas's height (B-214); a longer text scrolls inside it.
  // It only ever shows in the canvas, so code reads at the canvas size, 16 px (docs/design.md, B-231).
  '&': { height: '100%', backgroundColor: 'var(--cm-surface)', color: 'var(--cm-fg)', fontSize: '16px' },
  '.cm-content': { fontFamily: MONO, caretColor: 'var(--cm-fg)', padding: '12px 0' },
  '.cm-gutters': { backgroundColor: 'var(--cm-surface)', color: 'var(--cm-fg-soft)', border: 'none' },
  '.cm-placeholder': { color: 'var(--cm-fg-soft)', fontStyle: 'italic' },
  '&.cm-focused': { outline: '2px solid var(--cm-accent)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--cm-accent-soft)' },
})

type Handlers = Pick<CodeEditorProps, 'onRun' | 'onStop' | 'onChange'>

// The handlers of the editor component that owns each view. A state outlives its view (the tabs and songs keep
// theirs), and a new editor may take it on, so the state's keys and listener look the handlers up by the view they
// run in rather than closing over the component that made the state (B-139).
const handlersOf = new WeakMap<EditorView, { current: Handlers }>()
const run = (view: EditorView) => (handlersOf.get(view)?.current.onRun(view.state.doc.toString()), true)
const stop = (view: EditorView) => (handlersOf.get(view)?.current.onStop(), true)
const keys = Prec.highest(keymap.of([
  { key: 'Ctrl-Enter', run },
  { key: 'Mod-Enter', run },
  { key: 'Ctrl-.', run: stop },
  { key: 'Mod-.', run: stop },
]))
const changes = EditorView.updateListener.of((u) => {
  if (u.docChanged) handlersOf.get(u.view)?.current.onChange?.(u.state.doc.toString())
})

export function CodeEditor({ initial, onRun, onStop, onChange, onReady, extensions: more = [] }: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const handlers = useRef<Handlers>({ onRun, onStop, onChange })
  handlers.current = { onRun, onStop, onChange }

  useEffect(() => {
    const extensions = [
          keys,
          lineNumbers(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          // tabindex 0 is where a contenteditable already sits in the tab order; said outright, axe counts the
          // scroller as holding focusable content when a narrow canvas makes it scroll (B-249).
          EditorView.contentAttributes.of({ 'aria-label': 'Code editor', tabindex: '0' }),
          theme,
          changes,
          more,
    ]
    const createState = (doc: string) => EditorState.create({ doc, extensions })
    const view = new EditorView({ parent: host.current!, state: createState(initial) })
    handlersOf.set(view, handlers)
    onReady?.({ view, createState })
    return () => view.destroy()
    // The editor owns its text after the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={host} data-testid="code-editor" className="h-full overflow-hidden" />
}
