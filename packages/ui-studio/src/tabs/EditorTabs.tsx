// The code editor with tabs (B-018), after the WAI-ARIA tabs pattern: arrow keys, Home and End move
// between tabs, double-click or F2 renames one (Enter commits, Escape cancels).
// One EditorView shows the active tab; every tab keeps its own EditorState, so its own undo history.

import { isolateHistory } from '@codemirror/commands'
import { Transaction, type EditorState, type Extension } from '@codemirror/state'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { CodeEditor, type EditorApi } from '../editor/CodeEditor.tsx'
import { loadTabs, newTab, saveTabs, type TabsState } from './model.ts'

export type EditorTabsProps = {
  /** The code of the first tab when nothing is stored yet. */
  initial: string
  onRun: (code: string) => void
  onStop: () => void
  /** Called with the active tab's text on mount, on every edit and on every tab switch. */
  onChange?: (code: string) => void
  /** More editor extensions, in every tab's state. */
  extensions?: Extension[]
}

const storage = () => (typeof localStorage === 'undefined' ? undefined : localStorage)
const PANEL_ID = 'code-tabpanel'
const tabId = (id: string) => `code-tab-${id}`

export function EditorTabs({ initial, onRun, onStop, onChange, extensions }: EditorTabsProps) {
  const [loaded] = useState<TabsState>(() => loadTabs(storage(), initial))
  const [state, setState] = useState(loaded)
  const [editing, setEditing] = useState<string | null>(null)
  const api = useRef<EditorApi>(null)
  const states = useRef(new Map<string, EditorState>())
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const latest = useRef(state)
  latest.current = state
  const changed = useRef(onChange)
  changed.current = onChange

  // Nothing is written until something changes, so opening the studio never overwrites what is stored.
  useEffect(() => {
    if (state !== loaded) saveTabs(storage(), state)
  }, [state, loaded])

  useEffect(() => {
    changed.current?.(latest.current.tabs.find((t) => t.id === latest.current.active)!.code)
    const debug = window.__creamDebug
    if (!debug) return
    // The simulated agent edit: the whole text replaced in one transaction, which is one undo step of its own.
    debug.agentEdit = (text: string) => {
      const view = api.current?.view
      if (!view) return
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
        annotations: [isolateHistory.of('full'), Transaction.userEvent.of('input.agent')],
      })
    }
    return () => void delete debug.agentEdit
  }, [])

  const activate = (id: string, focus = false) => {
    const view = api.current?.view
    const current = latest.current
    if (focus) buttons.current.get(id)?.focus()
    if (!view || id === current.active) return
    states.current.set(current.active, view.state)
    const tab = current.tabs.find((t) => t.id === id)!
    const next = states.current.get(id) ?? api.current!.createState(tab.code)
    view.setState(next)
    setState({ ...current, active: id })
    changed.current?.(next.doc.toString())
  }

  const add = () => {
    const tab = newTab(latest.current)
    latest.current = { ...latest.current, tabs: [...latest.current.tabs, tab] }
    setState(latest.current)
    activate(tab.id)
    requestAnimationFrame(() => buttons.current.get(tab.id)?.focus())
  }

  const rename = (id: string, name: string | null) => {
    setEditing(null)
    const trimmed = name?.trim()
    if (trimmed) setState((s) => ({ ...s, tabs: s.tabs.map((t) => (t.id === id ? { ...t, name: trimmed } : t)) }))
    requestAnimationFrame(() => buttons.current.get(id)?.focus())
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (editing) return
    const { tabs, active } = latest.current
    const i = tabs.findIndex((t) => t.id === active)
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]
    if (to !== undefined) {
      e.preventDefault()
      activate(tabs[(to + tabs.length) % tabs.length].id, true)
    } else if (e.key === 'F2') {
      e.preventDefault()
      setEditing(active)
    }
  }

  const onText = (code: string) => {
    const id = latest.current.active
    setState((s) => ({ ...s, tabs: s.tabs.map((t) => (t.id === id ? { ...t, code } : t)) }))
    changed.current?.(code)
  }

  const activeTab = state.tabs.find((t) => t.id === state.active)!

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end gap-1 border-b border-[var(--cm-border)]">
        <div role="tablist" aria-label="Code tabs" className="flex min-w-0 flex-wrap gap-1" onKeyDown={onKeyDown}>
          {state.tabs.map((t) =>
            editing === t.id ? (
              <RenameField key={t.id} name={t.name} onDone={(name) => rename(t.id, name)} />
            ) : (
              <button
                key={t.id}
                ref={(el) => void (el ? buttons.current.set(t.id, el) : buttons.current.delete(t.id))}
                type="button"
                role="tab"
                id={tabId(t.id)}
                aria-selected={t.id === state.active}
                aria-controls={PANEL_ID}
                tabIndex={t.id === state.active ? 0 : -1}
                onClick={() => activate(t.id)}
                onDoubleClick={() => setEditing(t.id)}
                title="Double-click or F2 to rename"
                className={`-mb-px rounded-t-md border border-b-0 px-3 py-1 text-sm ${
                  t.id === state.active
                    ? 'border-[var(--cm-border)] bg-[var(--cm-surface)] text-[var(--cm-fg)]'
                    : 'border-transparent text-[var(--cm-fg-soft)]'
                }`}
              >
                {t.name}
              </button>
            ),
          )}
        </div>
        <button
          type="button"
          onClick={add}
          aria-label="New tab"
          title="New tab"
          className="mb-1 rounded-md px-2 py-0.5 text-sm text-[var(--cm-fg-soft)]"
        >
          +
        </button>
      </div>
      <div role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(state.active)}>
        <CodeEditor
          initial={activeTab.code}
          onRun={onRun}
          onStop={onStop}
          onChange={onText}
          extensions={extensions}
          onReady={(a) => {
            api.current = a
            // A remount (React StrictMode in development) starts from the active tab's last state.
            const kept = states.current.get(latest.current.active)
            if (kept) a.view.setState(kept)
          }}
        />
      </div>
    </div>
  )
}

function RenameField({ name, onDone }: { name: string; onDone: (name: string | null) => void }) {
  const done = useRef(false)
  const finish = (value: string | null) => {
    if (done.current) return
    done.current = true
    onDone(value)
  }
  return (
    <input
      aria-label="Tab name"
      defaultValue={name}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(e.currentTarget.value)
        else if (e.key === 'Escape') finish(null)
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
      size={Math.max(6, name.length)}
      className="-mb-px rounded-t-md border border-b-0 border-[var(--cm-accent)] bg-[var(--cm-surface)] px-3 py-1 text-sm text-[var(--cm-fg)]"
    />
  )
}
