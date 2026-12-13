# Backlog brief and research, 12 December 2026

The evidence behind the first `BACKLOG.md`. Sources: `docs/source/prd.md`,
`docs/source/documentation-and-instructions.md`, upstream code and registries read on 12 Dec 2026.

## The brief, rewritten

Turn the Cream PRD and the operating docs into a backlog a team or an autopilot sprint can run without
coming back with questions. Cream ships three ways from one codebase: a hosted web app, a standalone
desktop app (macOS first) and a free open-source repo that others can self-host. Steps:

1. Check the PRD against primary sources (Strudel's source on Codeberg, the npm registry, the cited papers,
   the reference projects) and fix what is wrong before anyone builds on it.
2. Decide the architecture that the three channels force: which desktop shell, how hardware and LLM access
   differ between web and desktop, the licence, and where samples come from.
3. Build a walking skeleton first: one pattern that makes sound in all three channels. Then follow the PRD's
   four phases, starting each with a spike wherever the research found a high risk.
4. The look follows CS-Workx/ui-design-system and Steff's own studio apps, with controls from Meta's Astryx.
   Audio controls that neither covers are built for Cream.
5. Every item has a done-criterion a machine or a third party can check: a command that passes, a measured
   number against a PRD target, a cross-browser test, a licence audit, a contrast check.

Objective measures of done: the PRD performance table measured in a benchmark harness; Playwright on
Chromium, Firefox and WebKit; WCAG AA contrast and axe with no violations; a licence audit of every
dependency and sample; an agent eval set whose results are scored by MIR metrics, not by opinion.

## Findings that change the PRD

**Strudel** (codeberg.org/uzu/strudel, commit 9c04477, 11 Dec 2026). The `@strudel/*` packages and
`superdough` are on npm at 1.3.0 and 1.4.0 (two different versions), all AGPL-3.0-or-later. A
newer package, `@strudel/pattern`, now holds most of the pattern engine. `mini` uses peggy with `krill.pegjs`;
`transpiler` uses acorn and escodegen.
- The scheduler timings are wrong in the PRD. `zyklus.mjs` uses a 50 ms duration, a 100 ms interval, a 100 ms
  overlap and a 10 ms minLatency; `cyclist.mjs` uses a 100 ms latency.
- `withMiniLocation` appears only in the transpiler README. The mechanism (`emitMiniLocations`) exists, but
  the method name could not be confirmed in the code.
- `initDough` and `.dough()` do not exist. `@strudel/dough` is private and experimental.
- These function names are real: `bmod`, `ribbon`, `.FX()`, `seqPLoop`, `drawLine`, `hush`.

**Reference projects.**
- StruDAW (strudaw.com) is closed source. Only its engine (github.com/thevot/strudel-engine, AGPL-3.0) is
  open. Nothing confirms that it uses VexFlow or Yjs.
- Apfelstrudel (github.com/rcarmo/apfelstrudel, AGPL-3.0 per package.json) is real, with tools `get_pattern`,
  `set_pattern`, `modify_pattern`, `play_music`, `stop_music`, `strudel_evaluate`, `set_tempo`,
  `get_strudel_help`, `list_samples`, `list_instruments`, `get_errors`. Its reference is the constant
  `STRUDEL_REFERENCE` in `src/agent/strudel-doc.ts`, not a .md file.

**Papers.**
- Tidal MerzA is arXiv 2409.07918 (Wilson, Fazekas, Wiggins, 2024). ALCAA is part of that paper, not a
  separate one.
- Kouteili et al. is arXiv 2508.05473 (2025). It confirms r = 0.0159.

**MIR.**
- meyda 5.6.3, MIT. Last published in 2024.
- essentia.js 0.1.3, AGPL-3.0. Last release in June 2021, about 10 MB unpacked.
- Essentia's pre-trained models are CC BY-NC-ND 4.0: no commercial use, no changes
  (essentia.upf.edu/models/LICENSE). This is the highest technical risk in the PRD.

**UI libraries.** VexFlow 5.11.0 (MIT), yjs 13.6.33, y-websocket 3.1.0, y-codemirror.next 0.3.6 and
`@codemirror/*` are all MIT.

## Distribution

**Desktop shell.** WebKit has neither Web MIDI nor Web Serial, and WebKit opposes Web Serial. Tauri would
therefore need native bridges on macOS and Linux, and the only MIDI plugin is an early work in progress.
Electron ships Chromium, so it uses the same engine as the hosted app and supports MIDI and serial. It costs
about 300 MB against about 60 MB. Recommendation: Electron.

**OSC.** Strudel's `packages/osc/server.js` is a Node WebSocket-to-UDP bridge. Electron can run it in the
main process. Web users need a small local bridge.

**LLM.** The user brings their own key and it stays on the device. There is never a shared key in the client.
An optional proxy covers the hosted app. LM Studio needs `--cors`. From Chrome 142, an https page calling
localhost shows a Local Network Access prompt. In Electron, calls go through the main process.

**Collaboration.** Hocuspocus (MIT) runs both hosted and self-hosted. y-webrtc is the option that needs
no server. Hosted-only services are avoided.

**Hosting.**
- SharedArrayBuffer needs COOP/COEP headers. GitHub Pages cannot set them, but Caddy on hostinger-web can.
- COEP `require-corp` breaks cross-origin samples, so prefer `credentialless` or serve the samples from the
  same origin.
- A PWA is a lighter install, but it has no MIDI or serial in Safari.

**Samples.** Since May 2025 GitHub has rate-limited anonymous raw downloads. Dirt-Samples has no
licence. Mirror Clean-Samples or other packs with a clear licence, and cache them for offline use.

## Licence consequence

Cream links AGPL code that is owned by other people (Strudel, superdough, essentia.js), so Cream is
AGPL-3.0-or-later. The model of another of Steff's apps, a public core plus a private hosted edition, does not
carry over. That model rests on Steff being the sole copyright holder. Here the hosted edition must offer its
full source to its users (AGPL section 13), and the desktop binaries need a source offer. MIT is possible only
for packages that are truly separate, such as the OSC bridge or the design tokens.

## Design

**CS-Workx/ui-design-system.**
- The repo is private and UNLICENSED. It installs from GitHub with authentication, which outside
  contributors cannot do. It needs a licence before the public repo can use it.
- Tokens: signature blue `#00BFFF` as the only accent, warm paper `#FBF9F6`, charcoal dark mode `#393939`,
  Fraunces and Inter, a 4 px grid, 180 ms motion.
- The rule "Designed by CoachSteff" applies.

**Steff's own studio app** uses the same tokens. Its stated feel is "a notebook, not a cockpit", which is
in tension with a dense DAW.

**Astryx** is meta/astryx, `@astryxdesign/core` 0.7.23, MIT, React 19 and StyleX, in beta.
- It has: Slider (including vertical), Tabs, Menu, Dialog, Tooltip, CommandPalette, Resizable, Toolbar.
- It does not have, and Cream must build: a knob, a dB fader, meters, a piano roll, a step grid, a timeline,
  a waveform and spectrum view, a mono font, a dense mode, a stage-dark theme, and track and meter colours
  (which conflict with the single-accent rule).

## Not verified

- Whether `crossOriginIsolated` is true under WKWebView.
- Whether WebKitGTK supports AudioWorklet.
- Measured latency of Electron against WKWebView.
- Whether Astryx can be themed from CSS variables.
- Whether superdough renders into an `OfflineAudioContext` (spike B-024).
- The font licences (believed to be OFL).

## Addendum, 12 December 2026

Steff chose our own engine (ADR-001). The Strudel facts above still hold as background, but Cream no
longer depends on Strudel, and its source must not be read during engine work (B-054).
