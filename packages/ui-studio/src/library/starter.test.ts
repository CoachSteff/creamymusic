import { describe, expect, it } from 'vitest'
import { arpsOf, layersOf, noteNumber, query, r, treeToGrid, treeToRoll, tracksOf, arrangementOf } from '@creamymusic/core'
import manifest from '../../public/samples/manifest.json' with { type: 'json' }
import { evaluate } from '../transport/evaluate.ts'
import { tabResolver } from '../arrange/resolve.ts'
import { TABS_KEY } from '../tabs/model.ts'
import { activeSong, defaultLibrary, LIBRARY_KEY, loadLibrary, saveLibrary } from './model.ts'
import { starterLibrary, STARTER_TABS } from './starter.ts'

function memory(entries: Record<string, string> = {}) {
  const m = new Map(Object.entries(entries))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

const node = (name: string) => {
  const result = evaluate(STARTER_TABS.find((t) => t.name === name)!.code)
  if (!result.ok) throw new Error(`${name}: ${result.reason}`)
  return result.node
}

describe('the starter song (B-213)', () => {
  it('opens only in an empty store, on the Beat tab of a named song', () => {
    const lib = loadLibrary(memory(), '"bd"', starterLibrary)
    expect(lib).toEqual(starterLibrary())
    expect(activeSong(lib).name).toBe('First Groove')
    expect(activeSong(lib).tabs.tabs.map((t) => t.name)).toEqual(['Beat', 'Bass', 'Melody', 'Chords', 'Arrangement'])
    expect(activeSong(lib).tabs.active).toBe('t1')
    // A saved library, or the old tabs of B-018, are kept as they are.
    const saved = memory()
    saveLibrary(saved, defaultLibrary({ active: 't1', tabs: [{ id: 't1', name: 'Mine', code: '"cp"' }] }))
    expect(activeSong(loadLibrary(saved, '"bd"', starterLibrary)).tabs.tabs[0].name).toBe('Mine')
    const old = memory({ [TABS_KEY]: JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Old', code: '"sd"' }] }) })
    expect(activeSong(loadLibrary(old, '"bd"', starterLibrary)).tabs.tabs[0].name).toBe('Old')
    // A broken library is repaired as before, not replaced by the starter.
    expect(loadLibrary(memory({ [LIBRARY_KEY]: '{nope' }), '"bd"', starterLibrary)).toEqual(defaultLibrary({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: '"bd"' }] }))
    // Without a starter (the e2e cookie), an empty store opens the plain single tab.
    expect(loadLibrary(memory(), '"bd"')).toEqual(defaultLibrary({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: '"bd"' }] }))
  })

  it('round-trips through storage unchanged', () => {
    const store = memory()
    saveLibrary(store, starterLibrary())
    expect(loadLibrary(store, '"bd"', starterLibrary)).toEqual(starterLibrary())
  })

  it('fills the views: the grid shows the beat, the roll the bass and melody, the arpeggiator the chords', () => {
    const grid = treeToGrid(node('Beat'))
    expect(grid.ok && grid.grid.rows.map((row) => row.sound)).toEqual(['bd', 'hh', 'sd'])
    expect(layersOf(node('Beat'))).toHaveLength(3)
    for (const name of ['Bass', 'Melody']) {
      const roll = treeToRoll(node(name))
      expect(roll.ok && roll.roll.notes.length, name).toBeGreaterThan(4)
    }
    expect(arpsOf(node('Chords'))).toHaveLength(1)
    expect(tracksOf(arrangementOf(node('Arrangement'))!)).toHaveLength(4)
  })

  it('plays every clip over eight bars, on bundled samples and note voices only', () => {
    const tabs = new Map(STARTER_TABS.map((t) => [`s1/${t.id}`, t.code]))
    const resolve = tabResolver((song, tab) => tabs.get(`${song}/${tab}`), 's1')
    const events = query(node('Arrangement'), r(0), r(8), { resolve, base: 's1/t5' })
    const bank = new Set(manifest.sounds.map((s) => s.name))
    for (const e of events) {
      const v = e.value
      expect(typeof v === 'number' || noteNumber(v) !== undefined || bank.has(v.split(':')[0]), String(v)).toBe(true)
    }
    const at = (bar: number) => events.filter((e) => e.whole.begin.toNumber() >= bar && e.whole.begin.toNumber() < bar + 1)
    // Bars 1 and 2: the beat alone. From bar 3 the bass and chords, from bar 5 the melody.
    expect(new Set(at(0).map((e) => e.value))).toEqual(new Set(['bd', 'hh', 'sd']))
    expect(at(2).map((e) => e.value)).toEqual(expect.arrayContaining(['c2', 'ab1', 'c4', 'eb4', 'g4']))
    expect(at(1).some((e) => e.value === 'c2')).toBe(false)
    expect(at(4).map((e) => e.value)).toEqual(expect.arrayContaining(['eb5', 'd5']))
    expect(at(3).some((e) => e.value === 'eb5')).toBe(false)
    expect(at(7).length).toBeGreaterThan(at(0).length)
  })
})
