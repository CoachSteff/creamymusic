# Mini-notation behaviour suite (B-053)

These cases are the evidence that Creamymusic reads mini-notation. They were written by a session that
never saw the parser, from public documentation read as behaviour, as `docs/clean-room.md` requires.
Sources are the docs at <https://strudel.cc/learn/mini-notation/> and
<https://tidalcycles.org/docs/reference/mini_notation>, plus the Euclidean rhythms in Toussaint (2005),
which the Tidal page cites. Each deterministic case was then checked in the public REPL at
<https://strudel.cc/> on 12 December 2026, by querying the pattern with `queryArc(0, 2)` (documented at
<https://strudel.cc/technical-manual/patterns/>).

Each JSON file covers one operator. A case has the mini-notation `src`, the doc page it came from in
`cite`, and what the REPL showed in `observed`. Its `events` are the onsets in the first two cycles: every
event whose whole starts in [0, 2), written as `[begin, end, value]` with exact fractions, where begin
and end are the event's whole span. A tail that started before 0 is not an onset and is not listed.

`?` cases cannot list fixed events, because removal is random. They are checked without a seed. Every
event must come from `maybe` or `always`, every `always` event must be there, and the count must lie in
`count`. Two cases use a statistical bound that a fair coin misses with probability below 1e-9.

## Where Strudel's REPL and the Tidal docs differ

Five Euclidean cases first followed the Tidal doc table and Toussaint (2005), and the Strudel REPL plays them
differently. Steff decided on 12 December 2026 to follow the REPL, so shared Strudel patterns sound the same
(B-068, `docs/decisions/ADR-009-euclid-rotation.md`). Those cases now expect the REPL's events:

- Strudel rotates `(k,n,r)` to the right; the Tidal table rotates to the left. These are `euc-03` to
  `euc-05`.
- Strudel's `(3,4)` and `(7,8)` are rotations of Toussaint's patterns. These are `euc-07` and `euc-10`.

`euc-13` to `euc-23` were added by B-068 from the REPL, to pin the rule down: negative rotations, rotations of
n steps or more (which do not wrap), and larger base patterns.

`test/behaviour.test.ts` runs every case against `parseMini` from `@creamymusic/mini` and skips them
while no parser is exported. A case the parser is known to fail is listed in `KNOWN_GAPS` there, with its
reason. Never change an expectation to match the parser, unless the docs or the REPL show it was wrong.
