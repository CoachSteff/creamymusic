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

- The whole public repo CoachSteff/cream is MIT (Steff, 12 Dec 2026).
- Every contribution carries a DCO sign-off (`git commit -s`). There is no CLA (Steff, 12 Dec 2026).
- No GPL or AGPL dependency is linked into Cream, because it would turn the combined work copyleft [1][2].
  A copyleft tool may be used only as a separate program (see ADR-007 for Essentia).
- The hosted edition at cream.coachsteff.live may keep private additions (Steff, 12 Dec 2026).

## Consequences

- **Every dependency is audited.** `CONTRIBUTING.md` accepts MIT, ISC, BSD, Apache-2.0 and OFL (fonts). It
  also refuses LGPL, which is stricter than this decision; that stricter rule stands until Steff says
  otherwise. Csound (LGPL) is checked as a separate module in B-044.
- **Closed forks are possible.** That is the accepted price of MIT.
- **The DCO text is linked, not rewritten.** `CONTRIBUTING.md` points to developercertificate.org [4].
- **Some tools are out as libraries.** essentia.js is AGPL-3.0 [6], so it cannot be linked (ADR-007).
- **Not legal advice.** The line between a combined work and an aggregate is, in the FSF's words, a legal
  question that judges will decide [3]. Any borderline dependency goes to Steff before it is added.

## Open question for Steff

Not decided here. The monorepo skeleton on `main` (its `package-lock.json`, 12 Dec 2026) pulls in three
licences that `CONTRIBUTING.md` does not list, all through build-time tools (Tailwind v4 and Vite 6), not
runtime code:

- `lightningcss` 1.33.0 and its 11 platform packages, MPL-2.0 [7]. The MPL is a "file-level" copyleft:
  changes to MPL files must stay MPL, but new files without MPL code do not, so MPL code can be combined
  with code under other licences, open or proprietary [8]. It is not GPL or AGPL, so it does not conflict
  with the decision above, only with the stricter list in `CONTRIBUTING.md`.
- `caniuse-lite` 1.0.30001833, CC-BY-4.0 [9].
- `graceful-fs` 4.2.12, BlueOak-1.0.0 [10].

Question: should `CONTRIBUTING.md` allow MPL-2.0, CC-BY-4.0 and BlueOak-1.0.0 for build-time tools only,
or not? Until Steff answers, the list in `CONTRIBUTING.md` is unchanged.

## Sources

Retrieved 12 December 2026.

1. https://www.gnu.org/licenses/gpl-faq.html#GPLStaticVsDynamic
2. https://www.gnu.org/licenses/agpl-3.0.html
3. https://www.gnu.org/licenses/gpl-faq.html#MereAggregation
4. https://developercertificate.org
5. https://opensource.org/license/mit
6. https://registry.npmjs.org/essentia.js/latest
7. https://registry.npmjs.org/lightningcss/latest
8. https://www.mozilla.org/en-US/MPL/2.0/FAQ/
9. https://registry.npmjs.org/caniuse-lite/latest
10. https://registry.npmjs.org/graceful-fs/latest
