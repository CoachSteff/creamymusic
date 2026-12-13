// The library column (B-075): projects and their songs as a tree, after the WAI-ARIA tree pattern. Up and Down move,
// Right opens a project or steps into it, Left closes it or steps out, Home and End jump, Enter opens a song (or
// opens and closes a project), F2 renames, Delete deletes. The arrow before a project opens and closes it. A delete can be undone until the next change.
// B-113: a song moves by pointer drag (onto a song: to its place; onto a project: to its end), by Alt+Shift+Up/Down
// within its project, and to another project through the "Move to project" menu. Every move is announced in the status line.
// B-168: a project moves the same way among the projects, by drag (onto a project: before or after it by which half;
// onto a song: after that song's project) and by Alt+Shift+Up/Down. The last move can be undone, like a delete.
// The items are one flat list with aria-level, so the focus ring never wraps a whole project.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { createProject, createSong, findSong, moveProject, moveSong, projectOf, remove, rename, select, type Library } from './model.ts'

type Item = { id: string; kind: 'project' | 'song'; name: string; project: string }
type Undo = { before: Library; after: Library; id: string; kind: 'delete' | 'move' }
/** Where a dragged song would land: before or after a song, or at the end of a project; a dragged project, before or after one. */
type Drop = { id: string; place: 'before' | 'after' | 'end' }
/** `cancelled`: Escape ended it; the press still runs to its pointerup, which then drops nothing. */
type Drag = { id: string; pointer: number; x: number; y: number; moving: boolean; cancelled?: boolean }

// A press that travels less than this is a click, not a drag.
const DRAG_START = 4

const itemId = (id: string) => `library-item-${id}`

export function LibraryColumn({ lib, onChange }: { lib: Library; onChange: (lib: Library) => void }) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const [focus, setFocus] = useState(lib.active)
  const [editing, setEditing] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [undo, setUndo] = useState<Undo | null>(null)
  const items = useRef(new Map<string, HTMLLIElement>())
  const [drop, setDrop] = useState<Drop | null>(null)
  const drag = useRef<Drag | null>(null)
  // The click that ends a drag must not open the song as well.
  const dragged = useRef(false)

  const visible: Item[] = lib.projects.flatMap((p) => [
    { id: p.id, kind: 'project' as const, name: p.name, project: p.id },
    ...(closed.has(p.id) ? [] : p.songs.map((s) => ({ id: s.id, kind: 'song' as const, name: s.name, project: p.id }))),
  ])
  // The focus falls back to the open song when its item went away (deleted, or inside a closed project).
  const current = visible.find((i) => i.id === focus) ?? visible.find((i) => i.id === lib.active) ?? visible[0]

  const moveFocus = useRef<string | null>(null)
  // An item on screen takes the focus now; a new one (just made, or back from an undo) once it is rendered.
  const focusItem = (id: string) => {
    setFocus(id)
    const el = items.current.get(id)
    if (el) el.focus()
    moveFocus.current = el ? null : id
  }
  useLayoutEffect(() => {
    if (moveFocus.current === null) return
    items.current.get(moveFocus.current)?.focus()
    moveFocus.current = null
  })

  const change = (next: Library, text = '') => {
    setUndo(null)
    setNotice(text)
    if (next !== lib) onChange(next)
  }

  const open = (id: string) => {
    focusItem(id)
    change(select(lib, id))
  }
  const setOpen = (project: string, isOpen: boolean) =>
    setClosed((c) => {
      const next = new Set(c)
      if (isOpen) next.delete(project)
      else next.add(project)
      return next
    })

  const addSong = () => {
    const project = current?.project ?? lib.projects[0].id
    setOpen(project, true)
    const made = createSong(lib, project)!
    change(made.lib, `Added ${made.song.name}`)
    focusItem(made.song.id)
  }
  const addProject = () => {
    const made = createProject(lib)
    change(made.lib, `Added ${made.project.name}`)
    focusItem(made.song.id)
  }
  const del = (item: Item) => {
    const next = remove(lib, item.id)
    change(next, `Deleted ${item.name}`)
    setUndo({ before: lib, after: next, id: item.id, kind: 'delete' })
    focusItem(next.active)
  }
  const restore = () => {
    if (!undo) return
    change(undo.before, undo.kind === 'delete' ? 'Delete undone' : 'Move undone')
    const project = projectOf(undo.before, undo.id)
    if (project) setOpen(project.id, true)
    focusItem(undo.id)
  }
  const move = (songId: string, projectId: string, index: number) => {
    const next = moveSong(lib, songId, projectId, index)
    if (next === lib) return
    const song = findSong(next, songId)!
    const project = projectOf(next, songId)!
    const at = project.songs.indexOf(song) + 1
    const where = projectOf(lib, songId) === lib.projects.find((p) => p.id === projectId) ? '' : ` to ${project.name}`
    change(next, `Moved ${song.name}${where}, ${at} of ${project.songs.length} in ${project.name}`)
    setUndo({ before: lib, after: next, id: songId, kind: 'move' })
    setOpen(projectId, true)
    focusItem(songId)
  }
  const moveProj = (projectId: string, index: number) => {
    const next = moveProject(lib, projectId, index)
    if (next === lib) return
    const at = next.projects.findIndex((p) => p.id === projectId)
    change(next, `Moved ${next.projects[at].name}, ${at + 1} of ${next.projects.length} projects`)
    setUndo({ before: lib, after: next, id: projectId, kind: 'move' })
    focusItem(projectId)
  }
  /** The song (or project) one step up (-1) or down (+1) within its project. */
  const step = (songId: string, by: number) => {
    const index = lib.projects.findIndex((p) => p.id === songId)
    if (index >= 0) return moveProj(songId, index + by)
    const project = projectOf(lib, songId)!
    move(songId, project.id, project.songs.findIndex((s) => s.id === songId) + by)
  }

  // Where the pointer would drop the song it drags: onto a song, before or after it by which half the pointer is in;
  // onto a project, at its end. A dragged project lands before or after a project, or after the project of a song.
  // Nothing when it is over the dragged item itself (or a song of the dragged project) or outside the tree.
  const dropAt = (x: number, y: number): Drop | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[role="treeitem"]')
    const id = el && [...items.current].find(([, li]) => li === el)?.[0]
    const dragging = drag.current?.id
    if (!el || !id || id === dragging) return null
    const isProject = lib.projects.some((p) => p.id === id)
    if (lib.projects.some((p) => p.id === dragging)) {
      if (!isProject) {
        const owner = projectOf(lib, id)!.id
        return owner === dragging ? null : { id: owner, place: 'after' }
      }
    } else if (isProject) return { id, place: 'end' }
    const box = el.getBoundingClientRect()
    return { id, place: y < box.top + box.height / 2 ? 'before' : 'after' }
  }
  const finishDrag = (to: Drop | null) => {
    const id = drag.current?.id
    drag.current = null
    setDrop(null)
    if (!id || !to) return
    if (lib.projects.some((p) => p.id === id)) {
      // The index among the projects once the dragged one has left them.
      const rest = lib.projects.filter((p) => p.id !== id)
      return moveProj(id, rest.findIndex((p) => p.id === to.id) + (to.place === 'after' ? 1 : 0))
    }
    const project = lib.projects.find((p) => p.id === to.id)
    if (project) return move(id, project.id, project.songs.length)
    const target = projectOf(lib, to.id)!
    // The index among the target's songs once the dragged song has left them.
    const rest = target.songs.filter((s) => s.id !== id)
    move(id, target.id, rest.findIndex((s) => s.id === to.id) + (to.place === 'after' ? 1 : 0))
  }
  const onPointerDown = (e: ReactPointerEvent, id: string) => {
    if (e.button !== 0 || editing === id || !e.isPrimary) return
    drag.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, moving: false }
  }
  // The pointer is followed on the window, so a drag that leaves the column still ends.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = drag.current
      if (!d || e.pointerId !== d.pointer || d.cancelled) return
      if (!d.moving && Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_START) return
      d.moving = true
      dragged.current = true
      setDrop(dropAt(e.clientX, e.clientY))
    }
    const onUp = (e: PointerEvent) => {
      const d = drag.current
      if (!d || e.pointerId !== d.pointer) return
      if (d.moving && !d.cancelled) finishDrag(dropAt(e.clientX, e.clientY))
      else drag.current = null
      // A click follows this pointerup on the same item only; any other is a new press.
      setTimeout(() => (dragged.current = false))
    }
    // Escape keeps the press until its pointerup, so the click that follows is still swallowed and the next one
    // opens a song. A pointercancel has no click after it, so it ends the press at once.
    const onCancel = (e: PointerEvent | globalThis.KeyboardEvent) => {
      const d = drag.current
      if (!d) return
      if ('key' in e) {
        if (e.key !== 'Escape') return
        d.cancelled = true
      } else {
        if (e.pointerId !== d.pointer) return
        drag.current = null
        dragged.current = false
      }
      setDrop(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onCancel)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onCancel)
    }
  })

  const done = (id: string, name: string | null) => {
    setEditing(null)
    if (name !== null) change(rename(lib, id, name))
    focusItem(id)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (editing || !current) return
    if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      step(current.id, e.key === 'ArrowUp' ? -1 : 1)
      return
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const i = visible.indexOf(current)
    const isOpen = current.kind === 'project' && !closed.has(current.id)
    let to: number | undefined
    switch (e.key) {
      case 'ArrowDown':
        to = Math.min(i + 1, visible.length - 1)
        break
      case 'ArrowUp':
        to = Math.max(i - 1, 0)
        break
      case 'Home':
        to = 0
        break
      case 'End':
        to = visible.length - 1
        break
      case 'ArrowRight':
        if (current.kind === 'project' && !isOpen) setOpen(current.id, true)
        else if (isOpen && visible[i + 1]?.kind === 'song') to = i + 1
        break
      case 'ArrowLeft':
        if (isOpen) setOpen(current.id, false)
        else if (current.kind === 'song') to = visible.findIndex((v) => v.id === current.project)
        break
      case 'Enter':
      case ' ':
        if (current.kind === 'song') open(current.id)
        else setOpen(current.id, !isOpen)
        break
      case 'F2':
        setEditing(current.id)
        break
      case 'Delete':
      case 'Backspace':
        del(current)
        break
      default:
        return
    }
    e.preventDefault()
    if (to !== undefined) focusItem(visible[to].id)
  }

  const valid = undo && undo.after === lib
  const openSong = findSong(lib, lib.active)
  // A drop after an open project with songs is marked under its last song, where the project would end.
  const lastSong = drop?.place === 'after' && !closed.has(drop.id) ? lib.projects.find((p) => p.id === drop.id)?.songs.at(-1) : undefined
  const mark = drop && (lastSong ? { id: lastSong.id, place: drop.place } : drop)
  return (
    <>
      <div className="cm-library-actions">
        <button type="button" className="cm-button btn btn--quiet btn--sm" tabIndex={0} onClick={addSong} aria-label={`New song in ${lib.projects.find((p) => p.id === (current?.project ?? lib.projects[0].id))?.name}`}>
          New song
        </button>
        <button type="button" className="cm-button btn btn--quiet btn--sm" tabIndex={0} onClick={addProject}>
          New project
        </button>
        {current && (
          <>
            <button type="button" className="cm-button btn btn--quiet btn--sm" tabIndex={0} onClick={() => setEditing(current.id)} aria-label={`Rename ${current.name}`} title="F2">
              Rename
            </button>
            <button type="button" className="cm-button btn btn--quiet btn--sm" tabIndex={0} onClick={() => del(current)} aria-label={`Delete ${current.name}`} title="Delete">
              Delete
            </button>
            {/* Shown, but disabled, on a project too: the row would rewrap as the focus moves, under a pointer mid-click. */}
            {lib.projects.length > 1 && (
              <MoveMenu
                song={current.kind === 'song' ? current.name : undefined}
                projects={lib.projects.filter((p) => p.id !== current.project)}
                onMove={(project) => move(current.id, project, Infinity)}
              />
            )}
          </>
        )}
      </div>
      <ul role="tree" aria-label="Projects and songs" className="cm-tree" onKeyDown={onKeyDown}>
        {visible.map((item) => {
          const project = item.kind === 'project' ? lib.projects.find((p) => p.id === item.id)! : undefined
          const siblings = item.kind === 'project' ? lib.projects.map((p) => p.id) : projectOf(lib, item.id)!.songs.map((s) => s.id)
          return (
            <li
              key={item.id}
              id={itemId(item.id)}
              ref={(el) => void (el ? items.current.set(item.id, el) : items.current.delete(item.id))}
              role="treeitem"
              aria-level={item.kind === 'project' ? 1 : 2}
              aria-setsize={siblings.length}
              aria-posinset={siblings.indexOf(item.id) + 1}
              aria-expanded={project ? !closed.has(item.id) : undefined}
              aria-current={item.id === lib.active ? 'true' : undefined}
              aria-label={editing === item.id ? undefined : item.name}
              tabIndex={item.id === current?.id ? 0 : -1}
              className={`cm-tree-item nav-item${mark?.id === item.id ? ` cm-drop-${mark.place}` : ''}`}
              title={
                item.kind === 'song'
                  ? 'Enter to open, F2 to rename, Delete to delete, Alt+Shift+Up/Down or drag to move'
                  : 'Enter to open or close, F2 to rename, Delete to delete, Alt+Shift+Up/Down or drag to move'
              }
              onPointerDown={(e) => onPointerDown(e, item.id)}
              onFocus={(e) => e.target === e.currentTarget && setFocus(item.id)}
              onClick={() => {
                if (editing === item.id || dragged.current) return
                if (item.kind === 'song') open(item.id)
                else focusItem(item.id)
              }}
              onDoubleClick={() => setEditing(item.id)}
            >
              {project && (
                // The pointer's way to open and close a project; the keyboard has Left, Right and Enter.
                <span
                  aria-hidden="true"
                  className="cm-twisty"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (dragged.current) return
                    focusItem(item.id)
                    setOpen(item.id, closed.has(item.id))
                  }}
                >
                  {closed.has(item.id) ? '▸' : '▾'}
                </span>
              )}
              {editing === item.id ? (
                <RenameField name={item.name} label={item.kind === 'song' ? 'Song name' : 'Project name'} onDone={(name) => done(item.id, name)} />
              ) : (
                <span>{item.name}</span>
              )}
            </li>
          )
        })}
      </ul>
      <p className="cm-library-notice" role="status">
        <span>{notice || (openSong && `Open: ${openSong.name}`)}</span>
        {valid && (
          <button type="button" className="cm-link-button" tabIndex={0} onClick={restore}>
            {undo.kind === 'delete' ? 'Undo delete' : 'Undo move'}
          </button>
        )}
      </p>
    </>
  )
}

function RenameField({ name, label, onDone }: { name: string; label: string; onDone: (name: string | null) => void }) {
  const finished = useRef(false)
  const finish = (value: string | null) => {
    if (finished.current) return
    finished.current = true
    onDone(value)
  }
  return (
    <input
      aria-label={label}
      defaultValue={name}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') finish(e.currentTarget.value)
        else if (e.key === 'Escape') finish(null)
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
    />
  )
}

// A menu button after the WAI-ARIA menu button pattern: Enter, Space or Down opens it on the first project, Up on the
// last; Up and Down move, Enter or Space moves the song there, Escape closes it back to the button, Tab closes it.
function MoveMenu({ song, projects, onMove }: { song?: string; projects: { id: string; name: string }[]; onMove: (project: string) => void }) {
  const [open, setOpen] = useState<number | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const entries = useRef<(HTMLLIElement | null)[]>([])
  useLayoutEffect(() => {
    if (open !== null) entries.current[open]?.focus()
  }, [open])
  const close = (refocus: boolean) => {
    setOpen(null)
    if (refocus) button.current?.focus()
  }
  const choose = (id: string) => {
    setOpen(null)
    onMove(id)
  }
  return (
    <span className="cm-menu-anchor">
      <button
        ref={button}
        type="button"
        className="cm-button btn btn--quiet btn--sm"
        tabIndex={0}
        aria-label={song === undefined ? 'Move' : `Move ${song} to project`}
        title={song === undefined ? 'Only a song moves to another project' : 'Move to another project'}
        disabled={song === undefined}
        aria-haspopup="menu"
        aria-expanded={open !== null}
        onClick={() => (open === null ? setOpen(0) : close(false))}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
          e.preventDefault()
          setOpen(e.key === 'ArrowUp' ? projects.length - 1 : 0)
        }}
      >
        Move
      </button>
      {open !== null && (
        <ul
          role="menu"
          aria-label={`Move ${song} to`}
          className="cm-menu"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null) && e.relatedTarget !== button.current) close(false)
          }}
          onKeyDown={(e) => {
            const n = projects.length
            if (e.key === 'ArrowDown') setOpen((open + 1) % n)
            else if (e.key === 'ArrowUp') setOpen((open - 1 + n) % n)
            else if (e.key === 'Home') setOpen(0)
            else if (e.key === 'End') setOpen(n - 1)
            else if (e.key === 'Enter' || e.key === ' ') choose(projects[open].id)
            else if (e.key === 'Escape') close(true)
            else if (e.key === 'Tab') return close(false)
            else return
            e.preventDefault()
            e.stopPropagation()
          }}
        >
          {projects.map((p, i) => (
            <li key={p.id} ref={(el) => void (entries.current[i] = el)} role="menuitem" tabIndex={-1} className="cm-menu-item" onClick={() => choose(p.id)}>
              {p.name}
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}
