import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Splitter } from './Splitter.tsx'
import { clampSize, limits, loadLayout, saveLayout, type LayoutState, type SizeKey, type ToolPanel } from './state.ts'
import { applyTheme, currentTheme, THEME_KEY, themeLabels, themes, type Theme } from './theme.ts'
import { ViewSwitcher } from '../views/ViewSwitcher.tsx'
import type { ViewEntry } from '../views/views.ts'
import { About, SOURCE_URL } from './About.tsx'
import { Icon, Signature } from './Icon.tsx'
import type { IconName } from './icons.ts'
import './designed-by-coachsteff.css'

const panelTitles: Record<ToolPanel, string> = { grid: 'Step grid', pianoRoll: 'Piano roll', arp: 'Arpeggiator', keys: 'Keyboard', mixer: 'Mixer' }
const panelIcons: Record<ToolPanel, IconName> = { grid: 'grid', pianoRoll: 'apps', arp: 'zap', keys: 'columns', mixer: 'sliders' }
const panelIds: Record<SizeKey | 'code', string> = {
  code: 'panel-code',
  library: 'panel-library',
  chat: 'assistant',
  grid: 'panel-step-grid',
  pianoRoll: 'panel-piano-roll',
  arp: 'panel-arp',
  keys: 'panel-keys',
  mixer: 'panel-mixer',
}
// The order of the panels on the right, and of their rails; the Assistant is always the rightmost (APP_FRAMEWORK P2).
const rightPanels: ToolPanel[] = ['grid', 'pianoRoll', 'arp', 'keys', 'mixer']

function browserStorage(): Storage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

export type StudioStatus = { playing: boolean; samples: 'idle' | 'loading' | 'ready' | 'failed' | string }

// B-249: the shell is the canvas-studio template of designed-by-coachsteff v3.0.0, as JSX with its class names
// (docs/design.md, "The shell map (B-249)"). The sidebar holds the brand, "+ New song", Projects, the canvas views as
// sections, the pinned and recent songs (`songs`) and the foot; the top bar the open song and the theme switch;
// the view the open song's parts and editor (`editor`) on the canvas; the tool panels (`tools`) and the Assistant sit
// on the right and close into rails; the status bar says what the audio does and ends with the signature.
// `library` fills the Projects pane (the tree of B-075), which Projects in the sidebar opens at the left of the view.
export function Studio({
  title,
  song,
  editor,
  chat,
  library,
  songs,
  about,
  tools = {},
  canvas,
  status,
}: {
  title: string
  /** The open song: its name and the top bar's subtitle. */
  song?: { id: string; name: string; subtitle: string }
  editor?: ReactNode
  chat?: ReactNode
  library?: ReactNode
  /** The create action and the Pinned and Recent lists, rendered by the owner. */
  songs?: { create: ReactNode; lists: ReactNode }
  about?: ReactNode
  tools?: Partial<Record<ToolPanel, ReactNode>>
  canvas?: { views: readonly ViewEntry[]; active: string; onSelect: (id: string) => void }
  status?: StudioStatus
}) {
  const [loaded] = useState<LayoutState>(() => loadLayout(browserStorage()))
  const [layout, setLayout] = useState(loaded)
  // Nothing is written until something changes, so opening the studio never overwrites what is stored.
  useEffect(() => {
    if (layout !== loaded) saveLayout(browserStorage(), layout)
  }, [layout, loaded])
  // The Projects pane: the tree of projects and songs, at the left of the view, beside the song it opens.
  const projects = layout.projects
  const setProjects = (open: boolean) => setLayout((l) => ({ ...l, projects: open }))

  const setOpen = (p: ToolPanel, open: boolean) => setLayout((l) => ({ ...l, open: { ...l.open, [p]: open } }))
  const setSize = (k: SizeKey, px: number) =>
    setLayout((l) => ({ ...l, sizes: { ...l.sizes, [k]: clampSize(k, px) } }))
  const toggleSidebar = () => setLayout((l) => ({ ...l, library: !l.library }))
  // Below 768 px the package slides the sidebar off screen; the top bar's menu button, Cmd/Ctrl+B and Escape open
  // and close it there (.shell[data-nav="open"]).
  const [nav, setNav] = useState(false)
  const narrow = () => globalThis.matchMedia?.('(max-width: 767.98px)').matches ?? false
  const setAssistant = (open: boolean) => setLayout((l) => ({ ...l, assistant: open }))

  // Ctrl+B (Cmd+B on macOS) folds the sidebar to its rail and back, wherever the focus is.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && narrow()) return setNav(false)
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'b') return
      e.preventDefault()
      if (narrow()) setNav((n) => !n)
      else toggleSidebar()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // A view the canvas shows is not a panel as well (B-215): its rail stays away until the canvas shows another view.
  const inCanvas = (p: ToolPanel) => canvas?.active === p && !!tools[p]
  const docked = (p: ToolPanel) => !!tools[p] && layout.open[p] && !inCanvas(p)

  return (
    <div
      className="shell cm-studio"
      data-sidebar={layout.library ? undefined : 'rail'}
      data-nav={nav ? 'open' : undefined}
      // The package's overlay is the shell's own ::after: a click on it closes the menu.
      onClick={(e) => nav && e.target === e.currentTarget && setNav(false)}
    >
      <nav
        className="sidebar"
        aria-label="Main"
        // As a menu below 768 px, it closes once an item is chosen; a song's "…" button opens its own menu instead.
        onClick={(e) => nav && (e.target as Element).closest('button.nav-item, .nav-item__label') && setNav(false)}
      >
        <div className="sidebar__head">
          {/* Folded, the brand is what expands the sidebar again, as in the template. */}
          <a
            className="brand"
            href="./"
            title={layout.library ? title : 'Expand sidebar'}
            aria-label={layout.library ? undefined : 'Expand sidebar'}
            onClick={(e) => {
              e.preventDefault()
              if (!layout.library) toggleSidebar()
            }}
          >
            <span className="brand__mark">
              <Icon name="play" />
            </span>
            <span className="brand__text">
              <span className="brand__name">{title}</span>
              <span className="brand__sub">Studio</span>
            </span>
          </a>
          <button
            className="icon-btn"
            type="button"
            data-toggle="sidebar"
            aria-label={layout.library ? 'Collapse sidebar' : 'Expand sidebar'}
            title={`${layout.library ? 'Collapse' : 'Expand'} sidebar (Ctrl+B, or Cmd+B on macOS)`}
            onClick={toggleSidebar}
          >
            <Icon name="panel-left" />
          </button>
        </div>

        <div className="sidebar__scroll">
          {songs?.create}
          <hr />
          <button
            className="nav-item"
            type="button"
            title="Projects"
            aria-expanded={projects}
            aria-controls={panelIds.library}
            onClick={() => setProjects(!projects)}
          >
            <Icon name="folder" />
            <span className="nav-item__label">Projects</span>
          </button>
          <hr />
          {canvas && (
            <ViewSwitcher
              views={canvas.views}
              active={canvas.active}
              icons={viewIcons}
              controls={`${panelIds.code}-body`}
              onSelect={canvas.onSelect}
            />
          )}
          {songs?.lists}
        </div>

        <div className="sidebar__foot">
          <a className="nav-item" href={`${SOURCE_URL}#readme`} target="_blank" rel="noopener noreferrer" title="Documentation">
            <Icon name="book" />
            <span className="nav-item__label">Documentation</span>
            <Icon name="external" className="ext" />
          </a>
          <About title={title}>{about}</About>
        </div>
      </nav>

      <div className="shell__main">
        <header className="topbar">
          <button className="icon-btn only-mobile" type="button" aria-expanded={nav} aria-label={nav ? 'Close menu' : 'Open menu'} onClick={() => setNav(!nav)}>
            <Icon name="menu" />
          </button>
          <div className="topbar__title">
            <h1>{song?.name ?? title}</h1>
            {song && <span className="topbar__sub">{song.subtitle}</span>}
          </div>
          <div className="topbar__actions">
            <ThemeSwitch />
          </div>
        </header>

        <div className="shell__body">
          {library && projects && (
            <section id={panelIds.library} data-testid={panelIds.library} aria-labelledby="panel-library-title" className="cm-projects" style={{ width: layout.sizes.library }}>
              <div className="panel__head">
                <h2 id="panel-library-title">
                  <Icon name="folder" />
                  Projects
                </h2>
                <button className="icon-btn icon-btn--sm" type="button" aria-label="Close projects" onClick={() => setProjects(false)}>
                  <Icon name="panel-left" />
                </button>
              </div>
              <div className="cm-projects-body">{library}</div>
              {/* B-075's resizable library width, now the pane's; inside it, on its right edge (axe "region"). */}
              <Splitter
                label="Resize library"
                controls={panelIds.library}
                orientation="vertical"
                before
                value={layout.sizes.library}
                min={limits.library[0]}
                max={limits.library[1]}
                onChange={(px) => setSize('library', px)}
              />
            </section>
          )}
          <main id={panelIds.code} data-testid={panelIds.code} className="shell__view" aria-label="Canvas">
            <div
              id={`${panelIds.code}-body`}
              className="cm-panel-body cm-canvas"
              role="region"
              aria-label={`${canvas?.views.find((v) => v.id === canvas.active)?.label ?? 'Code'} view`}
            >
              <div data-slot="editor" className="cm-slot">
                {editor}
              </div>
            </div>
          </main>

          {/* A closed panel stays in the page, hidden and empty, so its rail names what it opens (P1). */}
          {rightPanels.filter((p) => tools[p] && !inCanvas(p)).map((p) => (
            <RightPanel
              key={p}
              hidden={!docked(p)}
              id={panelIds[p]}
              title={panelTitles[p]}
              icon={panelIcons[p]}
              dense
              width={layout.sizes[p]}
              onClose={() => setOpen(p, false)}
              splitter={
                <Splitter
                  label={`Resize ${panelTitles[p].toLowerCase()}`}
                  controls={panelIds[p]}
                  orientation="vertical"
                  value={layout.sizes[p]}
                  min={limits[p][0]}
                  max={limits[p][1]}
                  onChange={(px) => setSize(p, px)}
                />
              }
            >
              {tools[p]}
            </RightPanel>
          ))}
          <RightPanel id={panelIds.chat} hidden={!layout.assistant} title="Assistant" icon="sparkles" width={layout.sizes.chat} onClose={() => setAssistant(false)}>
            {chat ?? <AssistantIntro />}
          </RightPanel>

          <div className="rails">
            {rightPanels
              .filter((p) => tools[p] && !inCanvas(p))
              .map((p) => (
                <button
                  key={p}
                  className="rail"
                  type="button"
                  data-panel={panelIds[p]}
                  aria-controls={panelIds[p]}
                  aria-expanded={docked(p)}
                  hidden={docked(p)}
                  onClick={() => setOpen(p, true)}
                >
                  <Icon name={panelIcons[p]} />
                  <span>{panelTitles[p]}</span>
                </button>
              ))}
            <button
              className="rail"
              type="button"
              data-panel={panelIds.chat}
              aria-controls={panelIds.chat}
              aria-expanded={layout.assistant}
              hidden={layout.assistant}
              onClick={() => setAssistant(true)}
            >
              <Icon name="sparkles" />
              <span>Assistant</span>
            </button>
          </div>
        </div>
      </div>

      {/* The status bar: what the audio does on the left, the signature last, bottom right (B1). */}
      <footer className="statusbar" aria-label="Status">
        <span className="statusbar__item" data-state={status?.playing ? 'live' : undefined}>
          {status?.playing ? 'Audio running' : 'Audio stopped'}
        </span>
        {status?.samples === 'ready' && <span className="statusbar__item hide-mobile">Samples loaded</span>}
        {status?.samples === 'loading' && <span className="statusbar__item hide-mobile">Loading samples</span>}
        <span className="statusbar__spacer" />
        <Signature />
      </footer>
    </div>
  )
}

const viewIcons: Record<string, IconName> = { code: 'file', arrangement: 'layers', grid: 'grid', pianoRoll: 'apps', arp: 'zap', keys: 'columns' }

/** A panel on the right of the view, after the template's `aside.panel`: its head closes it into its rail. */
function RightPanel({
  id,
  hidden,
  title,
  icon,
  dense,
  width,
  onClose,
  splitter,
  children,
}: {
  id: string
  hidden?: boolean
  title: string
  icon: IconName
  dense?: boolean
  width: number
  onClose: () => void
  splitter?: ReactNode
  children: ReactNode
}) {
  const style: CSSProperties = { width }
  return (
    <>
      <aside id={id} data-testid={hidden ? undefined : id} hidden={hidden} className={`panel${dense ? ' dense' : ''}`} aria-labelledby={`${id}-title`} style={style}>
        {/* Inside the panel, on its left edge, so it belongs to the panel's landmark (axe "region"). */}
        {!hidden && splitter}
        <div className="panel__head">
          <h2 id={`${id}-title`}>
            <Icon name={icon} />
            {title}
          </h2>
          <button className="icon-btn icon-btn--sm" type="button" data-panel-close={id} aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}>
            <Icon name="panel-right" />
          </button>
        </div>
        {!hidden && (
          <div id={`${id}-body`} className="panel__body cm-panel-body" tabIndex={0} aria-label={`${title} content`} role="region">
            {children}
          </div>
        )}
      </aside>
    </>
  )
}

/** Until the agent chat is in the studio, the Assistant's panel says what it will do. */
function AssistantIntro() {
  return (
    <>
      <p>
        Ask the assistant about your song, or ask it to make a change: write a beat, add a bass line, try another
        rhythm, set the tempo. It edits the same code you see, and anything it does, you can undo.
      </p>
      <p>The conversation will appear here.</p>
    </>
  )
}

const themeIcons: Record<Theme, IconName> = { light: 'sun', dark: 'moon', stage: 'presentation' }

/** The template's three-icon theme switch, with the studio's three themes: Light, Dark and Stage. */
function ThemeSwitch() {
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
    <fieldset className="segmented segmented--icons hide-mobile" aria-label="Theme">
      {themes.map((t) => (
        <button key={t} type="button" data-theme-set={t} aria-pressed={theme === t} aria-label={themeLabels[t]} title={themeLabels[t]} onClick={() => choose(t)}>
          <Icon name={themeIcons[t]} />
        </button>
      ))}
    </fieldset>
  )
}
