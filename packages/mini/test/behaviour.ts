// Loads the B-053 behaviour cases and checks a parser's output against them.
// Each case was derived by hand from public docs (and the public REPL); see behaviour/README.md.

import { onsets, parseRational, query, r, type PatternNode } from '@creamymusic/core'
import alternation from './behaviour/alternation.json'
import brackets from './behaviour/brackets.json'
import degrade from './behaviour/degrade.json'
import dot from './behaviour/dot.json'
import elongate from './behaviour/elongate.json'
import euclid from './behaviour/euclid.json'
import fast from './behaviour/fast.json'
import rest from './behaviour/rest.json'
import replicate from './behaviour/replicate.json'
import sequence from './behaviour/sequence.json'
import slow from './behaviour/slow.json'
import stack from './behaviour/stack.json'

/** [begin, end, value]: the whole span of an event that starts in [0, 2). */
export type Triple = [string, string, string]
export type Case = {
  id: string
  src: string
  cite: string
  note?: string
  observed?: string
  events?: Triple[]
  always?: Triple[]
  maybe?: Triple[]
  count?: [number, number]
}
export type OperatorFile = { operator: string; semantics: string; cases: Case[] }
export type Parser = (src: string) => PatternNode

export const FILES = [
  sequence, brackets, alternation, stack, fast, slow, euclid, rest, replicate, elongate, degrade, dot,
] as OperatorFile[]

const norm = ([b, e, v]: Triple): Triple => [parseRational(b).toString(), parseRational(e).toString(), v]
const cmp = (a: Triple, b: Triple) =>
  parseRational(a[0]).cmp(parseRational(b[0])) || parseRational(a[1]).cmp(parseRational(b[1])) ||
  (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0)
export const sortTriples = (xs: Triple[]) => xs.map(norm).sort(cmp)
const key = (t: Triple) => norm(t).join(' ')

/** The onsets of a tree over the first two cycles, as sorted triples. */
export function eventsOf(tree: PatternNode): Triple[] {
  return sortTriples(onsets(query(tree, r(0), r(2)))
    .map((e) => [e.whole.begin.toString(), e.whole.end.toString(), String(e.value)]))
}

/** Problems with `actual` for this case; an empty list means it passes. */
export function check(c: Case, actual: Triple[]): string[] {
  if (c.events) {
    const want = sortTriples(c.events)
    const got = sortTriples(actual)
    return JSON.stringify(want) === JSON.stringify(got)
      ? [] : [`expected ${JSON.stringify(want)}\n  actual ${JSON.stringify(got)}`]
  }
  // Seed-independent check for `?`: survivors come from the allowed set, required ones are all there.
  const problems: string[] = []
  const allowed = new Set([...(c.always ?? []), ...(c.maybe ?? [])].map(key))
  const got = actual.map(key)
  for (const g of got) if (!allowed.has(g)) problems.push(`unexpected event ${g}`)
  for (const a of c.always ?? []) if (!got.includes(key(a))) problems.push(`missing event ${key(a)}`)
  if (new Set(got).size !== got.length) problems.push('duplicate events')
  const [min, max] = c.count ?? [0, Infinity]
  if (got.length < min || got.length > max) problems.push(`count ${got.length} outside [${min}, ${max}]`)
  return problems
}

/** The parser a module exports, if any: parseMini (B-049), or a plain parse. */
export function findParser(mod: Record<string, unknown>): Parser | undefined {
  const f = mod.parseMini ?? mod.parse
  return typeof f === 'function' ? (f as Parser) : undefined
}
