// B-193: a playing arrangement hears edits in the tabs its clips play. refresh() reads those tabs again and gives
// a new resolver only when one of them changed; an edit in an unrelated tab, or code that does not parse yet,
// leaves the playing pattern as it is.

import { parseMini } from '@creamymusic/mini'
import { query, r } from '@creamymusic/core'
import { describe, expect, it } from 'vitest'
import { tabResolver, type TabResolver } from './resolve.ts'

const ARRANGEMENT = parseMini('^arrange(^track(^clip(t2,0,1)))')

function setup() {
  const tabs = new Map([['t1', '"^arrange(^track(^clip(t2,0,1)))"'], ['t2', '"bd sd"'], ['t3', '"hh"']])
  const lookup = (song: string, tab: string) => (song === 's1' ? tabs.get(tab) : undefined)
  return { tabs, lookup, resolve: tabResolver(lookup, 's1') }
}

const heard = (resolve: TabResolver) => query(ARRANGEMENT, r(0), r(1), { resolve, base: 's1/t1' }).map((e) => e.value)

describe('refreshing a playing arrangement (B-193)', () => {
  it('an edit in a tab a clip plays gives a resolver with the new pattern', () => {
    const { tabs, lookup, resolve } = setup()
    expect(heard(resolve)).toEqual(['bd', 'sd'])
    tabs.set('t2', '"cp cp cp"')
    const next = resolve.refresh(lookup)!
    expect(next).toBeDefined()
    expect(heard(next)).toEqual(['cp', 'cp', 'cp'])
    // Nothing changed since: no new resolver.
    expect(next.refresh(lookup)).toBeUndefined()
  })

  it('an edit in an unrelated tab does not rebuild it', () => {
    const { tabs, lookup, resolve } = setup()
    heard(resolve)
    tabs.set('t3', '"hh*8"')
    tabs.set('t1', '"^arrange(^track(^clip(t2,0,2)))"')
    expect(resolve.refresh(lookup)).toBeUndefined()
  })

  it('code that does not parse keeps the last good pattern, and the next good code is heard', () => {
    const { tabs, lookup, resolve } = setup()
    heard(resolve)
    tabs.set('t2', '"bd sd')
    expect(resolve.refresh(lookup)).toBeUndefined()
    expect(heard(resolve)).toEqual(['bd', 'sd'])
    tabs.set('t2', '"bd sd hh"')
    expect(heard(resolve.refresh(lookup)!)).toEqual(['bd', 'sd', 'hh'])
  })

  it('a tab that is gone goes silent; a tab that was silent and still is changes nothing', () => {
    const { tabs, lookup, resolve } = setup()
    heard(resolve)
    tabs.delete('t2')
    const gone = resolve.refresh(lookup)!
    expect(heard(gone)).toEqual([])
    tabs.set('t2', '"bd')
    expect(gone.refresh(lookup)).toBeUndefined()
    tabs.set('t2', '"sd"')
    expect(heard(gone.refresh(lookup)!)).toEqual(['sd'])
  })
})
