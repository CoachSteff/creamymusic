# ADR-001: Build our own agent-first engine, not on Strudel

- Status: accepted, 12 December 2026, by Steff
- Backlog: B-046 (this decision) and B-047 (the prototype that tests it)

## Context

The PRD builds Cream on Strudel (`@strudel/*`, `superdough`). Research on 12 Dec 2026
(`docs/research/2026-12-12-backlog-brief.md`) found three problems with that.

1. **Licence.** Strudel is AGPL-3.0-or-later and owned by its contributors. Linking it makes Cream AGPL, and
   the hosted edition then has to offer its full source. Private hosted additions, as in Future Thinking
   Studio, would no longer be possible.
2. **Agents work on text.** A Strudel song is JavaScript. An agent edits text, which can break, and the
   result runs as code. That is also a security problem for a shared, hosted app.
3. **Sync with the editors is partial.** Arbitrary JavaScript cannot be kept in two-way sync with a piano
   roll or a step grid. Only a limited set of code shapes can.

Steff wants "a music coder, not a Strudel clone".

## Decision

Cream gets its own engine, written clean-room and designed for agents first.

- **The song is a typed tree.** The source of truth is a JSON tree with a stable ID on every node. The code
  text, the piano roll, the step grid and the timeline are all views of that one tree.
- **Agents edit nodes, not text.** They use typed operations on node IDs, and each operation is checked
  against a schema before it is applied. Nothing is ever run as arbitrary code.
- **Time is rational.** Each pattern is a pure function, `query(start, end)` returning events.
- **The code surface reads mini-notation.** It accepts a compatible subset of the Tidal/Strudel
  mini-notation (`"bd(3,8) [hh hh] <c e g>"`), because language models already know it. Import from Strudel
  covers that subset only.
- **The engine also runs without a browser.** The same core renders in Node to WAV, for agents, tests and
  the MIR loop.
- **The audio engine is our own**, built on WebAudio, with a renderer that can also run offline.

## Clean-room rule

No engine code is written by someone, human or agent, who has read Strudel's or Tidal's source code in that
working session. Allowed inputs are the published papers, public documentation and examples of behaviour.
The research session of 12 Dec 2026 read Strudel's source code, so engine work starts in fresh sessions. The
details are in item B-054.

## Consequences

- **Licence.** Steff is the sole copyright holder, so the Future Thinking Studio model applies again. The
  public core is AGPL-3.0-or-later, as in Future Thinking Studio and Dayshade. The hosted edition may hold
  private additions, as long as a contributor licence agreement is in place before the first outside pull
  request is merged. It must not link third-party AGPL code such as essentia.js, or the source obligation
  returns.
- **More to build.** Cream must build its own mini-notation parser, audio engine (synths, sampler, effects)
  and renderer. Strudel's compatibility, community and patterns are no longer inherited.
- **Simpler parts.** Two-way sync with the editors, validation of agent edits, the function allow-list and
  the agent tools all become simpler, because everything works on one schema.
- **The PRD changes.** Its six packages and its Strudel-specific steps are rewritten (B-009).
