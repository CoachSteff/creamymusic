import { describe, expect, it } from 'vitest'
import * as mini from '../src/index.ts'
import { check, eventsOf, FILES, findParser } from './behaviour.ts'

// Skipped, not passed, while @creamymusic/mini exports no parser.
const parse = findParser(mini as unknown as Record<string, unknown>)

// Cases the parser is known to fail, with the reason. `it.fails` keeps them visible: once the parser is
// fixed the test turns red, and the entry must be removed. Never edit an expectation to match the parser.
const KNOWN_GAPS: Record<string, string> = {
  'elo-04': 'B-049 parser throws MiniSyntaxError: "@" and "_" are not supported inside <>',
}

describe('mini-notation behaviour (B-053)', () => {
  it('holds at least 60 cases, at least 3 per operator, each citing a public doc page', () => {
    const all = FILES.flatMap((f) => f.cases)
    expect(all.length).toBeGreaterThanOrEqual(60)
    for (const f of FILES) expect(f.cases.length, f.operator).toBeGreaterThanOrEqual(3)
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length)
    for (const c of all) {
      expect(c.cite, c.id).toMatch(/^https:\/\/(strudel\.cc|tidalcycles\.org)\//)
      expect(c.events ?? c.maybe, c.id).toBeDefined()
    }
  })

  for (const f of FILES) {
    describe(f.operator, () => {
      for (const c of f.cases) {
        const gap = KNOWN_GAPS[c.id]
        const run = !parse ? it.skip : gap ? it.fails : it
        run(`${c.id}: "${c.src}"${gap ? ` (known gap: ${gap})` : ''}`, () => {
          expect(check(c, eventsOf(parse!(c.src)))).toEqual([])
        })
      }
    })
  }
})
