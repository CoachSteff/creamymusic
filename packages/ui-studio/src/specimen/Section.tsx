import type { ReactNode } from 'react'

// One card per control; every section of the specimen renders through this.
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="specimen-section" data-section={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
    </section>
  )
}
