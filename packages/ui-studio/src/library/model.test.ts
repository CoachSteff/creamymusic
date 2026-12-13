import { describe, expect, it } from 'vitest'
import { TABS_KEY } from '../tabs/model.ts'
import {
  activeSong,
  allSongs,
  createProject,
  createSong,
  defaultLibrary,
  LIBRARY_KEY,
  loadLibrary,
  moveProject,
  moveSong,
  remove,
  rename,
  saveLibrary,
  select,
  updateSong,
  type Library,
} from './model.ts'

function memory(entries: Record<string, string> = {}) {
  const m = new Map(Object.entries(entries))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

const tabs = (code: string) => ({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code }] })

describe('loading the library', () => {
  it('starts with one project and one song holding the fallback code', () => {
    const lib = loadLibrary(memory(), '"bd"')
    expect(lib).toEqual(defaultLibrary(tabs('"bd"')))
    expect(activeSong(lib).cps).toBe(0.5)
  })

  it('migrates the B-018 tabs into the default project', () => {
    const old = { active: 't2', tabs: [{ id: 't1', name: 'A', code: '"a"' }, { id: 't2', name: 'B', code: '"b"' }] }
    const lib = loadLibrary(memory({ [TABS_KEY]: JSON.stringify(old) }), '"bd"')
    expect(lib.projects).toHaveLength(1)
    expect(activeSong(lib).tabs).toEqual(old)
  })

  it('falls back to a default project on a corrupt value, without throwing', () => {
    for (const bad of ['{nope', '42', 'null', '[]', '{"projects":"x"}', '{"projects":[]}', '{"projects":[{"id":"p1","songs":[1,null]}]}'])
      expect(loadLibrary(memory({ [LIBRARY_KEY]: bad }), '"bd"')).toEqual(defaultLibrary(tabs('"bd"')))
    // A corrupt library still keeps the old tabs, if there are any.
    const lib = loadLibrary(memory({ [LIBRARY_KEY]: '{nope', [TABS_KEY]: JSON.stringify(tabs('"old"')) }), '"bd"')
    expect(activeSong(lib).tabs).toEqual(tabs('"old"'))
  })

  it('repairs what it can: duplicate ids, blank names, bad tempo, broken tabs and a lost active song', () => {
    const raw = {
      active: 'gone',
      projects: [
        { id: 'p1', name: ' ', songs: [{ id: 's1', name: 'One', cps: -1, tabs: 'x' }, { id: 's1', name: 'Dup', cps: 1, tabs: tabs('"d"') }] },
        { id: 'p1', name: 'Dup project', songs: [] },
      ],
    }
    const lib = loadLibrary(memory({ [LIBRARY_KEY]: JSON.stringify(raw) }), '"bd"')
    expect(lib).toEqual({ active: 's1', seq: 2, projects: [{ id: 'p1', name: 'Untitled project', songs: [{ id: 's1', name: 'One', cps: 0.5, tabs: tabs('"bd"') }] }] })
  })

  it('opens a song stored with an out-of-range tempo at the default tempo (B-129)', () => {
    // Hand-written JSON, as found in localStorage: 1e999 parses to Infinity.
    for (const cps of ['0', '0.049999999', '4.000000001', '5e-324', '1e308', '1e999', '-0.5', '"1"', 'null']) {
      const raw = `{"active":"s1","seq":2,"projects":[{"id":"p1","name":"A","songs":[{"id":"s1","name":"B","cps":${cps},"tabs":${JSON.stringify(tabs('"x"'))}}]}]}`
      expect(activeSong(loadLibrary(memory({ [LIBRARY_KEY]: raw }), '"bd"')).cps).toBe(0.5)
    }
    for (const cps of [0.05, 4]) {
      const raw = { active: 's1', seq: 2, projects: [{ id: 'p1', name: 'A', songs: [{ id: 's1', name: 'B', cps, tabs: tabs('"x"') }] }] }
      expect(activeSong(loadLibrary(memory({ [LIBRARY_KEY]: JSON.stringify(raw) }), '"bd"')).cps).toBe(cps)
    }
  })

  it('round-trips through storage, and the library key wins over the old tabs', () => {
    const store = memory({ [TABS_KEY]: JSON.stringify(tabs('"old"')) })
    let lib = createProject(loadLibrary(store, '')).lib
    lib = updateSong(lib, lib.active, (s) => ({ ...s, cps: 0.75, tabs: tabs('"new"') }))
    saveLibrary(store, lib)
    expect(loadLibrary(store, '')).toEqual(lib)
  })

  it('keeps the canvas view of each song (B-076) and drops one that is not a name', () => {
    const lib = updateSong(defaultLibrary(tabs('"bd"')), 's1', (s) => ({ ...s, view: 'pianoRoll' }))
    const store = memory()
    saveLibrary(store, lib)
    expect(activeSong(loadLibrary(store, '')).view).toBe('pianoRoll')
    const raw = JSON.parse(store.m.get(LIBRARY_KEY)!)
    raw.projects[0].songs[0].view = 7
    store.setItem(LIBRARY_KEY, JSON.stringify(raw))
    expect(activeSong(loadLibrary(store, ''))).not.toHaveProperty('view')
  })

  it('never hands out an id that is in use, even with a stale counter', () => {
    const raw = { active: 's7', seq: 3, projects: [{ id: 'p1', name: 'A', songs: [{ id: 's7', name: 'B', cps: 1, tabs: tabs('') }] }] }
    const lib = loadLibrary(memory({ [LIBRARY_KEY]: JSON.stringify(raw) }), '')
    expect(lib.seq).toBe(8)
    expect(createSong(lib, 'p1')!.song.id).toBe('s8')
  })
})

describe('changing the library', () => {
  const base = (): Library => {
    let lib = defaultLibrary(tabs('"a"'))
    lib = createSong(lib, 'p1', '"b"')!.lib
    lib = createProject(lib, '"c"').lib
    return select(lib, 's1')
  }

  it('creates projects and songs with free names and ids, and opens the new song', () => {
    const lib = base()
    expect(lib.projects.map((p) => [p.id, p.name, p.songs.map((s) => `${s.id} ${s.name}`)])).toEqual([
      ['p1', 'My project', ['s1 Song 1', 's2 Song 2']],
      ['p3', 'Project 1', ['s4 Song 1']],
    ])
    const { lib: next, song } = createSong(lib, 'p3')!
    expect(song).toMatchObject({ id: 's5', name: 'Song 2' })
    expect(next.active).toBe('s5')
    expect(createSong(lib, 'nope')).toBeUndefined()
  })

  it('renames projects and songs; a blank or unchanged name changes nothing', () => {
    const lib = base()
    expect(rename(lib, 'p1', ' Album ').projects[0].name).toBe('Album')
    expect(rename(lib, 's2', 'Intro').projects[0].songs[1].name).toBe('Intro')
    expect(rename(lib, 's2', '   ')).toBe(lib)
    expect(rename(lib, 's2', 'Song 2')).toBe(lib)
    expect(rename(lib, 'nope', 'x')).toBe(lib)
  })

  it('deleting the open song opens the next one, or the one before when it was last', () => {
    const lib = base()
    expect(remove(lib, 's1').active).toBe('s2')
    expect(remove(select(lib, 's4'), 's4').active).toBe('s2')
    expect(remove(lib, 's2').active).toBe('s1')
    expect(remove(lib, 'nope')).toBe(lib)
  })

  it('deleting a project takes its songs; deleting everything leaves one new empty song', () => {
    const lib = base()
    const next = remove(lib, 'p1')
    expect(next.projects.map((p) => p.id)).toEqual(['p3'])
    expect(next.active).toBe('s4')
    const empty = remove(next, 'p3')
    expect(empty.projects).toHaveLength(1)
    expect(allSongs(empty)).toHaveLength(1)
    const ids = new Set([...lib.projects.map((p) => p.id), ...allSongs(lib).map((s) => s.id)])
    expect(ids.has(empty.projects[0].id)).toBe(false)
    expect(ids.has(empty.active)).toBe(false)
    // An emptied project with others left: the open song moves to another project.
    expect(remove(remove(lib, 's1'), 's2')).toMatchObject({ active: 's4' })
  })

  it('selects only songs that exist', () => {
    const lib = base()
    expect(select(lib, 's4').active).toBe('s4')
    expect(select(lib, 'p1')).toBe(lib)
    expect(select(lib, 's1')).toBe(lib)
  })
})

describe('moving songs (B-113)', () => {
  const song = (id: string) => ({ id, name: id, cps: 0.5, tabs: tabs(`"${id}"`) })
  const lib: Library = {
    active: 'b',
    seq: 9,
    projects: [
      { id: 'p1', name: 'P1', songs: [song('a'), song('b'), song('c')] },
      { id: 'p2', name: 'P2', songs: [song('d')] },
    ],
  }
  const order = (l: Library) => l.projects.map((p) => p.songs.map((s) => s.id).join(''))

  it('reorders within a project, to the top and to the bottom, and clamps past either end', () => {
    expect(order(moveSong(lib, 'c', 'p1', 0))).toEqual(['cab', 'd'])
    expect(order(moveSong(lib, 'a', 'p1', 2))).toEqual(['bca', 'd'])
    expect(order(moveSong(lib, 'b', 'p1', -1))).toEqual(['bac', 'd'])
    expect(order(moveSong(lib, 'b', 'p1', 99))).toEqual(['acb', 'd'])
    expect(order(moveSong(lib, 'a', 'p1', 1))).toEqual(['bac', 'd'])
  })

  it('returns the same library for a move that changes nothing', () => {
    expect(moveSong(lib, 'a', 'p1', 0)).toBe(lib)
    expect(moveSong(lib, 'a', 'p1', -5)).toBe(lib)
    expect(moveSong(lib, 'c', 'p1', 2)).toBe(lib)
    expect(moveSong(lib, 'c', 'p1', 7)).toBe(lib)
    expect(moveSong(lib, 'nope', 'p1', 0)).toBe(lib)
    expect(moveSong(lib, 'a', 'nope', 0)).toBe(lib)
  })

  it('moves a song into another project, keeping its id, its tabs and the open song', () => {
    const next = moveSong(lib, 'b', 'p2', Infinity)
    expect(order(next)).toEqual(['ac', 'db'])
    expect(next.active).toBe('b')
    expect(activeSong(next)).toEqual(song('b'))
    expect(order(moveSong(lib, 'b', 'p2', 0))).toEqual(['ac', 'bd'])
    // The last song may leave a project; the project stays, empty.
    expect(order(moveSong(lib, 'd', 'p1', 1))).toEqual(['adbc', ''])
    expect(lib.projects[0].songs.map((s) => s.id)).toEqual(['a', 'b', 'c'])
  })

  it('keeps the order and project through a save and a load', () => {
    const store = memory()
    saveLibrary(store, moveSong(moveSong(lib, 'c', 'p1', 0), 'a', 'p2', 0))
    expect(order(loadLibrary(store, ''))).toEqual(['cb', 'ad'])
  })
})

describe('moving projects (B-168)', () => {
  const song = (id: string) => ({ id, name: id, cps: 0.5, tabs: tabs(`"${id}"`) })
  const lib: Library = {
    active: 'b',
    seq: 9,
    projects: [
      { id: 'p1', name: 'P1', songs: [song('a')] },
      { id: 'p2', name: 'P2', songs: [song('b'), song('c')] },
      { id: 'p3', name: 'P3', songs: [] },
    ],
  }
  const order = (l: Library) => l.projects.map((p) => `${p.id}:${p.songs.map((s) => s.id).join('')}`)

  it('reorders projects with their songs, and clamps past either end', () => {
    expect(order(moveProject(lib, 'p3', 0))).toEqual(['p3:', 'p1:a', 'p2:bc'])
    expect(order(moveProject(lib, 'p1', 2))).toEqual(['p2:bc', 'p3:', 'p1:a'])
    expect(order(moveProject(lib, 'p2', -1))).toEqual(['p2:bc', 'p1:a', 'p3:'])
    expect(order(moveProject(lib, 'p1', Infinity))).toEqual(['p2:bc', 'p3:', 'p1:a'])
    expect(moveProject(lib, 'p2', 0).active).toBe('b')
    expect(order(lib)).toEqual(['p1:a', 'p2:bc', 'p3:'])
  })

  it('returns the same library for a move that changes nothing', () => {
    expect(moveProject(lib, 'p1', 0)).toBe(lib)
    expect(moveProject(lib, 'p1', -3)).toBe(lib)
    expect(moveProject(lib, 'p3', 9)).toBe(lib)
    expect(moveProject(lib, 'nope', 0)).toBe(lib)
    expect(moveProject(lib, 'a', 0)).toBe(lib)
  })

  it('keeps the order through a save and a load', () => {
    const store = memory()
    saveLibrary(store, moveProject(lib, 'p3', 0))
    expect(order(loadLibrary(store, ''))).toEqual(['p3:', 'p1:a', 'p2:bc'])
  })
})
