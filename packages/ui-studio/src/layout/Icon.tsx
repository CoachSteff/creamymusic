import { ICONS, MARK, type IconName } from './icons.ts'

/** The package's `<svg class="i" data-i="…">`, drawn here instead of by its app.js (B-249). */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return <svg className={`i${className ? ` ${className}` : ''}`} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
}

/** The package's signature, components/html/designed-by.html, with the CoachSteff mark. Always English. */
export function Signature() {
  return (
    <a className="designed-by" href="https://coachsteff.live" target="_blank" rel="noopener">
      <svg viewBox="0 0 562 562" fill="currentColor" aria-hidden="true">
        <path d={MARK} />
      </svg>
      <span>Designed by CoachSteff</span>
    </a>
  )
}
