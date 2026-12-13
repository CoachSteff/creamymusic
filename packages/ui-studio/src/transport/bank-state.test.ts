import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { statusText } from '../editor/status.ts'
import { bankState, Transport, type SamplesState } from './transport.ts'

// B-182: the status line says "Samples loaded" only when a sample did load.

describe('bankState', () => {
  it('is failed when nothing decoded and files failed, ready when one sample decoded', () => {
    expect(bankState({ samples: {}, failed: ['bd/0.wav', 'sd/0.wav'] })).toBe('failed')
    expect(bankState({ samples: { bd: {} }, failed: ['sd/0.wav'] })).toBe('ready')
    expect(bankState({ samples: { bd: {} }, failed: [] })).toBe('ready')
  })
})

describe('Transport with the real loader', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reports failed, not ready, when the manifest loads and every WAV answers 404', async () => {
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('document', { baseURI: 'http://localhost/' })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const manifest = await readFile(new URL('../../public/samples/manifest.json', import.meta.url))
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: URL) => {
      asked.push(String(url))
      return String(url).endsWith('/manifest.json') ? new Response(new Uint8Array(manifest)) : new Response(null, { status: 404 })
    })
    const t = new Transport()
    expect(t.samples).toBe('loading')
    const state = await new Promise<SamplesState>((resolve) => (t.onSamples = resolve))
    expect(asked.length, 'the WAVs were asked for').toBeGreaterThan(1)
    expect(state).toBe('failed')
    expect(statusText(false, state, false)).toContain('Samples did not load, drums play as synths')
  })
})
