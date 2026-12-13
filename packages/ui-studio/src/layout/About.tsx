import { useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon.tsx'

export const SOURCE_URL = 'https://github.com/CoachSteff/creamymusic'
export const LICENCE = 'MIT'

// The About dialog (B-032): the licence and where the source lives. A native modal dialog, so Escape closes it,
// the rest of the page is inert while it is open, and the focus returns to the About button. The links open in a new
// window: the desktop app blocks in-window navigation and sends window-open requests to the system browser.
// `children` go under "This browser" (B-210): what this browser can do, and its MIDI outputs. They mount only while
// the dialog is open, so each opening checks the browser afresh.
export function About({ title, children }: { title: string; children?: ReactNode }) {
  const [shown, setShown] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  // React's autoFocus focuses on mount, not on showModal(), so the dialog would focus its first link instead.
  const open = () => {
    setShown(true)
    dialog.current?.showModal()
    close.current?.focus()
  }
  return (
    <>
      {/* B-249: Settings in the sidebar's foot opens it: the template's foot holds Documentation and Settings. */}
      <button ref={opener} type="button" className="nav-item" title="Settings" aria-haspopup="dialog" onClick={open}>
        <Icon name="settings" />
        <span className="nav-item__label">Settings</span>
      </button>
      {/* Safari does not focus a button on click, so the dialog would hand the focus back to the page; About takes it. */}
      <dialog
        ref={dialog}
        className="cm-about dialog"
        aria-labelledby="about-title"
        onClose={() => {
          setShown(false)
          opener.current?.focus()
        }}
      >
        <h2 id="about-title" className="cm-display">
          Settings
        </h2>
        <h3 className="cm-section-label">About {title}</h3>
        <p>An agent-first algorithmic music workstation.</p>
        <dl>
          <dt>Licence</dt>
          <dd>
            <a target="_blank" rel="noopener noreferrer" href={`${SOURCE_URL}/blob/main/LICENSE`}>{LICENCE}</a>, free and open source
          </dd>
          <dt>Source code</dt>
          <dd>
            <a target="_blank" rel="noopener noreferrer" href={SOURCE_URL}>{SOURCE_URL.replace(/^https:\/\//, '')}</a>
          </dd>
          <dt>Third-party licences</dt>
          <dd>
            <a target="_blank" rel="noopener noreferrer" href={`${SOURCE_URL}/blob/main/docs/third-party.md`}>docs/third-party.md</a>
          </dd>
        </dl>
        {children && shown && (
          <section aria-labelledby="about-browser">
            <h3 id="about-browser" className="cm-section-label">
              This browser
            </h3>
            {children}
          </section>
        )}
        <form method="dialog">
          <button type="submit" ref={close} className="cm-button btn btn--quiet btn--sm">
            Close
          </button>
        </form>
      </dialog>
    </>
  )
}
