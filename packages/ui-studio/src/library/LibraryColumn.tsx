// The library column (B-075): projects and their songs as a tree, after the WAI-ARIA tree pattern. Up and Down move,
// Right opens a project or steps into it, Left closes it or steps out, Home and End jump, Enter opens a song (or
// opens and closes a project), F2 renames, Delete deletes. The arrow before a project opens and closes it. A delete can be undone until the next change.
// The items are one flat list with aria-level, so the focus ring never wraps a whole project.

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createProject, createSong, findSong, projectOf, remove, rename, select, type Library } from './model.ts'

type Item = { id: string; kind: 'project' | 'song'; name: string; project: string }
type Undo = { before: Library; after: Library; id: string }

const itemId = (id: string) => `library-item-${id}`

export function LibraryColumn({ lib, onChange }: { lib: Library; onChange: (lib: Library) => void }) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const [focus, setFocus] = useState(lib.active)
  const [editing, setEditing] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [undo, setUndo] = useState<Undo | null>(null)
  const items = useRef(new Map<string, HTMLLIElement>())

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
    setUndo({ before: lib, after: next, id: item.id })
    focusItem(next.active)
  }
  const restore = () => {
    if (!undo) return
    change(undo.before, 'Delete undone')
    focusItem(undo.id)
  }
  const done = (id: string, name: string | null) => {
    setEditing(null)
    if (name !== null) change(rename(lib, id, name))
    focusItem(id)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (editing || !current || e.altKey || e.ctrlKey || e.metaKey) return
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
  return (
    <>
      <div className="cm-library-actions">
        <button type="button" className="cm-button" tabIndex={0} onClick={addSong} aria-label={`New song in ${lib.projects.find((p) => p.id === (current?.project ?? lib.projects[0].id))?.name}`}>
          New song
        </button>
        <button type="button" className="cm-button" tabIndex={0} onClick={addProject}>
          New project
        </button>
        {current && (
          <>
            <button type="button" className="cm-button" tabIndex={0} onClick={() => setEditing(current.id)} aria-label={`Rename ${current.name}`} title="F2">
              Rename
            </button>
            <button type="button" className="cm-button" tabIndex={0} onClick={() => del(current)} aria-label={`Delete ${current.name}`} title="Delete">
              Delete
            </button>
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
              className="cm-tree-item"
              title={item.kind === 'song' ? 'Enter to open, F2 to rename, Delete to delete' : undefined}
              onFocus={(e) => e.target === e.currentTarget && setFocus(item.id)}
              onClick={() => {
                if (editing === item.id) return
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
            Undo delete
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
