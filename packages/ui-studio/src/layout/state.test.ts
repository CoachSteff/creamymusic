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
    const layout = { open: { grid: true, pianoRoll: true, arp: true, keys: true, mixer: true }, library: true, sizes: { chat: 400, library: 300, grid: 300, pianoRoll: 250, arp: 180, keys: 220, mixer: 300 } }
    saveLayout(store, layout)
    expect(loadLayout(store)).toEqual(layout)
  })

  it('falls back on broken or foreign values and clamps sizes', () => {
    expect(loadLayout(memory('{nope'))).toEqual(defaultLayout)
    expect(loadLayout(memory('42'))).toEqual(defaultLayout)
    const l = loadLayout(memory(JSON.stringify({ open: { mixer: 'yes' }, sizes: { chat: 99999, mixer: 1 } })))
    expect(l.open.mixer).toBe(false)
    expect(l.sizes.chat).toBe(720)
    expect(l.sizes.mixer).toBe(96)
    expect(loadLayout(memory(JSON.stringify({ library: 'yes', sizes: { library: 5 } })))).toMatchObject({ library: false, sizes: { library: 180 } })
  })

  it('gives a stored mixer at the old default height the new default, and keeps a size the user chose', () => {
    expect(loadLayout(memory(JSON.stringify({ sizes: { mixer: 200 } }))).sizes.mixer).toBe(defaultLayout.sizes.mixer)
    expect(defaultLayout.sizes.mixer).toBeGreaterThan(200)
    expect(loadLayout(memory(JSON.stringify({ sizes: { mixer: 180 } }))).sizes.mixer).toBe(180)
    expect(loadLayout(memory(JSON.stringify({ sizes: { mixer: 420 } }))).sizes.mixer).toBe(420)
  })

  it('gives a stored keyboard at the old default height the new default (B-214)', () => {
    expect(loadLayout(memory(JSON.stringify({ sizes: { keys: 240 } }))).sizes.keys).toBe(defaultLayout.sizes.keys)
    expect(defaultLayout.sizes.keys).toBeGreaterThan(240)
    expect(loadLayout(memory(JSON.stringify({ sizes: { keys: 300 } }))).sizes.keys).toBe(300)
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

  it('rounds to whole pixels', () => {
    expect(clampSize('chat', 300.6)).toBe(301)
  })
})
