export const THEMES = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'stage', label: 'Stage-dark' },
] as const

export type ThemeId = (typeof THEMES)[number]['id']

// ?theme=light|dark|stage shows one theme; anything else shows all three side by side.
export function themesFromSearch(search: string) {
  const one = new URLSearchParams(search).get('theme')
  const match = THEMES.filter((t) => t.id === one)
  return match.length ? match : [...THEMES]
}
