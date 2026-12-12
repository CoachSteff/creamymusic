# ADR-007: Analysis comes from the tree plus Meyda; Essentia later, only as a separate program

- Status: accepted, 12 December 2026, by Steff
- Backlog: B-007 (this record), B-025 (the analysis layer), B-055 (Essentia, if it is needed)

## Context

The PRD's agents check their own music (the MIR loop): key, density, loudness, brightness and similar
features. The PRD named essentia.js for this.

1. **The tree already knows the music.** With ADR-001 the song is a typed tree of notes and events, so key,
   scale, note density, onsets and register can be read from the tree itself, without listening to audio.
2. **Meyda covers the audio features.** Meyda is MIT [1][2], at 5.6.3, last published 21 April 2024 [1].
   Its feature list includes RMS, spectral centroid, spectral rolloff, loudness, chroma and MFCC [3].
3. **Essentia is copyleft.** Essentia itself is under the Affero GPLv3, with a commercial licence available
   from the Music Technology Group at UPF [4]. essentia.js is AGPL-3.0, at 0.1.3, last published
   24 June 2021 [5].
4. **Essentia's models are non-commercial.** The pre-trained model files are under Creative Commons
   Attribution-NonCommercial-NoDerivatives 4.0 [6].
5. **Linking AGPL code would make Cream AGPL** (ADR-006). A separate program that Cream talks to through
   pipes or sockets is, in the GPL FAQ's view, a separate work, while a shared address space almost surely
   is not [7].

## Considered options

1. **essentia.js in the browser.** Rejected: it is AGPL [5], so linking it would make Cream AGPL, against
   ADR-006. It has also had no release since June 2021 [5].
2. **The tree plus Meyda.** Symbolic features from the tree, audio features from Meyda on rendered buffers.
   Everything stays MIT.
3. **Essentia as a separate program.** Audio in, JSON out, in its own repo, never linked. It adds power for
   cases the tree cannot answer, such as the key of an imported sample, at the cost of a second program.
4. **A commercial Essentia licence from UPF** [4]. Not explored yet.

## Decision

Analysis comes from the tree plus Meyda (Steff, 12 Dec 2026). Essentia comes later, and only as a separate
program that Cream calls and never links (Steff, 12 Dec 2026). It is added only if the tree plus Meyda
falls short (B-055).

## Consequences

- **The MIR loop stays MIT** and runs in the browser, in Electron and in Node (B-025, B-051).
- **Meyda is pinned.** Its last release is from 2024 [1], so Cream pins the version and covers it with its
  own tests.
- **Some analysis waits.** Key detection from audio, for example for imported samples, is not available
  until B-055.
- **If Essentia comes, its licence still applies to Essentia.** Shipping it beside Cream makes an aggregate
  [7], and Essentia's own AGPL terms (including source for its users [8]) apply to that program. Its
  models are non-commercial and may not be changed [6], so they are left out unless that use fits. B-055
  asks UPF about a commercial licence first.

## Corrections to the research brief

None. Every licence and version fact in the brief for Meyda, essentia.js and the Essentia models matched
the primary pages on 12 December 2026. One small oddity: the models' LICENSE file names CC BY-NC-ND 4.0,
but the summary pasted below that name lists "Adapt", which the NoDerivatives licence does not grant [6].
The name of the licence is taken as binding.

## Sources

Retrieved 12 December 2026.
The www.gnu.org pages were read live on 12 December 2026. Later that day www.gnu.org stopped answering
from the checking machine (curl and a desktop browser both timed out), so the sources below are dated
Wayback Machine copies of those pages, plus the SPDX licence list for the AGPL text. Each answers HTTP 200,
and the FAQ copy holds both cited anchors (sprint 261212-misty-topaz, B-007).

1. https://registry.npmjs.org/meyda
2. https://github.com/meyda/meyda/blob/main/LICENSE.md
3. https://meyda.js.org/audio-features
4. https://essentia.upf.edu/licensing_information.html
5. https://registry.npmjs.org/essentia.js
6. https://essentia.upf.edu/models/LICENSE
7. https://web.archive.org/web/20261209192039/http://www.gnu.org/licenses/gpl-faq.html#MereAggregation (GPL FAQ, www.gnu.org, archived 9 Dec 2026)
8. https://web.archive.org/web/20261211094800/https://www.gnu.org/licenses/agpl-3.0.html (AGPL-3.0, www.gnu.org, archived 11 Dec 2026); canonical text also at https://spdx.org/licenses/AGPL-3.0-only.html
