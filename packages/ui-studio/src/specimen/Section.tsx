import type { ReactNode } from 'react'

// One card per Astryx control; each Astryx section of the specimen renders through this.
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="specimen-section" data-section={id}>
      <h3>{title}</h3>
      {children}
    </section>
  )
}
