import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LiveCode } from '../grid/live.ts'
import { activeSong, loadLibrary } from '../library/model.ts'
import type { ClosedTab } from '../tabs/EditorTabs.tsx'
import { ClosedTabs } from '../tabs/model.ts'
import { Transport, type SamplesState } from '../transport/transport.ts'
import { LivePanel } from './LivePanel.tsx'
import { modKey } from './shortcuts.ts'
import { samplesJustLoaded, statusText } from './status.ts'

// B-182: the status line is a polite live region; a listener must hear that the samples arrived.

vi.mock('../tabs/EditorTabs.tsx', () => ({ EditorTabs: () => null }))
afterEach(() => vi.restoreAllMocks())

describe('statusText', () => {
  it('says the samples loaded once they arrive after loading, until the next Play or Stop', () => {
    let shown: SamplesState = 'loading'
    let loaded = false
    const texts = [statusText(false, shown, loaded, 'Ctrl')]
    const next: SamplesState = 'ready'
    loaded = samplesJustLoaded(shown, next)
    shown = next
    texts.push(statusText(false, shown, loaded, 'Ctrl'))
    loaded = false // Play
    texts.push(statusText(true, shown, loaded, 'Ctrl'))
    expect(texts).toEqual([
      'Stopped · Loading samples, drums play as synths · Ctrl+Enter to play, Ctrl+. to stop',
      'Stopped · Samples loaded · Ctrl+Enter to play, Ctrl+. to stop',
      'Playing · Ctrl+Enter to play, Ctrl+. to stop',
    ])
  })

  it('only loading -> ready counts as just loaded', () => {
    const states: SamplesState[] = ['loading', 'ready', 'failed']
    const pairs = states.flatMap((a) => states.map((b) => [a, b] as const)).filter(([a, b]) => samplesJustLoaded(a, b))
    expect(pairs).toEqual([['loading', 'ready']])
  })

  it('a failure is said, and never as loaded', () => {
    expect(statusText(false, 'failed', false, 'Ctrl')).toBe('Stopped · Samples did not load, drums play as synths · Ctrl+Enter to play, Ctrl+. to stop')
  })
})

function region(samples: SamplesState) {
  vi.spyOn(Transport.prototype, 'samples', 'get').mockReturnValue(samples)
  const html = renderToStaticMarkup(createElement(LivePanel, {
    live: new LiveCode(), song: activeSong(loadLibrary(undefined, '')), states: new Map(),
    closed: new ClosedTabs<ClosedTab>(), onTabs() {}, onCps() {}, view: undefined,
  }))
  const match = html.match(/<span([^>]*data-testid="transport-status"[^>]*)>(.*?)<\/span>/)
  expect(match).not.toBeNull()
  return { attrs: match![1], text: match![2] }
}

describe('LivePanel status region', () => {
  it('is a focusable polite status', () => {
    const { attrs, text } = region('loading')
    expect(attrs).toContain('role="status"')
    expect(attrs).toContain('tabindex="0"')
    expect(attrs).not.toMatch(/aria-live/)
    expect(text).toContain('Loading samples')
  })

  it('does not say "Samples loaded" on the first render when the samples were ready already', () => {
    expect(region('ready').text).toBe(`Stopped · ${modKey()}+Enter to play, ${modKey()}+. to stop`)
  })
})
