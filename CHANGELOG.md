# Changelog

All notable changes to Creamymusic are recorded here. The format follows
[Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning 2.0.0](https://semver.org). Every line names its backlog item in [BACKLOG.md](BACKLOG.md).

## [Unreleased]

## [0.4.0] - 2026-12-13

### Changed

- The studio shell is the Designed by CoachSteff v3.0.0 template's own markup: a sidebar with New song, Projects, the views, recent songs and Settings; a top bar with the song, its tempo and parts and the theme switch; tool panels and the Assistant on side rails; and a status bar with the audio and sample state and the signature. The package's shell audit passes in light and dark (B-249).
- The demo route in docs/demo.md follows the new shell: views open from the sidebar, panels from the rails (B-249).

## [0.3.0] - 2026-12-13

### Changed

- The studio follows Designed by CoachSteff v2.0.0 exactly: the package's tokens win over Tailwind's and the studio's own, and Inter and Fraunces are self-hosted and checked under the production CSP (B-248, B-246, B-247).
- The shell and shared controls (top bar, library and rail, buttons, fields, selects, panels, the About dialog, the status bar) use the design system's own CSS, checked style for style against its templates in light and dark (B-248).

### Fixed

- About wraps at the demo size, the library shows on narrow windows, and panels, the rail icon, the About heading and the signature follow the design system (B-248).

## [0.2.1] - 2026-12-13

### Added

- Every studio screen is checked against the Designed by CoachSteff templates (v2.0.0): screenshots side by side in docs/design/, axe and clipped-text checks on each screen in all three themes, and each remaining difference recorded with its reason in docs/design.md (B-079).
- The design screenshots in docs/design/studio/ are regenerated from the current studio by `npm run screenshots`: seven screens in light, dark and stage at 1800x1169, 1800x1040 and 1440x900, with a check for clipped text and layout shift from cold load to Play (B-220).

## [0.2.0] - 2026-12-13

### Changed

- The studio takes its design tokens from the pinned Designed by CoachSteff release v2.0.0 (`github:CoachSteff/designed-by-coachsteff#v2.0.0`) instead of a copy, measured before and after with no visible change (B-240).
- The studio shell follows the Designed by CoachSteff app framework (v2.0.0): a 3.25rem top bar, a 2rem status bar with the signature bottom right, a 3.5rem library rail and the open library item as a raised card (B-079).

## [0.1.0] - 2026-12-13

The first tagged release: the studio as it stands for its first public demo. It summarises the work done
before releases began; each item's evidence is in BACKLOG.md.

### Added

- An original, clean-room pattern engine: a pattern tree with a JSON schema, a mini-notation parser with source
  spans, rational-time queries and a function allow-list (B-046, B-047, B-048, B-049, B-053, B-054, B-027).
- An audio engine with synths, a sampler, effects and master headroom, and licensed sample banks with an offline
  cache (B-050, B-081, B-013, B-089, B-090).
- The studio: a docked layout, a multi-tab editor with persistence and undo, active-token highlighting, a tempo
  control and a transport that shows its state and obeys its shortcuts from every view (B-017, B-018, B-019,
  B-073, B-109, B-212, B-182).
- Two-way views on the code: a step sequencer, a piano roll that adds, deletes and lengthens notes, an
  arpeggiator and an on-screen keyboard with velocity, sustain and MIDI input (B-022, B-023, B-103, B-104, B-077,
  B-078, B-125, B-160).
- A mixer with channel strips and meters, and an arrangement timeline with a New arrangement action (B-016,
  B-033, B-035, B-194).
- A library column for projects and songs, with reordering and moves between projects (B-075, B-113, B-168).
- A cold first load opens on a starter song that fills every view (B-213).
- The agent tool harness, its tools wired into the studio, MIDI tools, and an MCP server for outside agents
  (B-026, B-102, B-151, B-164, B-052).
- The headless renderer, the `cream` CLI, the analysis layer and a benchmark harness (B-051, B-084, B-025, B-020).
- An Electron desktop shell (B-012).
- The demo script in docs/demo.md and a Playwright spec that walks it on a cold load (B-209, B-219).
- TRADEMARKS.md, this changelog and versioned releases (B-228).

### Changed

- The Code view uses the canvas width on the demo screen, with a 16 px code font (B-231).
- The song's tabs show in every canvas view, and the Arrange view opens the song's arrangement tab by name (B-227).
- Canvas views scale with the canvas, and the studio shell is tidied for a first-time audience (B-214, B-215,
  B-218, B-210).
- The studio uses the CS-Workx colours as written, accent #00BFFF in every theme (B-067).

### Fixed

- Playback, transport and e2e reliability fixes up to this release; see the Done section of BACKLOG.md
  (B-095, B-130, B-192, B-202, B-204, B-208, B-216, B-224, B-237).

[Unreleased]: https://github.com/CoachSteff/creamymusic/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/CoachSteff/creamymusic/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/CoachSteff/creamymusic/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/CoachSteff/creamymusic/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/CoachSteff/creamymusic/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/CoachSteff/creamymusic/releases/tag/v0.1.0
