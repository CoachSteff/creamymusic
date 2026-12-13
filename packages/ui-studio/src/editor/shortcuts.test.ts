import { describe, expect, it } from 'vitest'
import { isMac, modalOpen, modKey, transportKey } from './shortcuts.ts'
import { editedText, statusText } from './status.ts'

// B-212: the hints name Cmd on macOS and Ctrl elsewhere; the shortcuts work from every view.

describe('the platform modifier', () => {
  it('is Cmd on macOS', () => {
    expect(isMac({ platform: 'MacIntel' })).toBe(true)
    expect(isMac({ userAgentData: { platform: 'macOS' } })).toBe(true)
    expect(isMac({ platform: 'iPad' })).toBe(true)
    // The system wins over a changed user agent.
    expect(isMac({ platform: 'MacIntel', userAgentData: { platform: 'Windows' } })).toBe(true)
    expect(modKey(true)).toBe('Cmd')
  })

  it('is Ctrl on Windows, Linux and ChromeOS', () => {
    for (const nav of [{ platform: 'Win32' }, { platform: 'Linux x86_64' }, { userAgentData: { platform: 'Windows' } }, { userAgentData: { platform: 'Chrome OS' } }, {}]) {
      expect(isMac(nav), JSON.stringify(nav)).toBe(false)
    }
    expect(modKey(false)).toBe('Ctrl')
  })

  it('names it in the status hint for both shortcuts', () => {
    expect(statusText(false, 'ready', false, 'Cmd')).toBe('Stopped · Cmd+Enter to play, Cmd+. to stop')
    expect(statusText(true, 'ready', false, 'Ctrl')).toBe('Playing · Ctrl+Enter to play, Ctrl+. to stop')
  })

  it('names it in the edited note', () => {
    expect(editedText('edited', 'Cmd')).toBe('Edited: Cmd+Enter to hear it')
    expect(editedText('other', 'Ctrl')).toBe('Another tab is playing: Ctrl+Enter to play this one')
  })
})

describe('transportKey', () => {
  const press = (key: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> = {}) =>
    transportKey({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods })

  it('Cmd or Ctrl with Enter plays, with . stops', () => {
    expect(press('Enter', { ctrlKey: true })).toBe('play')
    expect(press('Enter', { metaKey: true })).toBe('play')
    expect(press('.', { ctrlKey: true })).toBe('stop')
    expect(press('.', { metaKey: true })).toBe('stop')
  })

  it('anything else is not a transport key', () => {
    expect(press('Enter')).toBeUndefined()
    expect(press('.')).toBeUndefined()
    expect(press('Enter', { ctrlKey: true, shiftKey: true })).toBeUndefined()
    expect(press('.', { metaKey: true, altKey: true })).toBeUndefined()
    expect(press('b', { metaKey: true })).toBeUndefined()
  })
})

// B-224: with a modal open, the page behind it is inert, so the transport shortcuts do nothing.
describe('modalOpen', () => {
  const doc = (match: (sel: string) => boolean, noModalPseudo = false) => ({
    querySelector: (sel: string) => {
      if (noModalPseudo && sel.includes(':modal')) throw new SyntaxError(sel)
      return (match(sel) ? {} : null) as Element | null
    },
  })
  it('is true for a dialog opened with showModal()', () => {
    expect(modalOpen(doc((s) => s === 'dialog:modal'))).toBe(true)
  })
  it('is true for an aria-modal element', () => {
    expect(modalOpen(doc((s) => s === '[aria-modal="true"]'))).toBe(true)
  })
  it('falls back to any open dialog where :modal is unknown', () => {
    expect(modalOpen(doc((s) => s === 'dialog[open]', true))).toBe(true)
  })
  it('is false with no modal, or no document', () => {
    expect(modalOpen(doc(() => false))).toBe(false)
    expect(modalOpen(undefined)).toBe(false)
  })
})
