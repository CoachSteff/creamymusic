// B-076, criterion 5: the canvas views come from one registry, so a later view is one entry that shows up in the
// control and in the Cmd/Ctrl+1..9 order without other edits.

import { describe, expect, it } from 'vitest'
import { views } from './registry.tsx'
import { resolveView, shortcutView, shownViews, type ViewEntry } from './views.ts'

const Pads = () => null

describe('the canvas view registry', () => {
  it('shows the built views in order and hides the rest', () => {
    expect(shownViews(views).map((v) => v.label)).toEqual(['Code', 'Arrange', 'Step grid', 'Piano roll', 'Arpeggiator', 'Keyboard'])
    expect(views.filter((v) => !v.built).map((v) => v.id)).toEqual(['tracker', 'notation'])
    expect(new Set(views.map((v) => v.id)).size).toBe(views.length)
    for (const v of shownViews(views)) expect(v.id === 'code' ? v.component === null : typeof v.component === 'function').toBe(true)
  })

  it('maps Cmd/Ctrl+1..9 to the shown views in order', () => {
    expect(['1', '2', '3', '4', '5', '6', '7'].map((k) => shortcutView(views, k)?.id)).toEqual(['code', 'arrangement', 'grid', 'pianoRoll', 'arp', 'keys', undefined])
    expect(shortcutView(views, '0')).toBeUndefined()
    expect(shortcutView(views, 'b')).toBeUndefined()
  })

  it('a new entry appears in the control and the shortcut order with no other edit', () => {
    const at = views.findIndex((v) => v.id === 'keys') + 1
    const added: ViewEntry[] = [...views.slice(0, at), { id: 'pads', label: 'Pads', component: Pads, built: true }, ...views.slice(at)]
    expect(shownViews(added).map((v) => v.id)).toEqual(['code', 'arrangement', 'grid', 'pianoRoll', 'arp', 'keys', 'pads'])
    expect(shortcutView(added, '7')?.label).toBe('Pads')
    expect(resolveView(added, 'pads').id).toBe('pads')
    // Built later, an unbuilt view joins the order the same way.
    const built = views.map((v) => (v.id === 'tracker' ? { ...v, built: true, component: Pads } : v))
    expect(shortcutView(built, '7')?.id).toBe('tracker')
  })

  it('falls back to Code for a missing, unknown or unbuilt stored view', () => {
    expect(resolveView(views, undefined).id).toBe('code')
    expect(resolveView(views, 'nonsense').id).toBe('code')
    expect(resolveView(views, 'tracker').id).toBe('code')
    expect(resolveView(views, 'pianoRoll').id).toBe('pianoRoll')
  })
})
