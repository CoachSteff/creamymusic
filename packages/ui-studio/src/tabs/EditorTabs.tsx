// The code editor with tabs (B-018), after the WAI-ARIA tabs pattern: arrow keys, Home and End move
// between tabs, double-click or F2 renames one (Enter commits, Escape cancels).
// One EditorView shows the active tab; every tab keeps its own EditorState, so its own undo history.
// B-073: the close button or Delete closes a tab, "Undo close" or Ctrl/Cmd+Shift+T brings it back with its
// EditorState, and dragging or Alt+Shift+Arrow moves one.
// B-088: Alt+Shift+R reopens too, because browsers keep Ctrl/Cmd+Shift+T for themselves, and tabs drag by touch.
// B-075: the tabs belong to a song of the library, which stores them. The owner remounts this component (a React
// key) when another song opens and hands in that song's EditorStates, so each song keeps its undo histories.
// B-112: the owner also keeps the closed tabs, one stack per song, so reopening brings back the open song's tab.
// B-227: under another canvas view the strip stays in sight, so a tab switches there; only the editor is hidden.

import { isolateHistory } from '@codemirror/commands'
import { Transaction, type EditorState, type Extension } from '@codemirror/state'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { CodeEditor, type EditorApi } from '../editor/CodeEditor.tsx'
import { addTab, closeTab, moveTab, newTab, reopenTab, type ClosedTabs, type Tab, type TabsState } from './model.ts'
import type { WriteHistory } from '../grid/live.ts'
import { writeSpec } from './write.ts'

export type EditorTabsProps = {
  /** The tabs as stored, read once on mount. */
  tabs: TabsState
  /** Called with the new tabs after every change; never on mount. */
  onTabs: (tabs: TabsState) => void
  /** Each tab's EditorState by tab id, kept by the owner across remounts. */
  states: Map<string, EditorState>
  /** The closed tabs of every song, kept by the owner across remounts, and the id of the song shown here. */
  closed: ClosedTabs<ClosedTab>
  song: string
  onRun: (code: string) => void
  onStop: () => void
  /** Called with the active tab's text and id on mount, on every edit and on every tab switch. */
  onChange?: (code: string, tab: string) => void
  /** Called with a tab's id when it is closed. */
  onClose?: (tab: string) => void
  /** More editor extensions, in every tab's state. */
  extensions?: Extension[]
  /**
   * Hands out a writer that puts new code into the active tab as one undo step of its own (the step grid, B-022),
   * with history 'none' outside the undo history (the steps of an agent run, B-102), or 'agent' as the agent
   * run's one undo step, with userEvent input.agent (B-107). With a tab id, the write goes to that open tab, shown
   * or not (an agent run bound to its tab, B-135); it throws if no open tab has that id.
   */
  onEditor?: (write: (code: string, history?: WriteHistory, tab?: string) => void) => void
  /**
   * Hands out an opener that adds an empty tab named `base` N at the end, shows it, says `say(name)` in the tab
   * strip's notice and returns the name (the Arrange view's New arrangement, B-194).
   */
  onOpener?: (open: (base: string, say: (name: string) => string) => string) => void
  /** Hands out a function that shows the tab with an id and focuses it in the strip (the Arrange view, B-227). */
  onShower?: (show: (id: string) => void) => void
  /**
   * True while another canvas view is shown (B-076): the editor is hidden, and the strip stays, above that view
   * (B-227). The tabs then control `panel`, the element that shows that view.
   */
  hidden?: boolean
  panel?: string
}

const PANEL_ID = 'code-tabpanel'
const tabId = (id: string) => `code-tab-${id}`
const look = (active: boolean) =>
  active
    ? 'border-[var(--cm-border)] bg-[var(--cm-surface)] text-[var(--cm-fg)]'
    : 'border-transparent text-[var(--cm-fg-soft)]'
/** How long "Undo close" stays after the last close. The reopen shortcuts keep working after that. */
const UNDO_CLOSE_MS = 15_000

export type ClosedTab = { tab: Tab; index: number; editorState?: EditorState }
type Notice = { text: string; undo: boolean }

export function EditorTabs({ tabs, onTabs, states: stored, closed, song, onRun, onStop, onChange, onClose, extensions, onEditor, onOpener, onShower, hidden, panel }: EditorTabsProps) {
  const [loaded] = useState<TabsState>(tabs)
  const [state, setState] = useState(loaded)
  const [editing, setEditing] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const api = useRef<EditorApi>(null)
  const states = useRef(stored)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const closers = useRef(new Map<string, HTMLButtonElement>())
  const latest = useRef(state)
  latest.current = state
  const changed = useRef(onChange)
  changed.current = onChange
  const report = useRef(onTabs)
  report.current = onTabs
  const closing = useRef(onClose)
  closing.current = onClose

  // Nothing is reported until something changes, so opening the studio never overwrites what is stored.
  // A layout effect, so the owner stores it in the same task as the click or key press (a reload may follow).
  useLayoutEffect(() => {
    if (state !== loaded) report.current(state)
  }, [state, loaded])

  // Leaving (another song opens): the shown tab's state goes back to the owner with the others.
  useEffect(
    () => () => {
      const view = api.current?.view
      if (view) states.current.set(latest.current.active, view.state)
    },
    [],
  )

  useEffect(() => {
    changed.current?.(latest.current.tabs.find((t) => t.id === latest.current.active)!.code, latest.current.active)
    onEditor?.((code: string, history: WriteHistory = 'step', tab?: string) => {
      const id = tab ?? latest.current.active
      if (id === latest.current.active) {
        const view = api.current?.view
        const spec = view && writeSpec(view.state.doc, code, history)
        if (spec) view.dispatch(spec)
        return
      }
      // A tab out of sight: its stored state takes the transaction, so its undo history works as if it were shown.
      const kept = states.current.get(id)
      if (!kept) throw new Error('the tab this agent run started in is not open')
      const spec = writeSpec(kept.doc, code, history)
      if (!spec) return
      states.current.set(id, kept.update(spec).state)
      setState((s) => ({ ...s, tabs: s.tabs.map((t) => (t.id === id ? { ...t, code } : t)) }))
    })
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

  useEffect(() => {
    if (!notice?.undo) return
    const timer = setTimeout(() => setNotice((n) => (n === notice ? { ...n, undo: false } : n)), UNDO_CLOSE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  /** Makes `next` the tab strip, swapping the editor to its active tab. `keep` stores the outgoing tab's state. */
  const apply = (next: TabsState, keep = true) => {
    const view = api.current?.view
    const current = latest.current
    if (view && next.active !== current.active) {
      if (keep) states.current.set(current.active, view.state)
      const tab = next.tabs.find((t) => t.id === next.active)!
      const shown = states.current.get(next.active) ?? api.current!.createState(tab.code)
      view.setState(shown)
      changed.current?.(shown.doc.toString(), next.active)
    }
    latest.current = next
    setState(next)
  }

  // Reordering moves the button in the DOM, which can drop its focus; closing removes the focused button.
  // The focus moves straight after the DOM commit, before the next key press is handled.
  const focusNext = useRef<string | null>(null)
  const focusTab = (id: string) => void (focusNext.current = id)
  useLayoutEffect(() => {
    if (focusNext.current === null) return
    buttons.current.get(focusNext.current)?.focus()
    focusNext.current = null
  })

  const activate = (id: string, focus = false) => {
    if (focus) buttons.current.get(id)?.focus()
    if (id !== latest.current.active) apply({ ...latest.current, active: id })
  }

  const activateRef = useRef(activate)
  activateRef.current = activate

  const add = (base?: string) => {
    const tab = newTab(latest.current, '', base)
    latest.current = addTab(latest.current, tab)
    setState(latest.current)
    activate(tab.id)
    return tab
  }

  const addRef = useRef(add)
  addRef.current = add
  useEffect(() => {
    onOpener?.((base, say) => {
      const tab = addRef.current(base)
      setNotice({ text: say(tab.name), undo: false })
      return tab.name
    })
    onShower?.((id) => {
      if (latest.current.tabs.some((t) => t.id === id)) activateRef.current(id, true)
    })
    // Handed out once, like onEditor; the opener reads the latest state through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const close = (id: string) => {
    const current = latest.current
    const result = closeTab(current, id)
    if (!result) return
    const tab = current.tabs.find((t) => t.id === id)!
    const editorState = id === current.active ? api.current?.view.state : states.current.get(id)
    states.current.delete(id)
    closed.push(song, { tab, index: result.index, editorState })
    closing.current?.(id)
    apply(result.state, false)
    setNotice({ text: `Closed ${tab.name}`, undo: true })
    focusTab(result.state.active)
  }

  const reopen = () => {
    const entry = closed.pop(song)
    if (!entry) return
    const next = reopenTab(latest.current, entry.tab, entry.index)
    if (entry.editorState) states.current.set(next.active, entry.editorState)
    apply(next)
    setNotice({ text: `Reopened ${entry.tab.name}`, undo: false })
    focusTab(next.active)
  }
  const reopenRef = useRef(reopen)
  reopenRef.current = reopen

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      // Chrome, Firefox and Safari reopen their own closed tab on Ctrl/Cmd+Shift+T and never pass it to the page.
      // None of them binds Alt+Shift+R (Option+Shift+R), and Chrome's Alt+Shift+T focuses its toolbar. e.code, because
      // on macOS Option+Shift+R types a character, so e.key is not 'R'.
      const browser = (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 't'
      const own = e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyR'
      if (browser || own) {
        e.preventDefault()
        reopenRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const announceMove = (id: string) => {
    const { tabs } = latest.current
    const at = tabs.findIndex((t) => t.id === id)
    setNotice({ text: `${tabs[at].name} moved to position ${at + 1} of ${tabs.length}`, undo: false })
  }

  /** A tab and its close button together, as the pointer sees them. */
  const box = (id: string) => {
    const a = buttons.current.get(id)?.getBoundingClientRect()
    const b = closers.current.get(id)?.getBoundingClientRect() ?? a
    return a && b && { left: a.left, right: b.right, top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) }
  }

  // Dragging a tab: past 4 px it follows the pointer, and crossing a neighbour's middle swaps the two.
  // The listeners sit on the window, because reordering moves the button in the DOM, which drops pointer capture.
  const startDrag = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    if (e.button !== 0) return
    const x0 = e.clientX
    const y0 = e.clientY
    let moved = false
    const onMove = (ev: globalThis.PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return
      moved = true
      const { tabs } = latest.current
      const from = tabs.findIndex((t) => t.id === id)
      const rects = tabs.map((t) => box(t.id))
      const over = rects.findIndex(
        (r) => !!r && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom,
      )
      if (over < 0 || over === from) return
      const r = rects[over]!
      const mid = (r.left + r.right) / 2
      const past = over > from ? ev.clientX > mid : ev.clientX < mid
      const to = past ? over : over > from ? over - 1 : over + 1
      if (to !== from) apply(moveTab(latest.current, id, to))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (moved) announceMove(id)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const rename = (id: string, name: string | null) => {
    setEditing(null)
    const trimmed = name?.trim()
    if (trimmed) setState((s) => ({ ...s, tabs: s.tabs.map((t) => (t.id === id ? { ...t, name: trimmed } : t)) }))
    focusTab(id)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (editing) return
    const { tabs, active } = latest.current
    const i = tabs.findIndex((t) => t.id === active)
    if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      const next = moveTab(latest.current, active, i + (e.key === 'ArrowRight' ? 1 : -1))
      if (next === latest.current) return
      apply(next)
      announceMove(active)
      focusTab(active)
      return
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]
    if (to !== undefined) {
      e.preventDefault()
      activate(tabs[(to + tabs.length) % tabs.length].id, true)
    } else if (e.key === 'F2') {
      e.preventDefault()
      setEditing(active)
    } else if (e.key === 'Delete') {
      e.preventDefault()
      close(active)
    }
  }

  const onText = (code: string) => {
    const id = latest.current.active
    setState((s) => ({ ...s, tabs: s.tabs.map((t) => (t.id === id ? { ...t, code } : t)) }))
    changed.current?.(code, id)
  }

  const activeTab = state.tabs.find((t) => t.id === state.active)!

  return (
    // Hidden, the root leaves the layout (contents): the strip sits in the live panel's column, above the view.
    <div className={hidden ? 'contents' : 'flex min-h-0 flex-1 flex-col gap-2'}>
      <div className="flex items-end gap-1 border-b border-[var(--cm-border)]">
        {/* The tablist holds only tabs (ARIA), so the close buttons live in a sibling and CSS order puts each
            one right after its tab. Both containers are display: contents, so they share one flex row. */}
        {/* touch-action: a finger on a tab drags it instead of panning the page, which would cancel the pointer. */}
        <div className="flex min-w-0 touch-none flex-wrap">
          <div role="tablist" aria-label="Code tabs" className="contents" onKeyDown={onKeyDown}>
            {state.tabs.map((t, i) =>
              editing === t.id ? (
                <RenameField key={t.id} name={t.name} order={2 * i} onDone={(name) => rename(t.id, name)} />
              ) : (
                <button
                  key={t.id}
                  ref={(el) => void (el ? buttons.current.set(t.id, el) : buttons.current.delete(t.id))}
                  type="button"
                  role="tab"
                  id={tabId(t.id)}
                  aria-selected={t.id === state.active}
                  aria-controls={hidden && panel ? panel : PANEL_ID}
                  tabIndex={t.id === state.active ? 0 : -1}
                  onClick={() => activate(t.id)}
                  onDoubleClick={() => setEditing(t.id)}
                  onPointerDown={(e) => startDrag(e, t.id)}
                  title="Double-click or F2 to rename, drag or Alt+Shift+Arrow to move, Delete to close"
                  style={{ order: 2 * i }}
                  className={`-mb-px select-none rounded-tl-md border border-r-0 border-b-0 py-1 pl-3 pr-1 text-sm ${look(t.id === state.active)}`}
                >
                  {t.name}
                </button>
              ),
            )}
          </div>
          <div className="contents">
            {state.tabs.map((t, i) =>
              editing === t.id ? null : (
                // Out of the tab order: Delete closes the focused tab from the keyboard.
                <button
                  key={t.id}
                  ref={(el) => void (el ? closers.current.set(t.id, el) : closers.current.delete(t.id))}
                  type="button"
                  tabIndex={-1}
                  aria-label={`Close ${t.name}`}
                  title={`Close ${t.name}`}
                  disabled={state.tabs.length < 2}
                  onClick={() => close(t.id)}
                  style={{ order: 2 * i + 1 }}
                  className={`-mb-px mr-1 rounded-tr-md border border-l-0 border-b-0 py-1 pl-1 pr-2 text-sm hover:text-[var(--cm-fg)] disabled:cursor-default disabled:opacity-40 ${look(t.id === state.active)}`}
                >
                  ×
                </button>
              ),
            )}
          </div>
        </div>
        <button
          type="button"
          // B-218: the new tab is empty, so the focus goes to its editor, where the placeholder says what to type.
          // Under another view the focus stays here, and that view shows the empty tab.
          onClick={() => {
            add()
            if (!hidden) api.current?.view.focus()
          }}
          aria-label="New tab"
          title="New tab"
          className="mb-1 rounded-md px-2 py-0.5 text-sm text-[var(--cm-fg-soft)]"
        >
          +
        </button>
        <div className="mb-1 ml-auto flex items-center gap-2 text-sm text-[var(--cm-fg-soft)]">
          <span role="status" data-testid="tabs-notice">{notice?.text}</span>
          {notice?.undo && (
            <button
              type="button"
              onClick={reopen}
              title="Alt+Shift+R, or Option+Shift+R on macOS; Ctrl/Cmd+Shift+T where the browser passes it on"
              className="rounded-md px-2 py-0.5 text-[var(--cm-fg)] underline underline-offset-2"
            >
              Undo close
            </button>
          )}
        </div>
      </div>
      <div hidden={hidden} role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(state.active)} className="min-h-0 flex-1">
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

function RenameField({ name, order, onDone }: { name: string; order: number; onDone: (name: string | null) => void }) {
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
      style={{ order }}
      className="-mb-px rounded-t-md border border-b-0 border-[var(--cm-accent)] bg-[var(--cm-surface)] px-3 py-1 text-sm text-[var(--cm-fg)]"
    />
  )
}
