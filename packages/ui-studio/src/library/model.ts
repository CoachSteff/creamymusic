// The library (B-075): projects, each with its songs; a song holds its editor tabs (B-018) and its tempo.
// Kept in localStorage under its own key. Undo histories are not stored; they live in memory per song tab.
// On a first load without a library, the tabs of B-018 (`creamymusic.tabs.v1`) become the first song.

import { isValidCps } from '@creamymusic/core'
import { loadTabs, TABS_KEY, type TabsState } from '../tabs/model.ts'

export const LIBRARY_KEY = 'creamymusic.library.v1'
export const DEFAULT_CPS = 0.5

export interface Song {
  id: string
  name: string
  /** Cycles per second. */
  cps: number
  tabs: TabsState
  /** The canvas view the song shows (B-076); none is Code. */
  view?: string
}

export interface Project {
  id: string
  name: string
  songs: Song[]
}

export interface Library {
  projects: Project[]
  /** The id of the open song. There is always one. */
  active: string
  /** The number in the next new id. Ids are never reused, since undo histories in memory are kept by song id. */
  seq: number
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

export const allSongs = (lib: Library) => lib.projects.flatMap((p) => p.songs)
export const findSong = (lib: Library, id: string) => allSongs(lib).find((s) => s.id === id)
export const activeSong = (lib: Library) => findSong(lib, lib.active)!
export const projectOf = (lib: Library, songId: string) => lib.projects.find((p) => p.songs.some((s) => s.id === songId))

/** The first project, holding one song made of `tabs`. */
export function defaultLibrary(tabs: TabsState): Library {
  return { active: 's1', seq: 2, projects: [{ id: 'p1', name: 'My project', songs: [{ id: 's1', name: 'Song 1', cps: DEFAULT_CPS, tabs }] }] }
}

/**
 * Reads the library. A missing or broken value falls back to one default project, holding the old tabs if there are
 * any. With `starter`, an empty store (no library and no old tabs: a first visit) opens that library instead (B-213).
 */
export function loadLibrary(store: Store | undefined, fallbackCode: string, starter?: () => Library): Library {
  if (starter && isEmpty(store)) return starter()
  const fallback = () => defaultLibrary(loadTabs(store, fallbackCode))
  let raw: unknown
  try {
    raw = JSON.parse(store?.getItem(LIBRARY_KEY) ?? 'null')
  } catch {
    return fallback()
  }
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as Library).projects)) return fallback()
  const ids = new Set<string>()
  const fresh = (id: unknown): id is string => typeof id === 'string' && id !== '' && !ids.has(id) && !!ids.add(id)
  const projects: Project[] = []
  for (const p of (raw as Library).projects as unknown[]) {
    if (!p || typeof p !== 'object') continue
    const { id, name, songs } = p as Partial<Project>
    if (!fresh(id)) continue
    const kept: Song[] = []
    for (const s of Array.isArray(songs) ? (songs as unknown[]) : []) {
      if (!s || typeof s !== 'object') continue
      const song = s as Partial<Song>
      if (!fresh(song.id)) continue
      const cps = isValidCps(song.cps) ? song.cps : DEFAULT_CPS
      const view = typeof song.view === 'string' && song.view ? { view: song.view } : {}
      kept.push({ id: song.id, name: label(song.name, 'Untitled song'), cps, tabs: readTabs(song.tabs, fallbackCode), ...view })
    }
    projects.push({ id, name: label(name, 'Untitled project'), songs: kept })
  }
  const songs = projects.flatMap((p) => p.songs)
  if (songs.length === 0) return fallback()
  const { active, seq } = raw as Library
  // Past every number in use, so a hand-edited or older value cannot make a new id clash.
  const top = Math.max(0, ...[...ids].map((id) => Number(/^[ps](\d+)$/.exec(id)?.[1] ?? 0)))
  return {
    projects,
    active: songs.some((s) => s.id === active) ? active : songs[0].id,
    seq: Number.isSafeInteger(seq) && seq > top ? seq : top + 1,
  }
}

export function saveLibrary(store: Store | undefined, lib: Library): void {
  try {
    store?.setItem(LIBRARY_KEY, JSON.stringify(lib))
  } catch {
    // Storage full or blocked: the library still works, it just will not survive a reload.
  }
}

function isEmpty(store: Store | undefined): boolean {
  try {
    return store?.getItem(LIBRARY_KEY) == null && store?.getItem(TABS_KEY) == null
  } catch {
    return true
  }
}

const label = (name: unknown, fallback: string) => (typeof name === 'string' && name.trim()) || fallback

// The tabs reader of B-018 takes a store, so a song's tabs go through a one-key store of their own.
function readTabs(tabs: unknown, code: string): TabsState {
  const json = JSON.stringify(tabs ?? null)
  return loadTabs({ getItem: () => json, setItem: () => {} }, code)
}

/** "<base> N" with the smallest N not in `names`. */
function nextName(names: string[], base: string) {
  let n = 1
  while (names.includes(`${base} ${n}`)) n++
  return `${base} ${n}`
}

const newSong = (id: string, names: string[], code: string): Song => ({
  id,
  name: nextName(names, 'Song'),
  cps: DEFAULT_CPS,
  tabs: { active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code }] },
})

/** A new project with one empty song, which becomes the open song. */
export function createProject(lib: Library, code = ''): { lib: Library; project: Project; song: Song } {
  const song = newSong(`s${lib.seq + 1}`, [], code)
  const project = { id: `p${lib.seq}`, name: nextName(lib.projects.map((p) => p.name), 'Project'), songs: [song] }
  return { lib: { projects: [...lib.projects, project], active: song.id, seq: lib.seq + 2 }, project, song }
}

/** A new song at the end of a project, which becomes the open song. */
export function createSong(lib: Library, projectId: string, code = ''): { lib: Library; song: Song } | undefined {
  const project = lib.projects.find((p) => p.id === projectId)
  if (!project) return undefined
  const song = newSong(`s${lib.seq}`, project.songs.map((s) => s.name), code)
  const projects = lib.projects.map((p) => (p.id === projectId ? { ...p, songs: [...p.songs, song] } : p))
  return { lib: { projects, active: song.id, seq: lib.seq + 1 }, song }
}

/** Renames a project or a song. A blank name changes nothing. */
export function rename(lib: Library, id: string, name: string): Library {
  const trimmed = name.trim()
  const project = lib.projects.find((p) => p.id === id)
  const current = project?.name ?? findSong(lib, id)?.name
  if (!trimmed || current === undefined || current === trimmed) return lib
  if (project) return { ...lib, projects: lib.projects.map((p) => (p.id === id ? { ...p, name: trimmed } : p)) }
  return updateSong(lib, id, (s) => ({ ...s, name: trimmed }))
}

/**
 * Deletes a project (with its songs) or a song. When the open song goes, the next song in the list opens; when no
 * song is left, a new empty one is made, so there is always an open song. The caller keeps `lib` to undo.
 */
export function remove(lib: Library, id: string, code = ''): Library {
  const order = allSongs(lib).map((s) => s.id)
  let projects = lib.projects.filter((p) => p.id !== id).map((p) => ({ ...p, songs: p.songs.filter((s) => s.id !== id) }))
  if (projects.length === lib.projects.length && projects.every((p, i) => p.songs.length === lib.projects[i].songs.length))
    return lib
  const left = new Set(projects.flatMap((p) => p.songs.map((s) => s.id)))
  let active = lib.active
  if (!left.has(active)) {
    const at = order.indexOf(active)
    active = order.slice(at + 1).find((s) => left.has(s)) ?? [...order.slice(0, at)].reverse().find((s) => left.has(s)) ?? ''
  }
  if (active) return { ...lib, projects, active }
  let seq = lib.seq
  if (projects.length === 0) projects = [{ id: `p${seq++}`, name: nextName([], 'Project'), songs: [] }]
  const song = newSong(`s${seq++}`, projects[0].songs.map((s) => s.name), code)
  return { projects: projects.map((p, i) => (i === 0 ? { ...p, songs: [song] } : p)), active: song.id, seq }
}

export function select(lib: Library, songId: string): Library {
  return songId !== lib.active && findSong(lib, songId) ? { ...lib, active: songId } : lib
}

/** Changes one song with `f`. */
export function updateSong(lib: Library, songId: string, f: (s: Song) => Song): Library {
  return {
    ...lib,
    projects: lib.projects.map((p) => (p.songs.some((s) => s.id === songId) ? { ...p, songs: p.songs.map((s) => (s.id === songId ? f(s) : s)) } : p)),
  }
}

/**
 * Moves a song to place `index` among the songs of `projectId` (B-113): within its own project a reorder, into
 * another one a move. The index is clamped to the target's ends; the song keeps its id, so its tabs, undo histories
 * and closed tabs follow it, and the open song stays open. A move that changes nothing returns `lib` itself.
 */
export function moveSong(lib: Library, songId: string, projectId: string, index: number): Library {
  const from = projectOf(lib, songId)
  const to = lib.projects.find((p) => p.id === projectId)
  if (!from || !to) return lib
  const song = from.songs.find((s) => s.id === songId)!
  const rest = to.songs.filter((s) => s.id !== songId)
  const at = Math.max(0, Math.min(Number.isFinite(index) ? Math.trunc(index) : rest.length, rest.length))
  if (from === to && from.songs.indexOf(song) === at) return lib
  const songs = [...rest.slice(0, at), song, ...rest.slice(at)]
  return {
    ...lib,
    projects: lib.projects.map((p) => (p === to ? { ...p, songs } : p === from ? { ...p, songs: p.songs.filter((s) => s !== song) } : p)),
  }
}

/**
 * Moves a project, with its songs, to place `index` among the projects (B-168). The index is clamped to the ends; the
 * open song stays open. A move that changes nothing returns `lib` itself.
 */
export function moveProject(lib: Library, projectId: string, index: number): Library {
  const project = lib.projects.find((p) => p.id === projectId)
  if (!project) return lib
  const rest = lib.projects.filter((p) => p !== project)
  const at = Math.max(0, Math.min(Number.isFinite(index) ? Math.trunc(index) : rest.length, rest.length))
  if (lib.projects.indexOf(project) === at) return lib
  return { ...lib, projects: [...rest.slice(0, at), project, ...rest.slice(at)] }
}
