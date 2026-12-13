// B-249: the sidebar's songs, after the canvas-studio template: "+ New song" (the create action), then Pinned and
// Recent as document items, each with its "…" menu: Pin, Rename, Move to project, Delete. No buttons in the sidebar
// besides these (APP_FRAMEWORK.md, S7). Which songs are pinned, and the order they were last opened in, stay in this
// browser (SONGS_NAV_KEY); the library itself is unchanged. A delete can be undone from its notice.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { allSongs, createSong, findSong, moveSong, projectOf, remove, rename, select, type Library } from './model.ts'
import { Icon } from '../layout/Icon.tsx'

export const SONGS_NAV_KEY = 'creamymusic.songs-nav.v1'
const RECENT = 5

type Nav = { pinned: string[]; recent: string[] }

function loadNav(): Nav {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(SONGS_NAV_KEY) ?? 'null') as Partial<Nav> | null
    const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
    return { pinned: ids(raw?.pinned), recent: ids(raw?.recent) }
  } catch {
    return { pinned: [], recent: [] }
  }
}
function saveNav(nav: Nav) {
  try {
    globalThis.localStorage?.setItem(SONGS_NAV_KEY, JSON.stringify(nav))
  } catch {
    // Not kept; the lists still work for this visit.
  }
}

/** The pinned songs, then up to five recently opened ones, newest first; the open song is always in one of them. */
export function songLists(lib: Library, nav: Nav) {
  const exists = (id: string) => !!findSong(lib, id)
  const pinned = nav.pinned.filter(exists)
  const recent = [lib.active, ...nav.recent].filter((id, i, all) => exists(id) && all.indexOf(id) === i && !pinned.includes(id)).slice(0, RECENT)
  return { pinned, recent }
}

export function SongCreate({ lib, onChange }: { lib: Library; onChange: (lib: Library) => void }) {
  const project = projectOf(lib, lib.active) ?? lib.projects[0]
  return (
    <button
      className="nav-item nav-item--create"
      type="button"
      title={`New song in ${project.name}`}
      onClick={() => {
        const made = createSong(lib, project.id)
        if (made) onChange(made.lib)
      }}
    >
      <Icon name="plus" />
      <span className="nav-item__label">New song</span>
    </button>
  )
}

type Menu = { id: string; x: number; y: number; step: 'main' | 'move' }

export function SongLists({ lib, onChange }: { lib: Library; onChange: (lib: Library) => void }) {
  const [nav, setNav] = useState(loadNav)
  const [menu, setMenu] = useState<Menu | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [undo, setUndo] = useState<{ before: Library; name: string } | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const menuEl = useRef<HTMLDivElement>(null)

  // The open song goes to the front of Recent. Opening the studio writes nothing (songLists puts the open song first
  // anyway); only opening another song does.
  const first = useRef(lib.active)
  useEffect(() => {
    if (lib.active === first.current) return
    first.current = ''
    setNav((n) => {
      if (n.recent[0] === lib.active) return n
      const next = { ...n, recent: [lib.active, ...n.recent.filter((id) => id !== lib.active)].slice(0, 20) }
      saveNav(next)
      return next
    })
  }, [lib.active])

  const update = (f: (n: Nav) => Nav) =>
    setNav((n) => {
      const next = f(n)
      saveNav(next)
      return next
    })
  const close = (refocus = true) => {
    setMenu(null)
    if (refocus) opener.current?.focus()
  }
  useLayoutEffect(() => {
    if (menu) menuEl.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [menu])
  useEffect(() => {
    if (!menu) return
    const away = (e: PointerEvent) => {
      if (!menuEl.current?.contains(e.target as Node)) close(false)
    }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
  }, [menu])

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(menuEl.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key]
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      close()
    } else if (to !== undefined) {
      e.preventDefault()
      items[(to + items.length) % items.length]?.focus()
    }
  }

  const { pinned, recent } = songLists(lib, nav)
  const song = menu ? findSong(lib, menu.id) : undefined
  const isPinned = !!menu && pinned.includes(menu.id)

  const item = (id: string) => {
    const s = findSong(lib, id)!
    return (
      <div key={id} className="nav-item nav-item--doc" aria-current={id === lib.active ? 'page' : undefined}>
        {editing === id ? (
          <input
            className="input cm-rename"
            aria-label={`Rename ${s.name}`}
            defaultValue={s.name}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                e.currentTarget.value = s.name
                e.currentTarget.blur()
              }
            }}
            onBlur={(e) => {
              setEditing(null)
              onChange(rename(lib, id, e.currentTarget.value))
            }}
          />
        ) : (
          <button type="button" className="nav-item__label" title={s.name} onClick={() => onChange(select(lib, id))}>
            {s.name}
          </button>
        )}
        <button
          className="icon-btn icon-btn--sm nav-item__more"
          type="button"
          aria-haspopup="menu"
          aria-expanded={menu?.id === id}
          aria-label={`More for ${s.name}`}
          onClick={(e) => {
            opener.current = e.currentTarget
            const r = e.currentTarget.getBoundingClientRect()
            setMenu(menu?.id === id ? null : { id, x: r.left, y: r.bottom + 4, step: 'main' })
          }}
        >
          <Icon name="more" />
        </button>
      </div>
    )
  }

  return (
    <>
      {pinned.length > 0 && (
        <>
          <p className="section-label">Pinned</p>
          {pinned.map(item)}
        </>
      )}
      <p className="section-label">Recent</p>
      {recent.map(item)}

      {menu && song && createPortal(
        <div ref={menuEl} className="menu" role="menu" aria-label={`${song.name}`} style={{ left: menu.x, top: menu.y }} onKeyDown={onMenuKey}>
          {menu.step === 'main' ? (
            <>
              <button
                className="menu__item"
                role="menuitem"
                type="button"
                onClick={() => {
                  update((n) => ({ ...n, pinned: isPinned ? n.pinned.filter((p) => p !== song.id) : [...n.pinned, song.id] }))
                  close()
                }}
              >
                <Icon name="pin" />
                {isPinned ? 'Unpin' : 'Pin'}
              </button>
              <button
                className="menu__item"
                role="menuitem"
                type="button"
                onClick={() => {
                  setMenu(null)
                  setEditing(song.id)
                }}
              >
                <Icon name="pencil" />
                Rename
              </button>
              <button className="menu__item" role="menuitem" type="button" aria-haspopup="menu" onClick={() => setMenu({ ...menu, step: 'move' })}>
                <Icon name="folder-input" />
                Move to project
                <span className="menu__trail">
                  <Icon name="chevron-right" />
                </span>
              </button>
              <hr className="menu__sep" />
              <button
                className="menu__item menu__item--danger"
                role="menuitem"
                type="button"
                onClick={() => {
                  setUndo({ before: lib, name: song.name })
                  close(false)
                  onChange(remove(lib, song.id))
                }}
              >
                <Icon name="trash" />
                Delete
              </button>
            </>
          ) : (
            lib.projects.map((p) => (
              <button
                key={p.id}
                className="menu__item"
                role="menuitem"
                type="button"
                aria-current={projectOf(lib, song.id)?.id === p.id ? 'true' : undefined}
                onClick={() => {
                  close()
                  onChange(moveSong(lib, song.id, p.id, p.songs.length))
                }}
              >
                <Icon name="folder" />
                {p.name}
              </button>
            ))
          )}
        </div>,
        document.body,
      )}

      {/* The menu and the notice sit on the page, not in the sidebar, which holds nav items only (S7). */}
      {undo && allSongs(lib).length > 0 && createPortal(
        <div className="toast" role="status">
          <span>{undo.name} deleted.</span>
          <button
            type="button"
            onClick={() => {
              onChange(undo.before)
              setUndo(null)
            }}
          >
            Undo
          </button>
          <button type="button" aria-label="Dismiss" onClick={() => setUndo(null)}>
            <Icon name="x" />
          </button>
        </div>,
        document.body,
      )}
    </>
  )
}
