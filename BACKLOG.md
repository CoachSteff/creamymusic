---
title: Backlog — cream
project: cream
next_id: 251
last_groomed: 2026-12-12
---

Built from `docs/source/prd.md`, `docs/source/documentation-and-instructions.md` and the research in
`docs/research/2026-12-12-backlog-brief.md`. Cream is a music coder with its own agent-first engine
(`docs/decisions/ADR-001-own-engine.md`). Its public name is Creamymusic (B-062). It ships as a hosted web app at creamymusic.coachsteff.live, a
desktop app, and a public MIT repository at CoachSteff/creamymusic, all from one codebase.

## Doing

### B-094 Give each e2e run its own build folder  `P3`
- Added: 2026-12-12 · source: B-089 worker 261212-clear-channel
- Done when:
  1. build-for-csp.ts (Playwright globalSetup) builds into a folder named after STUDIO_PORT (for example
     dist-e2e-4152/, git-ignored), and csp.pw.ts serves that folder.
  2. Two full `npm run test:e2e` runs in one worktree on two ports, started 10 s apart, both pass.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Notes: sharpened in sprint 261213-light-coast (sprint 19). Expert gap: also clean up: the folder is per port so parallel runs never share files, and dist-e2e-*/ is git-ignored. Primary: packages/ui-studio/e2e/build-for-csp.ts, csp.pw.ts, playwright.config. Extra criterion: `git status` is clean after both runs. Every worker runs the FULL `STUDIO_PORT=<its port> npm run test:e2e` on its branch before hand-back, not only its own spec (B-182 broke tabs.pw.ts that way).
- Started: 2026-12-13
- Sprint: 261213-light-coast · worker: 261213-clear-sparrow · attempt: 1

## Ready

### B-221 Mark a parse error at its place in the code  `P3`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-21), lead 8 261213-fleet-trail
- Done when:
  1. A parse error marks its line and column in the editor, and while it stands the status says the last good code plays on (Playwright, 3 browsers, axe 0).
- Carried: 2026-12-13 · lead 9 261213-pure-blossom: worker 261213-vast-gorge stopped with no commit when the app restarted; P3, after the demo.

### B-238 Give each tab one track colour across the roll, mixer and Arrange  `P3`
- Added: 2026-12-13 · source: B-222 worker 261213-plain-quartz; needs Steff's call
- Done when:
  1. Steff has chosen what a track colour belongs to (a layer within a tab, as the mixer and roll do now, or a tab, as Arrange's clips suggest), and the roll, mixer and Arrange follow that one rule: the starter song's Bass notes in the roll match its Arrange clip colour (Playwright, 3 browsers).
- Decided: 2026-12-13 16:05 · Steff (a), via orchestrator 261213-mild-ravine: one tab keeps one colour in every view (roll, mixer, Arrange). Do it after the 14 Dec demo, not before.

### B-239 Name the layer in the roll's note labels when a pattern has several  `P4`
- Added: 2026-12-13 · source: B-222 worker 261213-plain-quartz
- Done when:
  1. In a pattern of two or more layers, a roll note's accessible name says which layer it is in, beside its track colour (design principle 4); one-layer patterns keep today's names, and the polymeter specs still pass.

### B-236 Give the link button one base rule with explicit variants  `P4`
- Added: 2026-12-13 · source: B-230 worker 261213-gentle-cloud
- Done when:
  1. layout.css defines .cm-link-button once, as a base rule, with named variants for the footer and About in place of a later rule that overrides it; screenshots of the footer and About are unchanged; design-check PASS.

### B-234 Give a clicked arrangement clip the keys in Safari  `P3`
- Added: 2026-12-13 · source: B-219 hand-back (candidate D), lead 8 261213-fleet-trail
- Done when:
  1. In webkit, a click on a clip in the Arrange view focuses it, so Alt+Left/Right then moves it, as in chromium (Playwright, 3 browsers, with no explicit focus call in the spec).

### B-217 Put a clicked piano-roll note into the layer the user means  `P3`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-10), lead 8 261213-fleet-trail
- Done when:
  1. A note added by click goes into the layer of the nearest note at that step (or a layer the user picked), and the notice under the roll names the layer; with `"c3 e3 g3 b3, c2 ~ g2 ~"` a click at g3 step 2 lands in the first layer (vitest plus Playwright, 3 browsers).

### B-226 Tell the visitor how to allow MIDI when the browser refuses it  `P3`
- Added: 2026-12-13 · source: B-209 audit F-25, B-210 worker 261213-onyx-nova
- Done when:
  1. When MIDI access is denied, About's MIDI outputs and the keyboard's MIDI input say in one plain sentence how to allow MIDI for this site in the browser, next to Restart MIDI (Playwright with a stubbed denial, 3 browsers, axe 0).

### B-229 Share the space fairly when every panel is open  `P3`
- Added: 2026-12-13 · source: B-215 worker 261213-ready-coral-2
- Done when:
  1. With every panel open at 1440x900, no docked panel is below 120 px while the mixer keeps 272 px; the mixer shrinks first or the total is capped (Playwright measure, 3 browsers).

### B-223 Set New arrangement apart from the clip form  `P3`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-28), lead 8 261213-fleet-trail
- Done when:
  1. Inside an arrangement, New arrangement sits apart from the clip form (its own row or a menu), and Place clip and New arrangement are never adjacent (Playwright, axe 0).

- Review gpt-6.2-astra (261213-calm-cove, 51922e1): FAIL on Done-when 2 only (two parallel full runs 766/4 and 769/1, all WebKit mixer.pw.ts:64 and solo-move.pw.ts flakes, not the build folder; confirmed by the lead), 0 defects in the diff, probes 3/3. Done-when 1 met. Waiting on B-192, then the parallel pair is re-run on b094 rebased on it.
- Status 13 Dec 10:59: b094 has main merged in (d85dc6d, so B-192 is included). The lead's parallel pair on 4155/4156 was aborted on Steff's stop order (random sounds on her Mac); not re-run. Next: re-run Done-when 2 only when Steff allows test runs again.

### B-118 Give the canvas view shortcuts a fallback that browsers do not reserve  `P3`
- Added: 2026-12-13 · source: B-076 worker 261212-nimble-sand (Cmd/Ctrl+1..9 switch browser tabs in Chrome and Firefox on the hosted web app)
- Done when:
  1. In a real Chrome and Safari (not Playwright's), the view shortcuts work on the hosted build: either Cmd/Ctrl+1..9 reaches the page or an Alt+1..9 fallback is added and shown in the control's tooltip; the result per browser is recorded in the item.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath

- Checked: 2026-12-13 · B-209 audit F-33 confirms it; docs/demo.md tells Steff to click the view switcher instead.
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

### B-005 Sign and notarise the macOS desktop app  `P3`
- Added: 2026-12-12 · source: session 261212-light-elm
- Done when: `spctl --assess` accepts the built `.app` on a Mac that has never seen it.
- Notes: Steff has an Apple Developer ID (12 Dec 2026). Use Electron's notarisation tooling. Depends on B-012.
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Notes: also flip the Electron fuses (RunAsNode, inspect args off); B-012 left them at defaults because Playwright needs --inspect.

### B-034 Add collaboration with Yjs and Hocuspocus  `P3`
- Added: 2026-12-12 · source: PRD section 5, ADR-004
- Done when:
  - Two Playwright browser contexts joined to one room converge on the same tree after concurrent edits.
  - p95 propagation is below 50 ms against a local Hocuspocus server.
  - `npx cream collab-server` starts a self-hosted server.
- Promoted: 2026-12-12 · by: session 261212-light-elm

### B-082 Update the PRD's JSON examples to pattern tree schema v1  `P3`
- Added: 2026-12-12 · source: B-027 worker 261212-nimble-stream
- Done when:
  1. Every JSON pattern example in `docs/prd.md` uses the B-048 v1 shape, and a vitest test extracts each fenced JSON
     block that has a `root` field and runs `validateDocument` on it with zero issues (count above 0).
  2. `validateNames` reports zero issues on the same blocks.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz

### B-083 Suggest synonyms for invented names in the allow-list validator  `P3`
- Added: 2026-12-12 · source: B-027 worker 261212-nimble-stream
- Done when:
  1. An alias table in packages/core maps common agent guesses to allowed names (at least sound to atom, sequence to
     seq, remove to delete, and ten more taken from the B-028 eval runs or the PRD vocabulary).
  2. `validateNames` prefers an alias over edit distance, and a vitest test asserts the suggestion for each alias.
  3. The allow-list staleness test still passes.
- Notes: most useful once B-026 feeds agent output through `validateNames`.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Notes (2026-12-12, B-026 worker 261212-vivid-dove): `closest()` suggests "span" for an atom param named "sound"; the alias should give "value".

### B-092 Replace Meyda's runtime footprint with a small own FFT, if it stays lean  `P3`
- Added: 2026-12-12 · source: B-025 worker 261212-bright-hawk
- Done when:
  1. analyseBuffer computes centroid, rolloff and 24-band loudness without Meyda, and the B-025 synthetic-signal tests
     pass unchanged, with the loudness bands within 0.5 dB of Meyda 5.6.3 on 5 rendered fixtures.
  2. `npm run licences` shows the runtime package count dropping by the Meyda tree (about 30 entries today:
     @rollup/plugin-node-resolve, node-getopt and wav arrive as runtime dependencies).
- Notes: optional; only worth doing if the own code stays under about 300 lines.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz

### B-101 Support Azure Entra ID sign-in for Azure OpenAI  `P3`
- Added: 2026-12-12 · source: B-026 worker 261212-vivid-dove
- Done when:
  1. The Azure provider accepts a bearer token as well as the api-key header, chosen per connection, and the token
     only reaches the Azure resource hosts `llmUrl` allows (contract test with a recorded fixture citing the Azure doc).
  2. No token is stored outside the platform's key storage (B-030, B-074).
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz

### B-140 Keep a run's partial edits undoable after "Undo close" of its tab  `P4`
- Added: 2026-12-13 · source: B-135 worker 261213-windy-opal (close the run's tab mid-run, then "Undo close": the reopened tab holds the agent's partial edits outside its undo history)
- Done when:
  1. After closing the run's tab mid-run and undoing the close, one undo in the reopened tab removes the agent's partial edits, and a new tab that reuses the id is never written to (vitest).
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon

### B-144 Keep only the last 20 e2e run folders  `P4`
- Added: 2026-12-13 · source: B-100 worker 261212-windy-zinc (packages/ui-studio/e2e-report/runs/ grows by one folder per run; 40 after one night)
- Done when:
  1. Starting a web e2e run leaves at most 20 folders in e2e-report/runs/, deleting the oldest first, and never deletes the folder of a run in progress (vitest on the pruning function, or a check in globalSetup).
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon

### B-146 Time only the decode, not the Worker's start-up  `P4`
- Added: 2026-12-13 · source: B-145 worker 261213-neat-whale (the hang bound counts from Worker creation, so a module fetch slower than about 10 s under extreme load sends the decode to the page and decode-cost.pw.ts test 1 fails on worker=true)
- Done when:
  1. The decode Worker posts a "started" message once its module has loaded; the byte-derived part of the bound counts from that message, and a separate, named start-up bound covers a Worker that never starts (vitest with fake timers for both bounds).
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon

### B-150 Use the peak helpers in the desktop play test  `P4`
- Added: 2026-12-13 · source: B-133 worker 261213-still-cobalt (desktop/e2e/play.pw.ts still waits for sound inline)
- Done when:
  1. desktop/e2e/play.pw.ts waits for the first event and reads `worklet().peak` as the web specs do since B-133, and `npm run test:desktop` passes 9/9 (built and run in the item's own worktree).
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon

### B-153 Swap the playing pattern when the agent edits a hidden run tab  `P4`
- Added: 2026-12-13 · source: B-141 worker 261213-azure-boulder (once the play tool plays a run's hidden tab, the agent's later edits to that tab do not reach the playing pattern)
- Done when:
  1. While the play tool plays tab A with tab B on screen, an agent edit to A swaps the playing pattern on the next cycle (`__creamDebug.playedEvents` follows A's new code), and B's Play button and code stay untouched (vitest and one Playwright test in 3 browsers, scripted LLM stub).

### B-154 Keep the sounding highlight free of LivePanel's refs  `P4`
- Added: 2026-12-13 · source: B-141 worker 261213-azure-boulder (soundingHighlight closes over LivePanel's playingCode and transport refs; stored EditorStates would read a dead panel's refs if LivePanel ever remounted, the B-139 failure class)
- Done when:
  1. The highlight extension finds its sources per view (a WeakMap or module source, as CodeEditor's handlers since B-139), and a vitest that remounts LivePanel with a kept EditorState shows the highlight still follows the new panel's transport.

### B-155 Settle the offline status when the service worker never becomes ready  `P4`
- Added: 2026-12-13 · source: B-142 worker 261213-azure-ember (ui-studio/src/offline.ts:25 awaits `navigator.serviceWorker.ready`, which never settles when registration silently does nothing, as under Playwright's serviceWorkers 'block'; `__creamOffline.state` then stays 'pending' forever)
- Done when:
  1. If the worker is not ready within a named bound, `__creamOffline.state` becomes 'unsupported' or 'failed' (the hand-back says which and why), with a vitest using fake timers; a ready worker still ends 'ready' (samples.pw.ts passes in 3 browsers).

### B-157 Keep grid, roll and agent edits within the 4096-step limit  `P4`
- Added: 2026-12-13 · source: B-099 worker 261213-coral-falcon (printMini and the grid/roll editors can build a sequence of more than MAX_STEPS steps; it prints but fails to parse back)
- Done when:
  1. An edit (grid, roll or agent apply_operation) that would give one sequence more than `MAX_STEPS` steps is refused with a readable reason and the code stays as it was (vitest in core or ui-studio), so every printed tree parses back.

### B-158 Bound euclid step counts and speed factors in the mini parser  `P4`
- Added: 2026-12-13 · source: B-099 worker 261213-coral-falcon (`a(1,100000000)` and `a*1e9` have no maximum; not yet checked whether a query then hangs or runs out of memory; gemini probe of B-099: nesting `[[a!64]!64]!64` builds 262,144 atoms while each sequence stays under MAX_STEPS)
- Done when:
  1. Measured first: the time and memory of parsing and of one cycle's query for `a(1,100000000)`, `a*1e9` and `[[a!64]!64]!64` are recorded in the item. If either exceeds 50 ms or 50 MB, a named maximum throws MiniSyntaxError with line and column (vitest), and the B-053 suite passes unchanged.

### B-159 Keep "Undo close" in step with the per-song closed-tabs stack  `P4`
- Added: 2026-12-13 · source: B-112 worker 261213-bold-dolphin (the "Undo close" notice lives per EditorTabs mount, so it vanishes on a song switch while Ctrl+Shift+T still reopens; a deleted song's stack stays in memory until reload)
- Done when:
  1. After switching songs A, B, A, the "Undo close" notice for A's last closed tab is shown again, or the notice is documented as intentionally one-shot in the hand-back (Playwright, 3 browsers); deleting a song drops its ClosedTabs stack (vitest).

### B-161 Respond to pitch bend and the mod wheel on MIDI input  `P4`
- Added: 2026-12-13 · source: B-125 worker 261213-tall-glacier (parseMidi now reads control changes but pitch bend and CC1 do nothing)
- Done when:
  1. Pitch bend moves sounding keyboard notes by up to +/-2 semitones and CC1 maps to a documented parameter, with a vitest on the parsing and a fake-MIDI Playwright test that sees the change in the worklet (3 browsers).

### B-165 Let keyboard users add a note in the piano roll  `P4`
- Added: 2026-12-13 · source: B-103 worker 261213-wise-aspen (empty cells are aria-hidden and outside the Tab order, so only a pointer adds a note)
- Done when:
  1. A keyboard-only user can add a note at a chosen pitch and step (for example a focusable cursor cell moved with the arrows and Enter or Insert to add), as one B-048 operation, announced to screen readers (Playwright in 3 browsers, axe zero violations).

### B-166 Fix the roll's reasons for patterns it cannot show  `P4`
- Added: 2026-12-13 · source: B-103 worker 261213-wise-aspen
- Done when:
  1. A roll lane over 64 steps (for example `c3*65`) gets a reason that names the roll's real limit, not "the piano roll shows 4, 8 or 16" (grid.ts laneOf), vitest per reason.
  2. treeToRoll keeps a step's `?` (degrade) on the RollNote, so the roll view hatches it as the grid does (vitest round trip on 5 patterns with `?`).
  3. Rewriting a lane keeps a weighted rest (`~@2`) as written instead of splitting it into single rests (vitest).

### B-169 Drag songs in the library by touch  `P4`
- Added: 2026-12-13 · source: B-113 worker 261213-dynamic-fox (a touch drag scrolls and fires pointercancel)
- Done when:
  1. A touch drag reorders songs without scrolling the library, as B-088 does for tabs (Playwright with hasTouch, chromium real touch, webkit pointer events).

### B-171 Keep pitch labels in view, and give the grid a playhead  `P4`
- Added: 2026-12-13 · source: B-104 worker 261213-ready-coral
- Done when:
  1. In a horizontally scrolled roll, the pitch labels stay visible (a separate key column), and the step grid shows a playhead while the shown code plays, kept in view as the roll's is (Playwright, 3 browsers, rAF sampling); axe zero violations.
  2. A polymeter grid's column header numbers each row's own steps, or shows beats, instead of 1..LCM for every row (vitest on the header model).

### B-173 Add a deterministic look-ahead limiter on the master bus  `P4`
- Added: 2026-12-13 · source: B-081 note, carried by B-033
- Done when:
  1. A dense mix (8 layers at ^gain(1)) renders with a true peak at or below -1 dBFS and no added distortion below the threshold (offline render vitest: THD of a single sine below the threshold unchanged within 0.1 %); the golden renders below the threshold are unchanged.

### B-174 Tell the agent about the mixer nodes  `P4`
- Added: 2026-12-13 · source: B-033 worker 261213-sleek-cosmos (the schema and allow-list know ^gain, ^pan, ^mute and ^solo, the prompt does not)
- Done when:
  1. The agent can set a track's gain, pan, mute and solo, either through a dedicated tool or a documented apply_operation use in the tool description, vitest with the fake host; the recorded provider fixtures are not re-recorded (no paid runs), so any prompt change must leave their request bodies valid or wait for Steff.
- Notes (2026-12-13, Steff via orchestrator 261212-aware-canyon, 07:54): the mixer words ^gain, ^pan, ^mute and ^solo are approved as named; the naming hold is lifted and features may build on them.

### B-175 Give the agent a general MIDI control-change and program-change tool  `P4`
- Added: 2026-12-13 · source: B-164 worker 261213-focal-gold
- Done when:
  1. A send_midi_cc tool (controller 0..127, value 0..127, channel) and a send_midi_program tool send the right bytes to the chosen output, with the B-151 errors for unknown or unplugged ids (vitest with the fake MIDIAccess), and an e2e spec drives all-notes-off through the studio agent with the scripted stub.

### B-176 Edit a `?` over stacked layers, and say when a note leaves a `?` layer  `P4`
- Added: 2026-12-13 · source: B-136 worker 261213-broad-current
- Done when:
  1. `"[bd*4, hh*8]?"` opens editable with the `?` shown on every row and kept through edits (vitest round trip), and moving a roll note out of a `?` layer says in the status line that it no longer plays at random (Playwright, 3 browsers).

### B-178 Edit mixer nodes around a whole stack and inside a sped-up group  `P4`
- Added: 2026-12-13 · source: B-172 worker 261213-young-creek (`[bd*4, hh*8]^mute` and `bd^gain(0.5)*4` stay read-only; the second gives the misleading reason "A sped-up group…")
- Done when:
  1. `"[bd*4, hh*8]^mute"` opens editable with the mute shown on every row and kept through edits (vitest round trip), and `"bd^gain(0.5)*4"` either opens editable or gets a reason that names the mixer node (vitest per reason). No mixer word is renamed or added.
- Notes (2026-12-13, Steff via orchestrator 261212-aware-canyon, 07:54): the mixer words ^gain, ^pan, ^mute and ^solo are approved as named; the naming hold is lifted and features may build on them.

### B-179 Let Space and Enter work the Sustain button  `P4`
- Added: 2026-12-13 · source: B-160 worker 261213-proud-plateau (the button is out of the Tab order, but a screen reader in browse mode can still reach it, and Space/Enter do nothing)
- Done when:
  1. Space or Enter held on the focused Sustain button sustains like Shift until released, and its aria-pressed follows (Playwright in 3 browsers, axe zero violations).

### B-181 Report a sample root of exactly C4 when the manifest states one  `P4`
- Added: 2026-12-13 · source: B-163 worker 261213-agile-iron (BankIndex stores only roots other than 60, so an explicit `root: 60` is not shown or reported)
- Done when:
  1. A manifest file with `root: 60` shows "root C4" in the sample list and reports {midi: 60, note: "C4"} from list_samples, while a file with no root still shows none (vitest on decodeBank and sampleList; the bank.test.ts pin is updated with a Restated line).

### B-184 Keep keyboard focus when MIDI fails to start  `P4`
- Added: 2026-12-13 · source: B-167 worker 261213-swift-fountain (the clicked Connect MIDI input or Show MIDI outputs button disappears on failure and the focus is lost)
- Done when:
  1. After a stubbed failed start in the keyboard panel and in the MIDI outputs list, document.activeElement is the Restart MIDI button or the failure message, never body (Playwright in 3 browsers, axe zero violations).

### B-185 Run one Restart MIDI attempt at a time  `P4`
- Added: 2026-12-13 · source: Gemini review of B-167 (confirmed: Restart MIDI stays clickable while its fresh attempt runs, so repeated clicks queue attempts and can show the reload warning twice)
- Done when:
  1. While a Restart MIDI attempt is pending, the button is disabled or ignores clicks, and three quick clicks on a stubbed slow failure show the reload warning once, in both panels (Playwright in 3 browsers).

### B-186 Let a pattern pick the analogue kit for bd, sd, hh, oh and cp  `P4`
- Added: 2026-12-13 · source: B-090 worker 261213-silent-cascade (the kit is reachable only as an_bd ... an_cp)
- Done when:
  1. A documented bank choice (for example a `bank` param) plays the analogue kit for `bd sd hh oh cp` while the default stays the VCSL set, vitest on the voice lookup and a CLI render that differs between the two banks; clean-room applies.

### B-187 Group the instrument list's samples by pack  `P4`
- Added: 2026-12-13 · source: B-090 worker 261213-silent-cascade (the Samples group now has 11 entries)
- Done when:
  1. The keyboard panel's instrument list shows one group per sample pack, named from the manifest, with the B-163 root labels kept (Playwright in 3 browsers, axe zero violations).

### B-188 Add the third-party licence report check to the merge gate  `P4`
- Added: 2026-12-13 · source: B-032 worker 261213-young-sapphire
- Done when:
  1. The documented main gate in CONTRIBUTING.md runs `npm run third-party -- --check`, and a lockfile change without a regenerated docs/third-party.md makes it fail (shown once in the hand-back).

### B-189 Find why the agent.pw.ts B-139 test can time out in Firefox under load  `P4`
- Added: 2026-12-13 · source: B-182 worker 261213-true-crow (agent.pw.ts:216 hit its 30 s timeout once in Firefox while waiting on a `typeof ... === "function"` check; 4/4 on rerun)
- Done when:
  1. The cause is named in the item and the test waits on an app signal instead of polling for a function, with 20 repeats in Firefox passing (`--repeat-each=20 --project=firefox`), and no timeout raised.

### B-190 Decide whether moving a silent note may make it audible  `P4`
- Added: 2026-12-13 · source: B-183 worker 261213-clear-bear (a note in an unsoloed or muted lane, moved, may land in a heard lane and start sounding; B-177 keeps a silent grid row silent)
- Done when:
  1. A moved or lengthened note in a silent lane stays silent, as a grid row does, or the status line says it now plays; the choice is stated in the hand-back (vitest on moveNote and resizeNote, Playwright in 3 browsers).

### B-195 Let the agent render and explain an arrangement  `P4`
- Added: 2026-12-13 · source: B-035 worker 261213-alert-cherry (agent-brain render and explain_events query without a resolver, so an arrangement renders silent)
- Done when:
  1. The agent's render and explain_events on an arrangement resolve its clips' tabs and return their events (vitest with the fake host), with no fixture re-recorded.

### B-196 Resize clips by bars and move them between tracks  `P4`
- Added: 2026-12-13 · source: B-035 worker 261213-alert-cherry (out of scope for v1)
- Done when:
  1. A clip's length changes by whole bars by dragging its end or Shift+Alt+Left/Right, and a clip moves to another track by drag or Alt+Up/Down, each as one operation with overlaps refused (vitest and Playwright in 3 browsers, axe zero violations).

### B-197 Sort the third-party report the same way in every locale  `P4`
- Added: 2026-12-13 · source: B-032 review 2 (261213-first-boulder, gpt-6.2-astra), reproduced by lead 261213-light-coast
- Done when:
  1. `LANG=cs_CZ.UTF-8 LC_ALL=cs_CZ.UTF-8 npm run third-party -- --check` exits 0 on the unchanged lockfile (scripts/third-party.mjs:42 and :57 use localeCompare; use a fixed comparator), with a vitest case.

### B-198 Keep both licences when a local copy and a registry release share name and version  `P4`
- Added: 2026-12-13 · source: B-032 review 2 (261213-first-boulder, gpt-6.2-astra), reproduced by lead 261213-light-coast
- Done when:
  1. A lockfile with a build-only MPL-2.0 registry `widget@1.0.0` and a runtime MIT local `widget@1.0.0` renders both rows with their own licence and scope (scripts/third-party.mjs:55 dedupes on name and version only), vitest.

### B-199 Tell an out-of-range clip start from an overlap in the Arrange view  `P4`
- Added: 2026-12-13 · source: B-035 review 2 (261213-copper-gem, gpt-6.2-astra)
- Done when:
  1. Entering a start bar past the arrangement limit (MAX_BARS, ArrangeView.tsx:100,255) on an empty track says the bar is out of range, not that it overlaps, and the input caps at the limit (vitest and Playwright in 3 browsers).

### B-200 Keep each parallel e2e run's summary report  `P4`
- Added: 2026-12-13 · source: B-094 worker 261213-clear-sparrow
- Done when:
  1. Two parallel `npm run test:e2e` runs on two ports in one worktree each leave their own e2e-report results.json and html (for example e2e-report-<port>/), and the merge-gate docs point at the right one.

### B-201 Give each e2e dev server its own Vite deps cache  `P4`
- Added: 2026-12-13 · source: B-094 worker 261213-clear-sparrow (both servers run `vite --force` against one node_modules/.vite)
- Done when:
  1. The e2e dev server's cacheDir is per STUDIO_PORT, and two parallel full runs show no optimise-deps reload in either log.

### B-203 Let Play try again after the audio failed to start once  `P4`
- Added: 2026-12-13 · source: B-192 review (261213-wise-reed)
- Done when:
  1. After one rejected audio start (addModule rejects), a later Play starts the audio when addModule succeeds (transport start() caches the rejected `ready` promise today); vitest.

### B-205 Keep a playing arrangement when a grid, roll or mixer edit lands in one of its clip tabs  `P3`
- Added: 2026-12-13 · source: B-193 worker 261213-deft-wolf (live.onEdit plays the shown tab node, replacing the arrangement)
- Done when:
  1. With an arrangement playing from another tab, a step-grid, piano-roll or mixer edit in a clip tab keeps the arrangement playing and the edit is heard through its clip on the next cycle (playedEvents), Playwright in 3 browsers.

### B-206 Keep the Undo close button with its notice under a canvas view  `P4`
- Added: 2026-12-13 · source: B-194 review (261213-clear-eclipse)
- Done when:
  1. After closing a tab and switching to a canvas view, the "Closed X" notice and its Undo button are either both reachable or both cleared (EditorTabs `notice?.undo && !hidden`); Playwright in 3 browsers, axe zero violations.

### B-207 Refuse an arrangement nested inside another pattern  `P4`
- Added: 2026-12-13 · source: B-194 review (261213-clear-eclipse)
- Done when:
  1. `[^arrange()]` and `"a, ^arrange()"` fail validateDocument with "an arrangement must be the root" (or the documented rule), and apply refuses the same insert; vitest in core and mini.

## Open

### B-250 Put the go-public README top on the README  `P3`
- Added: 2026-12-15 · source: Steff, public-repo alignment session 261215-proud-comet
- Done when:
  1. README.md opens with the title, one line linking https://coachsteff.live, and shields.io badges that are true
     today: release, licence MIT, brand all rights reserved, contributions with DCO sign-off, plus Node and TypeScript.
  2. Nothing in the README or CONTRIBUTING.md changes the DCO and issues exception (Steff, 13 Dec 2026).
  3. Shipped in a patch release with a changelog line ending in (B-250).
- Notes: Creamymusic is the agreed exception to the go-public "no contributions" stance; keep issues on.

### B-241 Show the app's state on the left of the status bar  `P3`
- Added: 2026-12-13 · source: B-079 worker 261213-rapid-mesa (framework differences recorded in docs/design.md); after the 14 Dec demo
- Done when:
  1. the status bar's left side shows audio state and samples as the app framework's dot-plus-word items, and About and Source move elsewhere or stay right of them (Playwright, 3 browsers, axe 0).
- Checked: 2026-12-13

### B-242 End the About dialog with the Designed by CoachSteff card  `P4`
- Added: 2026-12-13 · source: B-079 worker 261213-rapid-mesa (framework differences recorded in docs/design.md); after the 14 Dec demo
- Done when:
  1. the About dialog ends with the framework's signature card, without a logo (Playwright, axe 0).
- Checked: 2026-12-13

### B-243 Give closed docked panels a rail so the Panels toggles can leave the top bar  `P4`
- Added: 2026-12-13 · source: B-079 worker 261213-rapid-mesa (framework differences recorded in docs/design.md); after the 14 Dec demo
- Done when:
  1. each closed tool panel has a rail button that opens it, and the top bar no longer holds the Panels group (Playwright, 3 browsers, axe 0).
- Checked: 2026-12-13

### B-244 Add View > Status Bar to the desktop app menu  `P4`
- Added: 2026-12-13 · source: B-079 worker 261213-rapid-mesa (framework differences recorded in docs/design.md); after the 14 Dec demo
- Done when:
  1. the desktop menu has View > Status Bar, which hides and shows the footer and survives a restart (desktop e2e).
- Checked: 2026-12-13

### B-245 Add small-screen sheets for panels and the sidebar  `P4`
- Added: 2026-12-13 · source: B-079 worker 261213-rapid-mesa (framework differences recorded in docs/design.md); after the 14 Dec demo
- Done when:
  1. below 1024 px panels open as sheets and below 768 px the sidebar does (Playwright at 1000x700 and 700x900, axe 0).
- Checked: 2026-12-13

### B-148 Choose which MIDI output the studio sends to  `P4`
- Added: 2026-12-13 · source: B-138 worker 261213-wise-diamond (the MIDI outputs list is display-only; nothing chooses an output)
- Done when: (not yet defined) a design note in docs/design.md says where the choice lives and what is sent; then criteria are written.

### B-096 Add per-event controls (gain, velocity) to the pattern tree  `P3`
- Added: 2026-12-12 · source: sprint 261212-misty-topaz, split from B-023 (velocity lane)
- Done when: (not yet defined) the tree can carry gain or velocity per event, with a schema version decision in an ADR,
  so the piano roll's velocity lane (and the mixer, B-033) can write it as a B-048 operation.
- Checked: 2026-12-12, PARAMS in packages/core/src/ops.ts has no gain or velocity.

### B-080 Add a listener that turns an existing track into code  `P3`
- Added: 2026-12-12 · source: Steff
- Done when: (not yet defined) draft: given a WAV or MP3, the listener writes a Creamymusic song with tempo, drum
  pattern, bassline and chords, and the render of that song (B-051) matches the source on measurable scores
  (onset F-measure, chroma similarity, tempo within 1 BPM) above thresholds set by a spike first.
- Notes:
  - Start with a spike: which transcription and source-separation models exist under licences Cream may ship
    (runtime MIT, ISC, BSD, Apache-2.0; no GPL, AGPL or LGPL; no non-commercial model weights). Verify every
    candidate's name and licence on its registry; none is named here from memory.
  - essentia.js is out unless it runs as a separate program (B-055), and its models are CC BY-NC-ND.
  - Builds on B-025 (analysis) and B-051 (renderer). The user is responsible for the rights to a track they analyse;
    nothing uploaded leaves the device unless a hosted model is chosen on purpose.
- Checked: 2026-12-12.

### B-074 Persist desktop LLM keys with safeStorage  `P3`
- Added: 2026-12-12 · source: B-012 worker 261212-calm-bluff
- Done when: (not yet defined) a key set in the desktop app survives a restart, stored only through Electron safeStorage (Keychain), never in plain files or localStorage.
- Checked: 2026-12-12

### B-072 Undo agent edits as tree operations  `P3`
- Added: 2026-12-12 · source: sprint 261212-calm-zinc, split from B-018
- Done when: (not yet defined) an agent's B-048 operations are undone as one step each, with the text re-derived from the tree.
- Checked: 2026-12-12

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
### B-191 Choose the conduct and security contact for the public repo  `P3`
- Added: 2026-12-13 · source: B-032 worker 261213-young-sapphire (CODE_OF_CONDUCT.md points to the CoachSteff GitHub profile; SECURITY.md to a private GitHub advisory with no reply time)
- Done when:
  1. CODE_OF_CONDUCT.md and SECURITY.md name the contact Steff chose, and SECURITY.md states her reply time or says none is promised.
- Waiting on: Steff. Which email address or form should people use to report conduct or security problems, and do you want to promise a reply time?
- Checked: 2026-12-13.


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
- Notes (2026-12-13, B-084 worker 261213-early-falcon): a published CLI needs a built `.js` bin, since Node does not strip types under node_modules; today `npx cream` works only inside the repo.
- Checked: 2026-12-12.

## Done

### B-249 Build the studio shell from the template's markup (designed-by-coachsteff v3.0.0)  `P1`
- Added: 2026-12-13 · source: Steff via designed-by-coachsteff session 261213-wise-moor (18:00): the studio after B-248 is "far from her other CoachSteff apps"; B-248's criteria could not catch missing elements or the studio's own shell standing in for the template
- Done when:
  1. The pin is github:CoachSteff/designed-by-coachsteff#v3.0.0; npm ci, licences and third-party --check pass.
  2. The shell map of APP_FRAMEWORK.md section 0 is filled in docs/design.md with the studio's nouns; every audit option used (for example --no-account) is listed with its reason.
  3. `node node_modules/@coachsteff/designed-by-coachsteff/scripts/audit-shell.mjs <built studio url>` says "Shell audit PASS" in light and dark, and an e2e spec loads components/html/shell-audit.js and asserts CoachSteffShellAudit().failures is empty (3 browsers).
  4. Screenshots of the studio at 1440x900, light and dark, sit beside docs/reference/canvas-studio-*.png, and the lead has looked at them.
  5. docs/demo.md and e2e/demo-path.pw.ts follow the new shell's route; demo-path green in 3 browsers; design-screens (clipped text, CLS < 0.1, axe 0) green; full gate and full muted 3-browser e2e 0 failed.
- Notes: folds in most of B-241, B-242, B-243 and B-245. The computed-style comparison (ds-parity.pw.ts) may stay but is not proof on its own. Demo rule (lead 9): enters a demo build only if criterion 5 holds; Steff then rehearses the new route.
- Started: 2026-12-13
- Sprint: 261213-pure-blossom · worker: 261213-rapid-mesa (worktree cream-b249, branch b249) · attempt: 1
- Done: 2026-12-13 · evidence: pin v3.0.0 (lock 33defc6), licences 312/0, third-party --check; shell map in docs/design.md with --no-account and 8 recorded exceptions; audit-shell "Shell audit PASS" light and dark; e2e/shell-audit.pw.ts green in 3 browsers; docs/design/shell/app-light.png and app-dark.png at 1440x900 viewed beside docs/reference/canvas-studio-*.png by the lead (sessions/261213-pure-blossom/data/shots/template-vs-b249.png); docs/demo.md and demo-path.pw.ts on the new route, green in 3 browsers; B-248 fix intents kept through the merge (About wraps, library on narrow windows via the package menu, panel ground, rail icon, dialog heading, signature), library-narrow.pw.ts and ds-parity.pw.ts adapted; full main gate on a991c4b: unit 1344/1344, typecheck, licences, third-party, design-check PASS, e2e 3 browsers 1594/0/233 · commits through 6dbc3b1 (merge of main 9fea296); merge a991c4b

### B-247 Load the self-hosted Fraunces and Inter in the studio, not only in the specimen  `P2`
- Added: 2026-12-13 · source: B-079 worker 261213-rapid-mesa; the studio renders in Iowan Old Style and the system font because only src/specimen/specimen.css imports @fontsource-variable/fraunces and /inter (DESIGN_RULES rule 6: self-host). After the 14 Dec demo: it changes text widths on the demo screen.
- Done when:
  1. The studio's computed font-family resolves to Fraunces (display) and Inter (body), served from the app's own bundle with no network request outside it, under the production CSP (Playwright, 3 browsers: document.fonts.check passes).
  2. No clipped text and CLS < 0.1 at 1800x1169, 1800x1040 and 1440x900; demo-path.pw.ts, axe 0 and design-check pass; before/after screenshots in docs/design.md.
- Notes: folded into B-248 part A (17:25, lead 9).
- Checked: 2026-12-13
- Done: 2026-12-13 · within B-248 part A (fonts follow the package, Inter and Fraunces self-hosted, e2e/fonts.pw.ts) · merge db14c1b
- Released: v0.3.0

### B-246 Settle the studio's font stacks and motion curve against the design-system package  `P3`
- Added: 2026-12-13 · source: B-240 worker 261213-apt-rainbow; after the 14 Dec demo
- Done when:
  1. --cm-font-display, --cm-font-body and --cm-ease either take the package's values (font stacks; --ease cubic-bezier(0.2,0.6,0.2,1)) with before/after screenshots, or docs/design.md records why the studio keeps its own (Iowan Old Style first; system-ui before -apple-system; cubic-bezier(0.2,0,0,1)).
- Notes: folded into B-248 part A (17:25, lead 9).
- Checked: 2026-12-13
- Done: 2026-12-13 · within B-248 part A (fonts follow the package, Inter and Fraunces self-hosted, e2e/fonts.pw.ts) · merge db14c1b
- Released: v0.3.0

### B-248 Make the studio follow designed-by-coachsteff exactly, overriding earlier studio styling  `P1`
- Done: 2026-12-13 · evidence: parts A and B and attempt 2 as recorded below; attempt 2 fixed all 7 review findings, each with a test that fails without it (demo-path step 11 asserts About scrollWidth <= clientWidth; library-narrow.pw.ts at 600x900; ds-parity 17 pairs incl. effective background, rail icon, dialog heading, exact signature colours); token delta recaptured on the final tree (35 changed, 24 removed vs b2e1d9b, listed in docs/design.md); full main gate on 685c67a: unit 1343/1343, typecheck, licences 312/0, third-party, design-check PASS, e2e 3 browsers 1567/0/233. Review 1 ChatGPT FAIL 7 findings (7 confirmed, fixed); attempt 2 lead review (fixed screenshot viewed). Note: Steff's later v3.0.0 requirement (the shell is the template's markup) is B-249 · commits 3a91d0a, b52c4bb, d2167b6, d9f3de0, 0b109a2, f154e09, 31a3263, 5fb854a; merges db14c1b, 0d9d735, 685c67a
- Released: v0.3.0
- Added: 2026-12-13 · source: Steff (17:14, "implement the updated design system exactly and with highest priority, overriding previous work"), session 261213-slim-poplar
- Done when:
  1. The pin is the latest designed-by-coachsteff release when work starts (v2.0.0, 0ae066a on 13 Dec 17:15; bump first if a newer tag exists), and `npm ci`, `npm run licences` and `npm run third-party -- --check` pass.
  2. Every studio token whose role the package defines (grounds, ink, muted text, lines, accent, focus ring, radii, spacing, type scale, line height, shadows, shell sizes) resolves to the package variable via `var(--…)`, not a literal; today 51 `--cm-*` values in src/theme/tokens.css are literals. Studio-only tokens with no package equivalent (track colours, meters, the stage theme) stay, each listed with its reason in docs/design.md. `node scripts/design-check.mjs` gains a check that fails on a `--cm-*` literal with a package equivalent, and passes.
  3. Where the studio differed from the package, the package wins. This supersedes the "studio values win" layer order of B-240, the rule-12 exceptions recorded in docs/design.md, and B-079 slice 1's nine kept differences, except where the package itself has no rule. A before/after dump of every computed `--*` value on :root, .cm-studio and .dense in light, dark and stage lists each change.
  4. The shell and shared controls (sidebar and rail, top bar, nav with the v2.0.0 raised-card active item and no blue bar, buttons, inputs, selects, panels, dialogs, status bar with the signature bottom right) take the package's components/html/app.css and base.css. A Playwright test compares computed background, colour, border, radius, padding, font and shadow of each against the matching element in templates/canvas-studio.html and workspace.html, light and dark, at 1800x1040 DPR 2: zero differences outside a listed exception.
  5. Gates: unit, typecheck, full muted e2e in three browsers green, demo-path green, axe zero violations except the brand pairs design-check accepts, CLS < 0.1 at 1800x1040.
- Notes: highest priority, ahead of B-079 slice 2 and B-220; B-079 slice 2 should build on this rather than "where it fits", and B-220's screenshots are regenerated after it. The CoachSteff logos stay out (TRADEMARKS.md). Accent is #00BFFF in both, so no change there. Showcase build for the 14 Dec demo: lead 9's rule stands, it enters the demo build only if the demo path stays green.
- Notes (lead 9): B-079 slice 2 and B-220 were already merged and closed (1097376) when B-248 arrived; their docs/design/studio screenshots are regenerated by the lead after B-248 merges. B-246 and B-247 fold into part A (the package's font families win, so Fraunces and Inter must load).
- Part A: 2026-12-13 · merged db14c1b (3a91d0a, b52c4bb, 7ed4d24): c1 pin v2.0.0 latest (ls-remote), licences 312/0, third-party ok; c2 tokens.css 45 -> 22 hexes (mixes, steps, other-mode only), studioOnly list of 11 with reasons, design-check [5] fails on stray literals, 248/0; c3 package unlayered and wins, dumps before b2e1d9b (noise 0) vs after 7ed4d24: 33 changed (fonts, --cm-ease, --radius-md 6->10px, --tracking-wide, shadow-md), 21 removed, listed in design.md 'The package wins (B-248)'; fonts: e2e/fonts.pw.ts Inter and Fraunces load under the production CSP, no off-origin request, 3 browsers; worker gate e2e 1558/0/233; lead: after screenshot viewed, unit 1342 and design-check PASS on merged main. Review: lead review only.
- Part B: 2026-12-13 · merged 0d9d735 (d2167b6, d9f3de0, 0b109a2, f154e09): package base.css and app.css in a layer above Tailwind, shell and controls carry package classes, e2e/ds-parity.pw.ts 14 pairs x 22 properties light/dark 0 diffs outside 7 listed exceptions; worker gate e2e 1564/0/233; lead screenshots of Code, Arrange, grid + mixer viewed.
- Review 1: 2026-12-13 · ChatGPT pi/gpt-6.2-astra (261213-onyx-willow): FAIL, 7 findings: About dialog scrolls sideways at 1800x1040 (nowrap from statusbar, demo step 11); library unreachable below 768 px; panel ground #FFF vs package #F0EBE2 and parity spec misses it; rail icon lacks .i; About h2 20 vs 22 px; dark signature colour; stale token dump. Probes 3/9 pass. Accepted by lead (finding 1 by measurement in the review).

### B-220 Replace the docs/design screenshots with the current studio  `P2`
- Done: 2026-12-13 · evidence: c1 `npm run screenshots -w @creamymusic/ui-studio` writes 63 studio PNGs (7 screens x 3 themes x 1800x1169, 1800x1040, 1440x900, DPR 2); old studio-*/roll-* removed; all 79 PNGs linked from docs/design.md; c2 design-screens.pw.ts clipped-text and CLS < 0.1 cold load to Play, 216/216 in 3 browsers (worker), lead re-run green; c3 design-check PASS · commit 57596d9, merge 1097376
- Released: v0.2.1
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, lead 8 brief criterion 5; supersedes B-180), lead 8 261213-fleet-trail
- Done when:
  1. The docs/design/*.png are regenerated from the current studio by the repo's screenshot spec, covering every screen docs/design.md shows in light, dark and stage at 1800x1169 and 1800x1040 (devicePixelRatio 2) and 1440x900; the old ones are replaced.
  2. A Playwright check on those screens finds no clipped text (no text element with scrollWidth > clientWidth unless it is meant to truncate) and a cumulative layout shift under 0.1 from cold load to Play.
  3. design-check PASS.
- Restated: 2026-12-13 · sizes 1280x720/1440x900/1920x1080 -> 1800x1169 and 1800x1040 at devicePixelRatio 2 (primary) plus 1440x900, with 1920x1080 and 1280x720 nice-to-have, because Steff demos on her 14-inch MacBook Pro screen (looks like 1800x1169 points), not a projector (Steff via orchestrator, 12:15).

### B-079 Check every studio screen against Designed by CoachSteff  `P1`
- Done: 2026-12-13 · evidence: c1 docs/design.md 'The app framework' maps 6 regions against v2.0.0/0ae066a with every difference and its reason (17 items, B-241..B-247 linked); c2 e2e/shell-regions.pw.ts (slice 1); c3 e2e/design-screens.pw.ts axe 0 on 7 screens x 3 themes x 3 browsers, design-check PASS 251/0; c4 docs/design/templates/ (canvas-studio, library, settings; CoachSteff mark hidden) beside docs/design/studio/, differences 10-17 recorded; worker gate on 9abf14c e2e 1555/0/233; lead re-run design-screens, demo-path, shell-regions 295/0 in 3 browsers; template screenshot viewed by lead. Review: lead review only · commits f1b065f, c428a94, 57596d9, merges 4643fe3, 1097376
- Released: v0.2.1
- Added: 2026-12-12 · source: Steff; reference named by Steff on 13 Dec 2026
- Done when:
  1. `docs/design.md` gains a section that maps the studio onto `ai-context/APP_FRAMEWORK.md` and
     `ai-context/DESIGN_RULES.md` of CoachSteff/designed-by-coachsteff (cite the commit it was checked against,
     cebe484 or later): sidebar, top bar, view, panel, drawer and status bar each named with the studio part that
     fills it, and every difference listed with its reason.
  2. The studio shell uses those regions and sizes (sidebar 15rem with a 3.5rem rail, top bar 3.25rem, panel 20rem,
     status bar 2rem with the "Designed by CoachSteff" signature bottom right), checked by a Playwright test that
     measures each region in light, dark and stage.
  3. Every studio screen and canvas view (B-075 to B-078, B-035) passes `node scripts/design-check.mjs` and axe with
     zero violations, except the brand pairs the design check accepts.
  4. Screenshots of the studio next to the matching templates in `templates/` are committed in `docs/design/`, and
     each visible difference is either fixed or recorded in the section from criterion 1.
- Notes:
  - Since 13 Dec 2026 at 12:45 the reference repo is public and MIT (B-002 done). Tokens and CSS may be taken with
    its MIT notice. The CoachSteff name, logos and the "Designed by CoachSteff" signature are reserved
    (TRADEMARKS.md); the studio keeps the signature it already shows, because it is Steff's own app.
  - Its accent is #00BFFF. Creamymusic keeps #00BFFF too, as written (B-067 restored it after B-066).
  - Its framework was distilled from two of Steff's own studio apps (not public), so the templates stand in for them.
  - Restated 2026-12-13 (orchestrator 261213-mild-ravine, on Steff's request to implement the updated design system): P2 -> P1; check against release v2.0.0 (0ae066a) rather than cebe484; do it after B-240, and take the shell CSS from the package's components/html/app.css where it fits instead of rebuilding it.
- Promoted: 2026-12-13 · by: session 261212-zesty-hazel
- Slices: 1 = criteria 1 and 2 (mapping section, shell regions with a measuring test, demo path green, CLS < 0.1 at 1800x1040); 2 = criteria 3 and 4 after B-240 merges.
- Released: slice 1 in v0.2.0
- Slice 1: 2026-12-13 · criteria 1 and 2 met, merged (b079 f1b065f, c428a94): docs/design.md "The app framework" section cites v2.0.0/0ae066a, maps 6 regions, lists 9 kept differences; e2e/shell-regions.pw.ts measures top bar 3.25rem, status bar 2rem, rail 3.5rem, sidebar 15rem, signature bottom right, light/dark/stage at 1800x1040 and 1440x900, 3 browsers, CLS < 0.1 (chromium); worker full e2e 1339/0/44; lead re-run of shell-regions, demo-path, layout, tabs, axe, canvas-width, canvas-scale 408/0 in 3 browsers; before/after screenshot viewed by lead. Review: lead review only.

### B-240 Take the studio's design tokens from designed-by-coachsteff v2.0.0  `P1`
- Done: 2026-12-13 · evidence: (1) package.json pins github:CoachSteff/designed-by-coachsteff#v2.0.0, lockfile 0ae066a3; npm ci with empty HOME, no git config, no ssh exit 0 (worker log); licences 312/0, third-party --check 0, MIT notice in docs/third-party.md. (2) copied base block deleted from tokens.json; tokens.css generated by design-check --app-css; 6 Tailwind-shadowed values emitted as --cm-ds-* aliases, 13 uses, no '= --token' literal left (grep); design-check PASS 259/0 with HOME and CSWORKX_DS empty (lead). (3) accent #00BFFF (B-067), tracks, meters, stage unchanged; dumps :root/.cm-studio/.dense x 3 themes: 0 changed (raw and resolved), 61 respelled, 315 added, 0 removed; noise floor 0. (4) 25 screenshots (8 screens x 3 themes at 1800x1040 DPR 2 + specimen): 0 differing pixels, twice; docs/design.md section 'The design-system package (B-240)'. (5) worker gate on a6fe4be: unit 1342, typecheck, licences, third-party, design-check 251/0, e2e 1339/0/44 in 3 browsers; lead: token-diff, design-check and third-party tests 17/17. Review 1 ChatGPT pi/gpt-6.2-astra: FAIL, 3 findings (3 confirmed, fixed in attempt 2), probes 5/7; attempt 2 lead review. Evidence: sessions/261213-pure-blossom/data/b240/ · commits e3db22e, e0758d2, 1e7e164, merge 83fd871
- Released: v0.2.0
- Added: 2026-12-13 · source: Steff (16:05, "we have updated the design system; next up is implementing it in Creamymusic"), orchestrator 261213-mild-ravine
- Done when:
  1. packages/ui-studio depends on the pinned tag `github:CoachSteff/designed-by-coachsteff#v2.0.0` (never the moving branch), `npm ci` works with no GitHub login, and `npm run licences` and `npm run third-party -- --check` pass (MIT, with its notice in docs/third-party.md).
  2. Every design-system value the studio copied today (docs/design/tokens.json, theme/*.css, index.css, layout.css) comes from the package import instead; the copies are deleted, and `node scripts/design-check.mjs` reads the package, not a sibling checkout.
  3. Creamymusic's own decided colours win, per the design system's rule 12: the accent #0088FF light and #0091FF dark/stage (B-066), track colours and the stage theme are unchanged. A before/after dump of every computed `--*` property on :root in light, dark and stage lists each difference, and each one is either intended (a v2.0.0 change, named) or fixed.
  4. Before/after screenshots of every studio screen at 1800x1040 (devicePixelRatio 2) in 3 themes: every visible difference is listed in docs/design.md with its reason, and the demo-path spec (e2e/demo-path.pw.ts), axe 0 and the full main gate pass.
- Notes: follow the design system's README, "An existing app that carries a copy of the tokens" (capture before, install the pinned tag, diff the copy against the package, replace it with the import, keep the app's own tokens after it). Its CHANGELOG 2.0.0 changed the active nav item to a raised card without the left blue bar. The CoachSteff logos stay out; the signature in the status bar stays. Astryx (@astryxdesign/core) stays unless the design system replaces it; say so if it overlaps. Demo on 14 Dec: this merges only when the demo path is unchanged or better, otherwise it waits for after the demo.
- Restated: 2026-12-13 · lead 9: criterion 3's accent is #00BFFF in all themes. B-067 (acc86bc, 18:21) restored the CS-Workx colours after B-066 (18:15); found by worker 261213-apt-rainbow. The rule is unchanged: the studio's own decided colours win.
- Review 1: 2026-12-13 · ChatGPT pi/gpt-6.2-astra (261213-quiet-sequoia): FAIL, 3 findings (3 confirmed by lead): criterion 2 literal copies left in layout.css, controls.css, astryx.css; capture-tokens.ts skips resolved-only changes; design-check generator modes skip the version guard. Probes 5/7. Screenshots 25/25 byte-identical confirmed.

### B-228 Bring Cream to the public-repo standard and switch to releases  `P2`
- Done: 2026-12-13 · evidence: scan (git grep for keys, tokens, private keys, emails, /Users/ over tree, git log -p over history for key shapes) found nothing; three mentions of Steff's private apps replaced (BACKLOG.md, ADR-001, backlog brief); `gh repo view --json licenseInfo` MIT; TRADEMARKS.md added; CHANGELOG.md (Keep a Changelog), package.json 0.1.0, tag v0.1.0 and its GitHub release; AGENTS.md points to the release process · release commit v0.1.0
- Released: v0.1.0
- Added: 2026-12-13 · source: Steff, rule R27 and the public-repo standard (session 261213-ivory-flint)
- Done when:
  1. The `go-public` skill's scan (secrets in tree and history, client and partner names, home paths) finds nothing, or what it found is removed.
  2. `LICENSE` stays MIT and `gh repo view --json licenseInfo` says MIT.
  3. `TRADEMARKS.md` reserves the CoachSteff name, logos, marks and the "Designed by CoachSteff" signature; third-party licences stay covered by docs/third-party.md.
  4. `CHANGELOG.md` follows Keep a Changelog, package.json carries the version, and a first annotated tag with a GitHub release exists (`release` skill); `AGENTS.md` points to the release process.
- Notes: Cream is the exception to the educational-example rule (Steff, 13 Dec 2026): CONTRIBUTING.md with DCO stays and issues stay on. From now on, a sprint ends with a release cut by the sprint lead (sprint skill, step 6). Lead 8: remote tags and GitHub releases were still Steff's call at 12:57 (orchestrator 261213-mild-ravine); confirm before the first one.

### B-227 Show the song's tabs in every canvas view, not only in Code  `P2`
- Done: 2026-12-13 · evidence: canvas-tabs.pw.ts 1-4 green in 3 browsers (strip in 5 views, Open Arrangement beside New arrangement); demo-path.pw.ts now walks the tab-strip route (d6b0ea9), 3 browsers green; full main gate on d6b0ea9: unit 1332/1332, typecheck 0, licences 311/0, third-party check 0, design-check 272/0 PASS, e2e 3 browsers 1264 passed / 0 failed / 44 skipped (log sessions/261213-pure-blossom/data/gate-d6b0ea9.log). Review: lead review only (lead 9) · commits c1f0f4c, merge 0141e76, d6b0ea9
- Added: 2026-12-13 · source: B-213 worker 261213-coral-lark (the demo has to say "click Code first" to switch tabs)
- Done when:
  1. In the Step grid, Piano roll, Arpeggiator, Keyboard and Arrange views the song's tabs can be seen and switched without going to Code first (Playwright, 3 browsers, axe 0).
  2. In the Arrange view on a pattern tab of a song that already has an arrangement tab, a button opens that arrangement tab (named), beside New arrangement (Playwright, 3 browsers).
- Restated: 2026-12-13 · P3 -> P2 and criterion 2 added, because with the starter song the demo reaches its Arrangement tab only through Code (lead 8 review of B-214 on main 365ae6a).
- Released: v0.1.0

### B-231 Let the Code view use the canvas width on the demo screen  `P2`
- Done: 2026-12-13 · evidence: canvas-width.pw.ts (1800x1169, 1800x1040, 1440x900, DPR 2) and the 16 px code font green in 3 browsers; axe.pw.ts 0; full main gate on d6b0ea9: unit 1332/1332, typecheck 0, licences 311/0, third-party check 0, design-check 272/0 PASS, e2e 3 browsers 1264 passed / 0 failed / 44 skipped (log sessions/261213-pure-blossom/data/gate-d6b0ea9.log). Review: lead review only (lead 9, diff read: max-w-3xl dropped, fontSize 16px in CodeEditor.tsx) · commits cd816e2, merge 0141e76
- Added: 2026-12-13 · source: lead 8 review of B-214 (main 365ae6a, 1800x1040: the editor and transport row hold about half the canvas, the status line truncates)
- Done when:
  1. At 1800x1169 and 1800x1040 (devicePixelRatio 2) the Code view's editor and transport row span the canvas width within 24 px, and the status line shows untruncated; at 1440x900 too (Playwright measure, 3 browsers).
  2. The code font is at least 16 px at 1800 wide in all 3 themes; design-check PASS, axe 0.
- Notes: this restates B-119's choice (Code kept a reading width) for the demo screen; a long line still wraps or scrolls inside the editor.
- Released: v0.1.0
### B-213 Open a cold first load on a starter song that fills every view  `P1`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-31, F-32; lead 8 brief criterion 3), lead 8 261213-fleet-trail
- Done when:
  1. With empty storage the studio opens on a named starter song whose named tabs include a beat, a melody with notes, a bass line and an arrangement that places them over at least 8 bars; on that cold load the step grid, piano roll, mixer and Arrange view each show content (Playwright cold-load spec, 3 browsers).
  2. Play on the cold load sounds at once, uses only bundled samples and built-in voices, and has no parse error and no sample failure (`__creamDebug.sampleFailures` empty); the arrangement tab plays events from every clip (playedEvents).
  3. A visitor with a saved library keeps it unchanged: the starter only seeds an empty library (e2e with seeded storage).
  4. The rest of the e2e suite keeps its known start state (for example the config seeds a storage flag that the starter spec clears), and the full e2e in 3 browsers has 0 failed.
  5. docs/demo.md is updated to the starter song's names and walked once in muted chromium with 0 console or page errors.
- Notes: The song must sound good to Steff; her rehearsal is the last check. Content only: no engine or notation change.
- Started: 2026-12-13

- Notes (lead 8): merged as 2dc1a4e. Main gate: chromium and webkit 0 failed; firefox had 1 load flake per run (library.pw.ts:78, then polymeter.pw.ts:108), neither on the starter path. Criterion 4 waits for a clean run after B-225.
- Done: 2026-12-13 · evidence: merge 2dc1a4e. Criteria 1-3 and 5: starter.pw.ts in 3 browsers, and the demo walk (B-219) from the cold load has 0 console or page errors. Criterion 4: main gate on 927ed1a (after B-225 and B-232): unit 1322/1322, typecheck, licences 311/0, third-party, design-check PASS; e2e chromium and webkit 0 failed, and firefox's one load flake (grid hot-swap, now B-237) passed in a full firefox rerun, 398/0/18. Pushed as 168d0fd.

### B-222 Colour piano-roll notes by track and centre the step numbers  `P3`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-24), lead 8 261213-fleet-trail
- Done when:
  1. Each layer's notes in the roll carry their track colour (docs/design.md, Track colours), and every step number is centred over its column (Playwright measure, 3 browsers, design-check PASS).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: merge of b235 (4090ca8): each roll note takes --cm-track-(layer % 8 + 1), the same index as the mixer strips; step numbers use their own centred .cm-roll-head (the old .cm-grid-head:first-child rule pushed '1' to the start). roll-names.pw.ts measures every step number within 1 px of its column centre (the old code was off by 47.6 px in the canvas and 18.2 px docked) and gives each layer its own colour. Worker: 94 passed in 3 browsers, axe roll and polymeter 45/0, design-check PASS, full chromium 413/0/10. Lead: screenshots in light and dark checked. Lead review only (deadline).

### B-235 Name black keys in the piano roll as the code writes them  `P3`
- Added: 2026-12-13 · source: B-219 hand-back (candidate E), lead 8 261213-fleet-trail
- Done when:
  1. With the starter song's Melody (eb5, bb4), the roll's row labels read eb5 and bb4, not d#5 and a#4; a pattern written with sharps keeps sharps (vitest on the label choice plus Playwright).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: merge of b235 (4090ca8, 5eaec93): src/roll/names.ts rowNamer. Each row takes the spelling its own notes use; a black-key row that no note names takes the pattern's majority spelling, and a tie or no black keys keeps sharps. vitest names.test.ts 6/6. The starter Melody rows read eb5 bb4 db5 ab4 gb4 and the Bass rows bb2 ab2 gb2 eb2 db2; sharps patterns keep sharps. roll-names.pw.ts in 3 browsers. The lead's run on merged main of roll-names, starter, demo-path and axe roll in 3 browsers: 77 passed, 4 skipped. Screenshots v2 of Melody and Bass at 1800x1040 checked; docs/demo.md updated. Lead review only (deadline).

### B-237 Make the grid hot-swap test independent of machine load  `P2`
- Added: 2026-12-13 · source: main gate on 927ed1a (lead 8 261213-fleet-trail)
- Done when:
  1. grid.pw.ts "a playing pattern hot-swaps without stopping" waits for the transport to be playing (a state) before it counts scheduled events, rather than expecting more than 4 events within the default 5 s poll; it keeps what it proves (no stop during the swap). In the 927ed1a gate firefox scheduled only 1 event in 5 s at load about 137; alone the test passed 10 of 10.
  2. --repeat-each=10 in firefox while a full suite runs: 0 failed; no timeout raised, no retries.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: the test now polls __creamDebug.playing and then scheduled > 0 before the swap, and all its later asserts are unchanged; --repeat-each=10 in 3 browsers at load 108 to 126 with the firefox gate rerun going at the same time: 30 passed, 0 failed; no timeout raised, no retries. A test-only change, made by the lead.

### B-224 Keep Cmd/Ctrl+Enter from playing behind an open dialog  `P3`
- Added: 2026-12-13 · source: B-212 worker 261213-fine-diamond
- Done when:
  1. With the About dialog (or any modal) open, Cmd/Ctrl+Enter and Cmd/Ctrl+. do nothing to the transport; after closing it they work again (Playwright, 3 browsers).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: merge of b230 (2c5456d): editor/shortcuts.ts modalOpen() (dialog:modal, falling back to dialog[open] and aria-modal; 4 vitest cases); while a modal is open, LivePanel keeps the key from the page but leaves the transport alone; new transport-keys.pw.ts case (no play and no stop behind About; both work after Close). Firefox failed it before the fix. The lead's run on merged main of transport-keys, about and axe-about in 3 browsers: 18 passed. Worker full chromium 406/0/10; npm test 1326. Lead review only (deadline).

### B-230 Give the About dialog the raised surface and one link style  `P3`
- Added: 2026-12-13 · source: B-215 worker 261213-ready-coral-2
- Done when:
  1. The About dialog uses --cm-raised as docs/design.md says for dialogs, and Show MIDI outputs uses the same link style as the other links in it; design-check PASS, axe 0.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: merge of b230 (2c5456d): .cm-about uses --cm-raised; Show MIDI outputs and Restart MIDI use the blue underlined link style of the other links in About; design-check 272/0 PASS; axe 'about' 9/9 (3 themes x 3 browsers); screenshots at 1800x1040 in light and dark, with and without MIDI outputs, checked by the lead. Lead review only (deadline).

### B-225 Make the two firefox load flakes reliable without raising timeouts  `P1`
- Added: 2026-12-13 · source: B-210 worker 261213-onyx-nova; lead 8 main gates on f52abf0 and 2dc1a4e
- Done when:
  1. polymeter.pw.ts "64-step roll" asserts on the playhead and scroll positions sampled by time, not on a frame count.
  2. library.pw.ts:78 "switching songs A, B, C, A" (a 30 s timeout in firefox under load, twice on 13 Dec) is split or made cheaper so it no longer comes near 30 s; no timeout raised, no retries added.
  3. Three full 3-browser e2e runs in a row (E2E_WORKERS=4) have 0 failed, with the machine loaded by at least one other worker's suite.
- Restated: 2026-12-13 · P3 -> P1 and library.pw.ts:78 added, because these two flakes failed 2 of the last 3 main gates and block every close that needs 0 failed (lead 8).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: merge 927ed1a (38f8a1b, test only; no timeout raised, no retries, nothing skipped). 1: the 64-step roll test samples every 20 ms by time over 2.2 cycles and asserts the playhead is in view, both ends are seen and the scroll follows the wrap; no frame count; firefox --repeat-each=30 at E2E_WORKERS=8, load about 120: 30/0. 2: library test 2 is split into 2 and 2b, insertText replaces timed typing, and fresh() skips a reload; firefox under load drops from 29-40 s to at most 5.4 s; library.pw.ts in 3 browsers 45/0. 3: three full 3-browser runs at load 39-162: 1129/2, 1129/2 and 1128/3. Every failure was the toolbar jump fixed by B-232 (keys-sustain:82, and keys-midi-restart:46 in webkit in run 3); neither target failed. The full main gate on 927ed1a, after B-232, confirms this (see the push record).

### B-232 Make the Sustain-button pointer test reliable in webkit and chromium  `P1`
- Added: 2026-12-13 · source: B-216 hand-back and lead check, lead 8 261213-fleet-trail
- Done when:
  1. The cause of keys-sustain.pw.ts:82 "the Sustain button held by a pointer sustains as Shift does" failing intermittently on main (webkit 2 of 4 and 3 of 4 at 9bf7e34, 4 of 4 at 818e638; chromium 6 of 6 for the B-216 worker under load; 4 of 4 passing at 400268e and e5f6ca9) is named: an app bug in KeysPanel's pointer sustain, or a test race.
  2. If it is an app bug, a held pointer on Sustain keeps a played note sounding until the pointer lifts, in all 3 browsers; if it is a test race, the test waits on state rather than time and keeps what it proves. No timeout raised, no retries.
  3. keys-sustain.pw.ts --repeat-each=10 in all 3 browsers has 0 failed under load, and the full chromium e2e has 0 failed.
- Started: 2026-12-13
- Cause (B-225 worker, measured): 100-300 ms after mount the Keyboard toolbar's instrument select gets B-218's sample names and grows, pushing Sustain about 94 px right, so the test's hover lands on the old spot. A visible layout jump in the demo's Keyboard view. Scope widened: a stable toolbar layout, plus a test that waits for a settled layout and asserts Sustain does not move.
- Done: 2026-12-13 · evidence: merge of b232 (f635b5a). Cause: B-218's sample names widened the instrument select 100 to 300 ms after mount, which pushed Sustain 94 px under a still pointer; onPointerLeave then lifted the hold (diagnostic: pointerdown at 500 then pointerleave at 594; 5 of 12 failing before the fix). Fix: the select has a fixed 20em width (the longest name, 207 px, shows whole in a 280 px select in 3 browsers at 1800x1040), and Sustain takes pointer capture, so it lifts only on pointerup, cancel or lost capture. A new test moves the bar and slides the pointer off while it holds; it failed in 3 of 3 browsers on the old KeysPanel. keys-sustain --repeat-each=10 in 3 browsers: 180 passed, 0 failed (load 75 to 96). Worker full chromium: 402 passed, 1 failed (tabs.pw.ts:389, fixed separately as B-233). The lead's run on merged main of keys-sustain, keys, canvas-scale and axe keyboard in 3 browsers: 153 passed. Keyboard screenshot at 1800x1040 checked. Found jointly with the B-225 worker. Lead review only (deadline).

### B-219 Walk the demo script end to end in a Playwright spec  `P2`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, lead 8 brief criteria 1, 2 and 4), lead 8 261213-fleet-trail
- Done when:
  1. `e2e/demo-path.pw.ts` walks every step of docs/demo.md from a cold load at 1800x1040, devicePixelRatio 2 (muted, 3 browsers) with zero console errors and zero page errors.
  2. It records the time from the Play click to the first non-zero worklet peak on the production build (vite preview of dist), median of 5 cold runs under 3000 ms, and docs/demo.md states the measured value.
  3. It runs after B-210 to B-215 have merged; docs/demo.md is updated to match the studio as merged.
- Restated: 2026-12-13 · sizes 1280x720/1440x900/1920x1080 -> 1800x1169 and 1800x1040 at devicePixelRatio 2 (primary) plus 1440x900, with 1920x1080 and 1280x720 nice-to-have, because Steff demos on her 14-inch MacBook Pro screen (looks like 1800x1169 points), not a projector (Steff via orchestrator, 12:15).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: merge of b219 (6393ef1, 9d0fe4c, bb5c32e, 3450a8b) plus the lead's free-port fix for the preview. Criterion 1: demo-path.pw.ts walks docs/demo.md from a cold load at 1800x1040 DPR 2 with 0 console and page errors; the worker's runs passed 9 of 9 (3 browsers x 3), the lead's run on merged main passed in 3 browsers. Criterion 2: the median from Play to first sound on the vite preview of the production build in chromium was 124 ms (110 to 145, lead run), 134 to 168 ms over six worker runs, against a limit of 3000 ms. Criterion 3: B-210 to B-216 and B-218 are merged and docs/demo.md is updated. The worker's full chromium run had 402 passed, 2 failed, 10 skipped; the two failures are now B-233 (fixed) and B-232. Lead review only (deadline).

### B-233 Keep the touch tab-drag test's scrollable window after B-214  `P1`
- Added: 2026-12-13 · source: B-219 hand-back (candidate A), lead 8 261213-fleet-trail
- Done when:
  1. tabs.pw.ts "a tab drags by touch without scrolling the page" passes in chromium and webkit on main, and still starts from a scrolled code canvas (its own precondition, panel scrollTop > 30).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: the cause was B-214 moving the Play row up 24 px, so the 320 px window scrolled only 18 to 30 px (0 of 5 passing for the B-219 worker, 0 of 2 for the lead). The window is now 280 px. `--repeat-each=3` in chromium and webkit: 6 passed (firefox skips, as before). A test-only change, made by the lead.

### B-216 Keep the step grid drawn when one sound plays at two step counts  `P2`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-09), lead 8 261213-fleet-trail
- Done when:
  1. With `"bd hh sd hh, ~ cp bd cp, hh*8"` the step grid draws every row it can, read only where it must, with the reason above them; the canvas is never empty while the code parses (vitest on the view builder plus Playwright, 3 browsers).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: merge 9bf7e34 (f656204; grid.css conflict with B-214 kept both); view.test.ts 6/6, grid unit 32/32; lead run on merged main of polymeter 'two step counts', axe 'read-only rows' x3 themes and canvas-scale in 3 browsers all passed (125 passed; the 1 failure was keys-sustain, now B-232); worker full chromium 392/1/10 (the 1 is B-232); screenshot 1800x1040 checked by the lead; lead review only (deadline)

### B-214 Scale the canvas views for the demo screen  `P2`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-11, F-12, F-19, F-20, F-29), lead 8 261213-fleet-trail
- Done when:
  1. At 1800x1169 and 1800x1040 (devicePixelRatio 2) the step grid and piano roll of a 4-step pattern fill at least half the canvas width (cells grow up to a maximum), the keyboard's keys grow with the canvas, the Arrange timeline spans the canvas width, and the code editor is at least half the canvas height.
  2. At 1440x900 the roll of `"c3 e3 g3 b3, c2 ~ g2 ~"` opens scrolled to show every note, and the docked keyboard shows its keys whole at its default height.
  3. The Play row starts within 16 px of the canvas header.
  4. A Playwright spec measures these at 1800x1169, 1800x1040 (devicePixelRatio 2) and 1440x900 in 3 browsers, with no page scrollbar; full e2e 0 failed, axe 0, design-check PASS.
- Restated: 2026-12-13 · sizes 1280x720/1440x900/1920x1080 -> 1800x1169 and 1800x1040 at devicePixelRatio 2 (primary) plus 1440x900, with 1920x1080 and 1280x720 nice-to-have, because Steff demos on her 14-inch MacBook Pro screen (looks like 1800x1169 points), not a projector (Steff via orchestrator, 12:15).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: canvas-scale.pw.ts at 1800x1169@2, 1800x1040@2, 1440x900 in 3 browsers: 4-step grid and roll fill at least half the canvas (cells up to 240 px), keyboard keys span at least half the canvas, Arrange ruler within 24 px of the canvas edge, editor at least half the canvas height (727/883 px at 1800x1040, was 46); roll of c3 e3 g3 b3, c2 ~ g2 ~ fully in view at 1440x900 and both 1800 sizes, docked keys whole with scrollTop 0; Play row 16 px below the canvas header in all six views (was 40); no page scrollbar; worker full e2e 3 browsers 1104/0/42 (E2E_WORKERS=3), after the last merge 414/0 on the affected specs, unit 1316, typecheck 0, design PASS, licences 0 failing; lead merged as 365ae6a with no conflicts and viewed code, grid, keyboard and arrange at 1800x1040 on main (0 console errors); follow-ups B-231 and B-227; lead review only · commit e5f6ca9, merge 365ae6a

### B-215 Tidy the studio shell for a first-time audience  `P2`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-15, F-17, F-18, F-26, F-30, F-34), lead 8 261213-fleet-trail
- Done when:
  1. About opens centred over a backdrop at 1800x1169, 1800x1040 (devicePixelRatio 2) and 1440x900.
  2. With every panel open at 1440x900 and at 1800x1040, Play and Stop stay visible and no two panels' boxes overlap.
  3. The tempo value shows once (one label shared by the knob and the field).
  4. Each Panels toggle reads as "dock below the canvas" (an icon plus a tooltip saying so), and a toggle for the view already in the canvas is disabled with that reason instead of opening a panel that says it is the main view.
  5. The footer's About and Source on GitHub share one style, and the collapsed library rail shows a visible Library label.
  6. Playwright in 3 browsers, axe 0 violations, design-check PASS in all 3 themes.
- Restated: 2026-12-13 · sizes 1280x720/1440x900/1920x1080 -> 1800x1169 and 1800x1040 at devicePixelRatio 2 (primary) plus 1440x900, with 1920x1080 and 1280x720 nice-to-have, because Steff demos on her 14-inch MacBook Pro screen (looks like 1800x1169 points), not a projector (Steff via orchestrator, 12:15).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: shell.pw.ts at 1800x1169@2, 1800x1040@2, 1440x900 in 3 browsers: About centred within 2 px over a backdrop and inside the window; library plus all 5 panels open: Play and Stop in the viewport and hit-testable, no overlap among 7 panel boxes, each at least 40 px; one Tempo label for field and knob; Panels toggles with a dock icon and tooltip, the canvas view's toggle aria-disabled with the reason; footer links share one computed style; the library rail shows Library and an icon; worker full e2e chromium 372/0/10, firefox+webkit 732/0/32, axe 0, design 272/0 PASS, typecheck 0, licences 0 failing; lead run on main 7b9043e of shell, views, axe, plain-words, tabs, no-tells, starter: 522 passed / 0 failed in 3 browsers, ui-studio unit 272; lead viewed About at 1800x1040 and all panels at 1440x900; lead review only · commit 53796d8, merge 7b9043e

### B-218 Use plain words in empty states, the instrument list and a new tab  `P2`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-16, F-22, F-23), lead 8 261213-fleet-trail
- Done when:
  1. The arpeggiator and piano-roll empty states lead with an action button (Add an arpeggiator, Try a melody), the syntax only as a secondary example.
  2. The keyboard's instrument list shows plain names (no "(the note voice)", no "root C2" in the visible label; root notes in the tooltip).
  3. A new empty tab's editor has the focus and shows an example pattern as a placeholder that is not saved as code.
  4. Playwright in 3 browsers, axe 0 violations.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: plain-words.pw.ts: arp and roll empty states lead with Add an arpeggiator / Try a melody (first child, aria-describedby), syntax last, the buttons write through existing ops (keep: true); keys.pw.ts plus labels.test.ts: plain instrument names, no 'root' or '·' in labels, roots in the tooltip; a new tab focuses the editor with a CodeMirror placeholder that is not saved (doc and stored code ''); lead run on main f64d464 of axe, plain-words, starter, tabs, views, keys specs 345 passed / 0 failed in 3 browsers; worker full 3-browser 912/2 (polymeter B-225 and keys-midi-restart, both pass alone), unit 1309, typecheck 0, licences 0 failing, design 272/0; lead viewed the roll empty state on main at 1800x1040; axe.pw.ts merge conflict resolved by the lead (both case lists); lead review only · commit 492ba64, merge f64d464

### B-210 Remove the unfinished tells from the studio  `P1`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-01, F-02, F-03, F-25), lead 8 261213-fleet-trail
- Done when:
  1. A new `e2e/no-tells.pw.ts` opens every screen of the audit capture list (each canvas view, each panel, About, the library open, every panel open) in light, dark and stage and scans the visible text plus every title, aria-label and placeholder attribute for /placeholder|not built yet|B-\d{3}|TODO|lorem/i: 0 matches, in 3 browsers.
  2. While the agent chat is not built, no Agent column shows. The capability list moves into the About dialog under a "This browser" heading, in plain words: no visible "cross-origin", "UDP", "buffers" or "AI model available". "Show MIDI outputs" moves with it.
  3. The Panels group has no Timeline toggle, because Arrange is the timeline, and the Timeline placeholder panel is gone from the code.
  4. Full e2e in 3 browsers 0 failed (specs that used the Agent column, the capabilities or MIDI outputs follow them to their new place), axe 0 violations, design-check PASS.
- Notes: Lead call (R24): hide the Agent column until the chat exists; the agent tools and run tabs stay. Confirmed by Steff (12:15).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: no-tells.pw.ts: 22 screens x 3 themes, visible text plus title/aria-label/placeholder, 0 matches in 3 browsers (seen failing 67/67 first); no Agent column on load, About has This browser in plain words plus Show MIDI outputs, no cross-origin/UDP/buffers/AI model (no-tells, studio.pw.ts, Capabilities unit test); Panels = Step grid, Piano roll, Arpeggiator, Keyboard, Mixer, timeline gone from state.ts and Studio.tsx; lead main gate on merge f52abf0: e2e 3 browsers 1064 passed / 0 failed / 40 skipped (12.6 min), unit 1305, licences 0 failing, third-party 0, design-check PASS (the worker's one firefox polymeter flake did not recur; B-225); lead viewed About and cold load in light and stage; merge conflicts in layout/state.ts (kept B-211's mixer 272 and dropped timeline) and docs/demo.md (B-210's notes) resolved by the lead; lead review only · commit e35ba13, merge f52abf0

### B-002 License and open the design system  `P2`
- Added: 2026-12-12 · source: Steff (yes to an open licence, 12 Dec 2026)
- Done when:
  - CoachSteff/designed-by-coachsteff has an MIT `LICENSE` file, and `package.json` says `"license": "MIT"`.
  - A fresh clone with no GitHub login installs it: `npm i github:CoachSteff/designed-by-coachsteff` succeeds.
- Notes:
  - This work happens in that repo, following its own backlog.
  - Making the repo public is the step that removes the need for a login.
  - The fonts are believed to be OFL, which still needs checking.
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Done: 2026-12-13 · evidence: raw.githubusercontent.com/CoachSteff/designed-by-coachsteff/main/LICENSE fetched without auth: MIT License, Copyright (c) 2026 Steff Vanhaverbeke; package.json "name": "@coachsteff/designed-by-coachsteff", "license": "MIT"; in a temp dir with GIT_CONFIG_GLOBAL=/dev/null, GIT_TERMINAL_PROMPT=0 and no token, npm i --ignore-scripts github:CoachSteff/designed-by-coachsteff succeeded (added 3 packages). The repo moved: CS-Workx/ui-design-system is archived, and the master went public and MIT at 12:45 (session 261213-ivory-flint, relayed by orchestrator 261213-mild-ravine). Name, logos and the signature are reserved (TRADEMARKS.md). Checked by lead 8

### B-212 Make the transport show its state and obey its shortcuts from every view  `P1`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-05, F-06, F-07, F-08), lead 8 261213-fleet-trail
- Done when:
  1. While playing, Play shows an active state that differs visibly from stopped in light, dark and stage, and exposes it (aria-pressed true while playing, false when stopped); Playwright, 3 browsers.
  2. In every canvas view, with the focus outside a text field (a grid cell, a roll note, a keyboard key), Cmd/Ctrl+Enter plays and Cmd/Ctrl+. stops; an e2e presses them with a grid cell focused, 3 browsers.
  3. On macOS the status hint says Cmd (or the command symbol) for both shortcuts, elsewhere Ctrl (a vitest case for both platforms).
  4. While the editor text differs from what is playing, a note beside the transport says so (for example "Edited: Cmd+Enter to hear it"), and it goes away on Cmd+Enter (e2e).
  5. Full e2e 0 failed, axe 0 violations, design-check PASS.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: transport-keys.pw.ts: Play aria-pressed false/true/false with distinct fill and label colour in light, dark, stage; Cmd/Ctrl+Enter and Cmd/Ctrl+. from a focused grid cell (not toggled), roll note, keyboard key (silent), Arrange, Arp, text fields keep theirs (fails with the handler off); vitest shortcuts/status 11 incl. Mac/Win/Linux/ChromeOS; Edited note appears, goes on Cmd+Enter, undo, grid edit, Stop; lead run on main bf9a8c3 transport-keys+status-line+mixer-fit 72/72 in 3 browsers, typecheck 0; worker full e2e 3 browsers 842/0/40 incl. axe, design-check PASS, unit 1302, licences 0 failing; lead viewed light and stage screenshots; lead review only · commit 400268e, merge bf9a8c3

### B-211 Show each mixer strip whole at the panel's default height  `P2`
- Added: 2026-12-13 · source: B-209 audit (sessions/261213-fleet-trail/data/audit/findings.md, F-04, F-13, F-14), lead 8 261213-fleet-trail
- Done when:
  1. Opening Mixer from a cold load at 1800x1169 and 1800x1040 (devicePixelRatio 2) and at 1440x900 shows every strip whole (name, meter, fader, pan, Mute, Solo all inside the panel's box, no scrolling), and still does after a click on Mute (the panel body's scrollTop stays 0); Playwright, 3 browsers.
  2. Each strip shows its name once, and its controls read "Level" and "Pan" on screen (accessible names may still name the track).
  3. A 40 px fader drag from 0 dB moves the level by at most 6 dB (Playwright measures the gain after the drag).
  4. Full e2e 0 failed, axe 0 violations, design-check PASS.
- Started: 2026-12-13
- Restated: 2026-12-13 · sizes 1280x720/1440x900/1920x1080 -> 1800x1169 and 1800x1040 at devicePixelRatio 2 (primary) plus 1440x900, with 1920x1080 and 1280x720 nice-to-have, because Steff demos on her 14-inch MacBook Pro screen (looks like 1800x1169 points), not a projector (Steff via orchestrator, 12:15).
- Done: 2026-12-13 · evidence: mixer-fit.pw.ts checks every strip part against the panel body before and after Mute, scrollTop 0, at 1800x1169@2x, 1800x1040@2x, 1440x900 (+1280x720, 1920x1080): 3 browsers pass (worker 33/33); name once, Level and Pan on screen; 40 px drag from 0 dB = -5.3 dB (was -18); worker full e2e 3 browsers 824/0/40 incl. axe, design-check 272/0 PASS, unit 1297, typecheck 0, licences 0 failing; lead viewed the mixer at 1800x1040@2x (review/b211-mixer.png): three strips whole; lead review only · commits eb543c7 755b9c0, merge 08a49e3

### B-209 Audit the studio for Monday's demo and write the demo script  `P1`
- Added: 2026-12-13 · source: Steff via orchestrator 261213-mild-ravine (demo Mon 14 Dec; focus UI/UX, not the engine)
- Done when:
  1. `docs/demo.md` holds a 5-8 minute demo script in numbered steps (cold open, first sound, code and grid/roll two-way edit, keyboard, mixer, arrange, agent if it works), each step naming the exact clicks or keys and what the audience should see and hear.
  2. Screenshots of every screen and canvas view in light, dark and stage at 1280x720, 1440x900 and 1920x1080, taken with muted chromium from a cold load (cleared storage), are in the sprint lead's data folder with an index.
  3. A findings list (Nielsen's 10 heuristics plus a cognitive walkthrough of every demo step) where each finding names the screen, the screenshot, the heuristic, severity 0-4, and a proposed Done-when line; every visible match of /placeholder|not built yet|B-\d{3}|TODO|lorem/i and every console or page error on the demo path is listed.
- Notes: the lead turns the findings into items. docs/design/*.png is old; judge the running studio only.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: docs/demo.md, 11 steps, about 6 min, walked in muted chromium at 1920x1080 Light and 1280x720 Stage, 12/12 steps, 0 console or page errors; 216 PNGs (24 screens x 3 themes x 3 sizes, ls count 216) with INDEX.md and findings.md (34 findings F-01 to F-34, Nielsen heuristic, severity, Done-when; regex matches, 0 console errors, time to first sound median 219 ms over 5 cold runs) in the lead's data folder sessions/261213-fleet-trail/data/audit/; lead read all three · commit 29e66ee, merge 7d5c808

### B-204 Keep playback when New arrangement opens a tab  `P2`
- Added: 2026-12-13 · source: B-194 worker 261213-mild-ocean (the live.edit swaps the playing pattern to the new, silent arrangement)
- Done when:
  1. With a pattern playing, pressing New arrangement opens the new tab and the old pattern keeps sounding until Play or Stop (playedEvents unchanged), Playwright in 3 browsers. Lead call (R24): opening a tab never changes what plays, as with any tab switch.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: arrange-new-playing.pw.ts (2 tests): after New arrangement from a playing pattern or arrangement, scheduled keeps growing and playedEvents stay the old pattern's; Play then plays the new arrangement, a placed clip is heard, Stop stops (worker: failed in 3 projects before the fix); lead run on main db8c989 with arrange.pw.ts and play-switch-race.pw.ts 33/33 in 3 browsers; worker full e2e chromium 270/0/10, firefox+webkit 530/0/30; unit 1296; typecheck 0; lead review only (LiveEdit keep flag, about 30 lines) · commit 4259c2a, merge db8c989

### B-202 Stop the old song when the song changes while Play is starting  `P2`
- Added: 2026-12-13 · source: B-192 review (261213-wise-reed, claude-sonnet-5-5)
- Done when:
  1. Switching song between pressing Play and the audio start means the old song never starts (today the LivePanel song-switch effect stops only `if (t.playing)`, so the old pattern starts anyway); a vitest or Playwright case presses Play under a held addModule (the play-edit-race.pw.ts method), switches song, releases, and asserts nothing plays.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: play-switch-race.pw.ts holds addModule, presses Play, switches song: nothing plays (worker: failed before the fix at playing true), next Play plays Song 2's 4 hh events; lead run of play-switch-race, library, play-edit-race, play-stop-race in 3 browsers 50/1 then library.pw.ts firefox --repeat-each=3 42/42 (a load flake); worker full chromium e2e 269/0/10, unit 1295, typecheck 0; lead review only (8-line change: Transport.starting, switch effect stops a starting Play) · commit ce65085, merge d2a4096

### B-208 Keep e2e runs silent on the Mac's speakers  `P1`
- Added: 2026-12-13 · source: Steff via orchestrator 261212-aware-canyon (10:58: random sounds on her Mac while sprint 19 ran full e2e suites)
- Done when:
  1. A full `npm run test:e2e` produces no sound on the default output device in any of the 3 browsers (chromium `--mute-audio`, and the firefox and webkit equivalents or a null audio sink), checked by ear with Steff's agreement, while the audio assertions (worklet levels, playedEvents) still pass.
- Notes: suspected cause, not yet verified: headed or headless Playwright browsers play the studio's audio through the real output. Ask Steff before any test run on her Mac until this is fixed.
- Started: 2026-12-13 · raised to P1 by lead 8 (brief: nothing may sound on Steff's Mac before any other e2e run)
- Done: 2026-12-13 · evidence: full 3-browser e2e on main 3716fee 11:49-11:55, 794 passed / 0 failed / 0 flaky / 40 skipped; Steff heard nothing from the speakers (11:55, via orchestrator 261213-mild-ravine); silent.pw.ts asserts the silent flag and a non-zero worklet peak; unit 1295, typecheck 0; lead review only · commit 57b4f83, merge 43c96fc

### B-003 Create the public repo CoachSteff/creamymusic and push  `P2`
- Added: 2026-12-12 · source: Steff (CoachSteff, 12 Dec 2026)
- Done when:
  - `gh repo view CoachSteff/creamymusic` shows the repo as public.
  - This repo has it as `origin`, and `main` is pushed.
  - Tabletop can read `BACKLOG.md` from it.
- Notes: Steff chose the owner and the name (Creamymusic, 12 Dec 2026). Push only after B-006, B-054 and B-062, so the first public commit carries the
  licence and the clean-room rule.
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Done: 2026-12-13 · evidence: `gh repo create CoachSteff/creamymusic --public --source=. --push` on Steff's request; `gh repo view` shows visibility PUBLIC, default branch main; `origin` tracks it and main (5e56709) is pushed; `gh api repos/CoachSteff/creamymusic/contents/BACKLOG.md` returns the file. Pre-push checks: no tokens or keys in tracked files, HANDOVER.md and handover/ git-ignored, samples CC0-1.0 or MIT (docs/samples.md).

### B-194 Add a "new arrangement" action to the Arrange view  `P3`
- Added: 2026-12-13 · source: B-035 worker 261213-alert-cherry (a tab holding a pattern opens read-only in Arrange with a hint; there is no way to start an arrangement from the view)
- Done when:
  1. The Arrange view offers a button that opens a new tab holding an empty arrangement (one B-048 operation), keyboard-reachable and announced (Playwright in 3 browsers, axe zero violations).
- Notes: sharpened in sprint 261213-light-coast (sprint 19). Expert gap: the new arrangement must be playable at once and say what to do next (an empty state with "add a clip"), and the new tab gets a never-reused id (B-035 seq). Primary: packages/ui-studio/src/arrange/ArrangeView.tsx (the read-only hint), tabs/model.ts addTab. Extra criteria: the button is in the Arrange view and in the tab's hint; the new tab's code parses back to the same tree; the announcement uses the tab strip's existing notice region (no third role=status). Every worker runs the FULL `STUDIO_PORT=<its port> npm run test:e2e` on its branch before hand-back, not only its own spec (B-182 broke tabs.pw.ts that way).
- Started: 2026-12-13
- Sprint: 261213-light-coast · worker: 261213-mild-ocean · attempt: 1
- Done: 2026-12-13 · evidence: attempt 1 (88e9b17), merge 3d9d8c8 (arrange.pw.ts conflict with B-193 resolved by keeping both, 24/24). Review claude-sonnet-5-5 (261213-clear-eclipse; ChatGPT Plus at its usage limit): PASS, 3 minor findings (filed B-206 and B-207; one read as correct), probes 11/12 (1 pre-existing). Worker: full e2e 785/0/40; without the fix 15 e2e and 3 vitest fail. Lead re-run: B-194 and 'arrange new' axe 15/15 in 3 browsers, core+mini arrange vitest 22/22. Main gate on 3d9d8c8: 1295 unit, typecheck 0, licences 311/0, third-party 0, design PASS, e2e 791/0/40, 0 flaky.

### B-193 Hear edits to a clip's tab while an arrangement plays  `P3`
- Added: 2026-12-13 · source: B-035 worker 261213-alert-cherry (a playing arrangement resolves the other tabs once per Play or edit, so typing in a clip's tab is heard only after the next Play)
- Done when:
  1. With an arrangement playing, an edit in a tab one of its clips references reaches the playing pattern on the next cycle (Playwright in 3 browsers, playedEvents).
- Notes: sharpened in sprint 261213-light-coast (sprint 19). Expert gap: re-resolve only when a tab that a clip references changes, not on every keystroke in any tab, and never restart the transport (the swap happens at the next cycle like any edit). Primary: packages/ui-studio/src/arrange/resolve.ts (tabResolver), LivePanel.tsx (built once per Play or edit), core query `resolve`. Extra criteria: an edit in an unrelated tab does not rebuild the playing arrangement (vitest on the resolver invalidation), and a parse error in the clip's tab keeps the last good pattern playing. Every worker runs the FULL `STUDIO_PORT=<its port> npm run test:e2e` on its branch before hand-back, not only its own spec (B-182 broke tabs.pw.ts that way).
- Started: 2026-12-13
- Sprint: 261213-light-coast · worker: 261213-deft-wolf · attempt: 1
- Done: 2026-12-13 · evidence: attempt 1 (6c363be), merge b32e0a3. Review gpt-6.2-astra not completed (ChatGPT Plus usage limit); fallback claude-sonnet-5-5 (261213-apt-spring): PASS, 0 defects against the criteria, 3 minor notes (no-op edits re-resolve, empty tab goes silent, uncaught play promise), probes 11/12 (1 probe bug). Worker: new arrange.pw.ts B-193 test 3/3 browsers, fails without the fix; full e2e 771/2 (the B-192 solo flake). Lead re-run: arrange vitest 10/10, arrange.pw.ts 18/18. Main gate on 3d9d8c8: 1295 unit, typecheck 0, licences 311/0, third-party 0, design PASS, e2e 791/0/40, 0 flaky.

### B-192 Keep a mixer or grid edit made while Play is starting  `P2`
- Added: 2026-12-13 · source: B-035 worker 261213-alert-cherry (LivePanel onEdit returns while transport.playing is still false, so playedNode is not updated; the likely cause of a one-off mixer.pw.ts flake)
- Done when:
  1. An edit made between pressing Play and the first audible event is heard on the next cycle (`__creamDebug.playedEvents` follows the edited code), Playwright in 3 browsers with an artificially slow audio start, and mixer.pw.ts passes 20 repeats in chromium.
- Notes: sharpened in sprint 261213-light-coast (sprint 19). Expert gap: an edit must never be lost to a race, so the fix is to keep the latest tree whenever it arrives (LivePanel onEdit while `transport.playing` is still false) and hand it to the transport once it starts, not to retry. Primary: packages/ui-studio/src/editor/LivePanel.tsx (onEdit, playedNode, start), transport.ts play(). Method: a test-only delay hook on the audio start (window.__creamDebug or a query flag, never shipped behaviour) so the race is reproducible. Extra criterion: a vitest or e2e case that fails on main without the fix. Every worker runs the FULL `STUDIO_PORT=<its port> npm run test:e2e` on its branch before hand-back, not only its own spec (B-182 broke tabs.pw.ts that way).
- Evidence (lead 261213-light-coast, 13 Dec 09:58): solo-move.pw.ts and solo-new-row.pw.ts fail in chromium under the full e2e load (4 of 770 in the B-035 gate, 3 in the first B-182 gate) and 1 in 50 alone with --repeat-each 10; the played events keep the pre-edit pattern, consistent with LivePanel.tsx:121 (`if (!transport.current!.playing) return`). Added criterion: solo-move.pw.ts and solo-new-row.pw.ts also pass --repeat-each 20 in chromium.
- Started: 2026-12-13
- Sprint: 261213-light-coast · worker: 261213-fluid-boulder · attempt: 1
- Done: 2026-12-13 · evidence: attempt 1 (18dc70c), merge 7926b1a. Review gpt-6.2-astra not completed (ChatGPT Plus usage limit at 10:20); fallback review claude-sonnet-5-5 (261213-wise-reed): PASS, 2 minor pre-existing findings (filed as B-202, B-203), probes 10/10. Worker: play-edit-race.pw.ts fails on main and passes in 3 browsers; mixer+solo-move+solo-new-row chromium --repeat-each 20 160/160; webkit mixer:64+solo-move --repeat-each 10 40/40. Lead re-run: transport vitest 87/87. Main gate on 7926b1a: 1288 unit, typecheck 0, licences 311/0, third-party 0, design PASS, e2e 773/0/40, 0 flaky.

### B-035 Add the arrangement timeline  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  1. An Arrange view (in the view switcher, B-076) shows track headers (name, colour, mute, solo), a bar ruler, clips on horizontal lanes and a playhead that follows the transport (Playwright in 3 browsers, rAF sampling for the playhead).
  2. Placing 3 clips on 2 tracks writes an arrangement node into the tree that plays them in order, as one B-048 operation per placement, verified by `query` over 8 cycles in vitest; the printed code parses back to the same tree.
  3. A clip is a reference to an existing tab's pattern (by tab or song-tab id) with a start bar and a length in bars; moving a clip by drag or Alt+Left/Right is one operation; axe zero violations in light, dark and stage.
- Notes: sharpened in sprint 261213-lively-glass (sprint 18). Expert gap: a DAW arranger snaps to bars, shows clip names, and lets keyboard users move clips. Engine and tree changes are clean-room (docs/clean-room.md): design the arrangement node from first principles in packages/core (schema v1 extension through the documented allow-list and validator generation, gen:validators and gen:allowlist as B-033 did). Mute/solo on track headers may reuse ^mute and ^solo (approved names). Keep the first version small: no clip resizing beyond whole bars, no automation.
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Started: 2026-12-13
- Sprint: 261213-light-coast · worker: 261213-alert-cherry · attempt: 2
- Review gpt-6.2-astra (261213-alert-fern, 49f43a0): FAIL, 3 findings (3 confirmed: recycled tab ids retarget clips; a clip outside a track passes validation; a 129+ char ref parses), probes 3/7. Sent back, attempt 2.
- Done: 2026-12-13 · evidence: attempt 2 (56af637), merge 7f19e46. Review gpt-6.2-astra: attempt 1 FAIL, 3 findings (3 confirmed, fixed: recycled tab ids, clip off a track, 129-char ref); attempt 2 PASS, 1 minor out-of-scope finding (filed as B-199), probes 6/6. Lead re-run: core+mini+ui-studio vitest 814/814, arrange.pw.ts+views.pw.ts 30/30 and axe canvas arrange 9/9 in 3 browsers. Main gate on 7f19e46: 1285 unit, typecheck 0, licences 311/0, third-party 0, design PASS; e2e 766/4/40, then a retry at 769/1/40. Every failure was chromium solo-move/solo-new-row, a pre-existing race (it failed in the B-182 gate before B-035 merged; 1 in 50 alone), tracked as B-192.

### B-182 Announce the transport status, and keep its full text reachable by keyboard  `P3`
- Added: 2026-12-13 · source: B-170 worker 261213-keen-obsidian and the Gemini review of B-170 (no live region on the status line; since B-170 its truncated text is only in a mouse tooltip)
- Done when:
  1. Play, Stop and sample-loading changes are announced politely by a screen reader (a role=status or aria-live region that the test sees update), and at 900x360 a keyboard-only user can read the full status text (for example a focusable status with the text in an accessible description, or no truncation of the part that matters); Playwright in 3 browsers, axe zero violations, and status-line.pw.ts still passes.
- Notes: sharpened in sprint 261213-lively-glass (sprint 18). The status span is in packages/ui-studio/src/editor/LivePanel.tsx (B-170 truncates it). A polite live region must not announce every playhead tick: only state changes (playing, stopped, samples loading/loaded/failed). Prefer showing the full text on focus or in a visible expanded form over a tabIndex on a non-interactive span if axe objects. Brand colours as in docs/design.md.
- Started: 2026-12-13
- Sprint: 261213-light-coast · worker: 261213-true-crow · attempt: 2
- Review gpt-6.2-astra (261213-quick-sunset, c237869): FAIL, 1 finding (1 confirmed: a loading -> ready change is announced only as "Stopped", nothing says the samples are available), probes 2/3. Sent back, attempt 2.
- Done: 2026-12-13 · evidence: attempt 3 (8c8756b), merge eb5c79b plus e2e fix dea5a6f (tabs.pw.ts: the transport status is now a second role=status and a tab stop). Review gpt-6.2-astra: attempt 1 FAIL, 1 finding (confirmed, fixed: loading -> ready not announced); attempt 2 FAIL, 1 finding (confirmed, fixed: an all-404 bank said Samples loaded); attempt 3 PASS, 1 minor out-of-scope note (an empty manifest says Samples loaded; not the shipped bank), probes 4/5. Lead re-run: ui-studio unit 231/231, status-line.pw.ts 12/12 and axe default+status focused 18/18 in 3 browsers. Main gate on dea5a6f: 1260 unit, typecheck 0, licences 311/0, third-party check 0, design PASS, e2e 746/0/40.

### B-032 Prepare the open-source release files  `P3`
- Added: 2026-12-12 · source: Steff (free open-source repo)
- Done when:
  - README, CONTRIBUTING (with the DCO sign-off and the clean-room rule), CODE_OF_CONDUCT and SECURITY.md
    exist.
  - A licence audit of production dependencies passes, allowing MIT, ISC, BSD, Apache-2.0 and OFL at runtime, plus MPL-2.0, CC-BY-4.0 and
    BlueOak-1.0.0 for build-time tools only (B-061), with no GPL, AGPL or LGPL, and its output is in `docs/third-party.md`.
  - The in-app About page shows the licence and the source URL.
- Notes: under MIT, a DCO is enough. A contributor licence agreement is not needed (ADR-006).
- Notes: sharpened in sprint 261213-lively-glass (sprint 18). Nothing outward-facing: write the files only, publish nothing. README and CONTRIBUTING exist; add CODE_OF_CONDUCT (Contributor Covenant 2.1 text is CC-BY-4.0: cite it) and SECURITY.md (report by email to the address Steff uses for the repo is unknown: say 'open a private security advisory on GitHub' instead of inventing an address). Generate docs/third-party.md from `npm run licences` data with a script so it can be rerun; the About page is a new panel or dialog in ui-studio showing MIT and github.com/CoachSteff/creamymusic, axe zero violations.
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Started: 2026-12-13
- Sprint: 261213-light-coast · worker: 261213-young-sapphire · attempt: 2
- Review gpt-6.2-astra (261213-true-reed, fea9850): FAIL, 3 findings (3 confirmed: third-party report can PASS while the audit fails; v1 lockfile gives an empty passing report; About links dead in Electron), probes 2/5. Sent back, attempt 2.
- Done: 2026-12-13 · evidence: attempt 2 (f65cf78), merge 66819e8. Review gpt-6.2-astra: attempt 1 FAIL, 3 findings (3 confirmed, fixed); attempt 2 FAIL, 2 findings (2 confirmed outside the criteria, filed as B-197 and B-198), probes 4/6. Lead re-run: licences 311/0, third-party --check exit 0, scripts vitest 19/19, about.pw.ts 6/6 and axe about 9/9 in 3 browsers. Main gate: 1253 unit, typecheck 0, licences 311/0, design PASS, e2e 728/0/40.

### B-090 Find an 808-style kit with a maker-issued CC0 dedication, or synthesise one  `P3`
- Added: 2026-12-12 · source: orchestrator 261212-aware-canyon (decision on the B-013 808 question, R24; Steff may overrule)
- Done when:
  1. An 808-style kit (bd, sd, hh, oh, cp at least) is in the sample bank, and its manifest entry links the
     rights holder's own CC0 or public-domain dedication, or states that the one-shots were rendered by our engine (MIT).
  2. docs/samples.md lists it like the other packs, and the sha256 manifest test passes.
- Notes: tidalcycles/sounds-tr808-fischer does not qualify: the public-domain claim comes from the collection maintainer,
- Notes: sharpened in sprint 261213-lively-glass (sprint 18). Prefer synthesising: render bd, sd, hh, oh and cp one-shots with our own engine or a small offline script in this repo (MIT), commit the WAVs plus the script that made them, and state that in the manifest. Do not use any third-party 808 samples. Engine code is clean-room; general DSP literature on analogue drum synthesis (sine with pitch envelope for the kick, noise plus tone for the snare, filtered noise for hats, clap as staggered noise bursts) is allowed input. Name the pack so it does not suggest a trademark (no 'Roland' or 'TR-808' in names).
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: synthesised: packages/ui-studio/scripts/analogue-kit.ts (MIT, pure arithmetic, encodeWav) renders public/samples/analogue an_bd, an_sd, an_hh, an_oh, an_cp (233,948 bytes); new manifest pack `analogue` (licence MIT, source = the script, new optional `rendered` statement), sw cache name regenerated; no Roland or TR-808 names; docs/samples.md lists it. Lead re-run: vitest samples.test.ts 23/23 (names, MIT, byte-identical re-render, kick 40-60 Hz, hats above 8 kHz ZCR, sha256 manifest); e2e samples and first-visit 5/5 chromium; worker: 3 fail with HEAD's manifest, a flipped byte fails sha256, npm test 1230, CLI render -15.8 dBFS RMS. Gemini 3.1 Pro: PASS, 0 findings; probes 5/5 pass (lead re-ran them), deleted with a stray scripts/test-noise.ts · commit 2a202cb, merge 0f3fa5d

### B-183 Keep moved, lengthened and added notes audible under solo and mute  `P3`
- Added: 2026-12-13 · source: B-177 worker 261213-fine-gust and Gemini probes of B-177 (moving `c3` out of `[c3 e3]^solo` gives `[~ e3]^solo, ~ c3`, silent; a resize gives `c3@2` outside the solo; a new step can land in a free step of a ^mute layer)
- Done when:
  1. moveNote and resizeNote under solo keep the note in a soloed lane or wrap its new lane in ^solo, and grid toggles and roll adds prefer an unmuted lane over a free step in a ^mute layer (vitest; the two failing Gemini probes kept in the sprint data folder as b177-solo-new-lane.gemini.test.ts pass once renamed to *.test.ts); Playwright in 3 browsers sees the moved note in `__creamDebug.playedEvents`. No mixer word renamed or added.
- Notes: sharpened in sprint 261213-lively-glass (sprint 18). B-177 added isSoloedLane/newLane in core grid.ts and an allowed-lanes filter for relocate in pianoroll.ts; reuse them. The mixer words are approved as named (Steff, 13 Dec 2026). Start by renaming the kept probe file to *.test.ts under packages/mini/src and watch it fail.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: core grid.ts isHeardLane (not ^mute, and soloed or no layer soloed) drives toggleCell; pianoroll.ts audible treats muted lanes as silent; moveNote and resizeNote of a heard note pass it as relocate's allowed filter and solo the new lane; addNote skips muted lanes. The kept B-177 probes are now packages/mini/src/solo-move.test.ts with two Restated expectations recorded in the file (resize prints [c3@2]^solo because c3@2^solo is a step-level solo the roll refuses; a probe that expected a muted cp now also asserts cp plays), both still asserting the note plays. Lead re-run: vitest mini and core 792/792 (one unreproduced failure in a run started alongside the gate; 4 reruns clean); e2e solo-move and solo-new-row 15/15 in 3 browsers; worker: 11 vitest and 9 e2e fail without the fix. Gemini 3.1 Pro: PASS, 0 findings; probes 11/11 pass (lead re-ran them), deleted · commit b48277b, merge 77eec76

### B-167 Give the keyboard's MIDI input the same failure message and Restart MIDI  `P4`
- Added: 2026-12-13 · source: B-111 worker 261213-sharp-quasar (keys/KeysPanel.tsx connectMidi still shows the raw browser error and offers no restart)
- Done when:
  1. A failed MIDI-input start in the keyboard panel shows "MIDI could not start." and the B-111 Restart MIDI action (Playwright with a stubbed failure, 3 browsers), and a Restart MIDI that has to reload the page warns first that undo history will be lost.
- Notes: sharpened in sprint 261213-lively-glass (sprint 17). Reuse what B-111 built for MidiOutputs (the message, the Restart MIDI action: a fresh attempt first, then a page reload); do not duplicate it, share it. The reload warning must name the loss plainly (undo history) and let the user cancel; nothing else is lost because songs persist. KeysPanel.tsx connectMidi catches at about line 231. Stubbed failure the way B-111's spec does it.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: new shared ui-studio/src/midi-restart.tsx (MIDI_FAILED, RELOAD_WARNING, midiFailure, RestartMidi) used by MidiOutputs and KeysPanel; a failed MIDI-input start shows 'MIDI could not start.' with Restart MIDI (an UnavailableError still says 'MIDI did not connect'); a reload needs window.confirm naming lost undo history, and cancel keeps the message and Restart MIDI, in both panels. Lead re-run: e2e keys-midi-restart and midi-restart 18/18 in 3 browsers; worker: 15/18 fail with src reverted (the 3 passing are B-111's unchanged first test), wider keys/midi/axe run 255/0. Gemini 3.1 Pro: FAIL on 1 minor finding with the criterion met: Restart MIDI stays clickable during its attempt, so repeated clicks can show the warning twice; confirmed, pre-existing in B-111's panel, filed as B-185. Probes 11/11 pass (lead re-ran them), deleted · commit dabd038, merge 9131df2

### B-156 Store sample names so `__proto__` cannot reach the prototype  `P4`
- Added: 2026-12-13 · source: B-098 worker 261213-agile-boulder (worklet.ts `Object.assign(this.bank, data.samples)` and audio-engine bank.ts decodeBank `index.counts[sound.name] = ...` set the prototype for a sound named `__proto__`, so that name is dropped silently)
- Done when:
  1. A manifest or sample set with a sound named `__proto__` either loads it as an ordinary own key or refuses it with a named error, and no object's prototype changes (vitest on decodeBank and on the worklet's bank merge, via a null-prototype object, defineProperty or a Map).
- Notes: sharpened in sprint 261213-lively-glass (sprint 17). Engine work: clean-room (docs/clean-room.md). Check every place a sound name becomes an object key: audio-engine bank.ts decodeBank (index.counts, roots), worklet.ts bank merge, and the sampleList from B-163. Prefer Map or null-prototype objects over a deny-list; `constructor` and `toString` must also work as plain sound names (B-098 used Object.hasOwn for lookup).
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: audio-engine decodeSteps builds counts, gains, roots and samples as Object.create(null); the worklet's bank and played maps are null-prototype, so Object.assign merges `__proto__` as an own key; also fixed played counts for constructor/toString, which read Object.prototype members. Lead re-run: vitest bank.test.ts and worklet.test.ts 20/20; worker: 3 fail without the fix, samples and sample-loading e2e 6/6 chromium, each test asserts Object.prototype unchanged. Gemini 3.1 Pro: PASS, 0 findings; its probe run hung (it could not run them); lead run 8/11 pass, 3 refuted: chunk size 0 loops forever but every caller passes CHUNK or Infinity; one probe's expected `{ '__proto__': 1 }` literal sets the prototype instead of a key; one assumes decodeSteps never yields; deleted · commit 9c2d884, merge 7896bb7

### B-168 Reorder projects, and undo a song move  `P4`
- Added: 2026-12-13 · source: B-113 worker 261213-dynamic-fox
- Done when:
  1. Projects reorder by drag and Alt+Shift+Up/Down, and the last song or project move can be undone the way a delete can (Playwright, 3 browsers; order survives a reload; axe zero violations).
- Notes: sharpened in sprint 261213-lively-glass (sprint 17). B-113 built moveSong with drag, Alt+Shift+Up/Down and a Move menu; mirror those for projects (a moveProject in the library model, persisted the same way). The undo should follow the existing delete-undo notice pattern in the library. Keyboard reorder must announce the new position to screen readers.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: library model moveProject plus drag and Alt+Shift+Up/Down on projects, announced 'Moved <name>, n of m projects'; 'Undo move' undoes the last song or project move until the next change; order persists. Lead re-run: e2e library.pw.ts 42/42 in 3 browsers (tests 11 and 12 reload and check the order); worker: axe library cases 27/27 incl. 'library undo move', unit 1210/1210, 3 unit and 5 e2e fail against HEAD's source. Gemini 3.1 Pro: PASS, 0 findings; probes 13/14 pass, 1 refuted (moveProject(-Infinity) goes to the end; no caller passes a non-integer, and moveSong from B-113 behaves the same), deleted · commit 04b6c04, merge 4014855

### B-177 Keep a new grid row audible under a soloed layer  `P3`
- Added: 2026-12-13 · source: B-172 worker 261213-young-creek (adding a row to `[c3 e3]^solo` makes the new layer a stack sibling, so it is silent while solo is on)
- Done when:
  1. Adding a row in the grid or a layer in the roll while some layer is soloed either makes the new row audible (it plays in `__creamDebug.playedEvents`) or shows a status-line hint that solo is on and names the soloed layer; the choice is stated in the hand-back (vitest on the operation, Playwright in 3 browsers).
- Notes: sharpened in sprint 261213-lively-glass (sprint 17). A musician expects a newly added row to be heard; prefer making it audible (for example adding the new layer inside the soloed group, or soloing it too) over a hint, unless that changes code the user did not touch; say which in the hand-back. Solo semantics are core/src/mixer.ts and the engine's stack rule (only soloed layers play when any is soloed). Do not rename or add mixer words. Grid add-row is core/src/grid.ts; roll add is pianoroll.ts. Show for each new test that it fails without the fix.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: chose audible: under solo a new grid row or roll note goes into a free step of a soloed layer, else into a new layer wrapped in ^solo; the user's soloed layer stays as typed; without solo nothing changes (core grid.ts isSoloedLane/newLane/toggleCell, pianoroll.ts addNote); the B-172 test that pinned the silent new layer now expects it soloed. Lead re-run: vitest solo-new-lane, mixer-lanes and core 143/143; e2e solo-new-row and mixer-lanes 12/12 in 3 browsers (playedEvents carry '0-1/4 cp' and '0-1/2 g3'); worker: 7 vitest and 6 e2e fail without the fix. Gemini 3.1 Pro: PASS, 0 findings; probes 2/4 pass, the 2 failures (move or resize of a soloed note into a plain lane goes silent) are outside the criterion and filed as B-183 with the probe file kept for it · commit 92fd671, merge a8e1b76

### B-170 Stop the transport status line from shifting the layout in a narrow window  `P4`
- Added: 2026-12-13 · source: B-088 worker 261213-tall-ruby (at 900 px the "Loading samples..." note wraps to about 5 lines and shrinks when samples load, moving the tab strip about 75 px)
- Done when:
  1. At 900x360 the tab strip's top does not move by more than 2 px between page load and samples loaded (Playwright, 3 browsers).
- Notes: sharpened in sprint 261213-lively-glass (sprint 17). Primary material: measure first at 900x360 in chromium (record the tab strip's top before and after samples load). Fix by reserving space or truncating the status line with a full-text tooltip, not by hiding the status from screen readers; the status keeps its live region. Brand colours as in docs/design.md.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: LivePanel.tsx status line is one line (Tailwind truncate) with the full text as title; measured first: the tab strip moved 80 px in 3 browsers at 900x360 when samples loaded. Lead re-run: e2e/status-line.pw.ts 3/3 (3 browsers); worker: 3/3 fail without the fix ('Received: 80'), live, play-latency, axe and reopen 159/159. Gemini 3.1 Pro: FAIL on 2 findings, both confirmed but outside the criterion (which it marks met): no live region (pre-existing; the lead's brief note was wrong) and truncated text reachable only by mouse tooltip; both filed as B-182. Probes 9/9 pass (lead re-ran them), deleted · commit 6568bde, merge 82e2b90

### B-152 Skip unplugged MIDI inputs when listening  `P4`
- Added: 2026-12-13 · source: B-147 worker 261213-airy-woods (platform/src/web.ts onMessage(inputId) looks the input up without the `present` filter, so listening on an unplugged input succeeds silently)
- Done when:
  1. `onMessage()` on an input whose state is 'disconnected' throws the same error as an unknown id, and listening works again once it is plugged back in (vitest with the fake).
- Notes: sharpened in sprint 261213-lively-glass. B-147 added the `present` filter to send() in packages/platform/src/web.ts; onMessage at web.ts:83 still lacks it. Also check what an already-registered listener does when its input unplugs and replugs (statechange): it must not double-fire after replug (vitest). The desktop app shares webMidi, so no desktop rebuild is needed beyond the unit test.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: platform web.ts onMessage() now applies the B-147 `present` filter, so an input with state 'disconnected' throws 'No MIDI input with id …' like an unknown id, and listening works again after replug; a kept listener and the studio's stop-and-relisten pattern each fire once per message after unplug and replug. Lead re-run: vitest packages/platform 30/30; worker: the unplugged test fails at web.test.ts:134 without the fix, the double-fire test bites when unsubscribe is a no-op; KeysPanel only listens on inputs() (already filtered), so the new throw cannot reach it. Gemini 3.1 Pro: PASS, 0 findings; probes 6/6 pass (lead re-ran them), deleted · commit 0d63fd5, merge b5c927b

### B-172 Let the grid and piano roll see through mixer nodes  `P3`
- Added: 2026-12-13 · source: B-033 worker 261213-sleek-cosmos (a layer with ^gain, ^pan, ^mute or ^solo opens read-only in the grid and roll, pointing to the mixer)
- Done when:
  1. `"bd*4^gain(0.5), hh*8^mute"` opens editable in the step grid and `"[c3 e3]^solo"` in the piano roll, with no read-only reason; a cell toggle or note add/move keeps every mixer node and its value in the printed code (vitest round trip on 8 patterns covering ^gain, ^pan, ^mute and ^solo, single and combined, on a lane and on a group).
  2. The grid row header and the roll layer label show the layer's mixer state (for example "muted" or "gain 0.5"), readable by screen readers, and axe reports zero violations (Playwright in 3 browsers).
  3. A Playwright test in 3 browsers toggles a grid cell on `bd*4^gain(0.5), hh*8^mute` and sees the code still carry `^gain(0.5)` and `^mute`, and the Mixer panel still shows that strip muted.
- Notes: sharpened in sprint 261213-lively-glass. The read-only reason is core/src/grid.ts:69; pianoroll.ts shares laneOf. Mixer helpers are core/src/mixer.ts (stripsOf, setGain...). Keep the ^gain/^pan/^mute/^solo spelling exactly as is: Steff has not yet answered on the names, so do not rename or add new mixer words. Each grid or roll edit stays one B-048 operation. Show for each new test that it fails without the fix.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: core grid.ts laneOf looks through ^gain/^pan/^mute/^solo on a whole row or group (also outside a whole-row ?), kept as Lane.strips; outerId returns the outermost strip, new wrapLane() rewraps a lane and the roll's whole-stack rewrite uses it; mixerWords() gives 'gain 0.5, pan 0.25, muted, solo'; StepGrid row header and PianoRoll layer line show it (screen readers read 'bd, gain 0.5'); no mixer word renamed or added; a mixer node on a step inside a row stays read-only with a new reason. Lead re-run: vitest mini mixer-lanes.test.ts and core 134/134; e2e mixer-lanes, grid and axe -g 'mixer|grid' 75/75 in 3 browsers; worker: mixer-lanes 15 vitest, axe 'mixer rows' 9 and mixer-lanes.pw.ts 6 all fail without the fix. Gemini 3.1 Pro: PASS, 0 findings; probes 11/11 pass (lead re-ran them), deleted · commit a34ecfe, merge 752fb46

### B-160 Let a sustain key hold the on-screen and computer-key notes  `P4`
- Added: 2026-12-13 · source: B-125 worker 261213-tall-glacier (the sustain pedal applies only to MIDI input; on-screen keys, the A row and Space/Enter ignore it)
- Done when:
  1. Holding Shift (or another documented key, named in the keyboard panel's help text and the key's tooltip) sustains notes played from the on-screen keys and the computer keys exactly as CC64 does for MIDI under B-125: a note let go of while sustain is down keeps sounding until sustain is released; a note still held when sustain is released sounds on; Stop clears everything (vitest on the Sustain model for the new source, Playwright in 3 browsers reading `__creamDebug`/worklet voices, rAF sampling where DOM meets audio time).
  2. The chosen key does not break existing shortcuts (Space/Enter, the A row, Alt+Shift+R and friends): the existing keys.pw.ts and keyboard specs pass unchanged; axe zero violations on the keyboard panel.
- Notes: sharpened in sprint 261213-lively-glass. Sustain lives in ui-studio/src/keys/keyboard.ts (per input and channel since B-125); KeysPanel.tsx wires it. A pianist expects sustain to latch on press and release on key-up, not toggle; if Shift collides with an existing binding, pick another key and say why in the hand-back. An on-screen sustain toggle button for touch users is welcome but optional.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: Shift (either key) or holding the new Sustain button in the keys bar latches sustain for pointer:, key: and button: notes via the B-125 Sustain class (keyboard.ts SUSTAIN_KEYS, LOCAL_NOTES, localPedal; KeysPanel counts holders, hears Shift's keyup window-wide and lifts on blur); help text and tooltip name Shift; Ctrl/Meta/Alt chords never engage it. Lead re-run: vitest keys 14/14; e2e keys-sustain and keys 63/63 in 3 browsers on the branch, and keys, keys-sustain, keys-focus 96/96 on main after merging with B-163; worker: keys-sustain 15/15 fail with src reverted, axe zero including a Shift-held case. Gemini 3.1 Pro: PASS, 0 findings (review half came back empty twice, third run reviewed); probes 6/7 pass, 1 refuted (needs one pedal prefix to be the start of another, which pointer:, key: and button: never are), deleted · commit a53f91e, merge 1447b8e

### B-163 Show each sample's root note in the sample list and to the agent  `P4`
- Added: 2026-12-13 · source: B-087 worker 261213-fresh-spruce
- Done when:
  1. The agent's list_samples tool reports `root` (MIDI number and note name, for example 36 and "C2") for each sound whose manifest has a root, and omits it for others (vitest with the fake host; the recorded provider fixtures are not re-recorded, since no paid runs are allowed).
  2. The studio's sample list shows the root as a note name beside each rooted sound (flbass shows C2/C3 per file or per sound, as the manifest says), Playwright in 3 browsers, axe zero violations.
- Notes: sharpened in sprint 261213-lively-glass. Manifest `root` per file came in B-087 (flbass 36/48); bankVoice uses 60-root. Note-name convention: C4 = 60 (say so in the UI tooltip). The tool lives in packages/agent-brain/src/tools.ts:222.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: new audio-engine sampleList(index) gives {name, variants, root?} with root {midi, note}, C4 = 60 (one root per sound when every variant shares it, else per variant: flbass [36 C2, 48 C3]); the studio transport and the CLI MCP host use it; list_samples description says C4 = 60; KeysPanel instrument list writes 'flbass · root C2, C3' with a tooltip. Lead re-run: vitest tools.test.ts, mcp.test.ts and audio-engine 81/81; e2e keys and axe -g 'sample list|keyboard' 24/24 in 3 browsers, axe zero; worker: 2 vitest and the Playwright sample-list test fail with src reverted; no fixture re-recorded. Gemini 3.1 Pro: PASS, 0 findings; probes 19/19 pass, deleted · commit 5b4af29, merge 97917c5

### B-084 Make the cream CLI run on every Node version the repo claims  `P3`
- Added: 2026-12-12 · source: Gemini review of B-051
- Done when:
  1. The root `engines.node` names the first Node release that strips TypeScript types without a flag, verified
     against the Node.js changelog (URL cited in the commit), or the CLI ships a built `.js` bin so `>=22` holds.
  2. `npx cream render packages/cli/test/fixtures/euclid.json --cycles 1 -o /tmp/x.wav` passes on that minimum
     Node version (for example via `npx -p node@<min> node packages/cli/src/cli.ts ...`), recorded in the item.
- Notes: publishing the CLI (B-042) will need a built bin anyway, since Node does not strip types under node_modules.
- Notes: sharpened in sprint 261213-lively-glass. Primary material: the Node.js changelog entries for type stripping (verify version and URL, do not recall). Prefer the engines bump over a build step if the minimum is an LTS line; record the exact `npx -p node@<min>` command and output in the hand-back. Do not install a global Node.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: root engines.node is now "^22.18.0 || >=23.6.0" (package.json, lockfile, README), citing nodejs CHANGELOG_V22.md#22.18.0 and CHANGELOG_V23.md#23.6.0 (type stripping on by default, nodejs/node#56350). Lead re-run: `npx -y -p node@22.18.0 -c 'node packages/cli/src/cli.ts render packages/cli/test/fixtures/euclid.json --cycles 1 -o /tmp/lead-b084.wav --json'` -> v22.18.0, {frames:88200, sampleRate:44100}, exit 0; the same on node@22.17.0 fails and writes no file; worker: 23.5.0 fails, 23.6.0 renders, vitest packages/cli 24/24. Gemini 3.1 Pro: FAIL, 1 finding (refuted: it asked for this evidence line, which the lead records at close); probes 2/2 pass, deleted · commit d7d3768, merge a7a99c6

### B-033 Add the mixer with channel strips and meters  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  1. A Mixer panel shows one strip per track, a track being one layer of the shown tab's top-level stack (each comma-separated part), with gain, pan, mute and solo; each control change is exactly one B-048 operation, and the printed code parses back to the same tree (vitest round trip on 5 stacks; Playwright in 3 browsers sees the code change).
  2. Muting one track removes only that track's events from the rendered output, and solo keeps only the soloed tracks (vitest on queried events and a Playwright check of the event log with __creamDebug, 3 browsers); un-muting restores the original code exactly.
  3. Each strip's meter (packages/ui-studio/src/controls/Meter.tsx, B-016) follows that track's own signal through a per-track AnalyserNode or worklet level: a silent track reads -Infinity dB (or the meter floor) while a playing one moves (Playwright, chromium).
  4. Axe reports zero violations on the mixer in light, dark and stage; strips are keyboard-operable (Fader and Knob already are).
- Notes: sharpened in sprint 261213-plain-comet. How mute and solo appear in code is the worker's call, but they must round-trip through the mini/tree printer and use names in the allow-list (packages/core/src/allowlist.json), or add them through its documented process. The look-ahead limiter from the B-081 note is out of scope; file it. Brand colours as in docs/design.md. Engine changes are clean-room (docs/clean-room.md).
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Notes (2026-12-12, B-081 worker 261212-silver-lion): the master soft clipper (B-081) is memoryless and per channel, so dense mixes distort rather than duck; a deterministic look-ahead limiter on the master bus belongs with this mixer. Hard-panned voices at gain 1 already reach the clipper knee.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: Mixer panel with one strip per top-level stack layer (stripe, code, Meter, level Fader, pan Knob, Mute, Solo); new tree nodes gain, pan, mute, solo written as ^gain(x), ^pan(x), ^mute, ^solo (schema, validators and allow-list regenerated through gen:validators and gen:allowlist); mixer edits splice only the touched text and fall back to a full print if the splice does not parse back; engine SoundParams postgain and track with per-track dry peaks via a worklet 'levels' message. Lead re-run: vitest mixer, ui-studio mixer and roundtrip 37/37; e2e/mixer.pw.ts 7 passed, 2 skipped (meter test chromium only, by design); typecheck 0; axe 129/129 after merging with B-136's case; worker: 31 vitest and 6 chromium e2e/axe fail with the implementation reverted. Gemini 3.1 Pro: PASS, 0 findings; probes 15/15 pass, deleted · commit 5106311, merge 7b77456

### B-136 Edit a `?` on a whole row or group in the grid and roll  `P3`
- Added: 2026-12-13 · source: B-114 worker 261213-airy-coyote (`bd*4?` or `[bd sd]?` stay read-only; only single-step `?` is editable)
- Done when:
  1. The grid and roll show a row- or group-level `?` (its probability visible on the row header) and keep it through cell edits, so `"bd*4?"` and `"[bd sd]?"` are editable and print back with the `?` and amount kept (vitest round-trip, Playwright in 3 browsers).
- Notes: sharpened in sprint 261213-plain-comet. B-104 just merged polymeter (span per lane) and B-103 roll edits; single-step `?` is a LaneCell `degrade` (B-114). Toggling a cell in a row-level `?` lane keeps the row's `?`; an e2e test shows the row header's probability, with axe zero violations.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Restated: "`[bd sd]?` is editable" -> "`[bd sd]?, hh*4` and `[bd sd bd sd]?` are editable", because a single 2-step row is read-only in the grid for every pattern (4, 8 or 16 steps, B-022), with or without `?`; the `?` rule itself is unchanged.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: core reads a whole-lane `?` as Lane.degrade (bd*4?, [bd sd bd sd]?, bd(3,8)?, nested amounts), outerId(lane) keeps the `?` through lane delete and stack rebuilds, pianoroll operation() rewraps rewritten lanes; grid row header shows ?0.3 with sr-only 'drops 30% at random', roll shows a per-layer chance line. Lead re-run: row-degrade.test.ts 34/34; e2e row-chance and grid 42/42 in 3 browsers; worker: 216 passed across row-chance, axe, grid, roll, polymeter; 33 vitest and 18 Playwright fail with src reverted. Restated test input (see Restated line). Gemini 3.1 Pro: PASS, 0 findings; probes 11/11 pass, deleted · commit 2c2f300, merge a5a7982

### B-164 Add a channel argument and an all-notes-off tool to the agent's MIDI tools  `P4`
- Added: 2026-12-13 · source: B-151 worker 261213-deft-zenith
- Done when:
  1. send_midi_note takes an optional channel 1..16 (default 1; anything else is an "Error: ..." result) and a new tool sends all-notes-off (CC123) on an output, vitest with the fake MIDIAccess; the studio host connects MIDI once per run rather than per call.
- Notes: sharpened in sprint 261213-plain-comet. Tools live in packages/agent-brain/src/tools.ts (B-151); the studio host wiring is ui-studio/src/agent/host.ts. The tool count in adapters.contract.test.ts changes; the recorded provider fixtures check the tool list, so update their expectations without re-recording (no paid runs) and say so in the hand-back.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: send_midi_note takes channel 1..16 (default 1; 0, 17, 1.5 and '2' return an Error and send nothing); new send_midi_all_notes_off sends CC123 on one channel or all 16; shared connectedOutput() error; studioHost caches the connect promise per run and retries after a failed connect; MCP still leaves MIDI tools out. Lead re-run: vitest agent-brain and ui-studio/src/agent 43/43; worker: e2e agent-midi 3/3 browsers, 6 tests fail on HEAD, the host test fails with 4 connects instead of 2; no fixture re-recorded (the contract test takes its tool list from tools). Gemini 3.1 Pro: PASS, 0 findings; probes 4/4 pass, deleted · commit 6445631, merge 39b5077

### B-162 Let `freq` transpose a sample as `note` does  `P4`
- Added: 2026-12-13 · source: B-087 worker 261213-fresh-spruce (only `note` moves a sample from its root; `freq` on a bank sound does nothing)
- Done when:
  1. `s("flbass") freq(130.81)` renders at 130.81 Hz within 1 % (the B-087 pitch test pattern), and `freq` with `note` on the same event follows one documented precedence (vitest).
- Notes: sharpened in sprint 261213-plain-comet. B-087 put bankVoice (audio-engine bank.ts) in charge of a sample's transposition from its root; freq maps to a note via 12*log2(f/440)+69 there. Clean-room applies.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: audio-engine bankVoice turns a positive finite freq into note 12*log2(f/440)+69 before the B-087 root shift; freq wins over note (as for synths), documented in bankVoice and params.ts; 0, negative, NaN and Infinity are ignored. Lead re-run: vitest bank.test.ts and pitch.test.ts 22/22 (flbass freq 130.81 renders at 130.81 Hz within 1 %, flbass:1 freq 261.63 at 261.63 Hz, freq with note 60 renders 130.81 Hz); worker: the 2 new tests fail with bank.ts reverted. Gemini 3.1 Pro: PASS, 0 findings; probes 12/12 pass, deleted · commit 615ef47, merge de8c8a8

### B-104 Show polymeter in the step grid and piano roll  `P3`
- Added: 2026-12-12 · source: B-022 and B-023 workers
- Done when:
  1. Lanes with different step counts (for example `bd*4, hh*8` and `bd(3,8), hh*6`) show in the step grid and piano roll on the least common multiple of their steps, with longer cells for the coarser lane, instead of opening read-only; editing a cell writes one B-048 op that keeps each lane's own step count (vitest round trip on 10 polymeter patterns: tree -> view -> tree gives the same events over 4 cycles).
  2. ROLL_MAX_STEPS (packages/core/src/pianoroll.ts:13, now 32) is raised to 64 or the limit is justified in docs/design.md; a 64-step pattern stays usable with horizontal scrolling and the playhead in view (Playwright in 3 browsers).
  3. Axe reports zero violations on a polymeter grid and roll; the existing grid and roll e2e specs pass.
- Notes: sharpened in sprint 261213-plain-comet. An LCM above the view's limit stays read-only with a one-line reason naming the limit (B-166 tracks wrong reasons). Brand colours as in docs/design.md.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: core readLanes on the LCM of lane step counts with per-lane span; grid cells span columns (aria-colspan), toggleCell keeps each lane's step count; ROLL_MAX_STEPS 32 -> 64 with the limit set in docs/design.md; roll scrolls sideways and shows a playhead (Transport.cycle, LiveCode.playhead) kept in view. Lead re-run: polymeter.test.ts 51/51 (20 polymeter patterns, tree -> view -> tree same events over 4 cycles; bd*4, hh*8 on 8 columns; bd(3,8), hh*6 on 24); e2e polymeter, roll and grid 87/87 in 3 browsers; axe 111/111 after merging with B-113's axe case. Gemini 3.1 Pro: FAIL, refuted (the playhead 'hidden under sticky keys' premise is false, the roll has no sticky keys; toggleCell with an out-of-grid column only from a direct call, the UI never passes one); probes 11/13, the 2 failures are that same direct-call case; deleted · commit e37e2b6, merge 1fdf711

### B-113 Reorder songs and move them between projects in the library  `P3`
- Added: 2026-12-12 · source: B-075 worker 261212-alert-tiger
- Done when:
  1. Songs reorder by pointer drag and by Alt+Shift+Up/Down on a focused song, within a project (packages/ui-studio/src/library/LibraryColumn.tsx and model.ts); a vitest on the model covers reorder at both ends and a no-op.
  2. A "Move to project" action (menu or button with an accessible name) moves a song to another project and keeps it open if it was open.
  3. Order and project survive a reload (Playwright in 3 browsers), the moves are announced in a live region, and axe reports zero violations.
- Notes: sharpened in sprint 261213-plain-comet. A moved song keeps its id, so its tabs and closed-tab stack (B-112, keyed by song id) follow it.
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: library/model.ts moveSong (clamped, id kept, no-op returns the same object); LibraryColumn drag with drop indicator and Esc cancel, Alt+Shift+Up/Down, a 'Move <song> to project' menu button; moves announced in the status line. Attempt 2 fixed a Gemini-found, lead-confirmed defect: after an Escape-cancelled drag every library click was ignored (new e2e test 10 fails 3/3 on 0cf058e). Lead re-run: model.test.ts 17/17; e2e/library.pw.ts 36/36 in 3 browsers (reorder and move survive a reload); worker: axe library move menu 0 violations in 3 themes. Gemini 3.1 Pro: attempt 1 FAIL, 2 majors (one confirmed and fixed, ArrowDown bubbling refuted: MoveMenu renders outside the tree); attempt 2 PASS, 0 findings (first re-run returned empty output and was repeated); probes 7/7 pass, deleted · commits 0cf058e, 4440b67, merge b75a135

### B-088 Add a browser-safe reopen shortcut and touch dragging for tabs  `P3`
- Added: 2026-12-12 · source: B-073 worker 261212-eager-salmon
- Done when:
  1. Besides Ctrl/Cmd+Shift+T, a second binding that Chrome, Firefox and Safari pass to the page (for example Alt+Shift+T; check each browser's documented reserved shortcuts and cite them in the commit) reopens the last closed tab; the Undo close tooltip names both bindings; an e2e test uses the second binding in 3 browsers.
  2. Tabs reorder by touch drag without scrolling the page (touch-action set on the tab strip; a Playwright test with hasTouch in chromium and webkit drags a tab and checks the order and window.scrollY unchanged).
- Notes: sharpened in sprint 261213-plain-comet. Tabs live in packages/ui-studio/src/tabs/EditorTabs.tsx; reopen uses the per-song ClosedTabs store in App (B-112).
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: EditorTabs.tsx: Alt+Shift+R (Option+Shift+R, matched on e.code) reopens the last closed tab, Alt+Shift+T avoided because Chrome binds it on Windows/Linux (vendor lists cited in the commit); Undo close tooltip names both bindings; tab strip touch-action none. Lead re-run: e2e/tabs.pw.ts 32 passed, 1 skipped (firefox touch by design); chromium real CDP touch drag keeps scrollY and the canvas scrollTop, webkit uses pointer events plus computed touch-action because Playwright WebKit cannot touch-move. Gemini 3.1 Pro: PASS, 2 minor test notes (A's text unchecked after the key; webkit synthetic events not pointer-captured), accepted as is; probes 3/3 pass, deleted · commit f42490a, merge 14eea41

### B-111 Recover from a failed CoreMIDI start without restarting the app  `P3`
- Added: 2026-12-12 · source: B-105 worker 261212-refined-otter (InvalidStateError from Web MIDI persists for the process lifetime)
- Done when:
  1. When requestMIDIAccess fails (for example InvalidStateError), the MIDI panel says in one plain line that MIDI could not start and offers a "Restart MIDI" button that recovers without restarting the app (renderer reload or a fresh access attempt), and a successful retry lists the ports again.
  2. A desktop e2e (packages/desktop/e2e/midi.pw.ts) stubs the first access to fail, sees the message and the button, clicks it, and sees the outputs listed; the web build shows the same message under a stubbed failure (Playwright, chromium).
  3. `npm run desktop:build` and `npm run test:desktop` pass in the worker's worktree (never in the main checkout; never quit Steff's running app).
- Notes: sharpened in sprint 261213-plain-comet. The desktop app shares the web MIDI layer (packages/platform/src/web.ts).
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: MidiOutputs.tsx: a failed requestMIDIAccess shows 'MIDI could not start.' and Restart MIDI (fresh attempt first, page reload if that fails too; UnavailableError keeps its own message). Lead re-run: e2e/midi-restart.pw.ts and midi-outputs.pw.ts 9/9 in 3 browsers; test:desktop 10/10 in the worker's worktree (new desktop test: stubbed failure, message, button, outputs listed); worker: both new tests fail on HEAD. Not verified: recovery from a real CoreMIDI InvalidStateError (cannot be triggered here). Gemini 3.1 Pro: PASS, 0 findings; criterion 3 'unverifiable' checked by the lead (desktop run above and sprint main gate); probes 6/6 pass, deleted · commit b509d36, merge 8effefe

### B-103 Add, delete and lengthen notes in the piano roll  `P3`
- Added: 2026-12-12 · source: B-023 worker 261212-wild-pulsar
- Done when:
  1. In the piano roll (packages/ui-studio/src/roll/PianoRoll.tsx), a click on an empty cell adds a note and Delete (or Backspace) removes the selected note, each as exactly one B-048 operation and one undo step (Playwright, chromium, firefox, webkit, counting ops via the studio's op log or the code change).
  2. Dragging a note's right edge lengthens it, and a keyboard equivalent (for example Shift+Right/Left on the selected note) does the same; the result is written as `@` or `_` and parses back to the same roll (vitest round trip on at least 10 patterns with lengths; Playwright for the pointer drag in 3 browsers).
  3. The B-023 round trip (existing roll tests) still passes and axe reports zero violations on the roll.
- Notes: sharpened in sprint 261213-plain-comet. Use the existing roll cell model and core `cellNode` (B-114); a `?` step keeps its degrade when lengthened. Brand colours as in docs/design.md.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: core addNote, deleteNote, resizeNote (exported), readLanes reads whole-step lengths as length plus tie cells, rollToTree writes @n, moveNote keeps length; PianoRoll click adds, Delete/Backspace removes, a right-end handle and Shift+Right/Left resize. Lead re-run: vitest pianoroll and pianoroll-edit 140/140 (12-pattern length round trip, `?` kept through resize); e2e/roll.pw.ts 39/39 in 3 browsers (exact op from gridOps, one undo step each, drag); worker: axe piano roll 18/18, 52 vitest and 27 Playwright fail on HEAD~1. Gemini 3.1 Pro: FAIL on one blocker, refuted (gemini CLI expanded `@2`-style weights in the piped diff into file paths; the files hold `c3@2` etc., 0 matches for @packages or @docs); probes 7/7 pass, deleted · commit 10ad792, merge 065ed5f

### B-126 Stop the service worker re-downloading app files on a first visit  `P3`
- Added: 2026-12-13 · source: B-086 worker 261212-strong-cliff (the worker refetches every URL in its cache message, including JS, CSS and the manifest the page already loaded)
- Done when:
  1. On a first visit in Chromium e2e (service workers allowed), no app file's body (JS, CSS, index.html, manifest.json) is downloaded twice: every second request for a URL is conditional and answered 304 or served from cache, checked by status and If-None-Match, and the test fails if the worker forces a body (cache 'reload').
  2. samples/manifest.json is requested once per load, not twice: the page puts the response it fetched into the cache, as it does for sample files, and the worker uses that copy (a test counts manifest requests per load, first and second visit).
  3. After that first visit, going offline and reloading still opens the studio and plays (the existing offline e2e passes unchanged).
- Notes: restated by the lead (R24) after worker 261213-amber-wolf measured that the 102 second requests on a first visit are all conditional with no body (Vite's Vary: Origin defeats force-cache), so one request per URL needs a boot change (wait for the worker before loading the app) that costs first-paint time; not worth it for a P3.
- Notes: sharpened in sprint 261213-plain-comet. B-100 made the worker fill gaps only; on a first visit the cache is empty, so the page's own responses need to reach the cache (for example the fetch handler putting responses once the worker controls, or the page handing over what it has). public/sw.js and src/offline.ts.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Restated: "each app file downloads once (1 request per URL)" -> "no app file body downloads twice, and the manifest is fetched once per load", because the worker measured that all 102 second requests on a first visit are conditional with no body.
- Done: 2026-12-13 · evidence: criteria restated by the lead (R24) after the worker measured that first-visit second requests are all conditional with no body. sw.js reads the manifest from its cache and the fetch handler awaits the manifest's cache write; samples.ts puts the fetched manifest into the worker's cache (also closing a race where neither side stored it). Lead re-run: e2e/first-visit.pw.ts and samples.pw.ts 10 passed, 5 skipped (first-visit is Chromium only; Firefox offline skip existed); worker: fails with put() cache:'reload' (103 bodies) and with HEAD's code (manifest requested 3 times, expected 1). Gemini 3.1 Pro: PASS, 0 findings; probes 10/10 pass, deleted · commit 247886e, merge 6c3658d

### B-151 Give the agent a MIDI send tool  `P4`
- Added: 2026-12-13 · source: B-147 worker 261213-airy-woods (agent-brain has no MIDI or OSC tool, so B-147's tool criterion had no target)
- Done when:
  1. packages/agent-brain/src/tools.ts gains `list_midi_outputs` and `send_midi_note` (output id, note, velocity, duration); an unknown or unplugged (state 'disconnected') id returns an "Error: ..." tool result naming the id (vitest with the fake MIDIAccess, including the adapters contract test).
  2. The studio host wires both tools to the platform MIDI layer (packages/platform/src/web.ts), and a Playwright test (chromium) with a scripted LLM stub, no paid model, sees the fake MIDI output receive the note-on and the matching note-off.
  3. The tool descriptions say what each tool does in one plain line, and the agent's system prompt or tool list in docs is updated where tools are listed.
- Notes: sharpened in sprint 261213-plain-comet. No MIDI output chosen means an error, not a guess (B-148 is the output picker). Desktop shares webMidi, so no desktop change is expected.
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: agent-brain tools list_midi_outputs and send_midi_note (velocity 100, duration 0.5 s default; note-off scheduled with the note-on); StudioHost.midi() wired App -> LivePanel -> runStudioAgent; MCP leaves both out; docs/prd.md 4.1 lists them. Lead re-run: vitest agent-brain 31/31 incl. adapters contract (10-tool wire set for 5 providers); e2e/agent-midi.pw.ts 3/3 browsers with the scripted stub fixture openai-midi.json (fake output gets 0x90 60 96 then 0x80 60 0; unknown and unplugged ids error with the id). Gemini 3.1 Pro: FAIL on one finding, refuted (the contract test checks the full tool set on every provider and passes; its fixtures are real provider recordings, so adding a MIDI one needs a paid model run, outside the item); probes 7/7 pass, deleted · commit e16ffd8, merge 7aee6d5

### B-087 Give each sample a root note so `note` plays it in tune  `P3`
- Added: 2026-12-12 · source: B-013 worker 261212-windy-cove
- Done when:
  1. packages/ui-studio/public/samples/manifest.json carries an optional `root` (MIDI note) per file, with a sound-level fallback, set for both flbass files from their source names (01_c2 -> 36, 08_c3 -> 48); every other sound keeps today's C4 (60) default; the manifest schema/loader tests cover a missing, valid and invalid root.
  2. `note` on a sample transposes from that root (packages/ui-studio/src/transport/voices.ts and the audio-engine bank), so `s("flbass") note("c3")` renders at its recorded pitch: a vitest on an offline-rendered buffer finds the fundamental within 1 % of 130.81 Hz, and `note("c4")` within 1 % of 261.63 Hz.
  3. The keyboard (liveVoice) uses the same root, and the service-worker cache name changes with the manifest (scripts/gen-sw-cache.ts) so `npm test` stays green.
- Notes: sharpened in sprint 261213-plain-comet. Pitch-detect with a plain autocorrelation or FFT peak written in the test; no new dependency.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: manifest.json `root` per file with sound fallback (flbass 36 and 48); audio-engine bank.ts validates roots and records non-60 ones in BankIndex.roots; bankVoice shifts note by 60-root, used by voice(), liveVoice() and the CLI render; sw.js cache name regenerated. Lead re-run: vitest bank, pitch, samples, sw 38/38 (flbass note 48 measured 130.18 Hz, 0.48 % off; note 60 and liveVoice within 1 %); typecheck 0; worker: new tests fail on HEAD (bank 6, pitch 4/4). Gemini 3.1 Pro: PASS, 0 findings; probes 10/10 pass, deleted · commit 74feef2, merge cd28299

### B-115 Let the arp rate knob reach fractional rates  `P3`
- Added: 2026-12-12 · source: B-077 worker 261212-safe-finch (rate 3/2 written in code shows but cannot be picked)
- Done when:
  1. The arp rate control (packages/ui-studio/src/arp/ArpPanel.tsx) offers 1/4, 1/3, 1/2, 2/3, 3/4, 3/2 alongside the whole rates 1 to 32, reachable by pointer and keyboard.
  2. Picking a fraction writes one set-param op whose printed code parses back to the same rate (vitest round-trip for each fraction) and the Playwright test sees the code change in 3 browsers.
  3. A rate in code that is not on the list (for example 5/3) still shows as written and is not rewritten.
- Notes: sharpened in sprint 261213-steady-swan. Brand colours as in docs/design.md.
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: pure src/arp/rate.ts (RATES 1/4..32 incl. 1/3, 1/2, 2/3, 3/4, 3/2; ratePosition, rateAt); an unlisted rate sits between its neighbours, shows as written and writes nothing until moved. Lead re-run: `npx vitest run src/arp` 11/11 (one set-param op per fraction, parseMini round-trip); `npx playwright test e2e/arp.pw.ts` 18/18 in 3 browsers (arrow keys through every fraction, Home, pointer drag; 5/3 untouched); worker: fails on old ArpPanel and old list. Gemini 3.1 Pro: PASS, 0 findings; probes 8/11, the 3 failures refuted (rate 1000 moved down giving 32 is the right neighbour; out-of-range and Infinity v never reach rateAt because Knob.tsx:24 clamps to [min, max]); deleted · commit cf0aef1, merge 333f65f

### B-125 Add velocity and sustain pedal to the keyboard  `P3`
- Added: 2026-12-13 · source: B-078 worker 261212-lucid-crystal
- Done when:
  1. Velocity: a fake-MIDI note-on at velocity 32 sounds quieter than at 127 (worklet peak ratio below 0.5 in Playwright, 3 browsers); the scaling already exists (KeysPanel.tsx:214, voices.ts:44), so this pins it.
  2. Sustain: with CC64 >= 64 a released MIDI note keeps sounding (`liveNotes()` has no off, aria-pressed false) until CC64 < 64 releases it; a note still physically held when the pedal lifts keeps sounding (vitest on the hold logic and a fake-MIDI Playwright test, 3 browsers).
  3. Stop clears sustained notes as well (B-121 behaviour holds: liveNotes() empty, peak 0).
- Notes: sharpened in sprint 261213-steady-swan. MIDI input reaches KeysPanel.tsx:214; check the platform MIDI message parser passes control changes through. Fake MIDI as in the existing keys.pw.ts MIDI test.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: parseMidi returns CCs; pure Sustain class in keys/keyboard.ts; KeysPanel holds released MIDI notes while CC64 >= 64 per input and channel, lifts only sustained ones, Stop/unplug/unmount clear them; velocity scaling pinned. Lead re-run: `npx vitest run src/keys` 10/10; `npx playwright test e2e/keys.pw.ts -g 'velocity|sustain' --repeat-each=5` 45/45 in 3 browsers at load 15 (velocity peak ratio 0.25; level() reads a continuously sustained tone, not sparse hits); worker: all 3 new e2e and the vitest fail on HEAD. Gemini 3.1 Pro: PASS, 0 findings, probes 11/11, deleted. Follow-ups B-160, B-161 · commit f62a2a8, merge ac9aeda

### B-112 Keep the closed-tabs stack per song  `P3`
- Added: 2026-12-12 · source: B-075 worker 261212-alert-tiger
- Done when:
  1. Ctrl+Shift+T after switching songs A, B, A reopens the tab last closed in A, not one closed in B; in B it reopens B's last closed tab (Playwright, chromium, firefox, webkit).
  2. A vitest on the tab model (packages/ui-studio/src/tabs/model.ts, reopen at :72) covers two songs with interleaved closes.
- Notes: sharpened in sprint 261213-steady-swan. Tab ids repeat across songs, so key the stack by song id (as LiveCode does with `${song.id}/${tabId}`, B-135). Whether the stack survives a reload is out of scope.
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: ClosedTabs<T> store keyed by song id in src/tabs/model.ts, held per page in App next to the per-song EditorStates (the old useRef in EditorTabs was wiped by its per-song remount). Lead re-run: model.test.ts 10/10; library.pw.ts '7. Ctrl/Cmd+Shift+T reopens the last tab closed in the open song' 3/3 in chromium, firefox, webkit; worker: fails 3/3 on original src and on a shared stack, vitest fails 1/10 on a shared stack; npm test 968, typecheck 0, licences 311/0. Gemini 3.1 Pro: PASS, 0 findings, probes 11/11, deleted. Follow-up B-159 · commit 01c6f53, merge e544d11

### B-099 Cap step replication so `a!200000` fails readably  `P3`
- Added: 2026-12-12 · source: Gemini probe of B-091 (confirmed by the lead: `a!200000` throws RangeError, `a!100000` parses)
- Done when:
  1. The `!` replicate count in packages/mini/src/parse.ts (bare `!` at :190 and `!n` as a modifier) has a named maximum (for example MAX_STEPS = 4096 per sequence), and a larger count throws MiniSyntaxError with line and column (vitest at 4097, 200,000 and 10,000,000; 4096 parses).
  2. Replicated steps are appended without a spread into a call, so no count below the maximum can overflow, and the B-053 behaviour suite and packages/mini/src/roundtrip.test.ts pass unchanged.
- Notes: sharpened in sprint 261213-steady-swan. mini is an engine package: clean-room applies (docs/clean-room.md); write from the documented behaviour only.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: MAX_STEPS = 4096 (parse.ts, exported from mini index); `!n` over the max, and bare `!` or copies pushing a sequence past it, throw MiniSyntaxError at line and column; replicated steps appended with a for-of loop, no spread. Lead re-run: `npx vitest run packages/mini` 476/476 (steps.test.ts 10/10 incl. 4097, 200,000, 10,000,000 failing at 1:3 and a!4096 parsing; roundtrip and B-053 suites unchanged); worker: 7/10 fail with RangeError on the unfixed parser. Gemini 3.1 Pro: PASS, 0 findings, probes 11/11 (nested exponential growth noted, added to B-158), deleted · commit 7747911, merge 9f73244

### B-128 Document how to repeat a single e2e spec  `P3`
- Added: 2026-12-13 · source: B-100 worker 261212-windy-zinc (`npm run test:e2e -- --repeat-each=N` loses the flag)
- Done when:
  1. CONTRIBUTING.md (or packages/ui-studio/README) shows `npx playwright test e2e/<spec> --repeat-each=N` from packages/ui-studio, and the command as written runs (lead runs it once).
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Done: 2026-12-13 · evidence: CONTRIBUTING.md 'Running the browser tests' shows `cd packages/ui-studio` then `STUDIO_PORT=4152 npx playwright test e2e/keys.pw.ts --repeat-each=5 --project=chromium`, and why npm from the root drops the flags; the lead ran it as written: 65 passed (13 tests x 5, chromium). Gemini 3.1 Pro: PASS, 0 findings (docs only, no probes) · commit 50e2f78

### B-124 Keep sharps darker than naturals on the keyboard in every theme  `P3`
- Added: 2026-12-13 · source: B-078 worker 261212-lucid-crystal (in dark and stage the "black" keys use --cm-fg and read light)
- Done when:
  1. In light, dark and stage, every sharp key's computed background has lower relative luminance than every natural key's (Playwright, 3 browsers, WCAG luminance formula on getComputedStyle).
  2. Only colour tokens from docs/design.md are used (no new hex in the diff; `node scripts/design-check.mjs` passes).
- Notes: decided by the sprint lead under R24 (piano convention); Steff may overrule.
- Notes: sharpened in sprint 261213-steady-swan. Brand colours exactly as written in docs/design.md; no contrast proposals.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: dark and stage .cm-key-black use --cm-bg-alt with --cm-border-strong edge; light keeps --cm-fg; no hex added; design-check 272/0 PASS; 'every sharp key is darker than every natural key' (WCAG luminance on computed style) passes in 3 browsers in the lead's runs. Gemini: see B-121 · commit b2e7048, merge 4b39f8a

### B-121 Keep keyboard-held notes sounding across Stop  `P3`
- Added: 2026-12-13 · source: B-078 worker 261212-lucid-crystal (Stop rebuilds the worklet engine, silencing held keys that still show as pressed)
- Done when:
  1. Stop releases every held keyboard note (on-screen, computer keys and MIDI input): after Stop, `__creamDebug.liveNotes()` is empty, every key's aria-pressed is false, and the worklet peak falls to 0 within 0.5 s audio time (Playwright, 3 browsers). A key still physically held does not restart until pressed again.
  2. The next Play starts normally and a new key press sounds (`liveNotes()` has it, peak > 0).
- Notes: sharpened in sprint 261213-steady-swan. Chosen path: Stop releases (Stop rebuilds the worklet engine, so keeping notes alive would need them re-sent into a new engine; DAWs treat Stop as panic). Held-key state lives in transport.ts `t.live` (:170) and KeysPanel's held map (B-123). Same worker as B-124.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: Transport.stop() clears held notes and the liveNotes log, drops a pending note-on, notifies LiveKeys.onStop; KeysPanel clears its held map, and a pointer held through Stop plays again only after a new press (window pointerdown/up/cancel listeners, attempt 2). Lead re-run on 1766c53: keys.pw.ts + keys-focus.pw.ts 69/69 in 3 browsers ('Stop lets go of every held note' covers pointer, computer key and MIDI: liveNotes [], 0 aria-pressed, peak 0 after stop+0.5 s; release outside then drag in sounds; next Play and press sounds); worker: fails without the fix in all 3. Gemini 3.1 Pro: attempt 1 PASS with 1 minor finding (confirmed: a pointer stopped mid-press stayed blocked after releasing outside the keys, fixed in attempt 2); attempt 2 PASS, 0 findings; probes 5/5 and 6/6, deleted · commits 982de5a, 1766c53, merge 4b39f8a

### B-098 Look up sound names with own-property checks only  `P3`
- Added: 2026-12-12 · source: Gemini probe of B-093 (confirmed by the lead: `s: 'constructor'` maps to "constructor:NaN")
- Done when:
  1. voices.ts (`bank.counts[name]` at :24, `DRUMS[name]` at :26), worklet.ts:67 (`this.bank[s]`) and audio-engine/src/bank.ts:171-175 look names up with `Object.hasOwn` or a Map, so `constructor`, `valueOf`, `__proto__`, `toString` and `hasOwnProperty` play nothing and produce no `:NaN` key (vitest over those five names, with an empty and a loaded bank).
  2. `npm test` passes; the CLI render of `s("constructor")` gives silence, not an error (vitest on the render path).
- Notes: sharpened in sprint 261213-steady-swan. audio-engine is an engine package: clean-room applies (docs/clean-room.md).
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: Object.hasOwn in voices.ts (counts, DRUMS), worklet.ts count(), audio-engine bank.ts bankVoice (counts, gains) and voice.ts:112 (the real crash: with no bank render() threw for all five names); vitests over constructor, valueOf, __proto__, toString, hasOwnProperty with empty and loaded banks (bank, transport, render, cli render: exit 0, peak 0), new tests fail unfixed. Lead re-run as B-097. Gemini: see B-097. Follow-up B-156 · commit 6a4898c, merge e28a446

### B-097 Keep note defaults when a pattern passes an undefined parameter  `P3`
- Added: 2026-12-12 · source: B-093 worker 261212-pearl-marsh
- Done when:
  1. The note path in packages/ui-studio/src/transport/voices.ts:21 drops undefined values before merging over NOTE, as the drum path does at :30 since B-093, so `gain: undefined` keeps NOTE's gain 0.4 and `attack: undefined` keeps 0.005 (vitest).
  2. `npm test` passes and the targeted web e2e (live, keys, samples) pass in 3 browsers.
- Notes: sharpened in sprint 261213-steady-swan. Same worker as B-098 (both voices.ts).
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: voices.ts `defined()` drops undefined on the note and drum paths; vitest `{note:64, gain:undefined, attack:undefined}` keeps 0.4/0.005/0.2/0.5/0.1, explicit gain wins (fails without the fix). Lead re-run: `npx vitest run transport.test.ts packages/audio-engine packages/cli` 86/86; worker: npm test 967/967, live+keys+samples e2e 53 passed, 1 skipped in 3 browsers. Gemini 3.1 Pro: PASS, 0 findings, probes 14/14, deleted · commit 5927ea6, merge e28a446

### B-120 Rename the topbar "View" group to "Panels"  `P3`
- Added: 2026-12-13 · source: B-076 worker 261212-nimble-sand ("View" and "Canvas view" read as the same thing)
- Done when:
  1. The topbar group that toggles docked panels (ui-studio/src/layout/Studio.tsx:107, aria-label "View") is labelled "Panels", visibly and as its accessible name.
  2. Every spec that finds it by name (layout, views, screenshots .pw.ts) uses "Panels" and passes in 3 browsers; `grep -rn "name: 'View'" packages/ui-studio` finds nothing.
- Notes: sharpened in sprint 261213-steady-swan. Check README and docs/ for the old label too.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: Studio.tsx group label and aria-label 'Panels'; axe, layout, views, screenshots specs updated, 6 docs/design/*.png regenerated (lead viewed roll-light.png: 'Panels' shown); `grep -rn "name: 'View'" packages/ui-studio` (excl. node_modules, e2e-report) 0; layout+views pass in the lead's run above; worker: layout, views, screenshots, axe 123 passed, 18 skipped (screenshots without SCREENSHOTS=1). Gemini: see B-119 · commit bf4ced0, merge 6d1fda5

### B-119 Let canvas views use the full canvas width  `P3`
- Added: 2026-12-13 · source: B-076 worker 261212-nimble-sand (LivePanel's max-w-3xl caps the grid and piano roll in the canvas)
- Done when:
  1. With the step grid, piano roll or arpeggiator as the canvas view at a 1440 px wide window, the view's bounding box is within 24 px of the canvas width (Playwright, chromium, firefox, webkit), while Code keeps its reading width (max-w-3xl box unchanged).
  2. At 1024 px no canvas view gets a horizontal page scrollbar (`document.documentElement.scrollWidth <= innerWidth`).
- Notes: sharpened in sprint 261213-steady-swan. The cap is ui-studio/src/editor/LivePanel.tsx:197 (`max-w-3xl` on the Live code section). Same worker as B-120.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: LivePanel.tsx keeps max-w-3xl for Code only; other views in a min-w-0 canvas-view wrapper. Lead re-run: `npx playwright test e2e/canvas-width.pw.ts e2e/layout.pw.ts e2e/views.pw.ts` 36/36 in 3 browsers (1440 px: grid, roll, arp, keys within 24 px; Code <=768 px unchanged; 1024 px no horizontal scroll); worker: old cap restored fails by 201.9 px. Gemini 3.1 Pro: PASS, 0 findings, probes 6/6, deleted with 2 stray scratch files · commit ab651db, merge 6d1fda5

### B-095 Make Stop win when it is pressed while the first Play is still starting  `P3`
- Added: 2026-12-12 · source: B-089 worker 261212-clear-channel
- Done when:
  1. Ctrl+. pressed before the worklet has started leaves `__creamDebug.playing` false and `scheduled` at 0 once
     startup completes (e2e, with worklet startup delayed by page.route on the worklet module or an injected delay).
  2. Play, Stop, Play pressed within 50 ms ends playing, with exactly one scheduler running (e2e).
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Done: 2026-12-13 · evidence: duplicate of B-130 (same outcome: Stop during the first Play's start-up wins; Play, Stop, Play leaves one scheduler). B-130 evidence: play-stop.test.ts 5/5, e2e/play-stop-race.pw.ts --repeat-each=20 60/60 at load 129, merged dee944c; still green in the sprint 10 main gate on 59428be (e2e 507/0/33). Closed by groom in sprint 261213-steady-swan · commit dee944c

### B-142 Bypass the service worker in e2e specs that do not test offline use  `P3`
- Added: 2026-12-13 · source: B-100 worker 261212-windy-zinc (even after the B-100 fix, a dev-server page load under the worker costs about 1.4x one without it)
- Done when:
  1. Every spec that does not test offline or caching runs with `serviceWorkers: 'block'`; samples.pw.ts (offline) and any spec that checks sw.js keep the worker, and the hand-back lists which keep it and why.
  2. A full web e2e run stays green (0 failed, results.json counts in the hand-back).
  3. Four full web e2e runs alternating old and new (A B A B), with wall time from results.json and load average at each start, show the new setting no slower on average.
- Notes: sharpened in sprint 261213-steady-swan. Set it per project or per file (`test.use({ serviceWorkers: 'block' })`) in packages/ui-studio/playwright.config.ts; only samples.pw.ts names offline today. A full run is heavy: run them one at a time and never at the same time as the lead's main gate.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: playwright.config.ts `use.serviceWorkers: 'block'`; samples.pw.ts and sample-loading.pw.ts allow it per file (the only specs that touch the worker, grep checked by the lead). Four full runs A B A B from results.json: 501/0/0 flaky/33 skipped each; A 152.9 s (load 52.8), B 120.8 s (28.8), A 129.9 s (17.5), B 115.6 s (15.6); mean A 141.4 s, B 118.2 s; B1 faster than A2 at higher load (worker logs: session 261213-azure-ember data/ab-log.txt). Gemini 3.1 Pro: PASS, criteria 2-3 'unverifiable' refuted from the run logs; probes 8/9, the failing one (a cache name with a quote) refuted: the name is always 'creamymusic-' + hex (sample-cache.ts:10) and that code is outside this diff; probes deleted. Follow-up B-155 · commit 28dc208, merge d501e2d

### B-149 Retire the stale-song guard and pin that editor extensions hold no unmounted state  `P4`
- Added: 2026-12-13 · source: B-139 worker 261213-steady-horizon (LivePanel.tsx:234 'the song this agent run started in is not open' is now only a safety net; a CodeMirror extension that closes over component state breaks across a song reopen, as the editor's change listener did before B-139)
- Done when:
  1. The guard at ui-studio/src/editor/LivePanel.tsx:234 either goes, or throws the same message as closeSong ('the song this agent run started in was closed'), with a vitest for whichever path remains.
  2. A Playwright test (chromium, firefox, webkit) opens song A, opens song B, reopens A, and checks in A that typing is stored in the library, Ctrl+Enter plays it, Ctrl+. stops it, and the sounding highlight moves (sampled in rAF as in highlight.pw.ts).
- Notes: sharpened in sprint 261213-steady-swan. Same worker as B-141 (both touch LivePanel.tsx). The B-139 WeakMap handler lookup in CodeEditor is the pattern; a grep for extensions built inside component bodies goes in the hand-back.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: guard kept with closeSong's message ('the song this agent run started in was closed'), moved to pure songWrite() in tabs/write.ts with 2 vitests (incl. s10 vs s1 prefix look-alike); e2e/reopen.pw.ts (song 1, 2, 1 again: typing stored, Ctrl+Enter plays, rAF-sampled highlight moves c3/e3, Ctrl+. stops) passes chromium, firefox, webkit in the lead's run. Extension grep in the worker hand-back: CodeEditor and runOutOfHistory fine, soundingHighlight closes over LivePanel refs (B-154). Gemini: see B-141 · commit e40c604, merge 2ff79e0

### B-141 Let the agent's play tool play the run's own tab  `P3`
- Added: 2026-12-13 · source: B-135 worker 261213-windy-opal (the play tool plays the tab on screen, not the tab the run started in)
- Done when:
  1. During a run started in tab A with tab B on screen, the agent's play tool either plays A's code (`__creamDebug.playedEvents` matches A's events, not B's) or returns an "Error: ..." result naming the reason; the hand-back says which and why.
  2. A vitest covers that path at the tool level and one Playwright test covers it in chromium, firefox and webkit, with a scripted LLM stub (no paid model).
  3. With the run's tab on screen, the play tool behaves exactly as before (existing agent.pw.ts passes unchanged).
- Notes: sharpened in sprint 261213-steady-swan. `live.runSnapshot()` and the parked-tab write path from B-135 (grid/live.ts) say which tab the run owns; `__creamDebug.runAgent({hold})` lets a test switch tabs mid-run. Do B-141 first, then B-149, two commits on one branch.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: play tool plays the run's own tab (host passes live.runSnapshot(); a closed run tab gives Error: ... was closed). Lead re-run: vitest live.test.ts + write.test.ts 27/27; `npx playwright test e2e/agent.pw.ts e2e/reopen.pw.ts` 25 passed, 2 skipped (CSP build, ff/webkit as before), 0 failed in 3 browsers; worker's negative check: host change reverted fails in all 3. Gemini 3.1 Pro: review 1 timed out, rerun FAIL with 1 finding (0 confirmed, 1 refuted: reopen.pw.ts passes 3/3 in the lead's run; the stale-ref risk only exists if LivePanel remounts, filed as B-154), probes 17/17 passed, deleted. Follow-ups B-153, B-154 · commit 6cbd8a0, merge 2ff79e0

### B-143 Sample in step with the app's paint in every e2e spec that times the DOM  `P3`
- Added: 2026-12-13 · source: B-100 worker 261212-windy-zinc (keys and highlight flaked because a 25 ms setInterval paired a fresh audibleTime with the previous frame's paint; 12 setInterval calls remain in e2e/) and B-132 worker 261213-slim-maple (Firefox stalls short main-thread tasks for 40-200 ms at load 100+)
- Done when:
  1. Every e2e spec that compares DOM state with audio time samples inside a requestAnimationFrame callback registered after the app's own, as keys.pw.ts and highlight.pw.ts do since B-100. No tolerance is widened and no retry or timeout is raised (`git diff main -- packages/ui-studio/e2e` shows it).
  2. The hand-back lists every remaining `setInterval`, `waitForTimeout` and `expect.poll` in packages/ui-studio/e2e (`grep -rn` output pasted) with one line each on why it does not pair audio time with a painted frame.
  3. Each changed spec passes `--repeat-each=20` in chromium, firefox and webkit with load average 100 or more at the start of the run (uptime line and pass counts in the hand-back).
- Notes: sharpened in sprint 261213-steady-swan. The 12 setInterval calls (views, grid, roll, agent) count `playing` flips, a transport flag, not paint; judge each, do not convert them blindly. Look also for specs that read audibleTime or `__creamDebug` timing beside a DOM read (arp, grid, roll, mounted use rAF already). Model: keys.pw.ts and highlight.pw.ts. Load burners: own `yes` pids only, stop exactly those.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: audit, no code change needed (`git diff main -- packages/ui-studio/e2e` empty on b143): only keys.pw.ts:225 and highlight.pw.ts:49 pair a DOM read with audio time and both already sample in rAF after the app's paint (B-100); lead spot-checked live, tempo, tempo-change, views (audio time vs scheduler data only). Inventory of all 143 setInterval/waitForTimeout/expect.poll lines with reasons: lead session data b143-inventory.txt; the 4 setInterval calls count `playing` flips. Load: both rAF tests --repeat-each=20 x 3 browsers = 120/120 at load 139 to 224. Gemini 3.1 Pro (read-only audit of every spec): PASS, 0 findings · no commit

### B-147 Refuse to send to an unplugged MIDI output  `P3`
- Added: 2026-12-13 · source: B-138 worker 261213-wise-diamond and gemini probe of B-138 (confirmed: platform/src/web.ts `send` looks the id up in `access.outputs` without the `present` filter, so a port that is unplugged but still in Chromium's map is sent to)
- Done when:
  1. platform/src/web.ts `send()` to an output whose state is 'disconnected' throws the same error as an unknown id and never calls that port's send (vitest with the fake MIDIAccess, both a never-known id and a known-then-unplugged port).
  2. The agent's MIDI send tool returns an "Error: ..." tool result for that port instead of throwing out of the run (vitest).
  3. A port that is plugged back in (state 'connected' again) is sent to again (vitest).
- Notes: sharpened in sprint 261213-steady-swan. Reuse the existing `present` filter at platform/src/web.ts:65; the desktop path (packages/desktop) has its own MIDI code, check whether it has the same hole and file it if so. No new dependency.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: re-run `npx vitest run packages/platform` 28/28 on b147 and on main after merge; criterion 1 and 3 met (web.test.ts, fails without the fix); criterion 2 not applicable, since agent-brain has no MIDI or OSC tool (tools.ts lists get_tree, apply_operation, render, play, stop, set_tempo, list_samples, explain_events), any future tool inherits runTool's Error: result, filed as B-151; desktop shares webMidi so it is fixed too. Gemini 3.1 Pro: FAIL, 1 finding (0 confirmed, 1 refuted: the missing tool does not exist), probes 5/5 passed, deleted. Follow-ups B-151, B-152 · commit 47f61cf, merge 92fc9c6

### B-133 Read the worklet peak instead of the analyser level in the web e2e specs  `P3`
- Added: 2026-12-13 · source: B-110 worker 261213-active-rose (the analyser's `level()` is the peak of the last 2048 frames, about 43 ms; a poll between drum hits reads a decay tail. B-110 added `__creamDebug.worklet().peak`, kept on the audio thread)
- Done when:
  1. No web spec waits for sound through `level() > x`; each that asserts "it sounds" waits for audioReady and for the audio clock to pass the first event, then reads `worklet().peak` (grep shows no `level()` threshold left, or each remaining use is named with why).
  2. The changed specs pass `--repeat-each=10` per browser at a load of 100 or more, with no timeout raised and no retries.
- Notes: sharpened in sprint 261213-ready-lagoon. `level()` thresholds are in e2e/csp.pw.ts, keys.pw.ts, play-latency.pw.ts, samples.pw.ts and live.pw.ts. `worklet().peak` resets on stop (B-110). Do not change setInterval sampling here; that is B-143, next sprint. Open pages with openStudio.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b133 66ef76d: (1) grep finds no level() threshold in packages/ui-studio/e2e (one comment); studio-page.ts gained peak() and waitForFirstEvent(); the after-stop check is now peak == 0. (2) worker: csp + keys + play-latency + samples + live --repeat-each=10 --retries=0: chromium 220/220 load 109-134, firefox 210 + 10 skipped load 134-236, webkit 220/220 load 236-198, own burners stopped; lead single run 65 passed, 1 skipped. Gemini 3.1 Pro: PASS, 0 findings (line 2 'unverifiable' only because the runs are outside the worktree), probes 13/13. Follow-up B-150. Merged 9c60408.

### B-139 Stop an agent run cleanly when its song is closed  `P3`
- Added: 2026-12-13 · source: B-135 worker 261213-windy-opal (opening another song mid-run makes later writes fail with "the song this agent run started in is not open"; the run is not stopped and its partial edits stay outside that tab's undo history)
- Done when:
  1. Opening another song during a run ends the run with an "Error: ..." result at once, and the run's partial edits in its own song are one undo step there when the song is reopened, or are not kept; vitest on LiveCode plus a Playwright test with a held scripted run.
- Notes: sharpened in sprint 261213-ready-lagoon. The error is thrown at ui-studio/src/editor/LivePanel.tsx:234 ('the song this agent run started in is not open'); the B-135 close-tab path (LiveCode `closeTab`, grid/live.ts) is the model for ending a run. Scripted LLM stub only, no spend.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b139 da6b932: (1) option chosen: keep the edits, one undo step in the reopened song (as B-107/B-135 runs end). live.test.ts 23/23; agent + tabs + library + live e2e 82 passed, 2 skipped, 0 failed; the held-run test opens song 2, the run ends with status error 'the song this agent run started in was closed', one undo in song 1 reverts the run. Also fixed a data-loss bug on main: a song opened for the second time kept the old CodeEditor's change listener, so typing was never stored; the lead ran the new library test 6c against main's code and it fails there (typed text missing), passes on b139. npm test 953/953, typecheck 0, licences 311/0. Gemini 3.1 Pro: PASS, 0 findings, probes 6/6. Follow-up B-149. Merged 098f576.

### B-138 Make the MIDI output list follow plugging and unplugging  `P3`
- Added: 2026-12-13 · source: B-122 worker 261213-eager-bluff, and gemini probe of B-122 (confirmed by the lead: platform/src/web.ts `outputs()` has no `present` filter, so an unplugged output is still listed)
- Done when:
  1. `outputs()` leaves out ports whose state is 'disconnected', and MidiOutputs updates from `statechange` the way the inputs do since B-122 (vitest on platform/src/web.ts with the fake, Playwright with a fake output added and removed after Connect).
  2. The "Refresh MIDI inputs" button is either removed or renamed to what it now does, with the choice and reason in the hand-back; axe stays at zero violations on the keyboard panel.
- Notes: sharpened in sprint 261213-ready-lagoon. platform/src/web.ts `present` filter and `onInputsChange` (B-122) are the model; outputs are listed by ui-studio/src/MidiOutputs.tsx ("Refresh MIDI outputs" at :23) and the input button text is KeysPanel.tsx:314. Brand colours as in docs/design.md.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b138 8257ad7 (attempt 2): (1) outputs() leaves out disconnected ports and MidiOutputs follows statechange; platform vitest 27/27, midi-outputs + keys + keys-focus e2e 66/66 at load 242; (2) both Refresh buttons removed (they had no job left; they stay before connect and after an error), focus moves to the status or the list, axe 0 violations after connect. Attempt 1 broke the desktop CoreMIDI retry (desktop/e2e/midi.pw.ts re-clicked a button that no longer exists; found by the lead); attempt 2 clicks Show once and re-reads, the lead re-ran desktop midi + play 5/5 in the worktree (worker: test:desktop 9/9, midi 3x3/3). Gemini 3.1 Pro: PASS, 0 findings; probes 5/6: 'a throwing listener breaks others' refuted (each follow is its own addEventListener; browsers report and continue, Node's EventTarget rethrows), send() to an unplugged port confirmed -> B-147. Follow-up B-148. Merged 6b60f62.

### B-145 Fall back when the sample decode Worker hangs  `P3`
- Added: 2026-12-13 · source: B-132 worker 261213-slim-maple (if the decode Worker never answers and never errors, samples stay on 'loading')
- Done when:
  1. If the decode Worker has not answered within a bound derived from the bank size, the page terminates it and decodes with the chunked fallback, and the samples reach 'ready' with the same hashes (vitest with a Worker stub that never answers; Playwright in 3 browsers).
  2. `npm run desktop:build` and `npm run test:desktop` pass (the Worker path also runs under app://).
- Notes: sharpened in sprint 261213-ready-lagoon. The Worker is created at ui-studio/src/transport/samples.ts:110 (B-132); the chunked fallback is already there. Never a fixed wall-clock timeout alone: derive the bound from bank bytes, with a floor, and name it. Desktop build/test inside your own worktree only; never touch the app running from the main checkout.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b145 efbfa46: (1) samples.test.ts 2/2 (Worker kept at bound-1 ms, terminated at the bound, fallback hashes equal decode-worker's); decode-cost + samples e2e 17 passed, 1 skipped at load 213-218, normal runs still assert worker=true and timedOut=false; the hang test falls back after about 16.5 s in 3 browsers (worker). Bound: WORKER_ANSWER_FLOOR_MS 10 s + 2 s per MB. (2) desktop:build and test:desktop 9/9 twice in the worktree, play.pw.ts now asserts the Worker path under app://. npm test 950/950, typecheck 0, licences 311/0. Gemini 3.1 Pro: PASS, 0 findings, probes 7/7. Follow-up B-146. Merged 745001a.

### B-137 Give a clear message for a negative number after a CLI option  `P4`
- Added: 2026-12-13 · source: B-134 worker 261213-active-field (`cream render --cps -1` says "Option '--cps' argument is ambiguous"; `--cps=-1` gives the range message)
- Done when:
  1. `cream render f.mini --cps -1 -o x.wav` and `cream mcp --cps -1` exit 2 with the same range message as `--cps=-1`, and the same holds for every numeric option (`--cycles`, `--sample-rate`, `--seed`); vitest in cli/test/render.test.ts.
- Notes: sharpened in sprint 261213-ready-lagoon. `parseArgs` from node:util at cli/src/main.ts:78 treats `-1` as an option; options with numeric values can be pre-joined (`--cps -1` to `--cps=-1`) or read with `tokens: true`. No new dependency.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b137 4c2cb81 (attempt 2): (1) `cream render f.mini --cps -1` exits 2 with the range message; cli vitest 23/23 compares spaced and `=` forms for --cps (render and mcp), --cycles, --sample-rate and --seed. Reading changed: a negative --seed is valid, so both forms exit 0 rather than 2 (accepted by the lead). npm test 949/949, typecheck 0. Attempt 1 failed only on the seed test running one form (Gemini minor finding, confirmed). Gemini 3.1 Pro: review empty on try 1; retry PASS with that one finding; probes 11/11 and 6/6. Attempt 2 changed one test line, so no third gate. Merged 767b5b4.

### B-132 Measure and bound the main-thread cost of decoding the sample bank  `P3`
- Added: 2026-12-13 · source: B-117 worker 261213-silver-cascade (the bank now decodes in pure TypeScript on the main thread, synchronously; cost not measured)
- Done when:
  1. An e2e test records the longest main-thread task during bank decoding (PerformanceObserver `longtask`) in all three browsers, and it stays under 50 ms, or decoding moves off the main thread (a worker, or chunks yielding between files) until it does.
- Notes: sharpened in sprint 261213-ready-lagoon. Decoding is `decodeBank` in audio-engine/src/bank.ts (B-117), called from ui-studio/src/transport/samples.ts `loadBank`. Measure first: a PerformanceObserver for `longtask` is Chromium-only, so in Firefox and WebKit time each file's decode with performance.now() inside the page, and assert the longest single block under 50 ms. If it fails, yield between files (await a macrotask), then a Worker only if that is not enough.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b132 f2eed40: measured first per browser (sync decode+hash 72-84 ms, over the bound); yielding and 16k-frame chunks were not enough in Firefox at load 130+, so decoding moved to a Worker (src/transport/decode-worker.ts, same bank.ts path) with the chunked path as fallback. (1) decode-cost.pw.ts asserts the worker path, longest main-thread block < 50 ms in 3 browsers and no Chromium longtask >= 50 ms, plus the fallback giving the same hashes; decode-cost + samples + csp 17 passed, 1 skipped (existing Firefox offline skip) at load 164; csp.pw.ts asserts the Worker decoded under the production CSP; the lead also ran desktop:build and test:desktop in the b132 worktree, 9/9. npm test 938/938, typecheck 0, licences 311/0, no new dependency. Gemini 3.1 Pro: PASS, 0 findings, probes 15/15. Follow-up B-145 (Worker hang). Merged 1d5e16c; main gate on 7b9df9d green as for B-100.

### B-131 Make the token highlight e2e test hold under load in Firefox  `P3`
- Added: 2026-12-13 · source: B-127 worker 261213-grand-lark (run 1, load 222: highlight.pw.ts:42 "each token is marked while it sounds, on audio time" expected at least 10 marks, got 7)
- Done when:
  1. The cause is named in the item (sampling on wall time versus audio time, or marks dropped by the page), fixed without raising a timeout or adding retries, and `npx playwright test e2e/highlight.pw.ts --project=firefox --repeat-each=20` passes 20/20 at a load of 100 or more.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Done: 2026-12-13 · evidence: covered by B-100 f3f4385. Cause named: the spec sampled the marks on a 25 ms setInterval while the app paints in requestAnimationFrame, so under load a sample paired a fresh audibleTime with the previous frame's paint; now sampled inside a rAF callback registered after the app's own, tolerances unchanged. Lead run on main 7b9df9d: `npx playwright test e2e/highlight.pw.ts --project=firefox --repeat-each=20` 80/80 with 60 burner processes, load 54 at start and 116 at end (an earlier 80/80 at load 9-45 did not count). Main gate on 7b9df9d green as for B-100.

### B-100 Find and fix the remaining e2e flake under load  `P2`
- Added: 2026-12-12 · source: sprint 261212-misty-topaz (1 failure in 4 full e2e runs on main a5251a1, load 18 to 48; the run's output was not kept)
- Done when:
  1. Playwright keeps a report of failed runs (an html or json reporter writing to a git-ignored folder), so a flake names its test.
  2. Ten full `npm run test:e2e` runs on main at a load average of 20 or more pass 10/10, with no timeout raised and no
     retries, or every remaining failure is named in the item with its cause and fixed.
  3. The hand-back lists each of the ten runs with its load average at start (`uptime`), passed/failed/skipped counts
     and wall time; the report folder is git-ignored (`git check-ignore` prints it).
  4. Any spec that failed is re-run alone with `--repeat-each=20` at load 20+ after the fix and passes 20/20 per browser.
- Notes: sharpened in sprint 261212-jade-heath. Fix causes (wait on app state, not wall time); never raise a timeout,
  add retries or skip a test to pass. Ports 4152 only.
- Promoted: 2026-12-12 · by: sprint 261212-misty-topaz
- Started: 2026-12-12
- Notes: attempt 1 merged as da41e70 (lines 1, 3, 4 met; five causes fixed: play-latency waits for audioReady, e2e
  webServer `vite --force` and dist-e2e unwatched, live default tempo on audio time, grid/roll read-only split per case,
  100-step undo in one round trip). Line 2 NOT met: ten runs on 1ab320a gave 9/10 (run 02 at load 150: Firefox
  library.pw.ts:77 `page.reload` never reached "load"; also seen once in tabs.pw.ts:281); cause unknown, no trace.
  Gemini 3.1 Pro (attempt 1): FAIL, 1 finding (refuted: CodeMirror updates the DOM synchronously per dispatch, so the
  MutationObserver sees every undo; 60/60), probes 3/3 passed. Main da41e70 full web e2e 414 passed, 0 failed.
- Notes: attempt 2 (b100b 71ec9e1): stall cause found, the service worker re-fetched every page URL on each load (reproduced 9x in firefox library.pw.ts:77 at load 224; reload median 3.5 s vs 1.9 s with the worker blocked); fixed, plus traces kept per run under e2e-report/runs/. Counted runs b01-b09 at load 90-209: 8 green, 0 reload stalls; b08 webkit keys.pw.ts:156 (sampling between frames; fix uncommitted). Interrupted by a machine reboot at about 01:43 before b10.
- Done: 2026-12-13 · evidence: attempt 3 on b100b f3f4385. Cause: sw.js re-fetched every URL a page loaded, one by one with no-cache, on each load, so jobs piled up under reloads and Firefox page.reload never reached 'load' (stall-hunt1 reproduced 9/40 before the fix); fixed in 71ec9e1 (fill gaps only, answer before the cache write). (1) json + html report plus e2e-report/runs/<time>/ with traces on failure (git-ignored); (2) ten fresh full runs d01-d10, 432/0/33 each at load 29-154, cold vite cache, no retries or timeout changes (lead checked runs.txt in sessions/261212-windy-zinc/data); (3) load, counts and wall time per run; (4) keys.pw.ts 600/600 and highlight.pw.ts 240/240 at --repeat-each=20, the two sampling flakes found on the way fixed in 8aeb98f and f3f4385. Attempts 1-2 did not finish the counted runs. Gemini 3.1 Pro: PASS, 0 findings (lines 2-4 'unverifiable' only because the logs are outside the worktree; refuted by the lead's check), probes 5/5. Follow-ups B-142, B-143, B-144; B-133 is now unblocked. Merged 7b9df9d; main gate on 7b9df9d: 948 unit, typecheck 0, licences 311/0, design PASS, e2e 486/0/33.

### B-135 Keep an agent run's edits in the tab it started in  `P3`
- Added: 2026-12-13 · source: B-107 worker 261213-rapid-beaver (switching editor tabs during `runStudioAgent` makes the rest of the run write into the newly opened tab; predates B-107)
- Done when:
  1. An agent run started in tab A writes only to tab A even if the user switches to tab B mid-run; tab B's code and undo history are unchanged, and one undo in tab A reverts the whole run (vitest on LiveCode, and e2e with a held scripted run, 3 browsers).
  2. Closing tab A mid-run stops the run with an "Error: ..." result and leaves the other tabs untouched (vitest).
- Notes: sharpened in sprint 261213-ready-lagoon. LiveCode.group and `runOutOfHistory` (B-107) are in ui-studio/src/grid/live.ts and src/tabs/write.ts; tabs live in src/tabs/EditorTabs.tsx; `__creamDebug.runAgent({hold})` and `releaseAgent()` hold a scripted run open for the e2e. Bind the run to the EditorView/LiveCode it started in, not to 'the active tab'.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b135 6dc65b4: (1)(2) live/agent vitest 27/27 (run writes only to its tab while another is shown, one undo reverts it, B's code and undo depth unchanged; closing the run's tab gives status error 'the tab this agent run started in was closed', other tabs untouched); agent + tabs e2e 43 passed, 2 skipped, 0 failed in 3 browsers at load 135, incl. the held-run tab-switch test (fails on the old code per the worker). npm test 941/941, typecheck 0. Gemini 3.1 Pro: PASS, 0 findings, probes 7/7. Follow-ups B-139, B-140, B-141. Merged e80493e; main gate green: 946 unit, e2e 480/0/33.

### B-122 Pick up MIDI inputs plugged in after Connect  `P3`
- Added: 2026-12-13 · source: B-078 worker 261212-lucid-crystal
- Done when:
  1. The platform MIDI layer listens for `statechange`, and a fake MIDIAccess that adds an input after Connect shows it in the keyboard panel without "Refresh", and a removed input disappears with its held notes released (Playwright, chromium; firefox and webkit run the same fake).
- Notes: sharpened in sprint 261213-ready-lagoon. MIDI access is in platform/src/web.ts:33-54 (requestMIDIAccess); the keyboard panel lists inputs in ui-studio/src/keys/KeysPanel.tsx. The fake MIDIAccess in e2e (B-078 gotcha) is an addInitScript on Navigator.prototype.requestMIDIAccess returning {inputs: Map of EventTargets}; it must also dispatch `statechange` on access for an added and a removed port. A removed input also disappears and its held notes are released.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b122 c4d7f1f: (1) platform vitest 26/26 incl. statechange add/remove; keys + keys-focus e2e 60/60 in 3 browsers at load 115: an input added after Connect plays without Refresh, a removed one disappears, releases only its own held notes and no longer plays, a replugged one plays again. npm test 937/937, typecheck 0. Gemini 3.1 Pro: PASS, 0 findings; probes 5/6: outputs() still lists disconnected ports, confirmed by the lead, pre-existing and outside the criterion -> B-138. Merged de89344; main gate on e80493e green as for B-108.

### B-134 Bound the tempo in the CLI and the headless renderer too  `P3`
- Added: 2026-12-13 · source: B-129 worker 261213-coral-reef (`cream render --cps` at cli/src/main.ts:94 and audio-engine render.ts:45 accept any positive cps)
- Done when:
  1. `cream render --cps`, `cream mcp --cps`, the MCP `set_tempo` tool and audio-engine's render refuse cps outside core's MIN_CPS..MAX_CPS through `isValidCps`, with a usage error (exit 2) on the CLI and an "Error: ..." tool result over MCP (vitest per entry point, at both bounds and just outside).
- Notes: sharpened in sprint 261213-ready-lagoon. Entry points: cli/src/main.ts:94 (`--cps`), cli/src/mcp.ts (HeadlessHost constructor :30, setTempo, render spec :44), audio-engine/src/render.ts:45. `isValidCps` and the bounds live in core/src/tempo.ts. The MCP check uses a scripted JSON-RPC client over stdio (cli/test/mcp.test.ts pattern); no live model.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b134 f4de872: (1) cli + render + agent-brain vitest 55/55 at both bounds and just outside for render --cps, mcp --cps, MCP set_tempo (scripted JSON-RPC client) and audio-engine render; `cream render --cps=4.001` prints the range message and usage and exits 2. npm test 940/940, typecheck 0. Gemini 3.1 Pro: PASS, 0 findings, probes 8/8. Follow-up B-137 (negative values after an option). Merged 08aabc1; main gate on e80493e green as for B-108.

### B-108 Prove the lazy agent chunk runs under the production CSP  `P3`
- Added: 2026-12-12 · source: B-102 worker 261212-long-spring
- Done when:
  1. e2e/csp.pw.ts runs a recorded agent run in the vite build served with the production CSP and sees the code change with zero `securitypolicyviolation` events, in chromium, firefox and webkit.
- Notes: sharpened in sprint 261213-ready-lagoon. The agent chunk is `import('@creamymusic/agent-brain')` in ui-studio/src/agent/host.ts:43; csp.pw.ts:49 already serves dist-e2e under the production CSP. Drive the run with the scripted LLM stub through `__creamDebug.runAgent` (no live model, no spend); count violations with a `securitypolicyviolation` listener added by an init script, and run it in all three browsers.
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b108 6569a24: (1) csp.pw.ts --repeat-each=3 18/18 in 3 browsers at load 48: the agent chunk (found by 'apply_operation' in dist-e2e/assets) is not in index.html, not fetched before the run, fetched 2xx during it; the recorded openai-claps run ends done with 4 steps and the editor shows "bd cp sd cp"; zero securitypolicyviolation events and page errors. The ajv risk did not occur (ajv only in a test; no 'new Function' in the chunk). npm test 936/936, typecheck 0. Gemini 3.1 Pro: PASS, 0 findings, probes 8/8. Merged 96f2109; main gate on e80493e: 946 unit, typecheck 0, licences 311/0, design PASS, e2e 480/0/33 (a run on de89344 had 1 failure, firefox highlight.pw.ts:43, the B-131 flake fixed on b100b; 40/40 alone).

### B-107 Keep user edits during an agent run out of the agent's undo step  `P3`
- Added: 2026-12-12 · source: B-102 worker 261212-long-spring and gemini probe of B-102 (both confirmed in `LiveCode.group`)
- Done when:
  1. A user edit (typing or a grid click) during `runStudioAgent` is its own undo step: one undo after the run reverts only the agent's change and the user's edit stays (vitest on LiveCode in packages/ui-studio/src/grid/live.ts, and an e2e test with a scripted agent, no live model).
  2. If the agent run throws midway, its partial edits are still one undo step and the error is returned (vitest).
  3. The agent's undo step carries userEvent `input.agent` (vitest).
  4. `npm test`, `npm run typecheck` and the agent and tabs e2e specs pass.
- Notes: sharpened in sprint 261213-ready-lagoon. The agent edits arrive through agent/host.ts; use a scripted LLM stub for the run (no spend).
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Notes: attempt 1 (c2e0c36): lines 1-4 pass on the lead re-run (vitest 25/25, agent+tabs e2e 40/0/2 skipped); Gemini 3.1 Pro PASS, 0 findings, probes 13/15. The 2 failing probes led the lead to a confirmed regression: a user edit that deletes or overlaps the agent edit mid-run corrupts the history (undo-all from '"bd hh sd hh"' ends at 'hh"bd cp sd hh"'). Line 1 failed.
- Done: 2026-12-13 · evidence: lead re-run on b107 74147ea (attempt 2): (1) a user edit during a run is its own step and one undo reverts only the agent (live.test.ts, agent.pw.ts typing-mid-run in 3 browsers; agent+tabs e2e 40/0/2 skipped); a seeded property test of 300 interleavings checks undo-all gives the pre-run code and redo-all the post-run code; the lead's repro (delete-all mid-run, which corrupted history in attempt 1) passes with the editor's runOutOfHistory extension; (2) a throw midway is one step and returns the error (vitest); (3) the agent step has userEvent input.agent (vitest); (4) npm test 898/898, typecheck 0. Attempt 1 failed line 1 (history corruption on overlapping edits, found from Gemini probes, confirmed by the lead). Gemini 3.1 Pro attempt 2: PASS, 0 findings, probes 11/11. Follow-up B-135 (tab switch mid-run). Merged f6b8992; main gate green as for B-114.

### B-123 Make the keyboard one Tab stop with a roving tabindex  `P3`
- Added: 2026-12-13 · source: B-078 worker 261212-lucid-crystal (25 keys are 25 Tab stops)
- Done when:
  1. Tab enters the piano keys once (the last focused key, or middle C first), Tab again leaves them; ArrowLeft/Right move by a semitone, Home/End go to the ends, and Space/Enter plays the focused key while it is held (`__creamDebug.liveNotes()` shows note-on and note-off). The octave and MIDI buttons stay their own Tab stops. Playwright in 3 browsers.
  2. Keys carry an explicit `tabIndex` (0 on the roving key, -1 on the rest), so WebKit includes them in the Tab order (project gotcha). Axe reports zero violations on the keyboard panel; a screen-reader name per key ("C4", "C#4") is kept.
  3. The computer-keyboard mapping (B-078) still plays notes while focus is in the editor (e2e).
- Notes: sharpened in sprint 261213-ready-lagoon. Code: packages/ui-studio/src/keys/KeysPanel.tsx (role="group" at :201). WAI-ARIA APG roving tabindex pattern; brand colours as in docs/design.md.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Notes: attempt 1 (3d02296): keys-focus/keys/axe 141/0 on the lead re-run. Line 3 as written contradicted B-078 ("typing code never sounds a note"); the lead accepts the worker's reading (the computer-key mapping still plays once focus is on the keyboard; editor typing stays silent). Line 1 failed: Space/Enter holds are keyed by the focused key's note, so an octave shift, a pointer click on another key or leaving the panel mid-hold leaves a stuck note (found by Gemini probes, confirmed in code by the lead). Gemini review returned empty.
- Done: 2026-12-13 · evidence: lead re-run on b123 d2a734f (attempt 2): (1) keys-focus.pw.ts in 3 browsers: one Tab stop, arrows/Home/End, Space/Enter on then off, and stuck-note cases (octave shift, pointer press, Tab out, window blur) each end in a note-off; keys-focus+keys+axe 150/150, keys-focus --repeat-each=10 270/270 at load 48-54 (a 5x repeat had 5 chromium focus failures within 0.2 s in five workers at once, a one-off machine event; all other repeats passed); (2) tabindex 0 on one key, -1 on 24, axe 0 violations, names C4/C#4 kept; (3) reading changed: as written it contradicted B-078 ('typing code never sounds a note', keys.pw.ts:104), so the lead accepted that editor typing stays silent and the computer-key mapping plays once focus is on the keyboard (e2e); (4) typecheck 0, npm test 888/888. Attempt 1 failed line 1 (stuck notes, from Gemini probes, confirmed in code). Gemini 3.1 Pro attempt 2: PASS, 0 findings, probes 6/6. Merged 778550f; main gate on f6b8992 green as for B-114.

### B-114 Let printMini write every node the parser reads  `P3`
- Added: 2026-12-12 · source: B-077 worker 261212-safe-finch (panels go read-only on trees with rev, every or `?`)
- Done when:
  1. printMini (packages/mini/src/print.ts) prints every node type packages/mini/src/parse.ts produces, `degrade` (`?`, with amount and seed) included; a property test generates 500 sources over all of them (seeded, reproducible) and parse, print, re-parse gives identical trees; spans of the re-parse match the printed text.
  2. The grid, roll and arp panels edit a pattern containing `?` without going read-only (Playwright, 3 browsers, opened with `openStudio`).
  3. For `rev` and `every`, which exist in the tree (core) but have no mini syntax: the hand-back names every path by which such a node reaches a panel (agent operation, document JSON, other). Each path either stays editable, or is read-only with a reason the user sees, and a test pins that behaviour. No new mini syntax is invented in this item.
- Notes: sharpened in sprint 261213-ready-lagoon. Clean-room: no Strudel or Tidal source for syntax. New syntax for rev/every, if wanted, is a separate item.
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b114 d57e0fb: (1) mini/src/roundtrip.test.ts seeded 500 sources over every parser node type incl degrade, tree and spans equal after print and re-parse (mini+core+agent vitest 594/594); (2) grid/roll/arp e2e 78/78 at load 34, one `?` test per panel in 3 browsers; (3) rev/every paths named: agent apply_operation is refused with a reason (host.test.ts pins rev and every), document JSON has no studio import (core reasons pinned), typed code has no syntax, panel edits never create them; (4) typecheck 0, design-check PASS. Gemini 3.1 Pro: PASS, 0 findings, probes 10/10. Follow-up B-136 (row- and group-level `?`). Merged fcfe42b; main gate on f6b8992: 936 unit, typecheck 0, licences 311/0, design PASS, e2e 471/0/33 (a first full run had 1 failure, webkit keys.pw.ts:157, the known sampling flake fixed on b100b 8aeb98f).

### B-129 Bound the tempo to a playable range in the scheduler  `P3`
- Added: 2026-12-13 · source: gemini probe of B-106 (confirmed by the lead: `setCps(Number.MIN_VALUE)` while playing returns true, then origin is -Infinity and `seam` is NaN)
- Done when:
  1. `validCps` (packages/ui-studio/src/transport/scheduler.ts) accepts exactly MIN_CPS..MAX_CPS from packages/core/src/tempo.ts (0.05..4), and Scheduler.setCps, Transport.setTempo and the stored song cps (library load) refuse the rest; vitest at both bounds, just outside them (by 1e-9), Number.MIN_VALUE and 1e308, with state unchanged.
  2. The scheduler, the transport, the tempo control (TempoControl.tsx) and the library read the bounds only from core/src/tempo.ts (`grep -rn "0\.05\|MIN_CPS\s*=" packages/*/src` shows one definition).
  3. A song stored with an out-of-range cps (hand-written localStorage) opens at the default tempo, without an error (e2e or vitest on the library model).
- Notes: sharpened in sprint 261213-ready-lagoon. B-130 also edits transport.ts (play/stop); keep this diff to validCps and setTempo.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b129 423b756: (1) tempo.test.ts bounds, 1e-9 outside, MIN_VALUE, 1e308 refused with state unchanged (transport+library vitest 80/80); (2) MIN_CPS/MAX_CPS defined only in core/src/tempo.ts (grep); (3) model.test.ts out-of-range stored cps opens at 0.5; (4) typecheck 0, tempo.pw.ts + tempo-change.pw.ts 33/33 at load 149. Gemini 3.1 Pro: PASS, 0 findings, probes 14/14. Follow-up B-134 (CLI and renderer). Merged 91f8784; main gate on b6d2915 green as for B-130.

### B-130 Let Stop win when it comes while Play is still starting  `P3`
- Added: 2026-12-13 · source: gemini probe of B-116 (reproduced by the lead with a mocked AudioContext: `t.play(p); t.stop(); await` leaves `t.playing` true)
- Done when:
  1. A Stop issued while `Transport.play` (packages/ui-studio/src/transport/transport.ts:211) awaits audio start-up leaves the transport stopped: vitest with a mocked AudioContext, for a Stop before and after the worklet is ready, and for Play, Stop, Play in quick succession (the last Play wins, one scheduler only).
  2. An e2e test on a cold page clicks Play and then Stop before `__creamDebug.audioReady`, and finds `__creamDebug.playing` false and no new `eventTimes` 0.5 s of audio time later; a following Play starts normally. Open the page with `openStudio` (e2e/studio-page.ts). `npx playwright test e2e/<spec> --repeat-each=20` passes 20/20 per browser.
  3. `npm test` and `npm run typecheck` pass.
- Notes: sharpened in sprint 261213-ready-lagoon. Method: a play generation counter (or an abort token) checked after every await in play; never a timeout.
- Promoted: 2026-12-13 · by: sprint 261213-ready-lagoon
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b130 cd46a03: (1) play-stop.test.ts 5/5 (Stop before and after worklet ready, Play-Stop-Play one scheduler; 3 fail without the fix per worker); (2) play-stop-race.pw.ts --repeat-each=20 60/60 (20 per browser) at load 129; (3) npm test 893/893, typecheck 0. Gemini 3.1 Pro: PASS, 0 findings, probes 5/5. Merged dee944c; main gate on b6d2915: 914 unit, typecheck 0, licences 311/0, e2e 435/0/33 (a first full run had 1 failure, firefox keys.pw.ts:157, the known B-100 sampling flake; 30/30 alone on main).

### B-110 Give each desktop e2e launch its own user-data folder  `P3`
- Added: 2026-12-12 · source: B-105 worker 261212-refined-otter (launches share ~/Library/Application Support/Creamymusic)
- Done when:
  1. Every `_electron.launch` in packages/desktop/e2e (app.ts:26) passes a fresh `mkdtemp` `--user-data-dir`; each test asserts through `app.evaluate(({ app }) => app.getPath('userData'))` that it is that temp folder, and the folder is gone after close.
  2. The real profile folder ~/Library/Application Support/Creamymusic has the same names and mtimes before and after a `npm run test:desktop` run (the lead diffs `ls -lTR`; a Creamymusic.app left running is quit or named first).
  3. Two `npm run test:desktop` runs started at once both pass 9/9 (or more, with the new assertions), from two checkouts if they share build output; `npm run desktop:build` passes.
- Notes: sharpened in sprint 261213-ready-lagoon. Keep B-105's CoreMIDI global-setup as it is; failure reports stay in packages/desktop/e2e-reports.
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Notes: attempt 1 (76050d1): lines 1-2 met on the lead re-run (9 passed, profile ls -lTR diff empty); line 3 failed, two concurrent runs at load 105-213 each 7/9 (midi capability test timed out in both; osc EADDRINUSE 57120 or timeout).
- Notes: attempt 2 (612fc8b, cause of the hang: graceful quit fsyncs the temp profile on a busy disk; now SIGKILL plus a run-folder backstop; OSC on port 0): lines 1-2 met; line 3 failed on the lead re-run at load 86-106, 3 of 4 concurrent runs 8/9 (play.pw.ts level 0.0005-0.003, needs > 0.01). Gemini 3.1 Pro on 76050d1: PASS, 0 findings, probes 7/7.
- Done: 2026-12-13 · evidence: lead re-run on b110 fbf4f89: (1) every launch mkdtemp --user-data-dir, userData asserted per launch, folder gone after close, 0 run folders left; (2) real profile ls -lTR identical before and after three concurrent rounds (earlier rounds diffed only the orphaned main-checkout app's GPU-cache tick); (3) cream-b110 and cream-b110-twin at once, three rounds at load 122-141, all 9/9 exit 0. Causes fixed over three attempts: graceful quit fsyncs the temp profile on a busy disk (now SIGKILL plus a per-run folder backstop), OSC fixed port 57120 (now port 0), play.pw.ts sampled the analyser between drum hits (now worklet().peak after the audio clock passes the first event). Gemini 3.1 Pro: PASS, 0 findings on 76050d1 and fbf4f89; probes 7/7 and 9/11 (2 refuted: empty outputs[0] cannot happen on the connected node, pre-existing code). Follow-up B-133. Merged 0f78c9d; main gate after reboot: 888 unit, typecheck 0, licences 311/0, e2e 432/0/33 at load 3-66, desktop:build ok, test:desktop 9/9.

### B-127 Cap Playwright workers so the e2e suite does not starve itself under load  `P3`
- Added: 2026-12-13 · source: B-100 worker 261212-windy-zinc (load 150-205 on 18 CPUs; Firefox runs 2-3x slower)
- Done when:
  1. packages/ui-studio/playwright.config.ts sets `workers` from `os.availableParallelism()` (formula commented) with an `E2E_WORKERS` override; an invalid override (0, negative, non-number) fails with a clear message; `E2E_WORKERS=2 npx playwright test e2e/studio.pw.ts` prints "using 2 workers". Documented in CONTRIBUTING.md.
  2. Six full runs, interleaved new default and old default (Playwright's 50% of cores, via `E2E_WORKERS`), each recorded with `uptime` load at start, wall time and passed/failed/skipped: the median wall time of the new default is no worse than the old, and its failures no more.
- Notes: sharpened in sprint 261213-ready-lagoon. Measure, do not guess the formula; B-100 attempt 2 also edits playwright.config.ts (reporters), keep the diff small.
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b127 b288212: (1) E2E_WORKERS 0/-3/abc/2.5 each throw the message, E2E_WORKERS=2 'Running 12 tests using 2 workers' 12 passed, CONTRIBUTING.md documents it; (2) the worker's six results.json files (sessions/261213-grand-lark/data/runs) match its table: new default 6 workers 317/161/229 s, old 9 workers 418/284/213 s, failures 1 each; main gate e2e with the new default 282 s, 432/0/33 at load 86-148. Gemini 3.1 Pro: FAIL only as 'line 2 unverifiable' (evidence outside the worktree; refuted by the lead's check), 0 findings, probes 12/12. Merged 013dc31.

### B-117 Load the sample bank in Node so headless renders play drums  `P3`
- Added: 2026-12-13 · source: B-052 worker 261212-polished-willow (`cream render` and the MCP server render drum names silent; list_samples returns [])
- Done when:
  1. `cream render` and `cream mcp` load the CC0 bank from packages/ui-studio/public/samples (default) or a `--samples <dir>` flag in Node; MCP `list_samples` lists every sound in manifest.json; a vitest render of "bd sd" has RMS above -40 dBFS.
  2. Decoding and resampling are one pure-TS path shared by the browser and Node (16-bit PCM WAV, the bank's format, to the engine rate), replacing the browser's `decodeAudioData` in packages/ui-studio/src/transport/samples.ts, so the two cannot differ: a vitest checks the decoder against a hand-built WAV (exact int16/32768 values), and an e2e test finds the browser's decoded `bd` buffer hash equal to Node's.
  3. A missing or corrupt sample file (vitest: truncated header, wrong format) skips that file with a warning; the render still runs. `npm test`, `npm run typecheck`, `npm run licences` and the samples e2e specs pass.
- Notes: sharpened in sprint 261213-ready-lagoon. The bank is 16-bit stereo 44.1 kHz PCM; the browser now decodes at DECODE_RATE through OfflineAudioContext (B-089), whose resampler is browser-specific, so bit-identity needs our own path. No new dependency. Headless render runs no live agent (no spend).
- Promoted: 2026-12-13 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b117 a91441e: (1) `cream render` of 'bd sd' -27.2 dBFS (python RMS of the WAV), cli + bank vitest 27/27 incl. scripted MCP list_samples and render; (2) bank.test.ts hand-built WAV exact, samples.pw.ts browser hashes equal Node's in 3 browsers (samples specs 17 passed, 1 skipped); (3) corrupt/missing file cases in vitest, npm test 861/861, typecheck 0, licences 311/0. Gemini 3.1 Pro: PASS, 0 findings, probes all passed (retry; first probe run empty). Merged 730e8d6; main gate green.

### B-116 Make `__creamDebug` appear only after the studio has mounted  `P3`
- Added: 2026-12-12 · source: B-075 worker 261212-alert-tiger (in WebKit a test can call setCps before React's first commit)
- Done when:
  1. `__creamDebug.mounted` is false (or the hook absent) until the studio's first commit and true after it, set in a mount (layout) effect; an e2e test reads it from an init script before load and after the helper returns.
  2. One shared e2e helper (in packages/ui-studio/e2e/, e.g. `openStudio(page)`) waits for `mounted`; every spec that reads `__creamDebug` after a goto or reload uses it (`grep` of the specs shows no other wait; any exception is listed with its reason in the hand-back).
  3. A test that calls `setCps` straight after the helper returns keeps that cps after the first render; `--repeat-each=20` passes 20/20 in webkit, chromium and firefox.
  4. Full `npm run test:e2e` passes with no timeout raised and no retries.
- Notes: sharpened in sprint 261213-ready-lagoon. Hook is set in packages/ui-studio/src/transport/transport.ts:126; 15 specs read it. B-100 attempt 2 edits e2e specs too; keep the diff to the helper and call sites.
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b116 9bca07a: (1) mounted false at creation, true after App's mount effect; a passive effect, not the layout effect the criterion named, because the editor and the hook's extras are created in children's passive effects (layout version failed 60/60); (2) 16 specs read the hook, none calls page.goto/reload (merge also moved B-106's and B-117's new specs onto openStudio, 8edbf74 and 730e8d6); (3) mounted.pw.ts --repeat-each=20 120/120 at load 83-123; (4) main gate e2e 432 passed, 0 failed. Gemini 3.1 Pro: PASS, 0 findings; probes 0/2: Stop during Play start-up confirmed (pre-existing) -> B-130, second Transport overwriting the hook refuted (LivePanel makes one, unkeyed). Merged 76bf820.

### B-106 Guard and cover live tempo changes in the transport  `P3`
- Added: 2026-12-12 · source: gemini probe of B-102 (confirmed by the lead: `Scheduler.setCps(0)` while playing makes origin NaN and the next poll throws RangeError) and B-102 worker 261212-long-spring
- Done when:
  1. `Scheduler.setCps` and `Transport.setTempo` refuse 0, -1, NaN, Infinity and -Infinity without changing cps or origin, stopped and playing; the next `poll()` does not throw (vitest, one case per value and state).
  2. Vitest: `setCps` while playing keeps the cycle position continuous at the change instant (difference below 1e-9 cycles), and the events of the next slice are spaced at the new cps.
  3. A Playwright test (chromium, firefox, webkit) changes the tempo while playing: `__creamDebug.eventTimes` intervals before the change match the old cps and after the next slice the new cps within 5 ms, with no interval shorter than the shorter of the two (no overlap) or longer than the longer (no gap); `npx playwright test e2e/<spec> --repeat-each=10` passes 10/10 per browser.
  4. `npm test` and `npm run typecheck` pass.
- Notes: sharpened in sprint 261213-ready-lagoon. Code: packages/ui-studio/src/transport/scheduler.ts:55 (setCps), transport.ts:268 (setTempo); time on the audio clock, never wall time (B-100 rules).
- Promoted: 2026-12-12 · by: sprint 261212-jade-heath
- Started: 2026-12-13
- Done: 2026-12-13 · evidence: lead re-run on b106 85b914e: (1)(2) tempo.test.ts 27 cases in npm test 875/875; (3) tempo-change.pw.ts --repeat-each=10 90/90 twice at load 144-180 (a first run at load 225 had 19 unnamed failures, line reporter, no report kept); (4) typecheck 0. Gemini 3.1 Pro: PASS, 0 findings; probes 1/3 passed, 2 failed: MIN_VALUE cps confirmed -> B-129, setCps inside now() refuted (no caller; now is the audio clock). Merged 2d3e5ce; main gate on 8edbf74 green (888 unit, e2e 432/0/33, licences 311/0).


### B-086 Harden sample loading: unhandled rejection, cache versions, one download  `P3`
- Done: 2026-12-13 · commits 140d860, 7f33cc2, merge 832596c · evidence (lead re-run): [1]-[3] e2e/sample-loading.pw.ts
  with samples and play-latency 20 passed, 1 skipped (manifest blocked by page.route: no unhandledrejection or pageerror,
  sampleFailures ['manifest.json']; each of the 10 wav files downloaded once) · [2][4] src/sw.test.ts and samples.test.ts
  17/17 (cache name creamymusic-<sha256 of manifest>, activate deletes older creamymusic-* caches; a backslash path
  normalises) · [5] main da41e70: npm test 848/848, typecheck 0, licences 311/0, full web e2e 414 passed, 0 failed,
  33 skipped; appending a byte to manifest.json fails the staleness test, `npm run gen:sw-cache -w @creamymusic/ui-studio`
  regenerates it.
  Gemini 3.1 Pro: PASS, 0 findings, probes 11/11 passed. Follow-up: B-126.

### B-109 Add a tempo control to the transport bar  `P2`
- Done: 2026-12-13 · commits 6c72e03, 10356ea, a9df152 (+ merge a2efae9), merge 41f324b · evidence (lead re-run): [1] a
  "Tempo" group in the transport bar with a "BPM" number field and the B-016 knob (12-960 BPM, cps x 240), invalid input
  refused with aria-invalid; changes go through Transport.setTempo, so they apply live and are saved per song ·
  [2] e2e/tempo.pw.ts 24/24 in 3 browsers (60 to 120 BPM while playing: eventTimes gaps 1.0 s then 0.5 s, nothing
  skipped or doubled; axe zero in light, dark, stage) · main 41f324b: npm test 844/844, typecheck 0, licences 311/0,
  full web e2e 381 passed, 0 failed, 33 skipped at load 47.
  Attempt 1 sent back: Firefox tabs.pw.ts 24/27 on b109 against 27/27 on main; cause found by the worker: the transport
  bar wrapped while "Loading samples..." showed and jumped 48 px when the bank was ready, so early clicks missed. Fixed by
  a non-wrapping bar; the test-side wait was reverted. Attempt 2: Firefox tabs 27/27.
  Gemini 3.1 Pro: attempt 1 PASS, 0 findings, probes 10/10; attempt 2 PASS, 0 findings, probes 11/11.

### B-078 Add an on-screen keyboard  `P2`
- Done: 2026-12-13 · commits 313bd00, ee893a7, f51b882, merge 36cde07 · evidence (lead re-run): [1]-[6] e2e/keys.pw.ts with
  views and tabs 72/72 in 3 browsers (25 keys C3-C5 with octave down/up; mouse, touch and a flbass sample in
  `__creamDebug.liveNotes()` with aria-pressed while held; A row plays 48-60, Z/X shift, key repeat gives one note-on,
  typing code sounds nothing; a fake MIDIAccess lights and sounds D4, and without Web MIDI the panel says so and still
  plays; pattern notes light on audible time; every key a button named by its note, axe zero in 3 themes) · [7] main
  36cde07: npm test 839/839, typecheck 0, licences 311/0, design-check 0, full web e2e 357 passed, 0 failed, 33 skipped
  at load 100. The keyboard is both the `keys` tool panel and the fifth canvas view (Cmd/Ctrl+5).
  Gemini 3.1 Pro: PASS, 0 findings, probes 22/22 passed. Follow-ups: B-121 to B-125.

### B-076 Add a view switcher to the canvas  `P2`
- Done: 2026-12-13 · commit 4770092, merge 5cbc13b · evidence (lead re-run): [1]-[4] e2e/views.pw.ts 15/15 in 3 browsers
  (one "Canvas view" radio group with Code, Step grid, Piano roll and Arpeggiator, Cmd/Ctrl+1..9, view kept per song as
  Song.view in creamymusic.library.v1 across a switch and a reload, 10 switches during playback with onsets on the 0.25 s
  grid and none missing) · [5] src/views/views.test.ts 4/4 (a Keyboard entry appears in the control and as Cmd+5) ·
  [6] axe canvas variants pass; main 5cbc13b: npm test 832/832, typecheck 0, licences 311/0, full web e2e at load 160:
  305 passed, 4 failed, 33 skipped (webkit csp.pw.ts was broken by the lead's own parallel run rebuilding dist-e2e,
  B-094; firefox highlight and grid read-only, webkit play-latency are load); highlight, grid, csp, views and axe alone:
  123/123.
  Gemini 3.1 Pro: PASS, 0 findings, probes 12/12 passed. Follow-ups: B-118, B-119, B-120.

### B-052 Expose Cream to outside agents over MCP  `P3`
- Done: 2026-12-13 · commit 51ea62c, merge 4863c6b · evidence (lead re-run): [1] packages/cli/src/mcp.ts, JSON-RPC 2.0
  over stdio written by hand (no SDK, no new dependency), MCP 2026-07-28 plus the legacy initialize handshake; a hand
  handshake lists 8 tools and play answers "not available without the studio" · [2] packages/cli/test/mcp.test.ts 5/5
  (4-cycle pattern by 4 operations, WAV 352800 frames, RMS > -40 dBFS) · [3] worker run: Claude Code 2.1.332 with
  `-p --strict-mcp-config --mcp-config /tmp/b052-claude.exCr/mcp.json`, one apply_operation (an alternate of 4 bars of
  note atoms) then render 4 cycles, 4 turns, $0.15; the lead checked the WAV on disk: 44100 Hz, 2 ch, 352800 frames
  (worker: RMS -7.95 dBFS, peak -0.81 dBFS); the lead did not repeat the paid run · [4] main 4863c6b: npm test 827/827,
  typecheck 0, licences 311/0. Web e2e (not in this item's criteria, CLI-only change) at load 196-278 with 14 Playwright
  runs live: 253 passed, 14 failed; the failed specs alone: 131 passed, 2 failed (live tempo, play-latency: B-100's).
  Gemini 3.1 Pro: PASS, 0 findings (first review returned empty, retried once), probes 9/9 passed.
  Process note: the worker wrote its evidence into BACKLOG.md; the merge kept main's file.
  Follow-up: B-117 (Node sample bank for headless renders).

### B-075 Add a collapsible library column for projects and songs  `P2`
- Done: 2026-12-12 · commits 0a228d3 + merges 5c46f2a, 02028e4, merge eb2b6bb · evidence (lead re-run): [1]-[6]
  e2e/library.pw.ts with tabs and axe 96/96 in 3 browsers (create, rename, delete with undo; A,B,C,A keeps code, tabs,
  tempo and undo history; Ctrl/Cmd+B rail and width survive reload; ARIA tree keys; axe zero in light, dark, stage and a
  'library' variant; tabs.v1 migrates to "My project" > "Song 1"; a song switch while playing stops the transport);
  src/library unit tests 11/11 incl. corrupt-storage fallback · [7] main eb2b6bb: npm test 822/822, typecheck 0,
  licences 311/0, full web e2e 267 passed, 0 failed, 33 skipped at load 72.
  Decisions: the library opens as a rail by default (design.md rule 1, change `library: true` in defaultLayout to
  flip it); one tempo API `setTempo(cps, quiet)` shared with B-102's agent tool, saved per song.
  Gemini 3.1 Pro: PASS, 0 findings, probes 10/10 passed. Follow-ups: B-109, B-112, B-113, B-116.

### B-077 Add an arpeggiator  `P2`
- Done: 2026-12-12 · commits 3e03524 + merge 5ea8d64, merge c8d759c · evidence (lead re-run): [1] arp node with six modes,
  octaves 1-4, rate, gate, seed in schema, PARAMS and allow-list · [2] core/src/arp.test.ts 31/31 hand-computed cases ·
  [3][4] e2e/arp.pw.ts 5/5 chromium cold-cache, and with agent/grid/roll 58 passed 2 skipped in 3 browsers (one control
  change = one op, next frame; panel-built and typed arps play the same 48 events over 4 cycles) · [5] mini/src/arp.test.ts
  passes, printMini round-trips, regenerated validators and allow-list are not stale · [6] main c8d759c: npm test 811/811,
  typecheck 0, licences 311/0, web e2e 236 passed, 1 failed, 33 skipped at load 58 (the failure was live.pw.ts default
  tempo in chromium, the B-100 flake). The worker's 4 unexplained chromium arp failures in one run did not reproduce in
  two cold-cache runs.
  Gemini 3.1 Pro: PASS, 0 findings, probes 22/22 passed. Follow-ups: B-114, B-115.

### B-105 Name and fix the desktop e2e failure under load  `P2`
- Done: 2026-12-12 · commit 2eff8c1, merge 5f5eee3 · evidence (lead re-run): cause named: midi.pw.ts met a cold or
  stopping MIDIServer between app launches (InvalidStateError, or an empty Web MIDI list); fixed by a global setup that holds
  one CoreMIDI client open, and back-to-back snapshots inside `toPass()`; no timeout raised, no retries.
  [1] json reporter plus e2e/failure-report.ts write packages/desktop/e2e-reports (last.json, failed-<time>.json)
  [2] on merged main c8d759c after `npm run desktop:build`: 5/5 runs at load 65.8, 94.5, 73.5, 62.9, 52.1, each 9 passed in
  46-56 s, no failure report written; also 9/9 in the b105 worktree at load 61 · [3] `git check-ignore` prints the folder.
  Gemini 3.1 Pro: PASS, 0 findings, probes 13/13 passed. Follow-ups: B-110, B-111. An orphaned Creamymusic.app (pid 96660,
  from the main checkout's build) was left running, not touched.

### B-102 Wire the agent tools into the studio  `P2`
- Done: 2026-12-12 · commit df985b6, merge a492883 · evidence (lead re-run): [1] src/agent/host.ts StudioHost over LiveCode
  and the transport, host.test.ts 7/7 · [2] e2e/agent.pw.ts 10 passed, 2 skipped (build check runs in chromium only), recorded
  run with no network in all 3 browsers · [3] on main: npm test 767/767, typecheck 0, licences 311/0; full web e2e at load
  185: 215 passed, 7 failed, 33 skipped. All 7 are load-timing tests owned by B-100 (live tempo, play-latency, grid/roll
  read-only at 30 s), none in B-102's files; those 6 spec files alone at load 183: 100/100. The cold-cache run before it
  lost 4 tests to a mid-run Vite dependency re-optimisation (meyda pulled in by the lazy agent chunk), passed to B-100.
  [4] undo/redo and refused-op e2e pass · [5] no key or fixture content in any built chunk, and the agent chunk adds no
  provider URL. The provider URL table already in main's entry chunk (platform/src/web.ts, ADR-003) predates this item
  and is by design, so line 5 is read as "B-102 adds none".
  Gemini 3.1 Pro: FAIL, 1 finding (0 confirmed, 1 refuted: it cites a pause field `this.at` the scheduler does not
  have), probes 4/5 passed; the failing probe (setCps(0) gives NaN) is real but out of reach of the tool's cps guard, so it is B-106.
  Follow-ups: B-106, B-107, B-108.

### B-023 Build the bi-directional piano roll  `P3`
- Added: 2026-12-12 · source: PRD section 5
- Done when:
  1. The same round trip as B-022 holds for 30 note patterns: tree to roll and back gives identical `query` events over
     4 cycles (vitest), reusing B-022's grid model and `printMini` where they fit.
  2. Dragging a note in pitch or in time applies exactly one B-048 operation, and the code view shows it within one
     animation frame (e2e), with a playing pattern hot-swapping without stopping.
  3. A tree the roll cannot show opens read-only with a one-line reason (at least 5 cases in a test).
  4. Arrow keys move the selected note (Shift for an octave), and the axe test passes with the roll open.
  5. `npm test`, `npm run typecheck` and the full web e2e suite pass.
- Notes: the velocity lane moved to B-096, because the tree has no per-event gain or velocity yet (sprint
  261212-misty-topaz).
- Promoted: 2026-12-12 · by: session 261212-light-elm
- Started: 2026-12-12
- Sprint: 261212-misty-topaz · worker: 261212-wild-pulsar · attempt: 1
- Done: 2026-12-12 · commit f3b795e, merge eee63b8 · evidence: lead re-run 759 unit tests, roll tests 89/89, full web e2e 212 passed (31 skipped; the 9 new skips are screenshot tests), roll and axe specs 3 runs 162/162; typecheck and licences clean (311 packages). Gemini 3.1 Pro: PASS, 0 findings, probes 11/11. Desktop 9/9 on a re-run (one unnamed failure at load 30, see B-105).

### B-026 Build the agent tool harness and provider adapters  `P3`
- Done: 2026-12-12 · evidence: lead re-run on b026 merged with main: `npx vitest run packages/agent-brain` 28/28 (8 tools with schemas, the apply-operation $defs is core's own object, meta-schema and strict compile pass; 10 invalid calls return readable errors without throwing; contract fixtures for openai, azure, anthropic, lmstudio and ollama replay through llm.call with fetch stubbed and doc URLs cited; runAgent stops at MAX_STEPS 8, and also at 1 and 3); no key patterns in git grep; the Azure key only reaches https *.openai.azure.com, *.cognitiveservices.azure.com or *.services.ai.azure.com without port or credentials (lead read llmUrl). The desktop env override CREAMYMUSIC_LLM_URL_<PROVIDER> skips that check by design (the B-012 test hook, set by whoever launches the app). OpenAI strict mode stays off, because the operation schema uses if/then. Gemini 3.1 Pro: PASS, 0 findings, probes 17/17 passed. On merged main (4a74940): `npm test` 670/670, typecheck ok, licences 311/0, e2e 188 passed, 22 skipped, desktop 9/9 · commit 38a2688, merge 4a74940 · worker 261212-vivid-dove

### B-020 Add the benchmark harness for the PRD targets  `P2`
- Done: 2026-12-12 · evidence: lead re-run: `npm run bench` prints 8 metrics (node and chromium: parse corpus of 78 B-053 cases, 200-line document, 100 scheduler ticks, render+analysis), 30 runs each, p50 and p95; at load 21 on 18 CPUs it refuses to judge ("unreliable", exit 2); `--force` judges anyway, all 8 met; on merged main at load 17.9 (reliable) all 8 targets met (render+analysis p95 56.7 ms vs 200 ms; parse document p95 under 3 ms vs 15 ms; tick p95 0.03 ms vs 5 ms); results schema test 2/2; bench/results.json is git-ignored (it describes one machine at one moment); the old mini bench still runs. Gemini 3.1 Pro: PASS, 0 findings; probes 11/11 passed (second run; the first returned nothing). On merged main (a5251a1): `npm test` 641/641, typecheck ok, licences 311/0, e2e: 3 of 4 full runs green (188 passed), one run had 1 unidentified failure at load 18 to 48, filed as B-100 · commit 94fefdb, merge a5251a1 · worker 261212-quiet-elk

### B-022 Build the bi-directional step sequencer  `P3`
- Done: 2026-12-12 · evidence: attempt 1 failed line 2 (`bd(0,8)` reason read "A undefined node"); attempt 2 (70bd000): `bd(0,8)` and `bd(8,8)` round-trip as grids, raw-node guards return one-line reasons (8 cases, none containing "undefined"), treeToGrid accepts a node or a document. Lead re-run: 32 grid fixtures round-trip over 4 cycles plus 200 seeded random grids; 19 read-only cases; e2e/grid.pw.ts and axe.pw.ts 144/144 over 3 repeats (code view updates within one frame, one op per click, playback never stops), then 48/48 after attempt 2. Gemini 3.1 Pro: attempt 1 PASS, 0 findings, probes 13/14 (the *0 crash refuted: the schema rejects factor 0); attempt 2 PASS, 0 findings, probes 15/15. On merged main (2e056c5): `npm test` 639/639, typecheck ok, licences 311/0, e2e 188 passed, 22 skipped, desktop 9/9 · commits ac8c8a0, 70bd000, merge 2e056c5 · worker 261212-golden-cloud

### B-093 Keep the user's parameters when a drum falls back to its synth stand-in  `P2`
- Done: 2026-12-12 · evidence: lead re-run: voices.ts merges drum defaults, then event.params without undefined values, then the stand-in's own s (stricter than the literal line, so an explicit undefined cannot wipe note 36); the new transport test gets gain 0.123 and attack 0.5 back on bd and sd with an empty bank; `npm test` 489/489. Gemini 3.1 Pro: PASS, 0 findings, probes 6/8 (both failures are prototype-named sounds, confirmed, older than this item, filed as B-098). On merged main (2e056c5): `npm test` 639/639, typecheck ok, licences 311/0, e2e 188 passed, 22 skipped, desktop 9/9 · commit dcfd94c, merge 48861eb · worker 261212-pearl-marsh

### B-091 Stop the mini-notation parser overflowing on deep brackets  `P3`
- Done: 2026-12-12 · evidence: lead re-run: 10,000 nested [ gives MiniSyntaxError "brackets are nested more than 256 deep (the maximum is 256) at line 1, column 257"; [ and < are covered, and the curly-brace group is not mini-notation in this parser (it fails at column 1, still a MiniSyntaxError); exactly 256 levels parse; mini depth and behaviour tests 218/218 (B-053 suite unchanged). Note: 256 nested < give tree depth 257, which core then rejects readably. Gemini 3.1 Pro: PASS, 0 findings, probes 8/8 (one exposed `a!200000` overflowing, confirmed, filed as B-099). On merged main (2e056c5): `npm test` 639/639, typecheck ok, licences 311/0, e2e 188 passed, 22 skipped, desktop 9/9 · commit 938b1fd, merge 196eeeb · worker 261212-apt-flood

### B-025 Build the analysis layer: the tree plus Meyda  `P2`
- Done: 2026-12-12 · evidence: lead re-run on b025 merged with main: meyda 5.6.3 MIT on registry.npmjs.org, pinned exactly; `npx vitest run packages/mir-analyzer` 41/41 (24 keys right with Krumhansl-Kessler profiles, 1 kHz centroid within 5 %, full-scale sine -3.01 dBFS within 0.1 dB, noise vs low-passed noise); `npm run bench:analysis -w @creamymusic/mir-analyzer` p95 58 ms (load 15) and 65 ms on main (load 35), limit 200 ms. Gemini 3.1 Pro: PASS, 0 findings, probes 11/11 passed. On merged main (ac09bc2): `npm test` 488/488, typecheck ok, licences 311/0, e2e 161 passed, 22 skipped · commit 18fd95d, merge ac09bc2 · worker 261212-bright-hawk

### B-089 Decode the sample bank before the first Play  `P1`
- Done: 2026-12-12 · evidence: lead re-run on b089 merged with main: `npm test` 434/434, typecheck ok, licences 278/0; `npx playwright test e2e/play-latency.pw.ts e2e/live.pw.ts --repeat-each 5` 90/90 at load average 36 (play latency under 150 ms once the bank is ready; with the manifest held by page.route, Play starts within 150 ms on synth stand-ins and switches to samples without a restart); worker's line 2: live.pw.ts --repeat-each 10 120/120 beside a full run on another port (161 passed). Gemini 3.1 Pro: FAIL, 1 finding (confirmed, but outside the criteria and older than this item: the drum fallback drops pattern parameters, filed as B-093), probes 10/12 passed (both failures are that finding). On merged main (2739dcf): `npm test` 448/448, typecheck ok, licences 278/0, e2e 161 passed, 22 skipped, desktop 9/9 · commit 4d057ca, merge 2739dcf · worker 261212-clear-channel

### B-081 Give the engine master headroom so overlapping voices never clip  `P2`
- Done: 2026-12-12 · evidence: lead re-run on b081 merged with main: `npx cream render` of `c3 [e3 g3] <a3 b3> ~` for 8 cycles peaks at 0.934 (was 1.06, clamped to 1.0); 16-voice stress golden peaks at 0.987 with no flat tops; `npm run golden` leaves no diff (13 existing goldens byte-identical, a soft clipper at unity gain with knee 0.85); `npm run test:browser` bit-identical; commit message states the level change. Gemini 3.1 Pro: PASS, 0 findings, probes 14/14 passed. On merged main (2739dcf): `npm test` 448/448, typecheck ok, licences 278/0, e2e 161 passed, 22 skipped, desktop 9/9 · commit fe6da5a, merge 4a7249b · worker 261212-silver-lion

### B-085 Reject over-deep pattern trees with a readable error  `P3`
- Done: 2026-12-12 · evidence: lead re-run on b085 merged with main: depth.test.ts 10/10; a 10,000-level tree gives "the tree is more than 256 levels deep" from validateDocument and a ValidationError from validateNames, never a RangeError; MAX_TREE_DEPTH 256 exported; `npm test` 443/443, the generators leave no diff. Gemini 3.1 Pro: PASS, 0 findings, probes 11/11 passed. On merged main (2739dcf): `npm test` 448/448, typecheck ok, licences 278/0, e2e 161 passed, 22 skipped, desktop 9/9 · commit f096adb, merge 0e8a897 · worker 261212-wild-palm

### B-007 Record the remaining architecture decisions  `P2`
- Done: 2026-12-12 · evidence: criterion 1 passed at review (ADR-002 to ADR-007, six headings each, fc923b0, a6e2674); criterion 2: www.gnu.org still timed out from this Mac in curl and in Yab, so on the orchestrator's instruction (261212-aware-canyon) the three gnu.org sources in ADR-006 and ADR-007 now cite the dated Wayback copies (GPL FAQ 9 Dec 2026, AGPL-3.0 11 Dec 2026) plus spdx.org/licenses/AGPL-3.0-only.html, with the switch stated in each Sources note; `curl -sIL` on all 48 unique URLs in the six files: 48 answer 200; the FAQ copy holds both id="GPLStaticVsDynamic" and id="MereAggregation" · lead commit below · worker 261212-agile-willow

### B-013 Set up licensed sample banks with an offline cache  `P2`
- Done: 2026-12-12 · evidence: lead re-run on b013 merged with main: docs/samples.md lists VCSL (CC0-1.0) and cleary/samples-flbass (CC0-1.0), both licence files fetched at the pinned commits and read as CC0 1.0 Universal, Dirt-Samples absent; 10 files, 3,191,426 bytes, sha256 manifest test; e2e/samples.pw.ts: the worklet holds the decoded buffers, bd:0/sd:0/hh:0 played, same-origin only, offline reload plays with zero failed sample requests (Chromium, WebKit; Firefox skipped because its service-worker fetches ignore setOffline); desktop app:// serves the samples, `npm run test:desktop` 9/9. Gemini 3.1 Pro: PASS, 2 findings (2 confirmed minor, filed as B-086), probes 28/28 passed. On merged main: `npm test` 433/433, typecheck ok, licences 278/0, e2e 155 passed, 22 skipped on the second run (the first run had 1 failure under load, the Firefox default-tempo test, now B-089), desktop 9/9 · commit 2d832d1, merge d190ed3 · worker 261212-windy-cove

### B-073 Close and reorder editor tabs  `P3`
- Done: 2026-12-12 · evidence: lead re-run on b073 merged with main: `npm test` 415/415, typecheck ok, licences 278/0, full e2e 147 passed, 21 skipped; tabs.pw.ts and axe.pw.ts `--repeat-each 3` 144/144 (close names and neighbour rule, disabled last close, Undo close after 10 s, Ctrl+Shift+T reopens with undo history, drag and Alt+Shift+Arrow reorder surviving reload, playback continues). Gemini 3.1 Pro: PASS, 0 findings, probes 5/5 passed; note: the lead merged it before the Gemini run finished, and the result came back clean · commit 49d6213, merge 51db61c · worker 261212-eager-salmon

### B-063 Precompile the tree validator for a strict CSP  `P3`
- Done: 2026-12-12 · evidence: lead re-run on b063 merged with main: `gen:validators` and `gen:allowlist` leave no diff; no `new Ajv` or `.compile(` in packages/core/src; staleness and message-equality tests pass; `npm run build` then grep for new Function/eval in dist: 0 files; desktop CSP has no unsafe-eval (comment only), `npm run test:desktop` 9/9; e2e/csp.pw.ts plays under `script-src 'self'` in Chromium, Firefox and WebKit; full e2e 135 passed. Gemini 3.1 Pro: PASS, 0 findings, probes 13/13 passed. On merged main: `npm test` 418/418, e2e 150 passed, desktop 9/9 (one earlier run failed right after a build and passed on the re-run) · commit 8642e53, merge 9a7e63c · worker 261212-open-bison

### B-051 Build the headless renderer  `P2`
- Done: 2026-12-12 · evidence: lead re-run: `npx cream render packages/cli/test/fixtures/euclid.json --cycles 4 -o out.wav --json` wrote 1,411,244 bytes and printed {renderMs, cycles 4, frames 352800, sampleRate 44100}; an invalid .json exits 1 with the validator's messages and writes no file; `npx vitest run packages/cli` 8/8 (exact frames, RMS -11.7/-13.2 dBFS, peak below 1, --cps/--sample-rate lengths); `npm run test:browser -w @creamymusic/audio-engine` render() bit-identical Node vs Chromium, fields match; parseArgs, no new dependency. Gemini 3.1 Pro: FAIL, 1 finding (0 confirmed as a blocker; the .ts bin runs in the repo on Node 26, and the engines floor is filed as B-084), probes 11/11 passed. On merged main: `npm test` 410/410, typecheck ok, licences 278/0, e2e 132 passed, 21 skipped · commit 92470b5, merge be11ec4 · worker 261212-nimble-cascade

### B-027 Generate the function allow-list and validator  `P3`
- Done: 2026-12-12 · evidence: lead re-run: `npm run gen:allowlist -w @creamymusic/core` writes 11 node types, 5 operations, 22 params with no diff to the committed file; allow-list tests 12/12 (staleness, 10 invented names give 10 issues with suggestions, 78 B-053 cases, 1 fixture, 3 docs examples give 0 issues); `validateNames` on "sequnce" suggests "seq". Gemini 3.1 Pro: PASS, 0 findings; probes 14/15 passed, and the failure (stack overflow at depth 3000) is system-wide, since `validateDocument` already overflows at 1000, filed as B-085. On merged main: `npm test` 410/410, typecheck ok, licences 278/0, e2e 132 passed · commit 72d3582, merge 2bee44e · worker 261212-nimble-stream

### B-019 Highlight active tokens during playback  `P2`
- Done: 2026-12-12 · evidence: e2e/highlight.pw.ts samples every 25 ms over one cycle of "c3 [e3 g3]" at 1 cps and sees c3/e3/g3 in their windows within 30 ms (Chromium, Firefox, WebKit; lead re-run --repeat-each 3, 36/36); clock is currentTime minus outputLatency and baseLatency, a +0.1 s mutation fails it; "[c3, e3]" marks both, 0 marks one frame after stop; reduced motion drops the fade, keeps the mark; follows the active tab; lead re-run after merging main (B-012): `npm test` 386/386, typecheck ok, licences 277/0, full e2e 132 passed; on merged main after `npm run desktop:build`, `npm run test:desktop` 9/9 · commits ad78d9e, b5bf224, 47e04d5, merge 015e2a6 · worker 261212-zesty-tide

### B-012 Wrap the studio in an Electron desktop shell  `P2`
- Done: 2026-12-12 · evidence: lead re-run after merging main: `npm run desktop:build` builds unsigned Creamymusic.app (Electron 45.7.0, 253.3 MiB), `npm run test:desktop` 9/9 (plays on Ctrl+Enter with scheduled > 0 and level > 0.01; OSC /creamymusic/test received byte for byte on UDP 57120; llm:request reaches a local stub while CSP blocks api.anthropic.com; no Node in the page); MIDI list = CoreMIDI destinations, IAC Driver bus offline on this Mac so proven with a stubbed requestMIDIAccess (`EXPECT_IAC=1 npm run test:desktop` once online); security.test.ts checks contextIsolation, sandbox, nodeIntegration off, typed contextBridge; docs/desktop.md records size and version; `npm test` 382/382, typecheck ok, licences 277/0 failing, web e2e 120 passed · commits f753d53, 3679ef6, d28e233, merge 0bf2b64 · worker 261212-calm-bluff
- Notes: script-src keeps 'unsafe-eval' for ajv until B-063; LLM keys in main-process memory only; Electron fuses at defaults until B-005.

### B-018 Add a multi-tab editor with persistence and undo  `P2`
- Done: 2026-12-12 · evidence: e2e/tabs.pw.ts passes in Chromium, Firefox, WebKit (3 tabs + rename + reload restore names, code, active tab; 100-step per-tab undo, 101st a no-op, tabs independent; agentEdit undone in one step; arrow/Home/End, role=tablist); axe.pw.ts passes with three tabs; lead re-run after merging main: full e2e 120 passed / 21 skipped, `npm test` 357/357, typecheck ok, licences 225/0 failing · commits e7dc0ff, 324f720, merge eeb7a13 · worker 261212-true-olive
- Notes: closing and reordering tabs are not built; module packages/ui-studio/src/tabs, state in localStorage `creamymusic.tabs.v1`.

### B-071 Make the playback e2e test reliable under load  `P3`
- Done: 2026-12-12 · evidence: live.pw.ts times its 2 s window from the first event's audio time and asserts exactly 8 onsets 0.25 s apart; worker 10/10 full e2e runs (108 passed each) beside a parallel load run on a second port, logs in session 261212-strong-bison data; lead re-run `--repeat-each 5` 60/60 with three workers loading the Mac; no timeout raised; `npm test` 353/353, typecheck ok · commits 954c9f1, merge f898665 · worker 261212-strong-bison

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

### B-180 Regenerate the keys-panel screenshots in docs/design with the Sustain button  `P4`
- Notes (2026-12-13, B-032 worker): the footer also gains an About button once B-032 merges; regenerate those PNGs too.
- Added: 2026-12-13 · source: B-160 worker 261213-proud-plateau
- Done when:
  1. The docs/design PNGs that show the keyboard panel show the Sustain button, regenerated by the repo's screenshot script, and `node scripts/design-check.mjs` passes.
- Dropped: 2026-12-13 · why: merged into B-220 (all docs/design screenshots are regenerated there)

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
