// How the grid and the piano roll show the amount of a ? on a whole row (B-136): as the code writes it (?0.3; a
// plain ? is ?0.5) and as a share of steps dropped, for screen readers.

import type { RationalString } from '@creamymusic/core'

const valueOf = (amount: RationalString) => {
  const [n, d = '1'] = amount.split('/')
  return Number(n) / Number(d)
}

/** The ? as code with its amount: ?0.5, ?0.3. */
export const chanceMark = (amount: RationalString) => `?${Number(valueOf(amount).toFixed(4))}`

/** The share of steps a ? drops, in words: "drops 30% at random". */
export const chanceWords = (amount: RationalString) => `drops ${Math.round(valueOf(amount) * 100)}% at random`
