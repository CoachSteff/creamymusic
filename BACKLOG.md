---
title: Backlog — cream
project: cream
next_id: 73
last_groomed: 2026-12-12
---

Built from `docs/source/prd.md`, `docs/source/documentation-and-instructions.md` and the research in
`docs/research/2026-12-12-backlog-brief.md`. Cream is a music coder with its own agent-first engine
(`docs/decisions/ADR-001-own-engine.md`). Its public name is Creamymusic (B-062). It ships as a hosted web app at creamymusic.coachsteff.live, a
desktop app, and a public MIT repository at CoachSteff/creamymusic, all from one codebase.

## Doing

### B-007 Record the remaining architecture decisions  `P2`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when:
  - `docs/decisions/` holds ADR-002 to ADR-007 in the format of ADR-001, each with Status and date,
    Context, Considered options, Decision, Consequences and Sources headings:
    - ADR-002: Electron, not Tauri, because WebKit has no Web MIDI or Web Serial.
    - ADR-003: the user's own LLM key, stored on the device, and no shared key in the client.
    - ADR-004: Hocuspocus for collaboration, with y-webrtc as the serverless option.
    - ADR-005: one platform interface for MIDI, serial, OSC, LLM and storage, with a web and a desktop
      implementation.
    - ADR-006: MIT for the whole public repo, contributions under a DCO sign-off, and no copyleft
      dependencies (GPL or AGPL), which would turn the combined work copyleft.
    - ADR-007: analysis comes from the tree plus Meyda. Essentia comes later, only as a separate program
      (Steff, 12 Dec 2026).
  - Every source URL in the six files answers HTTP 200 or a redirect to one, checked with `curl -sIL`, and
    each factual claim traces to a source or to a dated Steff decision.
- Notes:
  - ADR-001 is done (B-046). All the evidence is in the research brief.
  - Sharpened in sprint 261212-amber-fountain: considered options, a fixed heading set, live URLs.
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Started: 2026-12-12
- Sprint: 261212-amber-fountain · worker: 261212-agile-willow · attempt: 1
- Notes (review, 12 Dec 2026): ADR-002 to ADR-007 merged into main (fc923b0, a6e2674); criterion 1 passes, all six
  headings in every file, and ADR-006 records Steff's licence and name decisions. Criterion 2 fails on 3 of 49 URLs,
  www.gnu.org `agpl-3.0.html` and `gpl-faq.html` (#GPLStaticVsDynamic, #MereAggregation): the whole host times out
  from this Mac, so the pages cannot be checked from here. Archive copies from 9 and 11 Dec answer 200. To close:
  re-run `curl -sIL` on those 3 URLs when www.gnu.org answers, from this Mac or another network.

### B-018 Add a multi-tab editor with persistence and undo  `P2`
- Added: 2026-12-12 · source: PRD section 5
- Done when, in Playwright (`packages/ui-studio/e2e/tabs.pw.ts`, Chromium, Firefox and WebKit):
  - After creating 3 tabs, renaming one by double-click (Enter commits, Escape cancels) and reloading, all 3
    tabs come back with their names, content and the active tab.
  - Each tab has its own undo history: 100 edits in one tab can be undone step by step, the 101st undo
    changes nothing, and undo in tab B never touches tab A.
  - `window.__creamDebug.agentEdit(text)` (the simulated agent edit) replaces the active tab's code in one
    transaction; a single undo afterwards restores the exact text from before it.
  - The tab strip is keyboard reachable (arrow keys move between tabs, `role="tablist"`), and `e2e/axe.pw.ts`
    still passes with three tabs open.
  - `npm test`, `npm run typecheck` and `npm run licences` pass.
- Notes: undo here is CodeMirror text history per tab, persisted state in localStorage
  `creamymusic.tabs.v1`. Undo over tree operations (B-048) belongs to the agent layer, B-072.
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Started: 2026-12-12
- Sprint: 261212-calm-zinc · worker: 261212-true-olive · attempt: 1

### B-019 Highlight active tokens during playback  `P2`
- Added: 2026-12-12 · source: PRD section 2
- Done when:
  - Playing `"c3 [e3 g3]"` at 1 cps highlights each token while it sounds: a Playwright test samples the
    highlighted source range every 25 ms over one cycle and sees `c3` for the first half, `e3` in the third
    quarter, `g3` in the last quarter, each sample within 30 ms of its event's audio time (Chromium, Firefox, WebKit).
  - Highlights follow audio time (`AudioContext.currentTime` minus output latency), not scheduling time,
    so the 100 ms look-ahead does not show tokens early.
  - Stacked tokens (`"[c3, e3]"`) light up together; on stop every highlight clears within one frame.
  - With `prefers-reduced-motion: reduce` the highlight still shows but does not animate.
  - `npm test`, `npm run typecheck` pass; e2e `live.pw.ts` still passes.
- Notes: events carry `nodeId` (core query.ts) and every node has a source `span` (B-049); map nodeId to
  span, draw with a CodeMirror decoration. Highlight colour from the design tokens.
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Started: 2026-12-12
- Sprint: 261212-calm-zinc · worker: 261212-zesty-tide · attempt: 1

### B-012 Wrap the studio in an Electron desktop shell  `P2`
- Added: 2026-12-12 · source: research brief, ADR-002
- Done when:
  - `npm run desktop:build` produces an unsigned macOS arm64 `.app` (signing is B-005); a Playwright
    `_electron` test launches the built app, types the B-008 pattern, presses Ctrl+Enter and sees
    `__creamDebug.scheduled > 0` and `level() > 0.01`.
  - The app's MIDI output list (desktop platform layer, B-011 contract) shows every CoreMIDI output; with
    the IAC Driver bus online in Audio MIDI Setup it lists "IAC Driver". If the bus is offline on this Mac,
    the report says so and a test with a stubbed `requestMIDIAccess` proves the list is wired.
  - An OSC bridge in the main process (clean-room, own OSC 1.0 encoder) sends `/creamymusic/test` to UDP
    127.0.0.1:57120; a test listener receives and decodes it byte for byte.
  - LLM calls go through the main process: a `llm:request` IPC channel proxies an HTTPS-style request;
    a test against a local stub server proves the renderer's request reaches it, and the renderer's CSP
    `connect-src` blocks direct calls to any provider origin.
  - Security baseline: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, a preload with
    a typed `contextBridge` API only; checked by a unit test that reads the BrowserWindow options.
  - `docs/desktop.md` records the measured `.app` size and the Electron version; `npm run licences` passes
    (Electron MIT, no GPL/AGPL/LGPL).
- Notes: write the OSC bridge clean-room, not from Strudel's `server.js`. The old "300 MB vs 60 MB" figure
  has no source (ADR-002). New package `packages/desktop`.
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Started: 2026-12-12
- Sprint: 261212-calm-zinc · worker: 261212-calm-bluff · attempt: 1

### B-071 Make the playback e2e test reliable under load  `P3`
- Added: 2026-12-12 · source: sprint 261212-crisp-tide review
- Done when:
  - live.pw.ts "Ctrl+Enter plays" measures its 2 s window from the first scheduled event's audio time
    (not from the key press) and still asserts 8 onsets at 1 cps, so the B-008 criterion keeps its meaning.
  - 10 full `npm run test:e2e` runs in a row pass (all three browsers), each while another full
    `npm run test:e2e` runs at the same time on a second port (`STUDIO_PORT`); the log of the runs is kept
    in the report.
  - No other test's timeout is raised to get there.
- Notes: at 1 cps "bd hh sd hh" makes exactly 8 events in 2 s, so the old criterion sat on the edge; under
  load it saw 7. The port half is done: Playwright reads `STUDIO_PORT` (B-016).
- Promoted: 2026-12-12 · by: sprint
- Started: 2026-12-12
- Sprint: 261212-calm-zinc · worker: 261212-strong-bison · attempt: 1

## Ready

### B-003 Create the public repo CoachSteff/creamymusic and push  `P2`
- Added: 2026-12-12 · source: Steff (CoachSteff, 12 Dec 2026)
- Done when:
  - `gh repo view CoachSteff/creamymusic` shows the repo as public.
  - This repo has it as `origin`, and `main` is pushed.
  - Tabletop can read `BACKLOG.md` from it.
- Notes: Steff chose the owner and the name (Creamymusic, 12 Dec 2026). Push only after B-006, B-054 and B-062, so the first public commit carries the
  licence and the clean-room rule.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-051 Build the headless renderer  `P2`
- Added: 2026-12-12 · source: ADR-001
- Done when:
  - `npx cream render song.json --cycles 4 -o out.wav` writes a WAV in Node, and the file holds the expected
    duration and is not silent.
  - The same API renders in a browser `OfflineAudioContext`.
  - Both report render time for `npm run bench`.
- Notes: this replaces B-024. The MIR loop (B-029), the agent eval (B-028) and agents working without a
  browser all depend on it.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-002 License and open the design system  `P2`
- Added: 2026-12-12 · source: Steff (yes to an open licence, 12 Dec 2026)
- Done when:
  - CS-Workx/ui-design-system has an MIT `LICENSE` file, and `package.json` says `"license": "MIT"`.
  - A fresh clone with no GitHub login installs it: `npm i github:CS-Workx/ui-design-system` succeeds.
- Notes:
  - This work happens in that repo, following its own backlog.
  - Making the repo public is the step that removes the need for a login.
  - The fonts are believed to be OFL, which still needs checking.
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

### B-020 Add the benchmark harness for the PRD targets  `P2`
- Added: 2026-12-12 · source: PRD section 6
- Done when:
  - `npm run bench` in headless Chromium and in Node prints p50 and p95 for parse time (target 15 ms),
    scheduler tick time (target 5 ms) and render plus MIR per 4 cycles (target 200 ms).
  - It prints a pass or fail per target, and writes the results to `bench/results.json`.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-025 Build the analysis layer: the tree plus Meyda  `P2`
- Added: 2026-12-12 · source: research brief; route chosen by Steff on 12 Dec 2026
- Done when:
  - `packages/mir-analyzer` returns key and scale, note density, onset positions and register straight from
    the tree, without audio. Vitest checks it against 24 patterns in known keys, and every key matches.
  - From a rendered buffer (B-051) it returns RMS, peak, spectral centroid, spectral rolloff and 24-band
    loudness through Meyda (MIT, pinned).
  - `npm run bench` shows analysis plus render under 200 ms per 4 cycles.
- Notes:
  - No Essentia here; Essentia is B-055.
  - Key detection from audio for imported samples is not needed until B-055.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-022 Build the bi-directional step sequencer  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  - For 30 grid patterns, going from tree to grid and back gives identical events over 4 cycles.
  - A grid click applies one B-048 operation, and the code view updates within one frame.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-023 Build the bi-directional piano roll  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  - The same round trip as B-022 holds for 30 note patterns.
  - Dragging a note updates the code.
  - The velocity lane writes `velocity` or `gain`.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-026 Build the agent tool harness and provider adapters  `P3`
- Added: 2026-12-12 · source: PRD section 3, ADR-001
- Done when:
  - The tools work on node IDs: get tree, apply operation, render, play, stop, set tempo, list samples,
    explain events. They are generated from the B-048 schema as JSON schemas.
  - Contract tests with recorded fixtures pass for OpenAI, Azure OpenAI, Anthropic and OpenAI-compatible
    endpoints (LM Studio, Ollama).
  - `MAX_STEPS` can be configured.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-052 Expose Cream to outside agents over MCP  `P3`
- Added: 2026-12-12 · source: Steff ("more efficient for AI agents")
- Done when:
  - `npx cream mcp` starts an MCP server with the B-026 tools and a headless render (B-051).
  - Claude Code connects to it, writes a 4-cycle pattern by tree operations and renders a WAV.
  - The test is recorded in the item.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-027 Generate the function allow-list and validator  `P3`
- Added: 2026-12-12 · source: PRD risk "hallucination"
- Done when:
  - A script builds the allow-list from the B-048 schema.
  - The validator rejects 10 invented function names with a readable error and accepts every example in
    `docs/` and the B-053 suite.
  - The script runs in `npm test`.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-028 Build the agent eval set  `P3`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when:
  - `eval/prompts.json` holds 30 prompts, each with machine-checkable constraints (key, RMS range, onset
    density, centroid direction).
  - `npm run eval` reports the pass rate, the iterations used, the invalid operations and the tokens spent
    per provider.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-029 Build the closed verification loop with hot-swap  `P3`
- Added: 2026-12-12 · source: PRD section 3
- Done when:
  - On the B-028 eval set, no candidate that fails validation reaches the live player.
  - Each accepted edit creates an undo snapshot.
  - Playback never stops during a swap, verified by continuous scheduling in a Playwright test.
- Notes: depends on B-025, B-026, B-027 and B-051.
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
  - README, CONTRIBUTING (with the DCO sign-off and the clean-room rule), CODE_OF_CONDUCT and SECURITY.md
    exist.
  - A licence audit of production dependencies passes, allowing MIT, ISC, BSD, Apache-2.0 and OFL at runtime, plus MPL-2.0, CC-BY-4.0 and
    BlueOak-1.0.0 for build-time tools only (B-061), with no GPL, AGPL or LGPL, and its output is in `docs/third-party.md`.
  - The in-app About page shows the licence and the source URL.
- Notes: under MIT, a DCO is enough. A contributor licence agreement is not needed (ADR-006).
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-005 Sign and notarise the macOS desktop app  `P3`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when: `spctl --assess` accepts the built `.app` on a Mac that has never seen it.
- Notes: Steff has an Apple Developer ID (12 Dec 2026). Use Electron's notarisation tooling. Depends on B-012.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-033 Add the mixer with channel strips and meters  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  - Each track gets a strip with gain, pan, mute and solo, which write tree operations.
  - The meters (B-016) follow an AnalyserNode.
  - Muting one track in Playwright removes only its events.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-034 Add collaboration with Yjs and Hocuspocus  `P3`
- Added: 2026-12-12 · source: PRD section 5, ADR-004
- Done when:
  - Two Playwright browser contexts joined to one room converge on the same tree after concurrent edits.
  - p95 propagation is below 50 ms against a local Hocuspocus server.
  - `npx cream collab-server` starts a self-hosted server.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-035 Add the arrangement timeline  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  - Placing 3 clips on 2 tracks writes an arrangement node that plays them in order, verified by
    `query` over 8 cycles.
  - The playhead follows the transport.
- Promoted: 2026-12-12 · by: session 261212-light-elm

## Open

### B-072 Undo agent edits as tree operations  `P3`
- Added: 2026-12-12 · source: sprint 261212-calm-zinc, split from B-018
- Done when: (not yet defined) an agent's B-048 operations are undone as one step each, with the text re-derived from the tree.
- Checked: 2026-12-12

### B-063 Precompile the tree validator for a strict CSP  `P3`
- Added: 2026-12-12 · source: B-048 worker 261212-first-titanium
- Done when: (not yet defined) the studio runs under a CSP without `unsafe-eval` with schema validation intact.
- Checked: 2026-12-12, ajv uses `new Function` at runtime.

### B-036 Add a tracker view  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when: (not yet defined; follows B-048)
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
- Notes: start with a deterministic mapping from the two axes to tree operations, testable with `query`. A
  learned policy as in the paper is research, and needs its own item later.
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
  - The OSC bridge can be a separate package (`npx cream-osc`).
  - WebSerial works in Chromium and Electron, and in desktop Firefox since Firefox 151 (19 May 2026, per ADR-002).
  - Csound is LGPL. Check whether its WASM build can be loaded as a separate module without making Cream
    LGPL.
- Checked: 2026-12-12.

### B-045 Add a live spectrum and loudness panel  `P3`
- Added: 2026-12-12 · source: PRD section 3
- Done when: (not yet defined; follows B-025)
- Checked: 2026-12-12.

### B-055 Add Essentia as a separate analyser, if it is needed  `P3`
- Added: 2026-12-12 · source: Steff, follows the recommendation of 12 Dec 2026
- Done when: (not yet defined; only if B-025 falls short, for example on the key of imported samples)
- Notes:
  - It is a separate AGPL program in its own repo. Cream calls it with audio in and JSON out, and never
    links it.
  - Ask UPF about a commercial licence first.
  - Essentia's models are CC BY-NC-ND.
- Checked: 2026-12-12.

### B-056 Add continuous signals and modulation as tree nodes  `P3`
- Added: 2026-12-12 · source: B-009 traceability (session 261212-quiet-pulsar), `docs/prd.md` section 10
- Done when: (not yet defined)
- Notes: LFOs, perlin noise and `range`, as in the original PRD (`bmod`).
- Checked: 2026-12-12.

### B-057 Add tonal nodes: scales, modes and chord voicings  `P3`
- Added: 2026-12-12 · source: B-009 traceability (session 261212-quiet-pulsar), `docs/prd.md` section 10
- Done when: (not yet defined)
- Notes: Valence control (B-039) needs them.
- Checked: 2026-12-12.

### B-058 Add additive synthesis to the audio engine  `P3`
- Added: 2026-12-12 · source: B-009 traceability (session 261212-quiet-pulsar), `docs/prd.md` section 10
- Done when: (not yet defined)
- Notes: In the original PRD, missing from B-050.
- Checked: 2026-12-12.

### B-059 Add loop regions and scene transitions to the timeline  `P3`
- Added: 2026-12-12 · source: B-009 traceability (session 261212-quiet-pulsar), `docs/prd.md` section 10
- Done when: (not yet defined)
- Notes: Missing from B-035.
- Checked: 2026-12-12.

### B-060 Define a text grammar for transforms outside the mini-notation string  `P3`
- Added: 2026-12-12 · source: B-009 traceability (session 261212-quiet-pulsar), `docs/prd.md` section 10
- Done when: (not yet defined)
- Notes: For example `fast`, `slow` and `every` applied to a pattern; the code surface beyond mini-notation.
- Checked: 2026-12-12.

### B-069 Check nested alternation inside a weighted `<>`  `P3`
- Added: 2026-12-12 · source: B-049 worker 261212-pearl-glacier
- Done when: (not yet defined) behaviour cases from the docs or REPL for a `<>` with `@n` that contains another `<>`.
- Notes: a weighted `<>` becomes a slowed weighted seq, so an inner `<>` may advance differently than in a plain
  alternate. No B-053 case covers it.
- Checked: 2026-12-12

### B-070 Support patterned arguments such as `a*<2 3>` and `(3,8,<0 2>)`  `P3`
- Added: 2026-12-12 · source: B-049 hand-back
- Done when: (not yet defined) the parser accepts patterned arguments to `*`, `/`, `!` and Euclid, with behaviour
  cases from the public docs.
- Checked: 2026-12-12

## Blocked

### B-041 Deploy the hosted web app to creamymusic.coachsteff.live  `P2`
- Added: 2026-12-12 · source: Steff (hosted web app; address chosen 12 Dec 2026)
- Done when:
  - https://creamymusic.coachsteff.live serves the studio.
  - The headers include COOP/COEP (`credentialless`) and a CSP.
  - `crossOriginIsolated` is true in Chrome.
  - The footer source link resolves.
- Waiting on: Steff. May Cream go live once B-008 and B-017 pass? A deploy is outward-facing.
- Notes: hostinger-web with Caddy, as for Dayshade. The coachsteff.live DNS wildcard already covers the
  address.
- Checked: 2026-12-12.

### B-042 Publish the first public release  `P3`
- Added: 2026-12-12 · source: Steff (free open-source repo)
- Done when: a tagged v0.1.0 on CoachSteff/creamymusic has signed macOS build artifacts and release notes.
- Waiting on: Steff. May v0.1.0 be published once B-003, B-005 and B-032 are done?
- Checked: 2026-12-12.

## Done

### B-015 Build an Astryx theme from the CS-Workx tokens  `P2`
- Done: 2026-12-12 · evidence (lead re-run on main after merge): [1] `npm view @astryxdesign/core` 0.7.23 MIT, pinned
  exactly; peer @stylexjs/stylex 0.19.2 MIT; fonts @fontsource-variable/inter and fraunces 5.3.2 (OFL) · [2]
  packages/ui-studio/specimen.html (second Vite entry, in the build) shows Slider h+v, TabList, DropdownMenu, Dialog,
  Tooltip, CommandPalette, Resizable in three themes; astryx-{light,dark,stage}.png committed, light viewed by the
  lead · [3] e2e/specimen.pw.ts: accent #00BFFF, Dialog on `--cm-surface`, menu on `--cm-raised`, Fraunces and Inter
  · [4] axe zero violations per theme excluding only the accepted brand pairs · [5] `npm test` 353/353, typecheck 0,
  licences 225/0 failing, design-check PASS, build ok, e2e 108/108 on the second run (first run: 1 live.pw.ts flake,
  B-071) · commits 908fdf2, a3e8542, b88b49e, merge on main · worker 261212-windy-tiger
- Notes: Astryx is themed with plain CSS variables in src/theme/astryx.css. Specimen bundle 700.8 kB JS (230.9 kB
  gzip) + 336.7 kB CSS (56.5 kB gzip), lazy chunks 140 kB; the studio's main entry does not load Astryx yet.

### B-016 Build the audio control kit: knob, fader, meter  `P2`
- Done: 2026-12-12 · evidence (lead re-run on main after merge): [1] Vitest dbToGain(0)=1, dbToGain(-6.0206)=0.5 within
  1e-6, gainToDb(0)=-Infinity, 61-value round trip, clamping · [2] Knob and Fader `role="slider"`, aria-valuetext
  "-6.0 dB", arrows, Shift fine step, Home/End, double-click reset, in Chromium, Firefox, WebKit · [3] canvas meter,
  peak hold 1500 ms then fall on a fake clock, clip latch · [4] packages/ui-studio/specimen.html; controls-{light,dark,
  stage}.png committed, dark viewed by the lead · [5] axe zero violations excluding only the accepted brand pairs ·
  [6] `npm test` 353/353, typecheck 0, licences 216/0 failing, design-check PASS, e2e 81 passed + 12 skipped
  screenshot runs; no new runtime dependency · commits 6f47667, 5098b32, dddd300, merge on main · worker 261212-apt-star
- Notes: Playwright takes `STUDIO_PORT` (default 4150), which covers half of B-071. specimen.html runs on the dev
  server only until B-015's multi-entry Vite config lands.

### B-008 Build the walking skeleton: code that plays  `P2`
- Done: 2026-12-12 · evidence (lead re-run on main after merging over B-017): [1] dev server on 4150 · [2] Chromium,
  Firefox, WebKit: Ctrl+Enter gives AudioContext `running` and >= 8 events in 2 s via `window.__creamDebug` (at 1 cps
  set through the hook; a second test checks 4 events at the PRD default of 0.5 cps) and output level > 0.01 · [3]
  Ctrl+. leaves 0 events and level 0 for 1 s · [4] `"bd [hh"` shows "Line 1, column 8" while the count keeps rising ·
  [5] `npm test` 341/341, typecheck 0, licences 216/0 failing, build ok, e2e 60/60 · new deps @codemirror/state 6.7.6,
  view 6.44.3, commands 6.11.2 (MIT, pinned) · commit 1072bc1, merge on main · worker 261212-ready-quasar
- Notes: the first full e2e run on the merge had 1 Firefox failure in live.pw.ts while three other workers were
  running; 12/12 on repeat and 60/60 on a second full run (B-071). The editor falls back to the design.md mono
  stack because tokens.css has no `--cm-font-mono` yet.

### B-017 Build the docked studio layout  `P2`
- Done: 2026-12-12 · evidence (lead re-run on branch b017): [1]-[6] `npx playwright test` 48/48 in Chromium, Firefox and
  WebKit (first load code + agent only, View toggles, separator drag >= 50 px, reload keeps panels within 1 px, theme
  class survives reload, footer credit and source link, axe zero violations excluding only design-check's accepted
  pairs); docs/design/studio-{light,dark,stage}.png viewed by the lead · [7] `npm test` 333/333, typecheck 0,
  licences 204/0 failing, design-check PASS; only new dependency @axe-core/playwright 4.14.1 (dev, MPL-2.0) · commits
  a90ece1, 1d2e2d9, merge on main · worker 261212-smart-sand
- Notes: B-008's editor mounts with `<App editor={...} />` into `[data-slot="editor"]`. Parallel e2e runs collide on
  port 4150 because the config sets `reuseExistingServer: false` with a fixed port.

### B-068 Match Strudel's Euclid rotation convention  `P2`
- Done: 2026-12-12 · evidence (lead re-run on merged main): [1] ADR-009 with all six ADR-001 headings, cites Steff's
  18:38 decision and 47 REPL observations · [2] only euc-03 to euc-05, euc-07, euc-10 changed expected values (checked
  by diffing against main), 11 new REPL-cited cases euc-13 to euc-23 · [3] test 329/329, no expected fails, 23 Euclid
  cases pass · [4] typecheck, licences (202, 0 failing), bench p95 0.20 ms exit 0 · commit 5759d86, merge on main
- Notes: base pattern is Bjorklund without a forced first fold, r rotates right; when |r| >= n Strudel does not
  rotate at all, recorded in ADR-009. k > n and negative k are still rejected by the parser. Worker 261212-azure-wave.

### B-049 Build the mini-notation parser with source spans  `P2`
- Done: 2026-12-12 · evidence (lead re-run on merged main): [1] 13 operators parse to schema-valid trees with UTF-16
  spans, slice test per leaf · [2] 3 or more unit tests per operator, and all 67 B-053 cases pass (attempt 2 fixed
  elo-04, `@`/`_` inside `<>`) · [3] `npm run bench` p95 0.26 ms vs 15 ms · [4] MiniSyntaxError with line and column,
  11 malformed inputs · [5] test 318/318, typecheck, licences (202, 0 failing) exit 0 · commits e4aaece, 4d22c20,
  2c6a7f3, merges on main
- Notes: new core `degrade` node for "?". Patterned arguments (`a*<2 3>`) are not supported yet. Worker
  261212-pearl-glacier, 2 attempts.

### B-053 Build the mini-notation behaviour suite  `P2`
- Done: 2026-12-12 · evidence (lead re-run on branch and merged main): [1] 67 cases in 12 JSON files, at least 4 per
  operator, exact fractions over 2 cycles, each citing a doc URL; 57 of 62 deterministic cases also confirmed in the
  public REPL · [2] all 4 cited URLs answer 200 with `curl -sIL` · [3] runner in `npm test`, skips without a parser,
  stub proof in runner.test.ts; against parseMini 66/67 pass, elo-04 held as a known gap with `it.fails` · [4] clean-room
  grep finds nothing · [5] test 312 passed + 1 expected fail, typecheck exit 0 · commits 1169dbd, 4f80891, merge on main
- Notes: cases were committed before the worker opened the parser. 5 Euclid cases follow the Tidal doc (rotate
  left), where the Strudel REPL rotates right; each records the REPL result in `observed`. Worker 261212-vital-aurora.

### B-050 Build the audio engine: synths, sampler, effects  `P2`
- Done: 2026-12-12 · evidence (lead re-run on branch and merged main): [1] sine, saw, square, triangle, seeded noise,
  FM, sampler; ADSR, lpf/hpf with q, delay, reverb, gain, pan as event params · [2] Node WAV at 44.1 kHz and
  OfflineAudioContext AudioWorklet in pinned Chromium, 13/13 cases bit-identical (`npm run test:browser -w
  @creamymusic/audio-engine`) · [3] 13 golden files, worst case hpf -78.2 dB vs -60 · [4] additive band-limited
  oscillators, about -130 dB aliasing at 5 kHz · [5] test 240/240, typecheck, licences (202, 0 failing) exit 0
  · commits a4ba3ef, 216b9ba, merge on main
- Notes: additive oscillators cost about 400 harmonics at 55 Hz, a CPU risk for real-time polyphony (B-008).
  Delay and reverb are shared send buses. Worker 261212-zesty-eagle.

### B-011 Add the platform layer with capability detection  `P2`
- Done: 2026-12-12 · evidence (lead re-run on merged main): [1] midi, serial, osc, llm, storage with web impl, Vitest
  with fakes, 215/215 · [2] Playwright 1.66.0 pinned, Firefox and WebKit load from port 4150 with zero console errors
  · [3] WebKit shows "MIDI unavailable in this browser", Chromium and Firefox show "permission needed", one test,
  12/12 e2e · [4] SharedArrayBuffer only when crossOriginIsolated, fallback tested · [5] test, typecheck, licences
  (200 packages, 0 failing) exit 0 · commit e53cb41, merge on main
- Notes: the dev server sends no COOP/COEP headers yet, so the studio uses the fallback. Worker 261212-fresh-raven.

### B-067 Restore the CS-Workx colour scheme in the design spec  `P1`
- Done: 2026-12-12 · evidence: #00BFFF in all themes with white on fill and blue links, specimen PNGs viewed by the lead;
  grep for the B-066 shades finds only the history line (design.md 123); brand-options files removed, no options
  sections left; `node scripts/design-check.mjs` exit 0, 272 passed, brand pairs listed as accepted by Steff · commit
  acc86bc · worker 261212-zesty-lynx

### B-066 Switch the Creamymusic accent to #0088FF (light) and #0091FF (dark)  `P2`
- Done: 2026-12-12 · evidence: tokens.json `override` holds the pair with per-mode derived shades (hover #0572D1/#0579D1,
  soft #E6F3FF/#253A4B); grep for 00BFFF|24A0ED finds only the history note (design.md 245-247); "The accent" section
  tables every ratio; brand-options redone, PNGs viewed by the lead; `node scripts/design-check.mjs` 310 passed, 0 failed
  · commit 464e6c5 · worker 261212-high-crystal
- Notes: #0091FF is 2.87:1 on dark cards, so the dark playhead and focus edge are ink; stage-dark keeps blue.

### B-064 Keep the CS-Workx brand rules in the design spec  `P2`
- Done: 2026-12-12 · evidence: `docs/design.md` section on B-064: dark links restored to #00BFFF everywhere except dark
  cards (4.38:1); white on #00BFFF (2.12:1) and blue text on light (2.02:1) shown to fail, each with three options and
  ratios; `docs/design/brand-options.html` and PNG viewed by the lead; specimen PNGs updated; `node
  scripts/design-check.mjs` 307 passed, 0 failed · commit d864740 · worker 261212-calm-stream
- Notes: three choices wait on Steff (B-065).

### B-062 Rename the public brand to Creamymusic  `P1`
- Done: 2026-12-12 · evidence: Creamymusic section in `docs/research/name-check.md` (13 checks; class 9 conflict EUTM
  019319382, risk accepted by Steff); `docs/decisions/ADR-008-name-creamymusic.md` in ADR-001 format records name, scope,
  repo, address, reason and the accepted risk; `grep -rn "@cream/"` over the listed paths finds nothing; root
  `package.json` repository CoachSteff/creamymusic, homepage https://creamymusic.coachsteff.live; on main after merge
  `npm test` 76/76, typecheck 0, licences 0 failing; no change in `docs/source/` or the B-010 section · commits 3e8bab5,
  7b7567b, 733bcd2 · worker 261212-prime-prairie
- Notes: Benelux (BOIP via TMview) still unsearched. Ports comment in vite.config.ts keeps "cream" to match PORTS.md.

### B-014 Write the Cream design spec  `P2`
- Done: 2026-12-12 · evidence: `docs/design.md` defines light, dark and stage-dark (page #1D1D1D), dense mode, mono stack,
  8 track colours and meter colours with the reason; every token names its CS-Workx source (`docs/design/tokens.json`);
  `docs/design/specimen.html` shows all three themes, PNG per theme beside it, viewed by the lead; `node
  scripts/design-check.mjs` 283 passed, 0 failed, saved in `docs/design/contrast.txt`; notebook-versus-DAW section
  present · commit 22d382f · worker 261212-calm-stream
- Notes: to pass AA it departs from three CS-Workx habits: ink, not white, on the #00BFFF fill; no blue text in light
  (links are underlined ink); dark links #26C8FE. The in-repo check replaces ui-design-system's check.mjs, which reads
  only its own repo. Uses the name Creamymusic, which B-062 may still change.

### B-048 Define the pattern tree schema  `P2`
- Done: 2026-12-12 · evidence: `packages/core/schema/pattern-tree.v1.json`, `$id` .../pattern-tree/v1, validated as 2020-12 by
  Ajv2020 in the tests; insert, replace, set-param, move, delete in `src/ops.ts`; `npx vitest run packages/core` 62/62
  (valid ops keep tree valid and untargeted ids, 31 invalid cases name nodeId and field, 8-cycle round trip); on main
  after merge `npm test` 76/76, typecheck 0, `npm run licences` 197/0 failing; new dep ajv 8.20.0 (MIT) · commit f4a2034,
  merge 6c7bd02 · worker 261212-first-titanium
- Notes: ajv compiles with `new Function`; a strict CSP without unsafe-eval needs ajv standalone code (see B-063).

### B-061 Apply the build-time licence rule  `P2`
- Done: 2026-12-12 · evidence: CONTRIBUTING.md and ADR-006 state the rule; `npm run licences` lists 192 packages, exit 0 on main
  (lightningcss x12, caniuse-lite, graceful-fs as dev/ok); exits 1 on the mpl-runtime, gpl-dev, lgpl and no-licence
  fixtures, 0 on pass; scope from the lockfile `dev` flag only (`devOptional` counts as runtime); `npm test` 15/15 ·
  commit e12d1c5, merge f1820a4 · worker 261212-bold-cliff

### B-010 Check the name Cream for conflicts  `P2`
- Done: 2026-12-12 · evidence, checked by the sprint lead on b010:
  - `docs/research/name-check.md`: 12 rows (EUIPO eSearch plus for classes 9 and 42, USPTO 009 and 042, npm package,
    npm scope, GitHub, Mac App Store), each with a URL, the date 2026-12-12 and a verdict. TMview and Benelux were
    not searched directly, as the file says. The EUIPO rows were read by the worker; the lead could not re-open
    them from the shell.
  - npm re-run by the lead: `npm view cream` gives 0.0.26; the `@cream` org endpoint answers `{}` (it exists);
    `@cream-music` answers "Scope not found" for both org and user.
  - Ends with the verdict STOP for "Cream" alone as the brand, with `@cream-music` as the fallback scope, plus a
    not-legal-advice line.
  - Commit 8c15294, merged into main. Worker: 261212-snug-ivy.
### B-047 Spike: an agent-first pattern core of our own  `P1`
- Done: 2026-12-12 · evidence, re-run by the sprint lead on a fresh clone of b047:
  - `spikes/pattern-core/src/tree.ts`: typed JSON tree with node ids; seq, stack, alternate, euclid, fast, slow,
    every, rev; mini subset in `src/mini.ts`. Worker attests clean-room inputs only (public docs, Toussaint 2005).
  - Times are BigInt rationals; a test checks exact 1/3 steps over 3000 cycles.
  - `npm install && npm test`: 61/61 pass; 24 cited mini-notation cases over 4 cycles.
  - The split-invariance suite passes (1-cycle, 1/3 and 3/7 slices).
  - `npm run render`: 8.000000 s against 8 s expected, off by 0.000 ms; RMS -18.04 dBFS; PASS.
  - `grep -ri strudel package-lock.json` exit 1; `npm run licences`: 115 packages, all MIT, Apache-2.0, ISC or BSD.
  - `docs/research/own-engine.md`: 690 lines of src, about 0.3 agent hours, verdict "ADR-001 holds".
  - Commit a947f83, merged into main. Worker: 261212-light-dolphin.
### B-009 Rewrite the PRD for our own engine  `P2`
- Done: 2026-12-12 · evidence, re-run by the sprint lead on b009:
  - `docs/prd.md` (592 lines): section 3.1 lists the seven B-006 packages, 3.2 the pipeline, 3.6 the scheduler
    targets measured by B-020, 4.1 the agent tools on node IDs.
  - Section 9.3 keeps the research facts with URLs; all 23 distinct URLs answer 200 with `curl -sIL`, except
    cream.coachsteff.live, which is not deployed yet (B-041).
  - Section 10 traces 59 original requirements; `comm -23` of cited IDs against `BACKLOG.md` prints nothing.
  - `@strudel` and `superdough` only on lines 503, 504, 527 (traceability) and 577–578 (change log).
  - Ends with a change log; `git diff main...b009 -- docs/source` is empty.
  - Commit dd1ce51, merged into main. Worker: 261212-quiet-pulsar.
### B-006 Set up the monorepo skeleton  `P1`
- Done: 2026-12-12 · evidence, re-run by the sprint lead on a fresh clone of b006:
  - `npm ci && npm run typecheck && npm test` exit 0, 7/7 tests; lockfile committed, `engines.node` `>=22`.
  - `packages/` holds exactly the seven, each `@cream/<name>` and MIT.
  - `LICENSE` is MIT, "Copyright (c) 2026 Steff Vanhaverbeke"; root licence MIT.
  - README names cream.coachsteff.live and CoachSteff/cream; `AGENTS.md` pointers only; `CLAUDE.md` points to it.
  - PORTS.md line 54 claims 4150–4159; `npm ls --all | grep -c strudel` = 0; workspaces `packages/*` only.
  - Commit 76de0d7, merged into main. Worker: 261212-sleek-brook.
### B-054 Write the clean-room protocol  `P1`
- Done: 2026-12-12 · evidence:
  - `docs/clean-room.md` lists the allowed and forbidden inputs and the separation of sessions.
  - It is linked from `AGENTS.md` and `CONTRIBUTING.md`.
  - `ls /tmp/strudel-src` shows no such directory.

### B-046 Decide: build on Strudel or build our own engine  `P1`
- Done: 2026-12-12 · evidence: Steff chose our own engine (12 Dec 2026); recorded in
  `docs/decisions/ADR-001-own-engine.md`; the affected items B-006, B-008, B-009, B-013, B-019, B-027 and
  B-032 are updated, and B-021 and B-024 are merged.

## Dropped

### B-065 Choose the brand options for the design spec  `P2`
- Dropped: 2026-12-12 · why: Steff restored the CS-Workx colour scheme as written (B-067); no options to choose.

### B-001 Confirm that the hosted edition is fully open source  `P2`
- Dropped: 2026-12-12 · why: moot after ADR-001. Steff chose MIT (12 Dec 2026), so the hosted edition may
  keep private additions (ADR-006, B-007).

### B-004 Choose the address of the hosted app  `P2`
- Dropped: 2026-12-12 · why: answered (cream.coachsteff.live), and merged into B-006 (README) and B-041.

### B-021 Spike: define the GUI-editable code subset  `P2`
- Dropped: 2026-12-12 · why: merged into B-048. With the tree as the source of truth, every node can be
  edited.

### B-024 Spike: render superdough offline  `P2`
- Dropped: 2026-12-12 · why: merged into B-051. Cream no longer uses superdough.
