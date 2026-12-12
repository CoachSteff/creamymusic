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
  /** More extensions, read once when the editor is made. */
  extensions?: Extension[]
}

// docs/design.md: --cm-font-mono. tokens.css does not define it yet, so the spec's stack is the fallback.
export const MONO = 'var(--cm-font-mono, ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, "Liberation Mono", monospace)'

const theme = EditorView.theme({
  '&': { backgroundColor: 'var(--cm-surface)', color: 'var(--cm-fg)', fontSize: '14px' },
  '.cm-content': { fontFamily: MONO, caretColor: 'var(--cm-fg)', padding: '12px 0' },
  '.cm-gutters': { backgroundColor: 'var(--cm-surface)', color: 'var(--cm-fg-soft)', border: 'none' },
  '&.cm-focused': { outline: '2px solid var(--cm-accent)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--cm-accent-soft)' },
})

export function CodeEditor({ initial, onRun, onStop, extensions = [] }: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const handlers = useRef({ onRun, onStop })
  handlers.current = { onRun, onStop }

  useEffect(() => {
    const run = (view: EditorView) => (handlers.current.onRun(view.state.doc.toString()), true)
    const stop = () => (handlers.current.onStop(), true)
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initial,
        extensions: [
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
          extensions,
        ],
      }),
    })
    return () => view.destroy()
    // The editor owns its text after the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={host} data-testid="code-editor" className="overflow-hidden rounded-md border border-[var(--cm-border)]" />
}
