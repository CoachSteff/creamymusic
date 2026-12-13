// The arp rate knob (B-115): a list of musical rates, slowest first, and the mapping between a rate in the code
// and the knob's position. A listed rate sits on its index. A rate that is not on the list (5/3, say) sits halfway
// between its listed neighbours and shows as written; it is only rewritten when the knob is moved off that spot,
// and then to the neighbour in the direction it moved.

import { parseRational } from '@creamymusic/core'

/** Steps per cycle the rate knob offers, slowest first. */
export const RATES = ['1/4', '1/3', '1/2', '2/3', '3/4', '1', '3/2', '2', '3', '4', '6', '8', '12', '16', '24', '32'] as const
const LAST = RATES.length - 1
const values = RATES.map((r) => parseRational(r))

/** Where the knob stands for `rate`: its index when listed, else halfway between its neighbours (clamped). */
export function ratePosition(rate: string): number {
  const x = parseRational(rate)
  const at = values.findIndex((v) => v.eq(x))
  if (at >= 0) return at
  const below = values.filter((v) => v.lt(x)).length - 1 // the index of the largest listed rate under x, or -1
  return Math.min(LAST, Math.max(0, below + 0.5))
}

/** The listed rate a knob value `v` picks, or null when the code's `rate` should stay as written. */
export function rateAt(rate: string, v: number): string | null {
  const pos = ratePosition(rate)
  if (Number.isInteger(pos) && values[pos].eq(parseRational(rate))) {
    const i = Math.round(v)
    return i === pos ? null : RATES[i]
  }
  if (v === pos) return null
  const below = values.filter((x) => x.lt(parseRational(rate))).length - 1
  const u = v + (below + 0.5 - pos) // the knob value measured from the true midpoint, which the ends clamp
  const i = v > pos ? Math.max(below + 1, Math.floor(u)) : Math.min(below, Math.ceil(u))
  return RATES[Math.min(LAST, Math.max(0, i))]
}
