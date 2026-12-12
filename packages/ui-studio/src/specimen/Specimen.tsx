import { THEMES, type ThemeId } from './themes.ts'
import { sections } from './sections/index.ts'

type Theme = (typeof THEMES)[number]

function ThemeColumn({ theme }: { theme: Theme }) {
  return (
    <main className={`theme-${theme.id} specimen-theme`} data-theme={theme.id} aria-label={`${theme.label} theme`}>
      <p className="specimen-eyebrow">Astryx in Creamymusic</p>
      <h1>{theme.label}</h1>
      {sections.map(({ id, Component }) => (
        <Component key={id} theme={theme.id as ThemeId} />
      ))}
    </main>
  )
}

export function Specimen({ themes }: { themes: readonly Theme[] }) {
  return (
    <div className="specimen-grid" style={{ ['--specimen-columns' as string]: themes.length }}>
      {themes.map((t) => (
        <ThemeColumn key={t.id} theme={t} />
      ))}
    </div>
  )
}
