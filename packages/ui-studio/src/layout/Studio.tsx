import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Splitter } from './Splitter.tsx'
import { clampSize, limits, loadLayout, saveLayout, type LayoutState, type SizeKey, type ToolPanel } from './state.ts'
import { applyTheme, currentTheme, isTheme, THEME_KEY, themeLabels, themes, type Theme } from './theme.ts'
import { ViewSwitcher } from '../views/ViewSwitcher.tsx'
import type { ViewEntry } from '../views/views.ts'
import { About, SOURCE_URL } from './About.tsx'

const panelTitles: Record<ToolPanel, string> = { grid: 'Step grid', pianoRoll: 'Piano roll', arp: 'Arpeggiator', keys: 'Keyboard', mixer: 'Mixer', timeline: 'Timeline' }
const panelIds: Record<SizeKey | 'code', string> = {
  code: 'panel-code',
  library: 'panel-library',
  chat: 'panel-chat',
  grid: 'panel-step-grid',
  pianoRoll: 'panel-piano-roll',
  arp: 'panel-arp',
  keys: 'panel-keys',
  mixer: 'panel-mixer',
  timeline: 'panel-timeline',
}

function browserStorage(): Storage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

// The docked studio (B-017). `editor` and `chat` are the slots for the code editor (B-008) and the agent chat;
// `tools` fills tool panels (the step grid, B-022; the piano roll, B-023; the arpeggiator, B-077; the keyboard, B-078; the mixer, B-033), and a tool
// panel without content shows its placeholder. `library` fills the library column (B-075), which collapses to a rail.
// `canvas` puts the view control (B-076) in the canvas header; `editor` then holds whichever view is active.
export function Studio({
  title,
  editor,
  chat,
  library,
  tools = {},
  canvas,
}: {
  title: string
  editor?: ReactNode
  chat?: ReactNode
  library?: ReactNode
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
  const tool = (p: ToolPanel, note: string) =>
    layout.open[p] && (
      <>
        {splitter(p, 'horizontal')}
        <Panel id={panelIds[p]} title={panelTitles[p]} dense style={{ height: layout.sizes[p] }} onHide={() => setOpen(p, false)}>
          {/* The same view as the canvas would be the same controls twice, so the panel points up instead. */}
          {canvas?.active === p && tools[p] ? (
            <p className="cm-soft">The {panelTitles[p].toLowerCase()} is the main view in the canvas.</p>
          ) : tools[p] ?? (
            <>
              <p className="cm-section-label">Placeholder</p>
              <p className="cm-soft">{note}</p>
            </>
          )}
        </Panel>
      </>
    )

  return (
    <div className="cm-studio">
      <header className="cm-topbar">
        <h1 className="cm-display cm-brand">{title}</h1>
        <div role="group" aria-label="Panels" className="cm-view">
          <span className="cm-soft" aria-hidden="true">Panels</span>
          {(Object.keys(panelTitles) as ToolPanel[]).map((p) => (
            <button
              key={p}
              type="button"
              className="cm-toggle"
              aria-pressed={layout.open[p]}
              aria-controls={layout.open[p] ? panelIds[p] : undefined}
              onClick={() => setOpen(p, !layout.open[p])}
            >
              {panelTitles[p]}
            </button>
          ))}
        </div>
        <ThemeControl />
      </header>

      <div className="cm-shell">
      {layout.library ? (
        // The splitter sits inside the column, so it belongs to a landmark (axe "region"); the width includes it.
        <aside id={panelIds.library} data-testid={panelIds.library} aria-labelledby="panel-library-title" className="cm-library" style={{ width: layout.sizes.library }}>
          <div className="cm-library-column">
            <div className="cm-library-head">
              <h2 id="panel-library-title" className="cm-display">
                Library
              </h2>
              <button
                type="button"
                className="cm-button"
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
        <aside data-testid="library-rail" aria-label="Library" className="cm-library-rail">
          <button
            type="button"
            className="cm-button"
            aria-expanded="false"
            aria-label="Show library"
            title="Show library: Ctrl+B, or Cmd+B on macOS"
            onClick={toggleLibrary}
          >
            »
          </button>
        </aside>
      )}
      <main className="cm-body">
        <div className="cm-workspace">
          <div className="cm-main">
            <Panel
              id={panelIds.code}
              title={canvas?.views.find((v) => v.id === canvas.active)?.label ?? 'Code'}
              grow
              head={canvas && <ViewSwitcher views={canvas.views} active={canvas.active} controls={`${panelIds.code}-body`} onSelect={canvas.onSelect} />}
            >
              <div data-slot="editor" className="cm-slot">
                {editor ?? <p className="cm-soft">The code editor goes here (B-008).</p>}
              </div>
            </Panel>
            {tool('grid', 'The step grid shows the code as rows of steps.')}
            {tool('pianoRoll', 'The piano roll shows the code as notes by pitch and step.')}
            {tool('arp', 'The arpeggiator plays the notes of a chord one after another.')}
            {tool('keys', 'The keyboard plays notes by mouse, touch, computer keys and MIDI.')}
            {tool('timeline', 'The arrangement timeline comes with B-035.')}
          </div>
          {splitter('chat', 'vertical')}
          <Panel id={panelIds.chat} title="Agent" style={{ width: layout.sizes.chat }}>
            <div data-slot="chat" className="cm-slot">
              {chat ?? <p className="cm-soft">The agent chat goes here.</p>}
            </div>
          </Panel>
        </div>
        {tool('mixer', 'The mixer has a channel strip per track: level, pan, mute, solo and a meter.')}
      </main>
      </div>

      <footer className="cm-footer">
        <span>Designed by CoachSteff</span>
        <span className="cm-footer-links">
          <About title={title} />
          <a href={SOURCE_URL}>Source on GitHub</a>
        </span>
      </footer>
    </div>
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
      <div className="cm-panel-head">
        <h2 id={`${id}-title`} className="cm-display">
          {title}
        </h2>
        {head}
        {onHide && (
          <button type="button" className="cm-button" aria-label={`Hide ${title.toLowerCase()}`} onClick={onHide}>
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
      <select className="cm-select" value={theme} onChange={(e) => isTheme(e.target.value) && choose(e.target.value)}>
        {themes.map((t) => (
          <option key={t} value={t}>
            {themeLabels[t]}
          </option>
        ))}
      </select>
    </label>
  )
}
