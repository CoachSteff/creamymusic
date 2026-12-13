import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Splitter } from './Splitter.tsx'
import { clampSize, limits, loadLayout, saveLayout, type LayoutState, type SizeKey, type ToolPanel } from './state.ts'
import { applyTheme, currentTheme, isTheme, THEME_KEY, themeLabels, themes, type Theme } from './theme.ts'
import { ViewSwitcher } from '../views/ViewSwitcher.tsx'
import type { ViewEntry } from '../views/views.ts'
import { About, SOURCE_URL } from './About.tsx'
import './designed-by-coachsteff.css'

const panelTitles: Record<ToolPanel, string> = { grid: 'Step grid', pianoRoll: 'Piano roll', arp: 'Arpeggiator', keys: 'Keyboard', mixer: 'Mixer' }
const panelIds: Record<SizeKey | 'code', string> = {
  code: 'panel-code',
  library: 'panel-library',
  chat: 'panel-chat',
  grid: 'panel-step-grid',
  pianoRoll: 'panel-piano-roll',
  arp: 'panel-arp',
  keys: 'panel-keys',
  mixer: 'panel-mixer',
}

function browserStorage(): Storage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

// The docked studio (B-017). `editor` and `chat` are the slots for the code editor (B-008) and the agent chat;
// `tools` fills tool panels (the step grid, B-022; the piano roll, B-023; the arpeggiator, B-077; the keyboard, B-078; the mixer, B-033).
// The Agent column shows only when `chat` has content, so it stays hidden until the chat is built (B-210).
// `library` fills the library column (B-075), which collapses to a rail. `about` goes in the About dialog.
// `canvas` puts the view control (B-076) in the canvas header; `editor` then holds whichever view is active.
export function Studio({
  title,
  editor,
  chat,
  library,
  about,
  tools = {},
  canvas,
}: {
  title: string
  editor?: ReactNode
  chat?: ReactNode
  library?: ReactNode
  about?: ReactNode
  tools?: Partial<Record<ToolPanel, ReactNode>>
  canvas?: { views: readonly ViewEntry[]; active: string; onSelect: (id: string) => void }
}) {
  const [loaded] = useState<LayoutState>(() => loadLayout(browserStorage()))
  const [layout, setLayout] = useState(loaded)
  // Nothing is written until something changes, so opening the studio never overwrites what is stored.
  useEffect(() => {
    if (layout !== loaded) saveLayout(browserStorage(), layout)
  }, [layout, loaded])

  const setOpen = (p: ToolPanel, open: boolean) => setLayout((l) => ({ ...l, open: { ...l.open, [p]: open } }))
  const setSize = (k: SizeKey, px: number) =>
    setLayout((l) => ({ ...l, sizes: { ...l.sizes, [k]: clampSize(k, px) } }))
  const toggleLibrary = () => setLayout((l) => ({ ...l, library: !l.library }))

  // Ctrl+B (Cmd+B on macOS) shows or hides the library, wherever the focus is.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'b') return
      e.preventDefault()
      toggleLibrary()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const splitter = (k: SizeKey, orientation: 'vertical' | 'horizontal') => (
    <Splitter
      label={`Resize ${k === 'chat' ? 'agent chat' : k === 'library' ? 'library' : panelTitles[k].toLowerCase()}`}
      controls={panelIds[k]}
      orientation={orientation}
      before={k === 'library'}
      value={layout.sizes[k]}
      min={limits[k][0]}
      max={limits[k][1]}
      onChange={(px) => setSize(k, px)}
    />
  )
  // A view the canvas shows is not docked as well (B-215): its panel stays put away until the canvas shows
  // another view, and its toggle says why it is off.
  const inCanvas = (p: ToolPanel) => canvas?.active === p && !!tools[p]
  const docked = (p: ToolPanel) => layout.open[p] && !inCanvas(p)
  const tool = (p: ToolPanel) =>
    docked(p) && (
      <>
        {splitter(p, 'horizontal')}
        <Panel id={panelIds[p]} title={panelTitles[p]} dense style={{ flexBasis: layout.sizes[p] }} onHide={() => setOpen(p, false)}>
          {tools[p]}
        </Panel>
      </>
    )
  const dockedInMain = (['grid', 'pianoRoll', 'arp', 'keys'] as const).filter(docked).length

  return (
    <div className="cm-studio">
      <header className="cm-topbar topbar">
        <div className="topbar__title">
          <h1 className="cm-brand">{title}</h1>
        </div>
        <div role="group" aria-label="Panels" className="cm-view">
          <span className="cm-soft" aria-hidden="true">Panels</span>
          {(Object.keys(panelTitles) as ToolPanel[]).map((p) => {
            const name = panelTitles[p].toLowerCase()
            const off = inCanvas(p)
            return (
              <button
                key={p}
                type="button"
                className="cm-toggle cm-dock-toggle chip"
                aria-pressed={docked(p)}
                aria-disabled={off || undefined}
                aria-controls={docked(p) ? panelIds[p] : undefined}
                title={
                  off
                    ? `The ${name} is the main view in the canvas, so it cannot dock below it`
                    : docked(p)
                      ? `Hide the ${name} docked below the canvas`
                      : `Dock the ${name} below the canvas`
                }
                onClick={() => !off && setOpen(p, !layout.open[p])}
              >
                <DockBelowIcon />
                {panelTitles[p]}
              </button>
            )
          })}
        </div>
        <ThemeControl />
      </header>

      <div className="cm-shell">
      {layout.library ? (
        // The splitter sits inside the column, so it belongs to a landmark (axe "region"); the width includes it.
        <aside id={panelIds.library} data-testid={panelIds.library} aria-labelledby="panel-library-title" className="cm-library sidebar" style={{ width: layout.sizes.library }}>
          <div className="cm-library-column">
            <div className="cm-library-head sidebar__head">
              <h2 id="panel-library-title" className="cm-display">
                Library
              </h2>
              <button
                type="button"
                className="cm-button btn btn--quiet btn--sm"
                aria-expanded="true"
                aria-controls={panelIds.library}
                aria-label="Hide library"
                title="Ctrl+B, or Cmd+B on macOS"
                onClick={toggleLibrary}
              >
                Hide
              </button>
            </div>
            <div className="cm-library-body">{library}</div>
          </div>
          {splitter('library', 'vertical')}
        </aside>
      ) : (
        <aside data-testid="library-rail" aria-label="Library" className="cm-library-rail sidebar">
          <button
            type="button"
            className="rail cm-rail-button"
            aria-expanded="false"
            aria-label="Show library"
            title="Show library: Ctrl+B, or Cmd+B on macOS"
            onClick={toggleLibrary}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className="i cm-icon">
              <path d="m13 17 5-5-5-5M6 17l5-5-5-5" />
            </svg>
            <span className="cm-rail-label">Library</span>
          </button>
        </aside>
      )}
      <main className="cm-body">
        {/* The canvas keeps room for its header and the Play row, and every docked panel for its header; past that
            the docked panels shrink, so none is pushed over another or off the screen (B-215). */}
        <div className="cm-workspace" style={{ minHeight: `calc(var(--cm-canvas-min) + ${dockedInMain} * (var(--cm-docked-min) + 8px))` }}>
          <div className="cm-main">
            <Panel
              id={panelIds.code}
              title={canvas?.views.find((v) => v.id === canvas.active)?.label ?? 'Code'}
              grow
              head={canvas && <ViewSwitcher views={canvas.views} active={canvas.active} controls={`${panelIds.code}-body`} onSelect={canvas.onSelect} />}
            >
              <div data-slot="editor" className="cm-slot">
                {editor}
              </div>
            </Panel>
            {tool('grid')}
            {tool('pianoRoll')}
            {tool('arp')}
            {tool('keys')}
          </div>
          {chat && (
            <>
              {splitter('chat', 'vertical')}
              <Panel id={panelIds.chat} title="Agent" style={{ width: layout.sizes.chat }}>
                <div data-slot="chat" className="cm-slot">
                  {chat}
                </div>
              </Panel>
            </>
          )}
        </div>
        {tool('mixer')}
      </main>
      </div>

      {/* The status bar (B-079): the signature is its last item, bottom right, as the app framework places it. */}
      <footer className="cm-footer statusbar">
        <span className="cm-footer-links">
          <About title={title}>{about}</About>
          <a href={SOURCE_URL}>Source on GitHub</a>
        </span>
        <span className="cm-signature designed-by">Designed by CoachSteff</span>
      </footer>
    </div>
  )
}

/** A frame with its lower part marked off: the panel docks below the canvas. */
function DockBelowIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className="cm-icon">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 15h18" />
    </svg>
  )
}

function Panel({
  id,
  title,
  dense,
  grow,
  style,
  onHide,
  head,
  children,
}: {
  id: string
  title: string
  dense?: boolean
  grow?: boolean
  style?: CSSProperties
  onHide?: () => void
  /** Controls at the end of the header. */
  head?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      data-testid={id}
      className={`cm-panel${dense ? ' dense' : ''}${grow ? ' cm-grow' : ''}`}
      style={style}
    >
      <div className="cm-panel-head panel__head">
        <h2 id={`${id}-title`}>
          {title}
        </h2>
        {head}
        {onHide && (
          <button type="button" className="cm-button btn btn--quiet btn--sm" aria-label={`Hide ${title.toLowerCase()}`} onClick={onHide}>
            Hide
          </button>
        )}
      </div>
      <div id={`${id}-body`} className="cm-panel-body" tabIndex={0} aria-label={`${title} content`} role="region">
        {children}
      </div>
    </section>
  )
}

function ThemeControl() {
  const [theme, setTheme] = useState<Theme>(() => currentTheme(document.documentElement))
  // index.html sets the theme's class before first paint; this adds the package's data-theme to match (B-248).
  useEffect(() => applyTheme(document.documentElement, currentTheme(document.documentElement)), [])
  function choose(t: Theme) {
    applyTheme(document.documentElement, t)
    try {
      localStorage.setItem(THEME_KEY, t)
    } catch {
      // Not persisted; the theme still applies for this visit.
    }
    setTheme(t)
  }
  return (
    <label className="cm-theme">
      <span className="cm-soft">Theme</span>
      <select className="cm-select select" value={theme} onChange={(e) => isTheme(e.target.value) && choose(e.target.value)}>
        {themes.map((t) => (
          <option key={t} value={t}>
            {themeLabels[t]}
          </option>
        ))}
      </select>
    </label>
  )
}
