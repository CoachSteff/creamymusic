// How a clip (B-035) finds the pattern it plays: its ref names a tab of the open song ("t2") or of any song
// ("s1/t2"), and the tab's code is evaluated as when it is played. Built once per Play or edit, so every tab is
// read and parsed once. While it plays, refresh() reads the tabs it resolved again (B-193): an edit in one of them
// is heard on the next cycle, an edit in any other tab changes nothing.

import type { PatternNode, Resolver } from '@creamymusic/core'
import { evaluate } from '../transport/evaluate.ts'

/** A tab's code, by song id and tab id; undefined when there is no such tab. */
export type TabLookup = (song: string, tab: string) => string | undefined

/**
 * The key ("song/tab") a ref names, read against `base`, the key of the tab whose tree holds the clip (B-035): a
 * bare tab id belongs to that tab's song, or to `song` when there is no base.
 */
export function refKey(ref: string, base: string | undefined, song: string): string {
  if (ref.includes('/')) return ref
  const from = base?.slice(0, base.indexOf('/'))
  return `${from || song}/${ref}`
}

/** A resolver that remembers the tabs it read, so that it can tell when one of them changed (B-193). */
export type TabResolver = Resolver & {
  /**
   * Reads every tab resolved so far again through `lookup`. If one changed, a new resolver with its new pattern,
   * else undefined. A tab whose new code does not evaluate keeps its last good pattern; a tab that is gone is silent.
   */
  refresh: (lookup: TabLookup) => TabResolver | undefined
}

type Read = { code: string | undefined; node: PatternNode | null }

const parsed = (code: string | undefined): PatternNode | null => {
  const result = code === undefined ? undefined : evaluate(code)
  return result?.ok ? result.node : null
}

const split = (key: string) => {
  const at = key.indexOf('/')
  return [key.slice(0, at), key.slice(at + 1)] as const
}

/** The resolver for query: a tab that is missing or whose code does not evaluate plays as silence. */
export function tabResolver(lookup: TabLookup, song: string): TabResolver {
  return build(lookup, song, new Map())
}

function build(lookup: TabLookup, song: string, cache: Map<string, Read>): TabResolver {
  const resolve: Resolver = (ref, base) => {
    const key = refKey(ref, base, song)
    let read = cache.get(key)
    if (!read) {
      const code = lookup(...split(key))
      read = { code, node: parsed(code) }
      cache.set(key, read)
    }
    return read.node ? { key, node: read.node } : undefined
  }
  const refresh = (now: TabLookup) => {
    let next: Map<string, Read> | undefined
    for (const [key, read] of cache) {
      const code = now(...split(key))
      if (code === read.code) continue
      const node = parsed(code)
      // Typing passes through code that does not parse: the last good pattern plays on meanwhile. A tab that was
      // silent and still is changes nothing either.
      if (!node && (code !== undefined || !read.node)) continue
      next ??= new Map(cache)
      next.set(key, { code, node })
    }
    return next && build(now, song, next)
  }
  return Object.assign(resolve, { refresh })
}
