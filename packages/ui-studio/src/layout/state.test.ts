import { describe, expect, it } from 'vitest'
import { clampSize, defaultLayout, LAYOUT_KEY, loadLayout, saveLayout } from './state.ts'

function memory(initial?: string) {
  const m = new Map<string, string>(initial === undefined ? [] : [[LAYOUT_KEY, initial]])
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('layout state', () => {
  it('opens with code and chat only', () => {
    expect(loadLayout(memory())).toEqual(defaultLayout)
    expect(Object.values(defaultLayout.open).every((o) => !o)).toBe(true)
  })

  it('round-trips through storage', () => {
    const store = memory()
    const layout = { open: { grid: true, pianoRoll: true, arp: true, keys: true, mixer: true }, library: false, assistant: true, projects: true, sizes: { chat: 400, library: 300, grid: 300, pianoRoll: 350, arp: 380, keys: 420, mixer: 600 } }
    saveLayout(store, layout)
    expect(loadLayout(store)).toEqual(layout)
  })

  it('falls back on broken or foreign values and clamps sizes', () => {
    expect(loadLayout(memory('{nope'))).toEqual(defaultLayout)
    expect(loadLayout(memory('42'))).toEqual(defaultLayout)
    const l = loadLayout(memory(JSON.stringify({ open: { mixer: 'yes' }, sizes: { chat: 99999, mixer: 1 } })))
    expect(l.open.mixer).toBe(false)
    expect(l.sizes.chat).toBe(720)
    expect(l.sizes.mixer).toBe(240)
    expect(loadLayout(memory(JSON.stringify({ library: 'yes', assistant: 1, sizes: { library: 5 } })))).toMatchObject({ library: true, assistant: false, sizes: { library: 180 } })
  })

  it('opens the sidebar and keeps the Assistant a rail, as the template does (B-249)', () => {
    expect(defaultLayout.library).toBe(true)
    expect(defaultLayout.assistant).toBe(false)
  })

  it('keeps its v2 widths under a new key, so the tool panels\' v1 heights are never read as widths (B-249)', () => {
    expect(LAYOUT_KEY).toBe('creamymusic.layout.v2')
    for (const p of ['grid', 'pianoRoll', 'arp'] as const) expect(defaultLayout.sizes[p]).toBe(320)
    expect(defaultLayout.sizes.keys).toBe(360)
    expect(defaultLayout.sizes.mixer).toBe(720)
  })

  it("sizes the Agent column as the app framework's panel, 20rem, and moves a stored old default to it (B-079)", () => {
    expect(defaultLayout.sizes.chat).toBe(20 * 16)
    expect(defaultLayout.sizes.library).toBe(15 * 16)
    expect(loadLayout(memory(JSON.stringify({ sizes: { chat: 360 } }))).sizes.chat).toBe(320)
    expect(loadLayout(memory(JSON.stringify({ sizes: { chat: 400 } }))).sizes.chat).toBe(400)
  })

  it('drops the Timeline panel of a layout stored before B-210', () => {
    const l = loadLayout(memory(JSON.stringify({ open: { mixer: true, timeline: true }, sizes: { timeline: 300 } })))
    expect(l.open).toEqual({ ...defaultLayout.open, mixer: true })
    expect(l.sizes).toEqual(defaultLayout.sizes)
  })

  it('carries over which panels were open and the open library (as Projects) from the v1 key, not its heights (B-249)', () => {
    const store = memory()
    store.setItem('creamymusic.layout.v1', JSON.stringify({ open: { mixer: true }, library: false, sizes: { mixer: 272 } }))
    expect(loadLayout(store)).toEqual({ ...defaultLayout, open: { ...defaultLayout.open, mixer: true } })
    store.setItem('creamymusic.layout.v1', JSON.stringify({ library: true }))
    expect(loadLayout(store).projects).toBe(true)
  })

  it('rounds to whole pixels', () => {
    expect(clampSize('chat', 300.6)).toBe(301)
  })
})
