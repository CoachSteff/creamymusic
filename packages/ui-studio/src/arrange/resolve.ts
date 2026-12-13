// How a clip (B-035) finds the pattern it plays: its ref names a tab of the open song ("t2") or of any song
// ("s1/t2"), and the tab's code is evaluated as when it is played. Built once per Play or edit, so every tab is
// read and parsed once, and the playing arrangement does not change while another tab is typed in.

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

/** The resolver for query: a tab that is missing or whose code does not evaluate plays as silence. */
export function tabResolver(lookup: TabLookup, song: string): Resolver {
  const cache = new Map<string, PatternNode | null>()
  return (ref, base) => {
    const key = refKey(ref, base, song)
    let node = cache.get(key)
    if (node === undefined) {
      const at = key.indexOf('/')
      const code = lookup(key.slice(0, at), key.slice(at + 1))
      const result = code === undefined ? undefined : evaluate(code)
      node = result?.ok ? result.node : null
      cache.set(key, node)
    }
    return node ? { key, node } : undefined
  }
}
