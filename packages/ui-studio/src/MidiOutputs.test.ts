import { describe, expect, it, vi } from 'vitest'
import { createDesktopPlatform, type DesktopBridge } from '@creamymusic/platform'
import { listMidiOutputs } from './MidiOutputs.tsx'

const port = (id: string, name: string) => ({ id, name, manufacturer: 'Apple Inc.' })

describe('listMidiOutputs', () => {
  it('shows every output from a stubbed requestMIDIAccess, in the desktop platform', async () => {
    const access = {
      inputs: new Map(),
      outputs: new Map([['a', port('a', 'IAC Driver Bus 1')], ['b', port('b', 'Network Session 1')]]),
    } as unknown as MIDIAccess
    const requestMIDIAccess = vi.fn(async () => access)
    const platform = createDesktopPlatform({} as DesktopBridge, { navigator: { requestMIDIAccess } })
    expect(await listMidiOutputs(platform)).toEqual(['IAC Driver Bus 1', 'Network Session 1'])
    expect(requestMIDIAccess).toHaveBeenCalledOnce()
  })
})
