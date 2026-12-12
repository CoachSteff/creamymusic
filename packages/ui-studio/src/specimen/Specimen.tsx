import { THEMES } from './themes.ts'
import { sections } from './sections/index.ts'

type Theme = (typeof THEMES)[number]

function ThemeColumn({ theme, still }: { theme: Theme; still: boolean }) {
  return (
    <section
      className={`theme-${theme.id} specimen-theme`}
      data-testid={`theme-${theme.id}`}
      aria-label={`${theme.label} theme`}
    >
      <p className="specimen-eyebrow">Creamymusic specimen</p>
      <h2 className="specimen-theme-name">{theme.label}</h2>
      {sections.map(({ id, Component }) => (
        <Component key={id} theme={theme.id} still={still} />
      ))}
    </section>
  )
}

export function Specimen({ themes, still }: { themes: readonly Theme[]; still: boolean }) {
  return (
    <main className="specimen-grid" style={{ ['--specimen-columns' as string]: themes.length }}>
      <h1 className="sr-only">Creamymusic specimen</h1>
      {themes.map((t) => (
        <ThemeColumn key={t.id} theme={t} still={still} />
      ))}
    </main>
  )
}
