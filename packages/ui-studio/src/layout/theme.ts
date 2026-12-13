// Theme: one of three `.theme-*` classes on <html>. index.html applies the saved theme before first paint
// (or follows the OS for light or dark); stage-dark is only ever picked by the user.

export const THEME_KEY = 'creamymusic.theme.v1'
export const themes = ['light', 'dark', 'stage'] as const
export type Theme = (typeof themes)[number]
export const themeLabels: Record<Theme, string> = { light: 'Light', dark: 'Dark', stage: 'Stage' }

export function isTheme(v: unknown): v is Theme {
  return typeof v === 'string' && (themes as readonly string[]).includes(v)
}

export function currentTheme(root: Element): Theme {
  return themes.find((t) => root.classList.contains(`theme-${t}`)) ?? 'light'
}

// B-248: the design-system package keys its dark values (the menu shadow) on data-theme, so <html> carries it too;
// stage is a dark theme.
export function applyTheme(root: Element, theme: Theme): void {
  for (const t of themes) root.classList.toggle(`theme-${t}`, t === theme)
  root.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark')
}
