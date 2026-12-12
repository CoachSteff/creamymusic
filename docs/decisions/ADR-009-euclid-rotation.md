# ADR-009: Euclidean rhythms play as in the Strudel REPL

- Status: accepted, 12 December 2026 (18:38), by Steff
- Backlog: B-068 (this decision), B-053 (the behaviour suite that found the difference)

## Context

1. **The sources disagree on `(k,n,r)`.** The Tidal mini-notation page gives a table in which `bd(3,8,r)` turns
   left as r grows, and its pulse patterns are Toussaint's (2005) [1][2]. The public Strudel REPL plays five of
   the suite's cases differently [3]: it turns right, so `bd(3,8,1)` has onsets at 1/8, 1/2 and 7/8, and it
   plays `(3,4)` as `x x x ~` and `(7,8)` as `x x x x x x x ~`, rotations of Toussaint's `x ~ x x` and
   `x ~ x x x x x x`. These are `euc-03` to `euc-05`, `euc-07` and `euc-10` in
   `packages/mini/test/behaviour/euclid.json`, which recorded both versions (B-053).
2. **Users will paste Strudel patterns.** A pattern shared from strudel.cc should sound the same in
   Creamymusic. Most people who write `(k,n,r)` today learned it there.
3. **The engine is clean-room (ADR-001, `docs/clean-room.md`).** The rule below was derived only from events
   observed in the public REPL, never from Strudel or Tidal source code.

### What the REPL does

Every pattern was typed into the editor at https://strudel.cc/ on 12 December 2026 and queried with
`queryArc` [3][4]. 47 patterns were observed; every one fits the rule below.

- **Base pattern.** Start with k groups `[x]` and n−k groups `[~]`. While more than one remainder group is
  left, append one remainder group to each of the first groups; the unpaired groups become the new
  remainder. Then concatenate. This is Bjorklund's procedure as Toussaint describes it [2], with one
  difference: when there is only one rest group from the start (k = n−1), nothing is folded, so `(3,4)` is
  `x x x ~` and `(7,8)` is `x x x x x x x ~`. All other observed bases equal Toussaint's: `(3,8)`, `(5,8)`,
  `(2,5)`, `(4,7)`, `(1,4)`, `(6,8)`, `(5,12)`, `(9,16)`, `(7,12)`, `(11,24)`, `(13,24)`, `(5,9)`, `(7,16)`,
  `(11,16)`, `(5,16)`, `(3,7)`, `(5,13)`, `(8,13)`, and the k = n−1 cases `(5,6)`, `(4,5)`, `(2,3)`.
- **Rotation.** r turns the pattern **right** by r steps: the step at index i moves to index i + r. A negative
  r turns it left: `bd(3,8,-1)` has onsets at 1/4, 5/8 and 7/8, and `bd(3,8,-7)` equals `bd(3,8,1)`.
- **Large rotations do not wrap.** When |r| ≥ n the pattern is not rotated at all. `bd(3,8,8)`, `(3,8,9)`,
  `(3,8,10)`, `(3,8,11)`, `(3,8,16)`, `(3,8,17)`, `(3,8,-8)`, `(3,8,-9)`, `(3,8,-10)`, `bd(2,5,6)`,
  `(2,5,7)` and `bd(3,4,5)` all play their unrotated base. So `(3,8,9)` is not `(3,8,1)`.
- **Edges.** `bd(0,4)` is silent; `bd(4,4,1)` and `bd(1,1)` fill every step.

## Considered options

1. **Keep the Tidal doc table and Toussaint's patterns.** This is what the core did. Rejected: patterns
   shared from strudel.cc would play other rhythms, and Strudel is where Creamymusic's users come from.
2. **Follow Tidal for rotation but Strudel for the base, or the other way round.** Rejected: it matches
   neither source, so every shared pattern would have to be checked by hand.
3. **Follow the Strudel REPL in full, including large rotations that do not wrap.** Chosen (Steff,
   12 Dec 2026, 18:38).
4. **Follow the REPL, but wrap rotations of n or more modulo n.** Rejected: more regular, but `(3,8,9)` would
   then differ from strudel.cc, which defeats the point.

## Decision

- Creamymusic's `euclid` node plays as the Strudel REPL does: the base pattern as described above, rotated
  right by r steps when |r| < n, and unrotated when |r| ≥ n (Steff, 12 Dec 2026).
- The REPL, not the Tidal page, is the reference for `(k,n,r)`. A new case is checked in the REPL and cited
  as such.

## Consequences

- **The core changed.** `bjorklund` in `packages/core/src/query.ts` no longer forces a first fold, and the
  rotation turns right with the |r| ≥ n rule. The `euclid` description in `tree.ts` and
  `schema/pattern-tree.v1.json` says so. The schema's shape did not change, so it stays v1; no pattern trees
  had been stored with the old meaning.
- **Five suite cases changed** to the REPL's events (`euc-03` to `euc-05`, `euc-07`, `euc-10`), each with a
  note. Eleven REPL-observed cases were added (`euc-13` to `euc-23`) to pin the rule: right and negative
  rotation, rotations of n and more, and larger bases.
- **Tidal users may be surprised.** `bd(3,8,1)` in TidalCycles, by its doc table, is not `bd(3,8,1)` here.
  If a Tidal import mode is ever wanted, it can map r to −r; that is not planned.
- **The |r| ≥ n rule may be a REPL quirk.** If strudel.cc changes it, the suite will show it on the next REPL
  check; this ADR is then revisited rather than silently followed.
- **Not covered.** Patterned arguments such as `bd(<3 5>,8)` are B-070. k > n and negative k are still
  rejected by the parser; the REPL was not checked for them.

## Sources

Retrieved and observed 12 December 2026.

1. https://tidalcycles.org/docs/reference/mini_notation (the Euclidean table, read as behaviour)
2. G. Toussaint, "The Euclidean algorithm generates traditional musical rhythms", Proceedings of BRIDGES
   2005, as cited by [1]
3. https://strudel.cc/ (public REPL; patterns typed in the editor and queried with `queryArc(0, 1)` and
   `queryArc(0, 2)`. The raw results of the last run are the `observed` fields and events of `euc-03` to
   `euc-05`, `euc-07`, `euc-10` and `euc-13` to `euc-23`)
4. https://strudel.cc/technical-manual/patterns/ (`queryArc`, read as behaviour)
5. https://strudel.cc/learn/mini-notation/ (the `(k,n,r)` syntax, read as behaviour)
