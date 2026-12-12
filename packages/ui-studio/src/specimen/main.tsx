// Minimal specimen entry for B-016. B-015 owns the full specimen; the sprint lead merges the two.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ControlsSection } from './ControlsSection.tsx'
import '../index.css'

const THEMES = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['stage', 'Stage-dark'],
] as const

// ?still freezes the meters' test signal (screenshots); reduced motion does the same.
const still =
  new URLSearchParams(location.search).has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main>
      <h1 className="sr-only">Creamymusic specimen</h1>
      {THEMES.map(([id, name]) => (
        <section
          key={id}
          className={`theme-${id} p-8`}
          style={{ background: 'var(--cm-bg)', color: 'var(--cm-fg)' }}
          data-testid={`theme-${id}`}
          aria-label={`${name} theme`}
        >
          <ControlsSection still={still} />
        </section>
      ))}
    </main>
  </StrictMode>,
)
