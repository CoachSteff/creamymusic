import { describe, expect, it } from 'vitest'
import { diffDumps, type Dump } from './token-diff.ts'

const ld = 'light-dark(#fbf9f6,#393939)'
const light = 'rgb(251, 249, 246)'
const dark = 'rgb(57, 57, 57)'

describe('diffDumps (B-240)', () => {
  it('counts a value whose raw spelling stays but whose resolved colour flips as CHANGED', () => {
    const before: Dump = { ':root': { '--cm-bg': { raw: ld, resolved: light } } }
    const after: Dump = { ':root': { '--cm-bg': { raw: ld, resolved: dark } } }
    expect(diffDumps(before, after)).toEqual([
      { scope: ':root', property: '--cm-bg', before: before[':root']!['--cm-bg'], after: after[':root']!['--cm-bg'], kind: 'CHANGED' },
    ])
  })

  it('does not hide a resolved change in an inherited scope behind :root', () => {
    const root = { '--cm-bg': { raw: ld, resolved: light } }
    const before: Dump = { ':root': root, '.dense': { '--cm-bg': { raw: ld, resolved: light } } }
    const after: Dump = { ':root': root, '.dense': { '--cm-bg': { raw: ld, resolved: dark } } }
    expect(diffDumps(before, after).map((r) => [r.scope, r.kind])).toEqual([['.dense', 'CHANGED']])
  })

  it('reports a new spelling of the same value, additions and removals, and skips what is identical', () => {
    const before: Dump = { ':root': { '--a': { raw: '#fbf9f6', resolved: light }, '--b': { raw: '1', resolved: '1' }, '--gone': { raw: '2', resolved: '2' } } }
    const after: Dump = { ':root': { '--a': { raw: ld, resolved: light }, '--b': { raw: '1', resolved: '1' }, '--new': { raw: '3', resolved: '3' } } }
    expect(diffDumps(before, after).map((r) => [r.property, r.kind])).toEqual([
      ['--a', 'same value, new spelling'],
      ['--gone', 'removed'],
      ['--new', 'added'],
    ])
  })

  it('reports a property inherited unchanged from :root only once', () => {
    const t = { raw: ld, resolved: light }
    const n = { raw: '#fff', resolved: 'rgb(255, 255, 255)' }
    const before: Dump = { ':root': { '--x': t }, '.cm-studio': { '--x': t } }
    const after: Dump = { ':root': { '--x': n }, '.cm-studio': { '--x': n } }
    expect(diffDumps(before, after).map((r) => r.scope)).toEqual([':root'])
  })

  it('reports a property added on :root and inherited below it once, on :root', () => {
    const t = { raw: '6px', resolved: '6px' }
    const after: Dump = { ':root': { '--y': t }, '.cm-studio': { '--y': t }, '.dense': { '--y': t } }
    expect(diffDumps({ ':root': {}, '.cm-studio': {}, '.dense': {} }, after).map((r) => [r.scope, r.kind])).toEqual([[':root', 'added']])
  })
})
