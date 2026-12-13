import { useRef } from 'react'

export const SOURCE_URL = 'https://github.com/CoachSteff/creamymusic'
export const LICENCE = 'MIT'

// The About dialog (B-032): the licence and where the source lives. A native modal dialog, so Escape closes it,
// the rest of the page is inert while it is open, and the focus returns to the About button. The links open in a new
// window: the desktop app blocks in-window navigation and sends window-open requests to the system browser.
export function About({ title }: { title: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  // React's autoFocus focuses on mount, not on showModal(), so the dialog would focus its first link instead.
  const open = () => {
    dialog.current?.showModal()
    close.current?.focus()
  }
  return (
    <>
      <button ref={opener} type="button" className="cm-link-button" aria-haspopup="dialog" onClick={open}>
        About
      </button>
      {/* Safari does not focus a button on click, so the dialog would hand the focus back to the page; About takes it. */}
      <dialog ref={dialog} className="cm-about" aria-labelledby="about-title" onClose={() => opener.current?.focus()}>
        <h2 id="about-title" className="cm-display">
          About {title}
        </h2>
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
        <form method="dialog">
          <button type="submit" ref={close} className="cm-button">
            Close
          </button>
        </form>
      </dialog>
    </>
  )
}
