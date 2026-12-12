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
  '&': { backgroundColor: 'var(--cm-surface)', color: 'var(--cm-fg)', fontSize: '14px' },
  '.cm-content': { fontFamily: MONO, caretColor: 'var(--cm-fg)', padding: '12px 0' },
  '.cm-gutters': { backgroundColor: 'var(--cm-surface)', color: 'var(--cm-fg-soft)', border: 'none' },
  '&.cm-focused': { outline: '2px solid var(--cm-accent)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--cm-accent-soft)' },
})

export function CodeEditor({ initial, onRun, onStop, onChange, onReady, extensions: more = [] }: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const handlers = useRef({ onRun, onStop, onChange })
  handlers.current = { onRun, onStop, onChange }

  useEffect(() => {
    const run = (view: EditorView) => (handlers.current.onRun(view.state.doc.toString()), true)
    const stop = () => (handlers.current.onStop(), true)
    const extensions = [
          Prec.highest(keymap.of([
            { key: 'Ctrl-Enter', run },
            { key: 'Mod-Enter', run },
            { key: 'Ctrl-.', run: stop },
            { key: 'Mod-.', run: stop },
          ])),
          lineNumbers(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          EditorView.contentAttributes.of({ 'aria-label': 'Code editor' }),
          theme,
          EditorView.updateListener.of((u) => {
            if (u.docChanged) handlers.current.onChange?.(u.state.doc.toString())
          }),
          more,
    ]
    const createState = (doc: string) => EditorState.create({ doc, extensions })
    const view = new EditorView({ parent: host.current!, state: createState(initial) })
    onReady?.({ view, createState })
    return () => view.destroy()
    // The editor owns its text after the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={host} data-testid="code-editor" className="overflow-hidden rounded-md border border-[var(--cm-border)]" />
}
