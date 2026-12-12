# Clean-room protocol

Creamymusic's engine is written from scratch (ADR-001) and licensed MIT. Strudel and TidalCycles are copyleft
(AGPL and GPL), so code copied from them, or closely paraphrased from them, would break their licence and
Creamymusic's. This protocol keeps the engine original. It applies to people and to AI agents alike.

## Allowed inputs

- **Published papers.** These include the Strudel ICLC 2023 paper, Tidal papers, Tidal MerzA
  (arXiv 2409.07918) and Kouteili et al. (arXiv 2508.05473).
- **Public user documentation, read as behaviour.** That covers what a function or operator does, never
  how it is coded. Examples: strudel.cc/learn, tidalcycles.org docs.
- **Behaviour you observe in a running instance.** You can type a pattern into a public REPL and note the
  events it produces.
- **General music and DSP literature:** Bjorklund/Euclidean rhythms, Krumhansl-Schmuckler key finding,
  spectral flux onsets, ADSR, biquad filters, and the WebAudio and MDN specifications.
- **Libraries with a permissive licence (MIT, ISC, BSD, Apache-2.0)**, used as dependencies.

## Forbidden inputs

- **Source code of Strudel or TidalCycles, in any form.** This includes `superdough`, `krill.pegjs`,
  `@strudel/*` in `node_modules`, and Codeberg or GitHub views of them.
- **Copyleft source code of any other music engine, whatever its licence says.** This includes GPL, AGPL
  and LGPL engines.
- **AI output that reproduces such code.** If a model suggests code that looks like a copy, discard it and
  write your own from the documented behaviour.

## Sessions and people

- **Engine work runs in a fresh session.** The packages concerned are `core`, `mini`, `audio-engine` and
  `mir-analyzer`. A session that has read forbidden source code must not write engine code, and must not
  hand that code on.
- **Research sessions that read upstream code are marked as such.** The planning session of
  12 December 2026 read Strudel's source code, so it wrote documents only. The clone it made was deleted
  the same day.
- **Never install `@strudel/*` packages in this repo,** not even as dev dependencies.
- **Behaviour tests cite their source.** Each test case for mini-notation cites the public documentation
  page or REPL observation it came from (B-053).

## If it goes wrong

If code from a forbidden source may have entered the repo, stop. Say so in the pull request or the
backlog, remove the affected code, and rewrite it in a fresh session from the allowed inputs only. Record
what happened in `docs/decisions/`.
