import { describe, expect, it } from 'vitest'
import type { WriteHistory } from '../grid/live.ts'
import { songWrite } from './write.ts'

describe('songWrite (B-149)', () => {
  const writes: [string, WriteHistory | undefined, string | undefined][] = []
  const write = songWrite('s1', (code, history, tab) => void writes.push([code, history, tab]))

  it('passes a write for the open song on to its tab, and one without a tab to the shown tab', () => {
    write('"bd"', 'none', 's1/t2')
    write('"hh"', 'step')
    expect(writes).toEqual([['"bd"', 'none', 't2'], ['"hh"', 'step', undefined]])
  })

  it('refuses a write for another song\'s tab with the reason closeSong gives, and writes nothing', () => {
    writes.length = 0
    expect(() => write('"cp"', 'agent', 's2/t2')).toThrow('the song this agent run started in was closed')
    // A song id that only starts like the open one is another song too.
    expect(() => write('"cp"', 'agent', 's10/t2')).toThrow('the song this agent run started in was closed')
    expect(writes).toEqual([])
  })
})
