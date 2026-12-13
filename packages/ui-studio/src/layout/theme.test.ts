import { describe, expect, it } from 'vitest'
import { applyTheme } from './theme.ts'

describe('applyTheme', () => {
  it("sets the theme's class and the package's data-theme, stage counting as dark (B-248)", () => {
    const classes = new Set<string>()
    const attrs = new Map<string, string>()
    const root = {
      classList: { toggle: (c: string, on: boolean) => void (on ? classes.add(c) : classes.delete(c)) },
      setAttribute: (k: string, v: string) => void attrs.set(k, v),
    } as unknown as Element
    applyTheme(root, 'stage')
    expect([...classes]).toEqual(['theme-stage'])
    expect(attrs.get('data-theme')).toBe('dark')
    applyTheme(root, 'light')
    expect([...classes]).toEqual(['theme-light'])
    expect(attrs.get('data-theme')).toBe('light')
  })
})
