---
title: Backlog — cream
project: cream
next_id: 48
last_groomed: 2026-12-12
---

Built from `docs/source/prd.md`, `docs/source/documentation-and-instructions.md` and the research in
`docs/research/2026-12-12-backlog-brief.md`. Cream ships as a hosted web app, a desktop app and a public
AGPL repository from one codebase.

## Doing

## Ready

### B-006 Set up the monorepo skeleton  `P1`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when:
  - On a fresh clone, `npm install && npm run typecheck && npm test` exits 0.
  - `packages/` holds `core`, `audio-engine`, `mir-analyzer`, `agent-brain`, `ui-studio`, `platform`, each
    with a passing placeholder test.
  - `LICENSE` is the AGPL-3.0-or-later text.
  - `AGENTS.md` holds pointers only, and `CLAUDE.md` points to it.
  - Port block 4150–4159 is claimed in `/Users/steffvanhaverbeke/Developer/PORTS.md`.
- Notes:
  - Mini-notation comes from `@strudel/mini` (B-007, ADR-001), so there is no separate `mini-parser`
    package.
  - Match the stack of Future Thinking Studio: Vite, React 19, TypeScript, Vitest, Tailwind v4.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-007 Record the five architecture decisions  `P2`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when:
  - `docs/decisions/` holds ADR-001 to ADR-005, each with context, decision, consequences and source URLs:
    - ADR-001: depend on `@strudel/*` and wrap it, do not reimplement the core.
    - ADR-002: Electron, not Tauri, because WebKit has no Web MIDI or Web Serial.
    - ADR-003: the user's own LLM key, stored on the device, and no shared key in the client.
    - ADR-004: Hocuspocus for collaboration, with y-webrtc as the serverless option.
    - ADR-005: one platform interface for MIDI, serial, OSC, LLM and storage, with a web and a desktop
      implementation.
- Notes: all the evidence is in the research brief. ADR-001 waits on B-046; write ADR-002 to ADR-005 first.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-008 Build the walking skeleton: a REPL that plays  `P1`
- Added: 2026-12-12 · source: PRD phase 1
- Done when:
  - `npm run dev` serves the studio on port 4150.
  - A Playwright test in Chromium types `s("bd hh sd hh")` and presses Ctrl+Enter, then asserts that the
    AudioContext is `running` and that at least 8 haps are scheduled within 2 s.
  - Ctrl+. stops playback, and the test asserts that no haps are scheduled after that.
- Notes:
  - Use `@strudel/codemirror`, `@strudel/webaudio` and `superdough` at 1.4.0, and pin the exact versions.
  - Samples come from B-013. A synth-only pattern is enough until then.
  - If B-046 chooses our own engine, the skeleton plays through the B-047 core instead of Strudel.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-047 Spike: an agent-first pattern core of our own  `P2`
- Added: 2026-12-12 · source: Steff, "a music coder, not a Strudel clone"
- Done when:
  - A clean-room prototype in `spikes/pattern-core/` stores a pattern as a typed JSON tree with node IDs,
    written without reading Strudel's source; only papers and public docs are used.
  - The tree supports seq, stack, alternate, euclid, fast, slow, every and a mini-notation subset.
  - A rational-time `query(start, end)` returns events.
  - Vitest compares 20 mini-notation patterns against hand-written expected events over 4 cycles.
  - A Node script renders one pattern to a WAV without a browser.
  - `docs/research/own-engine.md` reports the lines of code, the hours spent, and what was hard.
- Notes: this is the evidence for B-046.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-009 Correct the PRD against the upstream source  `P2`
- Added: 2026-12-12 · source: research brief
- Done when:
  - Every correction in the brief's "Findings that change the PRD" section is applied to
    `docs/source/prd.md` and `docs/source/documentation-and-instructions.md`.
  - The corrections cover: scheduler timings, `dough`, StruDAW, Apfelstrudel's reference, ALCAA,
    `@strudel/pattern`, the version skew, `withMiniLocation`, the essentia.js status, and AGPL.
  - Each file ends with a dated change log listing every correction.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-010 Check the name Cream for conflicts  `P2`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when: `docs/research/name-check.md` lists the results for "Cream" in music software from the EUIPO
  and USPTO searches, the npm package names `cream` and the `@cream` scope, GitHub repos, and the
  Mac App Store, each with a URL and a one-line verdict.
- Notes: the PRD claims the npm scope `@cream`. If it is taken, the packages need another scope.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-011 Add the platform layer with capability detection  `P2`
- Added: 2026-12-12 · source: research brief
- Done when:
  - `packages/platform` exposes `midi`, `serial`, `osc`, `llm` and `storage` interfaces with a web
    implementation, each covered by unit tests.
  - Playwright on Firefox and WebKit loads the studio with zero console errors.
  - On those browsers the studio shows "MIDI unavailable in this browser" instead of failing.
  - SharedArrayBuffer is used only when `crossOriginIsolated` is true, with a tested fallback.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-012 Wrap the studio in an Electron desktop shell  `P2`
- Added: 2026-12-12 · source: research brief, ADR-002
- Done when:
  - `npm run desktop:build` produces a macOS `.app` that launches and plays the B-008 pattern.
  - The app lists the macOS IAC Driver as a MIDI output.
  - The app runs Strudel's OSC bridge in the main process, verified by a UDP listener on 57120 receiving
    a `/dirt/play` message.
  - The app sends LLM calls through the main process.
- Notes: the desktop implementation of the platform layer (B-011).
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-013 Set up licensed sample banks with an offline cache  `P2`
- Added: 2026-12-12 · source: research brief
- Done when:
  - `docs/samples.md` lists every sample pack Cream loads, with its licence and source URL, and no pack
    lacks a clear licence.
  - The packs are served from the same origin or with CORS and CORP headers.
  - A Playwright test plays a drum pattern with the network offline after the first load.
- Notes:
  - Do not redistribute Dirt-Samples, which has no licence. Start from Clean-Samples.
  - GitHub has rate-limited raw downloads since May 2025.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-014 Write the Cream design spec  `P2`
- Added: 2026-12-12 · source: Steff (UI refs), research brief
- Done when:
  - `docs/design.md` defines the following, all derived from CS-Workx tokens:
    - light, dark and stage-dark themes, with stage-dark darker than `#393939`
    - a dense mode for tool panels
    - a mono font for code
    - a track colour palette of 8 colours
    - meter colours, as an exception to the single-accent rule, with the reason recorded
  - A specimen page renders all three themes.
  - Every text and foreground pair passes WCAG AA, checked with the design system's `scripts/check.mjs`.
- Notes: resolve the tension between "a notebook, not a cockpit" and a dense DAW in the spec, and say how.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-015 Build an Astryx theme from the CS-Workx tokens  `P2`
- Added: 2026-12-12 · source: Steff (Astryx for controls)
- Done when:
  - The specimen page from B-014 shows Astryx Slider (horizontal and vertical), TabList, DropdownMenu,
    Dialog, Tooltip, CommandPalette and Resizable in the CS-Workx colours and fonts, in all three themes.
  - axe reports zero violations on that page.
  - `@astryxdesign/core` is pinned to an exact version, because it is in beta.
- Notes: theming Astryx from CSS variables is not yet verified. If it fails, write a custom Astryx theme.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-016 Build the audio control kit: knob, fader, meter  `P2`
- Added: 2026-12-12 · source: research brief (gaps in both kits)
- Done when:
  - Knob, Fader (dB scale) and Meter (canvas, with peak hold) render on the specimen page.
  - Vitest covers the dB to gain mapping and the clamping.
  - In Playwright, each control is operable by keyboard: arrow keys change the value, Shift gives fine
    steps, and double-click resets.
  - axe reports zero violations.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-017 Build the docked studio layout  `P2`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  - The studio shows REPL, agent chat, piano roll, mixer and timeline panels, which can be resized and
    hidden.
  - The layout survives a reload, verified in Playwright.
  - The footer carries "Designed by CoachSteff" and a link to the source code (AGPL section 13).
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-018 Add a multi-tab REPL with persistence and undo  `P2`
- Added: 2026-12-12 · source: PRD section 5
- Done when, in Playwright:
  - After creating 3 tabs, renaming one by double-click and reloading, all 3 tabs come back with their
    code.
  - 100 edits can be undone step by step and the 101st undo does nothing.
  - An agent edit (simulated) is preceded by an undo snapshot.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-019 Highlight active tokens during playback  `P2`
- Added: 2026-12-12 · source: PRD section 2
- Done when: playing `note("c3 [e3 g3]")` highlights each token while it sounds, verified by a Playwright
  test that samples the highlighted range over one cycle.
- Notes: `withMiniLocation` is named only in a README. Build on `emitMiniLocations` in
  `@strudel/transpiler` and on what `@strudel/codemirror` already does.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-020 Add the benchmark harness for the PRD targets  `P2`
- Added: 2026-12-12 · source: PRD section 6
- Done when:
  - `npm run bench` in headless Chromium prints p50 and p95 for transpile time (target 15 ms), scheduler
    tick time (target 5 ms) and offline render plus MIR per 4 cycles (target 200 ms).
  - It prints a pass or fail per target, and writes the results to `bench/results.json`.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-021 Spike: define the GUI-editable code subset  `P2`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when:
  - `docs/decisions/ADR-006-editable-subset.md` lists which code shapes the step grid and piano roll can
    edit, and how everything else shows (read-only).
  - It includes a corpus of at least 50 patterns, each tagged editable or read-only.
- Notes: arbitrary JavaScript cannot be synced both ways. The PRD's promise of "no state drift" only holds
  for a defined subset.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-024 Spike: render superdough offline  `P2`
- Added: 2026-12-12 · source: PRD section 3
- Done when:
  - A script renders 4 cycles of a test pattern through superdough into an `OfflineAudioContext`.
  - The output buffer has the expected length and an RMS above -40 dBFS.
  - The render time is reported, and the result is written to `docs/research/offline-render.md`.
- Notes: unverified whether superdough accepts an `OfflineAudioContext`. The whole closed loop depends on
  this.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-025 Spike: choose the MIR engine  `P2`
- Added: 2026-12-12 · source: research brief
- Done when:
  - `docs/research/mir-engine.md` compares essentia.js 0.1.3, Meyda plus a JS key detector, and one more
    candidate on:
    - key accuracy over 24 rendered patterns in known keys
    - tempo error over 10 patterns
    - bundle size
    - time per 4 cycles
    - licence
  - An ADR records the choice.
- Notes: essentia.js has had no release since 2021. Its models are CC BY-NC-ND, so they cannot be used in
  any paid path.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-022 Build the bi-directional step sequencer  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  - For every pattern in the B-021 corpus tagged for the grid, going from code to grid and back to code
    gives identical haps over 4 cycles (compared with `queryArc`).
  - A grid click updates the code within one frame.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-023 Build the bi-directional piano roll  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  - The same round trip as B-022 holds for the note patterns in the corpus.
  - Dragging a note updates the code.
  - The velocity lane writes `velocity` or `gain`.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-026 Build the agent tool harness and provider adapters  `P3`
- Added: 2026-12-12 · source: PRD section 3
- Done when:
  - The tools have JSON schemas, modelled on Apfelstrudel's list.
  - Contract tests with recorded fixtures pass for OpenAI, Azure OpenAI, Anthropic and OpenAI-compatible
    endpoints (LM Studio, Ollama).
  - `MAX_STEPS` can be configured.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-027 Generate the Strudel function allow-list and validator  `P3`
- Added: 2026-12-12 · source: PRD risk "hallucination"
- Done when:
  - A script builds the allow-list from the exports of the pinned `@strudel/*` packages.
  - The validator accepts 100% of Strudel's example tunes.
  - It rejects 10 known invented names, such as `initDough`.
  - The script runs in `npm test`.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-028 Build the agent eval set  `P3`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when:
  - `eval/prompts.json` holds 30 prompts, each with machine-checkable constraints (key, RMS range, onset
    density, centroid direction).
  - `npm run eval` reports the pass rate, the iterations used and the syntax errors per provider.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-029 Build the closed verification loop with hot-swap  `P3`
- Added: 2026-12-12 · source: PRD section 3
- Done when:
  - On the B-028 eval set, no candidate that fails validation reaches the live player.
  - Each accepted edit creates an undo snapshot.
  - Playback never stops during a swap, verified by continuous scheduling in a Playwright test.
- Notes: depends on B-024, B-025, B-026 and B-027.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-030 Add settings for the user's own key  `P3`
- Added: 2026-12-12 · source: ADR-003
- Done when:
  - A test captures all network requests and shows the key going only to the chosen provider's host.
  - On the web the key is stored locally, with a "forget key" button.
  - On desktop it is stored with Electron `safeStorage`.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-031 Add the local-model connection flow  `P3`
- Added: 2026-12-12 · source: research brief
- Done when:
  - The settings screen detects LM Studio on 1234 and Ollama on 11434.
  - It explains the `--cors` step and Chrome's Local Network Access prompt.
  - A manual check from the hosted https page and from desktop both get a reply from a local model,
    recorded in the item.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-032 Prepare the open-source release files  `P3`
- Added: 2026-12-12 · source: Steff (free open-source repo)
- Done when:
  - README, CONTRIBUTING (with DCO sign-off), CODE_OF_CONDUCT and SECURITY.md exist.
  - A licence audit of production dependencies passes, allowing MIT, ISC, BSD, Apache-2.0, OFL and
    AGPL-3.0, and its output is in `docs/third-party.md`.
  - The in-app About page shows the licence and the source URL.
- Notes: Steff does not hold sole copyright (Strudel), so a DCO is enough. A contributor licence agreement
  is not needed for the reason it serves in Future Thinking Studio.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-033 Add the mixer with channel strips and meters  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  - Each `$:` stream gets a strip with gain, pan, mute and solo, which write back to the code.
  - The meters (B-016) follow an AnalyserNode.
  - Muting one stream in Playwright removes only its haps.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-034 Add collaboration with Yjs and Hocuspocus  `P3`
- Added: 2026-12-12 · source: PRD section 5, ADR-004
- Done when:
  - Two Playwright browser contexts joined to one room converge on the same tabs after concurrent edits.
  - p95 propagation is below 50 ms against a local Hocuspocus server.
  - `npx @cream/collab-server` starts a self-hosted server.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-035 Add the arrangement timeline  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  - Placing 3 clips on 2 tracks writes `arrange(...)` code that plays them in order, verified by `queryArc`
    over 8 cycles.
  - The playhead follows the transport.
- Promoted: 2026-12-12 · by: session 261212-light-elm

## Open

### B-036 Add a tracker view  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when: (not yet defined; follows B-021)
- Checked: 2026-12-12, in the PRD, phase 2.

### B-037 Add the VexFlow notation panel  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when: (not yet defined; VexFlow 5.11.0, MIT)
- Checked: 2026-12-12, in the PRD, phase 4.

### B-038 Join the agent as a collaboration peer, with spectator mode  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when: (not yet defined; follows B-029 and B-034)
- Checked: 2026-12-12, in the PRD, phase 4.

### B-039 Add valence and arousal controls  `P3`
- Added: 2026-12-12 · source: PRD section 3, Tidal MerzA (arXiv 2409.07918)
- Done when: (not yet defined)
- Notes: start with a deterministic mapping from the two axes to code transforms, testable with
  `queryArc`. A learned policy as in the paper is research, and needs its own item later.
- Checked: 2026-12-12, in the PRD, phase 4.

### B-040 Make the hosted app installable as a PWA  `P3`
- Added: 2026-12-12 · source: research brief
- Done when: (not yet defined; no MIDI or serial in Safari)
- Checked: 2026-12-12.

### B-043 Decide whether the public repo gets CI  `P3`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when: (not yet defined)
- Notes: outside contributors expect checks on pull requests. The house rule is no CI unless asked.
- Checked: 2026-12-12.

### B-044 Add the hardware bridges: standalone OSC bridge, WebSerial, Csound  `P3`
- Added: 2026-12-12 · source: PRD section 4
- Done when: (not yet defined)
- Notes:
  - The OSC bridge can be a separate MIT package (`npx cream-osc`).
  - WebSerial works only in Chromium and Electron.
- Checked: 2026-12-12.

### B-045 Add a live spectrum and loudness panel (Meyda)  `P3`
- Added: 2026-12-12 · source: PRD section 3
- Done when: (not yet defined; follows B-025)
- Checked: 2026-12-12.

## Blocked

### B-046 Decide: build on Strudel or build our own engine  `P1`
- Added: 2026-12-12 · source: Steff
- Done when: the choice is recorded as ADR-001 in `docs/decisions/`, and the items it affects are updated.
  The affected items are B-001, B-006, B-008, B-009, B-013, B-019, B-021, B-027 and B-032.
- Waiting on: Steff. Should Cream build its own engine designed for agents, or build on Strudel? The B-047
  spike can settle it with evidence first.
- Checked: 2026-12-12.

### B-001 Confirm that the hosted edition is fully open source  `P2`
- Added: 2026-12-12 · source: research brief
- Done when: Steff's answer is recorded in `docs/decisions/` and the README.
- Waiting on: Steff. Cream builds on other people's AGPL code, so private additions to a hosted edition,
  as in Future Thinking Studio, would have to be published as well. Is that acceptable?
- Checked: 2026-12-12.

### B-002 License the design system for the public repo  `P2`
- Added: 2026-12-12 · source: research brief
- Done when: CS-Workx/ui-design-system carries a licence that lets Cream's public repo use it, and it
  installs without a GitHub login.
- Waiting on: Steff. May the design system's colours, fonts and components be published under MIT, or
  copied into Cream?
- Checked: 2026-12-12; the repo is private and its `package.json` says UNLICENSED.

### B-003 Choose the GitHub home of the public repo  `P2`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when: the repo exists at the chosen owner, and this repo has it as `origin`.
- Waiting on: Steff. Should Cream live under CoachSteff, like Future Thinking Studio and Dayshade, or under
  CS-Workx?
- Checked: 2026-12-12; no remote exists yet.

### B-004 Choose the address of the hosted app  `P2`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when: the address is recorded here and in the README.
- Waiting on: Steff. Should the hosted app run at cream.coachsteff.live, which the existing DNS wildcard
  already covers, or at another address?
- Checked: 2026-12-12.

### B-005 Sign and notarise the macOS desktop app  `P3`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when: `spctl --assess` accepts the built `.app` on a Mac that has never seen it.
- Waiting on: Steff. Is there an Apple Developer ID that Cream may sign with?
- Checked: 2026-12-12.

### B-041 Deploy the hosted web app  `P2`
- Added: 2026-12-12 · source: Steff (hosted web app)
- Done when:
  - The address from B-004 serves the studio over https.
  - The headers include COOP/COEP (`credentialless`) and a CSP.
  - `crossOriginIsolated` is true in Chrome.
  - The footer source link resolves.
- Waiting on: Steff, the answers to B-001 and B-004. A deploy is outward-facing.
- Checked: 2026-12-12.

### B-042 Publish the first public release  `P3`
- Added: 2026-12-12 · source: Steff (free open-source repo)
- Done when: a tagged v0.1.0 on the public repo has macOS build artifacts and release notes.
- Waiting on: Steff, the answers to B-001, B-002 and B-003, and a go-ahead to publish.
- Checked: 2026-12-12.

## Done

## Dropped
