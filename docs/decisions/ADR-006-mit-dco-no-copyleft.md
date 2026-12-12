# ADR-006: MIT for the whole public repo, a DCO sign-off, and no copyleft dependencies

- Status: accepted, 12 December 2026, by Steff. It replaces the AGPL-with-CLA choice Steff made and
  corrected the same day.
- Backlog: B-007 (this record), B-032 (release files), B-001 (the hosted edition)

## Context

1. **ADR-001 removed Strudel.** Strudel and superdough are AGPL-3.0-or-later, so building on them would have
   made Cream AGPL (ADR-001; the research brief). With Cream's own engine that pressure is gone.
2. **Copyleft spreads through linking.** The GPL FAQ says that linking a GPL-covered work statically or
   dynamically with other modules makes a combined work, and the GPL covers the whole combination [1]. The
   AGPL adds that a modified version used over a network must offer its source to all its remote users
   (section 13) [2].
3. **Separate programs stay separate.** The GPL FAQ treats separate programs distributed together as an
   "aggregate", which the GPL permits; communication through pipes or sockets points to separate programs,
   while a shared address space almost surely means one program [3].
4. **The DCO is a short, fixed certificate.** By signing off, a contributor certifies that they have the
   right to submit the contribution under the project's licence. Its text, version 1.1, may be copied but
   not changed [4].
5. **MIT is a permissive licence.** It grants the rights "to use, copy, modify, merge, publish,
   distribute, sublicense, and/or sell copies", on the condition that the copyright and permission notice
   is kept [5]. It does not require derived works to publish their source.

## Considered options

1. **AGPL core with a contributor licence agreement (CLA).** Chosen first on 12 Dec 2026, then dropped by
   Steff the same day. A CLA would let Steff relicense contributions, but it adds a legal step for every
   contributor.
2. **MIT with a DCO sign-off.** Simple for contributors and users. Others may make closed forks.
3. **MIT with copyleft dependencies allowed.** Rejected: one linked GPL or AGPL dependency would make the
   combined work copyleft [1][2], which defeats the choice of MIT.

## Decision

- The whole public repo CoachSteff/creamymusic is MIT (Steff, 12 Dec 2026). The public name is
  Creamymusic: the app, the repo, the npm scope `@creamymusic` and the address
  creamymusic.coachsteff.live (Steff, 12 Dec 2026; the rename itself is B-062).
- Every contribution carries a DCO sign-off (`git commit -s`). There is no CLA (Steff, 12 Dec 2026).
- No GPL or AGPL dependency is linked into Cream, because it would turn the combined work copyleft [1][2].
  A copyleft tool may be used only as a separate program (see ADR-007 for Essentia).
- **Build-time and runtime are treated differently** (Steff, 12 Dec 2026). Everything shipped to users at
  runtime is MIT, ISC, BSD, Apache-2.0 or OFL (fonts). Tools used only at build time may also carry
  MPL-2.0, CC-BY-4.0 or BlueOak-1.0.0. GPL, AGPL and LGPL stay banned everywhere, at build time too.
- The hosted edition at creamymusic.coachsteff.live may keep private additions (Steff, 12 Dec 2026).

## Consequences

- **Every dependency is audited**, and the audit separates build-time tools from runtime code.
  `CONTRIBUTING.md` still lists only the runtime licences; adding the three build-time licences there is
  left to the sprint lead, outside this record. Csound (LGPL) is checked as a separate module in B-044.
- **Closed forks are possible.** That is the accepted price of MIT.
- **The DCO text is linked, not rewritten.** `CONTRIBUTING.md` points to developercertificate.org [4].
- **Some tools are out as libraries.** essentia.js is AGPL-3.0 [6], so it cannot be linked (ADR-007).
- **Not legal advice.** The line between a combined work and an aggregate is, in the FSF's words, a legal
  question that judges will decide [3]. Any borderline dependency goes to Steff before it is added.

## Build-time licences in the skeleton

The build-time rule above answers what the monorepo skeleton on `main` pulls in (its `package-lock.json`,
12 Dec 2026), all through build-time tools (Tailwind v4 and Vite 6), not runtime code:

- `lightningcss` 1.33.0 and its 11 platform packages, MPL-2.0 [7]. The MPL is a "file-level" copyleft:
  changes to MPL files must stay MPL, but new files without MPL code do not, so MPL code can be combined
  with code under other licences, open or proprietary [8]. It is not GPL, AGPL or LGPL.
- `caniuse-lite` 1.0.30001833, CC-BY-4.0 [9].
- `graceful-fs` 4.2.12, BlueOak-1.0.0 [10].

All three are allowed because they are build-time only (Steff, 12 Dec 2026). If one of them ever ends up in
what ships to users at runtime, it needs a new decision.

## Sources

Retrieved 12 December 2026.
The www.gnu.org pages were read live on 12 December 2026. Later that day www.gnu.org stopped answering
from the checking machine (curl and a desktop browser both timed out), so the sources below are dated
Wayback Machine copies of those pages, plus the SPDX licence list for the AGPL text. Each answers HTTP 200,
and the FAQ copy holds both cited anchors (sprint 261212-misty-topaz, B-007).

1. https://web.archive.org/web/20261209192039/http://www.gnu.org/licenses/gpl-faq.html#GPLStaticVsDynamic (GPL FAQ, www.gnu.org, archived 9 Dec 2026)
2. https://web.archive.org/web/20261211094800/https://www.gnu.org/licenses/agpl-3.0.html (AGPL-3.0, www.gnu.org, archived 11 Dec 2026); canonical text also at https://spdx.org/licenses/AGPL-3.0-only.html
3. https://web.archive.org/web/20261209192039/http://www.gnu.org/licenses/gpl-faq.html#MereAggregation (GPL FAQ, www.gnu.org, archived 9 Dec 2026)
4. https://developercertificate.org
5. https://opensource.org/license/mit
6. https://registry.npmjs.org/essentia.js/latest
7. https://registry.npmjs.org/lightningcss/latest
8. https://www.mozilla.org/en-US/MPL/2.0/FAQ/
9. https://registry.npmjs.org/caniuse-lite/latest
10. https://registry.npmjs.org/graceful-fs/latest
