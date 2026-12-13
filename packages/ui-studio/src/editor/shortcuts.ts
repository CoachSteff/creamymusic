// Play and Stop from the keyboard (B-212): Cmd/Ctrl+Enter plays and Cmd/Ctrl+. stops, from every view. The code
// editor binds them itself; everywhere else one window handler does, except in a text field, which keeps its keys.
// On macOS Cmd works as well as Ctrl, and the hints say Cmd.

type NavigatorLike = { platform?: string; userAgentData?: { platform?: string } }

/**
 * True on macOS (and iOS/iPadOS), where the hints name Cmd. `navigator.platform` names the system the keys come
 * from even when the user agent is changed (Playwright's device presets claim Windows), so it is read first.
 */
export function isMac(nav: NavigatorLike | undefined = globalThis.navigator as NavigatorLike | undefined): boolean {
  return /mac|iphone|ipad|ipod/i.test(nav?.platform || nav?.userAgentData?.platform || '')
}

/** The modifier the hints name: Cmd on macOS, Ctrl elsewhere. */
export function modKey(mac = isMac()): 'Cmd' | 'Ctrl' {
  return mac ? 'Cmd' : 'Ctrl'
}

/** Which transport shortcut a key press is, if any: Cmd/Ctrl+Enter plays, Cmd/Ctrl+. stops. */
export function transportKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>): 'play' | 'stop' | undefined {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return undefined
  return e.key === 'Enter' ? 'play' : e.key === '.' ? 'stop' : undefined
}

const TEXT_INPUTS = new Set(['', 'text', 'search', 'number', 'email', 'url', 'password', 'tel', 'date', 'time', 'datetime-local', 'month', 'week'])

/** A field that takes typing, and so keeps its own Enter: a text input, a text area, a select, editable content. */
export function isTextField(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false
  if ((el as HTMLElement).isContentEditable || el.closest('[contenteditable]:not([contenteditable="false"])')) return true
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  return tag === 'INPUT' && TEXT_INPUTS.has(((el as HTMLInputElement).getAttribute('type') ?? '').toLowerCase())
}

/**
 * True while a modal is open (B-224): the page behind it is inert, so the transport shortcuts leave it alone.
 * `:modal` matches a dialog opened with showModal(); an engine without it falls back to any open dialog.
 */
export function modalOpen(doc: Pick<Document, 'querySelector'> | undefined = globalThis.document): boolean {
  if (!doc) return false
  let modal: Element | null
  try {
    modal = doc.querySelector('dialog:modal')
  } catch {
    modal = doc.querySelector('dialog[open]')
  }
  return modal !== null || doc.querySelector('[aria-modal="true"]') !== null
}
