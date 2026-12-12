# Own engine spike (B-047): an agent-first pattern core

- Date: 12 December 2026
- Session: 261212-light-dolphin, sprint 261212-amber-fountain
- Code: `spikes/pattern-core/`
- Tests: ADR-001

## Clean room

This session started fresh and followed `docs/clean-room.md`. It read no Strudel or TidalCycles source code
in any form, installed no `@strudel/*` package, and did not open `docs/research/2026-12-12-backlog-brief.md`
or `docs/source/`. Behaviour came from four public user-documentation pages, fetched as text and read as
behaviour only: strudel.cc/learn/mini-notation, strudel.cc/learn/time-modifiers,
strudel.cc/learn/conditional-modifiers and tidalcycles.org/docs/reference/mini_notation and /conditions.
All of them answered HTTP 200 on 12 December 2026. The Euclidean rhythms follow Toussaint, "The Euclidean
Algorithm Generates Traditional Musical Rhythms" (BRIDGES 2005). The WAV writer follows the RIFF/WAVE
format. Each test case cites its source.

## What was built

The pattern is a typed JSON tree (`src/tree.ts`), and every node has a string `id`. There are ten node
types: `atom`, `silence`, `seq` (with optional weights), `stack`, `alternate`, `euclid` (pulses, steps,
rotation), `fast`, `slow`, `rev` and `every` (with a `fast`, `slow` or `rev` transform). Rational factors
are stored as strings such as `"3/2"`, so the tree stays plain JSON and survives `JSON.stringify` without
loss.

`query(tree, begin, end)` (`src/query.ts`) is a pure function. It returns events with a `whole` span, a
`part` span, a value and the `nodeId` of the atom that produced the event, so an editor can highlight the
node that is playing. All times are a BigInt `Rational` (`src/rational.ts`). A float appears only in the
synth, after an event has been turned into a sample position.

`parseMini` (`src/mini.ts`) reads a mini-notation subset and returns a tree with ids and source locations.
The subset covers spaces, `[ ]`, `< >`, `,`, `~` and `-`, `*n`, `/n`, `(k,n)` and `(k,n,r)`, `@w`, `_`,
`!n`, `!` and decimal factors. It never runs code.

`validate` (`src/validate.ts`) checks untrusted JSON, such as an agent's edit, against the schema before it
is used. `replaceNode` applies an edit by id and returns a new tree.

`npm run render` (`scripts/render.ts`, `src/synth.ts`, `src/wav.ts`) renders
`<c3 e3 g3 [a3 g3]>(3,8), [~ hh]*4, bd(2,4)` to `out.wav` in Node. It uses sine voices and a noise burst,
writes the file with its own 16-bit PCM writer, then reads the header back.

## Results per done-criterion

1. **Typed JSON tree with node ids, clean-room.** Met. See `src/tree.ts`, and the "Clean room" section above.
2. **seq, stack, alternate, euclid, fast, slow, every and a mini-notation subset.** Met, with `rev` as well.
   `every` is a tree node only, because it takes a function and has no mini-notation form.
3. **Exact rational times.** Met. One test checks that every time in every case is a `Rational` with BigInt
   parts. Another checks that 1/3 steps at cycle 2999 land exactly on `8998/3` and `8999/3`.
4. **`npm install && npm test` exits 0, with at least 20 cited cases over 4 cycles.** Met. There are 23
   mini-notation cases. A fresh copy in `/tmp` ran `npm install` and `npm test`: 2 test files and 61 tests
   passed, exit 0.
5. **Split invariance for all 20.** Met for all 23. Each case compares `query(0,4)` with the joined slices
   `query(0,1)` to `query(3,4)`. It also compares slices of 1/3 cycle and of 3/7 cycle, which cut events in
   two and cross cycle edges.
6. **`npm run render`.** Met. The header gives 8.000000 s against an expected 8 s, off by 0.000 ms. The RMS
   is -18.04 dBFS, against a floor of -40 dBFS.
7. **No strudel in the lockfile, permissive licences only.** Met. `grep -ri strudel package-lock.json`
   finds nothing (exit 1). `npm run licences` lists 115 packages: MIT 90, Apache-2.0 22, ISC 2 and
   BSD-3-Clause 1. The direct dev dependencies are `typescript` 7.0.2 (Apache-2.0), `vitest` 4.1.12 (MIT),
   `vite` 7.3.8 (MIT) and `@types/node` 26.6.12 (MIT). There are no runtime dependencies. Node 26 runs
   the `.ts` scripts directly, so `tsx` is not needed.
8. **This report.** See below.

## Size and time

The code is measured with `wc -l`. The engine in `src/` is 690 lines: `mini.ts` 192, `query.ts` 176,
`validate.ts` 88, `rational.ts` 75, `tree.ts` 58, `wav.ts` 55, `synth.ts` 41 and `index.ts` 5. Tests and
scripts are another 399 lines, of which 152 are the hand-written cases.

The spike took about 0.3 hours of agent time, from 17:15 to about 17:35 on 12 December 2026. A human
developer would need longer. An honest guess is one to two days, most of it spent writing and checking
the expected events by hand.

## What was hard

1. **A licence trap in the test tooling.** The current `vitest` 5 needs `vite` 8, and `vite` 8 has a hard
   dependency on `lightningcss`, which is MPL-2.0. MPL-2.0 is not on Cream's allow-list. The spike pins
   `vitest` 4.1.12 and `vite` 7.3.8, where `lightningcss` is only an optional peer. The B-006 monorepo will
   hit the same trap if it installs the latest Vitest, and that pin will not last for ever.
2. **Bjorklund at the edge.** The first version stopped folding when only one rest group was left. That
   gave E(3,4) as `xxx.` instead of Toussaint's `x.xx`. The cited case caught it straight away, which is a
   good sign for the cited-case approach.
3. **Fragments and split invariance.** An event that crosses a query edge, or a cycle edge inside the
   engine, comes back as several fragments with the same `whole`. Split invariance holds only once
   touching fragments of the same event are joined again. `query` now does that (`defragment`).
4. **Behaviour the docs do not show.** The docs do not show nested alternation such as `<a <b c>>`, a bare
   `a!`, or which way the Euclidean rotation turns on the Strudel page. The Tidal page settled the
   rotation: it turns left. The spike gives each inner alternation its own cycle count, so `<a <b c>>`
   plays a b a c. That is a design choice and it is marked as one in the tests. Checking it against a
   public REPL is allowed and would settle it.
5. **What a spike leaves out.** It has no patterned arguments (`a*<2 3>`), no randomness (`?`, `|`), no
   `.` grouping and no `{ }` polymeter. Each of these fits the same query model, but each needs its own
   cited cases.

## Verdict on ADR-001

**The decision holds.** A typed tree with node ids, exact rational time, a mini-notation parser that never
runs code, schema checks on agent edits, and Node rendering to WAV all came together in under 700 lines with
no runtime dependencies. Nothing here argues for going back to Strudel.

One question goes to Steff. It is not about the decision itself but about dependency policy, because
MPL-2.0 is reaching the toolchain through Vite (point 1 above).
