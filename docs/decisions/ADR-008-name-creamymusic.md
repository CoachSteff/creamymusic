# ADR-008: The public name is Creamymusic

- Status: accepted, 12 December 2026, by Steff. She accepted the trademark risk the same day.
- Backlog: B-062 (this rename), B-010 (the name check behind it)

## Context

1. **"Cream" is not safe as a public brand.** The B-010 name check (`docs/research/name-check.md`, first
   section) found the word registered in the EU by Cream Global Limited for computer software and digital
   music (EUTM 009311895 and 000647024). Two Brussels individuals hold it for software design and
   programming (EUTM 010324135, 018398998, 018594572). Its verdict was STOP [1][2].
2. **The npm scope `@cream` is taken.** An npm user "cream" owns it, so only that user can publish under it [3].
3. **The project needs one name for four places:** the app, the public repo, the npm packages and the hosted
   address. Until now these were Cream, CoachSteff/cream, `@cream/*` and cream.coachsteff.live.
4. **The new name was checked the same way** (`docs/research/name-check.md`, Creamymusic section). The EU and
   US registers have no mark on CREAMYMUSIC or CREAMY MUSIC [4][5]. npm, GitHub, the App Store, creamymusic.be
   and creamymusic.eu are free [6][7][8]. creamymusic.com has been taken since 2011.
5. **One conflict remains in class 9.** EUTM 019319382 "creamy" (figurative; Essence Expert sp. z o.o.,
   Warsaw) was registered on 9 June 2026 for "software" and "web application software" [9]. Creamymusic adds
   only a descriptive word to it, for identical goods. The mark is new, so a non-use challenge cannot be made
   before June 2031. A lower risk is EUTM 018839320 "Magical Angel Creamy Mami" (Pierrot), class 9 software
   and music files.
6. **Not every register was searched.** TMview did not load from the checking machine, so the Benelux
   (BOIP) register and the national registers were not searched, for this name or for "Cream".

## Considered options

1. **Keep "Cream".** Rejected: identical word, identical goods, same market (B-010), and the npm scope is
   taken.
2. **A fallback scope with the old name, such as `@cream-music`.** Rejected: it fixes npm but not the
   trademark conflict.
3. **Creamymusic everywhere, accepting the risk of EUTM 019319382.** Chosen. The name keeps the project's
   identity, and npm, GitHub, the App Store and the .be domain are free.
4. **Another name, checked from scratch.** Not chosen: it would avoid row 3 of the check, at the cost of a new
   search and losing the identity.

## Decision

- The public name is **Creamymusic** (Steff, 12 Dec 2026).
- The npm scope is **`@creamymusic`**. Every workspace package is `@creamymusic/<name>`, and the root package
  is `creamymusic`.
- The public repo is **CoachSteff/creamymusic**.
- The hosted address is **https://creamymusic.coachsteff.live**.
- Steff keeps Creamymusic and **accepts the risk of EUTM 019319382** (12 Dec 2026). The Benelux and TMview
  gap stays open.

## Consequences

- **The rename is mechanical.** The app title, README, PRD, `AGENTS.md`, `CONTRIBUTING.md`, the package names
  and the lockfile use the new names (B-062). `docs/source/`, the B-010 section of the name check and the
  wording of ADR-001 to ADR-007 stay as history. The local folder and the ports registry entry keep the name
  `cream`.
- **The risk can come back.** The owner of EUTM 019319382 could oppose or object if Creamymusic is filed as a
  mark or used commercially in the EU. Before any trademark filing, or a paid hosted edition, an attorney
  should review rows 3 and 4 of the check and search the Benelux register.
- **Nothing is reserved yet.** No repo, npm scope, domain or mark was created or registered by this decision.
  Claiming them is a separate, outward-facing step.
- **Not legal advice.** The check is a desk search of public registers.

## Sources

Retrieved 12 December 2026.

1. https://euipo.europa.eu/eSearch/#basic/1+1+1+1/100+100+100+100/cream
2. https://euipo.europa.eu/eSearch/#details/trademarks/000647024
3. https://registry.npmjs.org/-/org/cream/package
4. https://euipo.europa.eu/eSearch/#basic/1+1+1+1/100+100+100+100/creamymusic
5. https://tmsearch.uspto.gov/search/search-results?query=creamymusic
6. https://registry.npmjs.org/-/org/creamymusic/package
7. https://github.com/search?q=creamymusic&type=repositories
8. https://itunes.apple.com/search?term=creamy+music&entity=macSoftware&country=be
9. https://euipo.europa.eu/eSearch/#details/trademarks/019319382
