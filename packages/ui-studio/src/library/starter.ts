// The starter song (B-213): what a first visit opens, so every view has something in it. A short groove in C minor
// at 120 BPM on the bundled kit and the built-in note voice: a beat, an octave bass line and an arpeggio under a
// melody, each one bar long and readable by the step grid, the piano roll and the arpeggiator, and an arrangement
// that brings them in over eight bars. Seeded only into an empty library (see loadLibrary).

import { DEFAULT_CPS, type Library } from './model.ts'

export const STARTER_TABS = [
  { id: 't1', name: 'Beat', code: '"bd bd bd bd, ~ hh ~ hh ~ hh ~ hh, ~ sd ~ sd"' },
  // Cm for two beats, Ab, Bb: root and octave on every eighth.
  { id: 't2', name: 'Bass', code: '"c2 c3 c2 c3 ab1 ab2 bb1 bb2"' },
  // Chord tones of the same three chords, on sixteenths.
  { id: 't3', name: 'Melody', code: '"eb5@2 ~ c5 ~ g4 bb4 c5 ~ eb5@2 c5 d5@2 bb4 ~"' },
  { id: 't4', name: 'Chords', code: '"[c4,eb4,g4]^arp(up,1,8,1/2)"' },
  // Beat from bar 1, bass and chords from bar 3, melody from bar 5; it loops after bar 8.
  {
    id: 't5',
    name: 'Arrangement',
    code: '^arrange(\n  ^track(^clip(t1,0,8)),\n  ^track(^clip(t2,2,6)),\n  ^track(^clip(t4,2,6)),\n  ^track(^clip(t3,4,4))\n)',
  },
]

export function starterLibrary(): Library {
  return {
    active: 's1',
    seq: 2,
    projects: [
      {
        id: 'p1',
        name: 'My songs',
        songs: [{ id: 's1', name: 'First Groove', cps: DEFAULT_CPS, tabs: { active: 't1', tabs: STARTER_TABS.map((t) => ({ ...t })), seq: 6 } }],
      },
    ],
  }
}

/**
 * The e2e suite's cookie (playwright.config.ts): with it, an empty library opens the plain single tab the specs
 * were written for instead of the starter song. A cookie, because the specs clear localStorage between steps.
 */
export const PLAIN_START_COOKIE = 'creamymusic-plain-start=1'

export function plainStart(): boolean {
  try {
    return document.cookie.split('; ').includes(PLAIN_START_COOKIE)
  } catch {
    return false
  }
}
