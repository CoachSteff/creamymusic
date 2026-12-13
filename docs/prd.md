# Product Requirement Document: Creamymusic, an agent-first music coder

- Status: current. Replaces `docs/source/prd.md` as the working PRD; the original stays unchanged in
  `docs/source/` for reference.
- Version: 2.0, 12 December 2026 (backlog item B-009)
- Decisions it rests on: ADR-001 (own engine). Further decisions are recorded as ADR-002 to ADR-007
  (B-007), referred to here by number and title.
- Backlog: every requirement names the `BACKLOG.md` item that carries it. Section 10 traces each
  requirement of the original PRD to its fate and its item.

Creamymusic ships three ways from one codebase: a hosted web app at creamymusic.coachsteff.live, a desktop app (macOS
first), and a public MIT repository at CoachSteff/creamymusic that anyone can self-host.

---

## 1. The problem Creamymusic solves

Computer music production is split across three tools that do not talk to each other.

**DAWs** work with a mouse on timelines and static MIDI grids. They are good at arrangement and mixing,
and slow for algorithmic experiments.

**Live-coding environments** such as TidalCycles, Sonic Pi and Strudel express rhythm and harmony as
compact code with real mathematical power. They have a steep syntax barrier and no graphical arrangement.

**Generative AI** fails in two complementary ways. A language model that writes music code works open-loop:
it never hears the result, so it produces syntax errors, clashing keys, masked frequencies and dynamics
that collide. Text-to-audio models produce a finished waveform that cannot be edited per note, split per
track or steered in real time.

Creamymusic joins the three into one workstation:

1. **A pattern engine of its own.** A song is a typed tree whose patterns are pure functions of rational
   time, written in the compact mini-notation that live coders and language models already know (ADR-001).
2. **Two-way visual editing.** Code text, step grid, piano roll, timeline and mixer are all views of the
   same tree, so an edit in one appears in all of them without drift.
3. **A closed agent loop.** An agent edits the tree through typed operations, renders the candidate faster
   than real time, measures it, and only then swaps it into the live session.

### 1.1 Positioning

| System | Runtime | Audio engine | Pattern model | AI integration | Interface |
| :--- | :--- | :--- | :--- | :--- | :--- |
| TidalCycles | Haskell | SuperCollider / SuperDirt via OSC | Functional patterns over continuous cycles | Third-party, for example Tidal MerzA | Text editor REPL |
| Strudel | Browser JavaScript | Its own WebAudio engine; MIDI, OSC | Tidal's cycle model ported to JavaScript; songs are JavaScript programs | Open-loop code generation | Web REPL with active highlighting |
| Sonic Pi | Ruby DSL on a local runtime | SuperCollider | Imperative live loops | Community scripts | Desktop IDE |
| StruDAW | Browser, on a Strudel engine | WebAudio | Mini-notation plus visual controls | Basic text help | Multi-track DAW, piano roll, step sequencer, tracker |
| Apfelstrudel | Node/Bun with a Strudel REPL | WebAudio | Strudel code | Agent chat with code-editing tools | Multi-tab REPL, session persistence, undo |
| **Creamymusic** | TypeScript in browser, Electron and Node | **Its own WebAudio engine, also rendering offline and in Node** | **Typed JSON tree with node IDs; rational `query(start, end)`** | **Closed loop: typed tree operations, headless render, measured by analysis** | **Hybrid DAW: code, grid, roll, timeline, mixer, notation, shared sessions** |

### 1.2 What governs the architecture

**Low install, three channels.** TidalCycles needs Haskell, SuperCollider and SuperDirt before the first
sound. Creamymusic runs in the browser with nothing to install, and the same build runs in an Electron shell for
the hardware the browser cannot reach (ADR-002; B-012) and in Node for agents and tests (B-051).

**One tree, many views.** Arbitrary code cannot stay in two-way sync with a piano roll; only a limited set
of code shapes can. Creamymusic makes a typed tree the source of truth, so every view reads and writes the same
nodes (ADR-001; B-048).

**Measure the sound, not the text.** Kouteili et al. (2025) found virtually no correlation between raw code
embeddings and raw audio embeddings (Pearson r = 0.0159), so judging a code edit by its text says nothing
about how it sounds. Creamymusic renders each candidate and measures the audio before it reaches playback
(B-029). Source: https://arxiv.org/abs/2508.05473

**Nothing runs as arbitrary code.** Agents and visual editors change the song through schema-checked
operations on node IDs. The hosted app never evaluates user or agent text as a program, which also removes
a security problem for shared sessions (ADR-001; B-026, B-027).

---

## 2. User stories and goals

The goals of the original PRD stand. The stories below restate them for the new engine.

1. **Live coder.** I type `"bd(3,8) [hh hh] <c e g>"`, press Ctrl+Enter and hear it within a beat;
   Ctrl+. stops it (B-008). The token that sounds lights up while it plays (B-019).
2. **Producer who does not code.** I click steps on a grid or drag notes in a piano roll, and the code view
   follows; I edit the code and the grid follows (B-022, B-023). I arrange clips on a timeline and mix them
   on channel strips (B-035, B-033).
3. **Co-creator with an agent.** I ask "make the bass punchier and add an ambient counter-melody in
   Dorian". The agent proposes tree edits, Creamymusic renders and measures them, and only a candidate that meets
   the constraints reaches the live player, with an undo snapshot first (B-026, B-029, B-018).
4. **Steering by feel.** I push an energy (arousal) or mood (valence) control and the music follows,
   through deterministic tree edits (B-039).
5. **Outside agent.** An agent such as Claude Code connects over MCP, writes a pattern by tree operations
   and renders a WAV without a browser (B-052, B-051).
6. **Band.** Several people, and the agent as a peer, edit one session at once without overwriting each
   other; others can watch (B-034, B-038).
7. **Hardware user.** I send patterns to MIDI gear, to SuperCollider over OSC, or to a microcontroller over
   serial (B-011, B-012, B-044).
8. **Self-hoster.** I clone the MIT repo, run it myself, and start my own collaboration server (B-006,
   B-034, B-032).

---

## 3. Architecture

### 3.1 Packages

Creamymusic is a TypeScript monorepo of seven packages, each named `@creamymusic/<name>` and licensed MIT (B-006). The
scope `@creamymusic` replaced `@cream`, which is taken on npm (B-010, ADR-008).

| Package | Responsibility | Carried by |
| :--- | :--- | :--- |
| `@creamymusic/core` | The tree schema and its typed operations; rational time; pure `query(start, end)`; events; the scheduler clock maths. No browser dependency. | B-047, B-048 |
| `@creamymusic/mini` | The mini-notation parser. Turns text into tree nodes that each carry their character span, and reports syntax errors by line and column. | B-049, B-053 |
| `@creamymusic/audio-engine` | Creamymusic's own synths, sampler and effects on WebAudio; the live scheduler; the same graph rendering into an `OfflineAudioContext` and, in Node, to WAV; sample bank loading. | B-050, B-051, B-013 |
| `@creamymusic/mir-analyzer` | Analysis from the tree (key, density, onsets, register) and from rendered audio through Meyda (RMS, peak, centroid, rolloff, 24-band loudness). | B-025, B-045 |
| `@creamymusic/agent-brain` | Provider adapters, the tool harness on node IDs, the allow-list and validator, the verification loop, the eval set, the MCP server, the affective controls. | B-026, B-027, B-028, B-029, B-052, B-039 |
| `@creamymusic/ui-studio` | The studio: docked layout, code editor with tabs and undo, step grid, piano roll, tracker, timeline, mixer, notation, collaboration. | B-017, B-018, B-019, B-022, B-023, B-033, B-034, B-035, B-036, B-037 |
| `@creamymusic/platform` | One interface for MIDI, serial, OSC, LLM access and storage, with a web and a desktop implementation, and capability detection (ADR-005). | B-011, B-012 |

The engine packages (`core`, `mini`, `audio-engine`, `mir-analyzer`) are written clean-room under
`docs/clean-room.md` (B-054).

### 3.2 The pipeline

```mermaid
flowchart LR
  T["Code text<br/>(mini-notation)"] -->|"@creamymusic/mini<br/>parse with spans"| TR["Song tree<br/>(JSON, node IDs)"]
  G["Grid, roll, timeline,<br/>mixer"] -->|"typed operations"| TR
  A["Agent tools"] -->|"typed operations<br/>(schema-checked)"| TR
  TR -->|"query(start, end)"| E["Events<br/>(exact fractions)"]
  E --> S["Scheduler"] --> L["Live WebAudio"]
  E --> R["Offline render<br/>(browser or Node)"] --> M["Analysis<br/>(tree + Meyda)"] --> A
  TR -->|"print"| T
```

1. **Text to tree.** `@creamymusic/mini` parses mini-notation into tree nodes. Every node gets a stable ID and
   the span of text it came from. Parse time stays under 15 ms for a 2,000-character file (B-049). Text is
   parsed, never evaluated.
2. **Edits to tree.** The code view, the visual editors and the agent all change the song through the same
   typed operations: insert, replace, set-param, move and delete. Each operation is validated against the
   versioned JSON Schema before it is applied; an invalid one is rejected with a readable error (B-048).
3. **Tree to text.** The tree prints back to code text, so a grid click shows up in the code view within one
   frame (B-022). The tree, not the text, is what is saved, shared and undone (B-018).
4. **Tree to events.** `query(start, end)` returns the events in that span with exact rational times.
5. **Events to sound.** The scheduler sends events to the live audio engine; the same events render offline
   for analysis, for tests and for agents working without a browser (B-050, B-051).
6. **Sound to judgement.** The analysis layer measures the tree and the rendered audio, and the agent loop
   decides whether a candidate goes live (B-025, B-029).

### 3.3 The song tree

The tree is the single source of truth. An illustrative node, not the schema (the schema is B-048):

```json
{
  "id": "n7",
  "type": "euclid",
  "params": { "pulses": 3, "steps": 8, "rotation": 0 },
  "children": [{ "id": "n8", "type": "sound", "params": { "s": "bd" }, "span": [0, 2] }],
  "span": [0, 8]
}
```

Requirements on the tree:

- Every node has a stable ID that survives edits elsewhere in the tree, so agents, views and collaborators
  can address it (B-048).
- Serialising and loading the tree gives identical events over 8 cycles (B-048).
- The node types cover at least sequence, stack, alternation, Euclidean rhythm, fast, slow and every
  (B-047), plus arrangement nodes for the timeline (B-035) and mixer parameters per track (B-033).
- The function allow-list and the agent tool schemas are generated from the tree schema, never written by
  hand (B-027, B-026).

### 3.4 The code surface: mini-notation

Creamymusic reads a compatible subset of the Tidal/Strudel mini-notation, because language models already know
it. Import from Strudel covers that subset only (ADR-001). Behaviour is taken from public documentation
and checked by a suite of at least 60 cited cases (B-053), never from upstream source (B-054).

| Syntax | Meaning | Example | Behaviour over one cycle |
| :--- | :--- | :--- | :--- |
| `a b c` | Sequence | `"c3 e3 g3"` | Three equal steps: 0 to 1/3, 1/3 to 2/3, 2/3 to 1 |
| `[ ]` | Sub-group | `"c3 [e3 g3]"` | `c3` takes the first half; `e3` and `g3` share the second |
| `*n` | Faster | `"[e3 g3]*2"` | The group plays twice in its step |
| `/n` | Slower | `"[bd sd]/2"` | The group stretches over two cycles |
| `< >` | Alternate per cycle | `"<c3 e3 g3>"` | One element per cycle, in turn |
| `,` | Stack | `"bd, hh*4"` | Layers play at the same time |
| `(k,n,r)` | Euclidean rhythm | `"bd(3,8)"` | k pulses spread as evenly as possible over n steps, rotated by r (Bjorklund) |
| `~` | Rest | `"bd ~ sd ~"` | Silence for one step |
| `!` | Repeat | `"bd!3 sd"` | Repeats the step |

All nine are required of the parser (B-049). Each operator is checked against at least three documented
examples (B-049, B-053).

Transforms outside the mini-notation string, such as fast, slow, every and the sound parameters, are
nodes in the tree with a printed text form. Their exact text grammar is not yet specified by any item; it
is listed as a candidate in the hand-back of B-009.

### 3.5 Time and events

- **Time is rational.** Time is measured in cycles as exact fractions. No float enters an event time from
  parse to query (B-047). This removes the float-to-rational conversion cost that the Strudel authors
  report in their ICLC 2023 paper (https://doi.org/10.5281/zenodo.7842142).
- **Patterns are pure.** `query(start, end)` over the half-open span [start, end) returns events and has
  no side effects. Transforms wrap their child and change the queried span or the returned events; they
  never mutate a pattern.
- **Queries split cleanly.** `query(0, 4)` equals `query(0, 1)` through `query(3, 4)` joined (B-047). The
  scheduler relies on this.
- **An event** carries its whole span (the full onset to offset), the part of it inside the query, the ID
  of the node that produced it, its source span, and its parameters (note, sound, gain, filter and so on).
  The node ID is what lets the editor highlight the token that sounds (B-019) and lets the agent explain
  which node made which sound (B-026).
- **Tempo.** Wall-clock time is cycle time divided by cycles per second (cps). With four beats per cycle,
  BPM = 240 × cps, so 0.5 cps is 120 BPM. (The original PRD said 1 cps is 60 BPM with one cycle per 4/4 bar;
  that is arithmetically 240 BPM, and is corrected here.) Tempo is set through a tool and a transport
  control (B-026, B-008).

### 3.6 The scheduler: numbers to be measured

Creamymusic uses its own lookahead scheduler, built from the standard WebAudio pattern described in "A Tale of
Two Clocks" (https://web.dev/articles/audio-scheduling): a timer on the main thread or a worker wakes at a
fixed interval and queries the next window of events, which are then placed exactly on the `AudioContext`
clock. An edit or an agent hot-swap replaces the tree; the next tick queries the new tree, and the
transport never stops (B-029).

The original PRD's scheduler figures (a 50 ms tick and a 100 ms minimum latency) were attributed to an
upstream implementation and were found not to match it (research brief, 12 Dec 2026). Creamymusic does not
inherit them. Its own values are design parameters, set by measurement:

| Parameter | Starting point for measurement | Target | Measured by |
| :--- | :--- | :--- | :--- |
| Tick interval | 25 ms (the article's example) | Lowest interval at which tick overhead stays within target | B-020 |
| Tick overhead | – | p95 under 5 ms per tick (kept from the original) | B-020 |
| Lookahead (event time minus scheduling time) | 100 ms (the original's buffer window) | Smallest value with zero late events over a 10-minute run, at or under 100 ms | B-020, B-008 |
| Late or dropped events during a hot-swap | – | Zero | B-029 |

The benchmark harness prints p50 and p95 and a pass or fail per target, in headless Chromium and in Node,
and writes `bench/results.json` (B-020). Until B-020 reports, every number in this section is a target, not
a claim.

---

## 4. Agents and analysis

### 4.1 Agent tools on node IDs

Agents never edit text. The tool harness works on node IDs, and its JSON tool schemas are generated from
the tree schema (B-026):

| Tool | What it does |
| :--- | :--- |
| get tree | Returns the tree, or a subtree by node ID, with IDs and spans |
| apply operation | Applies insert, replace, set-param, move or delete to a node ID, after schema validation |
| render | Renders a number of cycles offline and returns the analysis |
| play / stop | Starts or stops the live transport |
| set tempo | Sets cps |
| list samples | Lists the sample banks and sounds that are loaded |
| explain events | Lists the events in a span with the node ID that produced each one |
| list MIDI outputs | Lists the connected MIDI outputs, each with the id send MIDI note takes |
| send MIDI note | Plays one note on a MIDI output (channel 1): a note-on now and the matching note-off after the duration (B-151) |

An example call:

```json
{ "tool": "apply_operation", "op": "set-param", "node": "n7", "param": "pulses", "value": 5 }
```

The invented-function problem of open-loop agents disappears by construction: a name that is not in the
generated allow-list fails validation with a readable error (B-027). The same tools, except the two MIDI tools,
are offered to outside agents over MCP (`npx creamymusic mcp`, B-052).

**Providers.** OpenAI, Azure OpenAI, Anthropic and OpenAI-compatible endpoints such as LM Studio and Ollama,
each with contract tests on recorded fixtures (B-026). The user brings their own key, which stays on the
device; there is never a shared key in the client (ADR-003; B-030). Local models are detected on their usual
ports, with guidance for the `--cors` step and Chrome's Local Network Access prompt (B-031).

### 4.2 The verification loop

When a user asks for a change in words, Creamymusic runs five steps (B-029):

1. **Dispatch.** The agent receives the request, the current tree and the latest analysis.
2. **Propose.** The agent answers with typed operations on node IDs, validated against the schema.
3. **Render.** The candidate tree renders 4 cycles offline, faster than real time, without touching live
   playback (B-051).
4. **Measure.** The analysis layer measures key fit, RMS and its change, band balance, onset density and the
   shift in spectral centroid (B-025).
5. **Decide.** If the measurements meet the constraints, the candidate is hot-swapped into the live session,
   after an automatic undo snapshot (B-018). If not, the measurements go back to the agent for another
   round, up to a configurable `MAX_STEPS` (the original example was 16; B-026).

A candidate that fails validation never reaches the live player, and playback never stops during a swap
(B-029). Render plus analysis stays under 200 ms per 4 cycles (B-025, B-020).

The loop is judged by an eval set of 30 prompts, each with machine-checkable constraints (key, RMS range,
onset density, centroid direction). `npm run eval` reports pass rate, iterations, invalid operations and
tokens per provider (B-028).

### 4.3 The analysis layer: the tree plus Meyda

Analysis comes first from the tree and second from rendered audio (ADR-007, Steff, 12 Dec 2026):

- **From the tree, without audio:** key and scale, note density, onset positions and register. Checked
  against 24 patterns in known keys (B-025). Because Creamymusic knows every note it plays, key and rhythm need no
  audio analysis for its own patterns.
- **From audio, through Meyda** (MIT, pinned): RMS, peak, spectral centroid, spectral rolloff and the 24 Bark
  bands of loudness, on rendered buffers (B-025) and live in a spectrum and loudness panel (B-045). Meyda
  needs power-of-two frame sizes (typically 512 to 2048 samples).
- **Essentia later, and only as a separate program.** If the tree plus Meyda falls short, for instance for
  the key of imported samples, Essentia runs as a separate AGPL program with audio in and JSON out, and is
  never linked into Creamymusic (B-055). Its pre-trained models are excluded: their licence forbids commercial use
  and changes.

### 4.4 Affective controls

Creamymusic maps intent onto two axes, as in Tidal MerzA and its ALCAA agent (Wilson, Fazekas and Wiggins, 2024;
https://arxiv.org/abs/2409.07918):

- **Arousal (energy):** more or fewer Euclidean pulses, denser subdivisions, a brighter filter.
- **Valence (mood):** mode changes (for example Locrian towards Lydian), different chord voicings, a
  different sample bank.

Creamymusic starts with a deterministic mapping from the two axes to tree operations, testable with `query`. A
learned policy as in the paper is research and needs its own item later (B-039). Every affective change is
a tree operation, so it can never break the song's syntax.

---

## 5. Audio engine and outputs

### 5.1 Creamymusic's own audio engine

`@creamymusic/audio-engine` is Creamymusic's own, written clean-room on WebAudio (ADR-001; B-050). It builds a small
audio graph per event, so polyphonic modulation does not degrade fixed synth instances.

- **Voices:** sine, saw, square, triangle, noise, FM and samples.
- **Per-event shaping:** ADSR envelope; low-pass and high-pass filters with resonance; delay; reverb; gain;
  pan. Each is an event parameter.
- **Same graph, three targets:** the live `AudioContext`, an `OfflineAudioContext` in the browser, and WAV
  in Node (B-050, B-051). A golden-file test compares each voice against a reference render to within
  -60 dB of difference (B-050).
- **Headless render:** `npx creamymusic render song.json --cycles 4 -o out.wav` (B-051).

### 5.2 Samples

Every sample pack Creamymusic loads has a clear licence, recorded with its source URL in `docs/samples.md`.
Dirt-Samples has no licence and is not redistributed; Clean-Samples is the starting point. Packs are served
from the same origin or with CORS and CORP headers, and cached for offline play, because GitHub has
rate-limited anonymous raw downloads since May 2025 (B-013).

### 5.3 Outputs beyond WebAudio

All outputs go through the platform layer, with capability detection and a clear message where a browser
lacks a feature (ADR-005; B-011).

- **MIDI** to hardware synths and DAWs, in Chromium and in the desktop app; the desktop app lists the macOS
  IAC Driver (B-011, B-012).
- **OSC** to SuperCollider or SuperDirt, through a bridge in the Electron main process (B-012) and a small
  standalone bridge for web users (B-044).
- **Serial** to microcontrollers such as Arduino or Bela, in Chromium and Electron only (B-044).
- **Csound WASM**, only if it can be loaded as a separate module without making Creamymusic LGPL (B-044).

---

## 6. The studio

The studio is one docked layout with code, agent chat, piano roll, mixer and timeline panels that can be
resized and hidden, and that survive a reload. The footer carries "Designed by CoachSteff" and a link to the
source (B-017).

1. **Code editor with tabs.** Several tabs, renamed by double-click, kept across reloads, with 100 undo steps
   per tab and an undo snapshot before every agent edit. Undo works on tree operations, not on text (B-018).
   The token that sounds is highlighted during playback (B-019).
2. **Step grid, piano roll and tracker.** A 16/32-step grid and a piano roll with snap and a velocity lane
   round-trip with the tree: tree to view and back gives identical events over 4 cycles, for 30 patterns
   each (B-022, B-023). A tracker view follows (B-036).
3. **Arrangement timeline and mixer.** Clips on tracks write an arrangement node; the playhead follows the
   transport (B-035). Channel strips with gain, pan, mute and solo write tree operations, and meters follow
   the audio (B-033, B-016).
4. **Notation.** A VexFlow panel shows melodies and harmony on staves (B-037).

**Look and controls.** The look follows the CS-Workx design tokens with light, dark and stage-dark themes, a
dense mode and a mono font (B-014). Standard controls come from Astryx, themed with those tokens (B-015).
A knob, a dB fader and a meter, which neither kit has, are built for Creamymusic (B-016). Every page passes WCAG
AA and axe with no violations (B-014, B-015, B-016).

**Collaboration.** Sessions sync as a Yjs document through Hocuspocus, hosted or self-hosted, with y-webrtc
as the option without a server (ADR-004). Two browsers in one room converge on the same tree after
concurrent edits, with p95 propagation under 50 ms (B-034). The agent joins as a peer, and others can watch
in spectator mode (B-038).

---

## 7. Distribution, licence and hosting

- **Hosted web app** at https://creamymusic.coachsteff.live, with COOP/COEP (`credentialless`) and a CSP, so that
  `crossOriginIsolated` is true. Going live needs Steff's yes (B-041). SharedArrayBuffer is used only when
  `crossOriginIsolated` is true, with a tested fallback (B-011).
- **Desktop app** in Electron, not Tauri, because WebKit has neither Web MIDI nor Web Serial (ADR-002;
  B-012). Signed and notarised for macOS (B-005). LLM calls go through the main process (B-012); keys use
  Electron `safeStorage` (B-030).
- **Installable web app** (PWA) as a lighter option, without MIDI or serial in Safari (B-040).
- **Open source.** MIT for the whole public repo, contributions under a DCO sign-off, and no copyleft
  dependencies (GPL, AGPL or LGPL) (ADR-006). A licence audit of production dependencies passes and is
  published in `docs/third-party.md` (B-032). The public repo is CoachSteff/creamymusic (B-003); the first
  release needs Steff's yes (B-042). Whether the repo gets CI is open (B-043).
- **Clean room.** No engine code is written by anyone who has read Strudel's or Tidal's source in that
  session (B-054).

---

## 8. Performance targets

The original targets stand, except where the engine change alters what is measured. Each is measured by
the harness in B-020 unless another item is named.

| Metric | Target | How Creamymusic meets it | Item |
| :--- | :--- | :--- | :--- |
| Scheduler overhead | p95 under 5 ms per tick | Own scheduler; allocation-free tick | B-020 |
| Lookahead | Measured; at or under 100 ms with zero late events | Section 3.6 | B-020, B-008 |
| Offline render plus analysis | Under 200 ms per 4 cycles | Own offline renderer; tree analysis needs no audio; Meyda on the buffer | B-025, B-020 |
| Parse time | Under 15 ms for a 2,000-character file | Own mini-notation parser; nothing to transpile or evaluate | B-049, B-020 |
| Undo history | 100 steps per tab, snapshot before every agent edit | Undo on tree operations | B-018 |
| Collaboration propagation | p95 under 50 ms against a local server | Yjs with Hocuspocus | B-034 |

---

## 9. Roadmap and risks

### 9.1 Roadmap

0. **Prove the engine and walk.** The pattern-core spike tests ADR-001 (B-047). The monorepo skeleton
   (B-006), then a walking skeleton: `"bd hh sd hh"` plays in Chromium on Ctrl+Enter and stops on Ctrl+.
   (B-008).
1. **Core engine and audio.** Tree schema (B-048), parser (B-049) and behaviour suite (B-053), audio engine
   (B-050), headless renderer (B-051), samples (B-013), platform layer (B-011), benchmark (B-020).
2. **Studio and two-way editing.** Layout (B-017), editor with undo (B-018), highlighting (B-019), step grid
   (B-022), piano roll (B-023), timeline (B-035), mixer (B-033), design (B-014, B-015, B-016), desktop shell
   (B-012).
3. **Closed agent loop.** Analysis (B-025), tools and providers (B-026), allow-list (B-027), eval set
   (B-028), verification loop (B-029), keys and local models (B-030, B-031), MCP (B-052).
4. **Collaboration and feel.** Yjs with Hocuspocus (B-034), the agent as a peer (B-038), affective controls
   (B-039), notation (B-037), tracker (B-036), hardware bridges (B-044), spectrum panel (B-045).

Release work runs alongside: name check (B-010), open-source files (B-032), public repo (B-003), hosting
(B-041), signing (B-005), first release (B-042).

### 9.2 Risks

- **Building a whole engine.** Creamymusic no longer inherits a parser, an audio engine or a community. The spike
  measures the cost before the rest is planned on it (B-047); the parser and audio engine are the largest
  new pieces (B-049, B-050).
- **Compatibility with mini-notation.** Users and models expect familiar behaviour. A cited behaviour suite
  is the evidence (B-053).
- **Rational time cost.** Exact fractions in JavaScript can be slow. Time stays rational from parse to
  query and is benchmarked (B-047, B-020).
- **Licence contamination.** One copied line from a copyleft engine would break the MIT licence. The
  clean-room protocol and the licence audit guard it (B-054, B-032).
- **Analysis falls short.** If the tree plus Meyda cannot judge something, Essentia comes in as a separate
  program, never linked, and its non-commercial models stay out (B-055).
- **Agent latency and invented functions.** Bounded by schema-generated tools, the allow-list, `MAX_STEPS`
  and the 200 ms render budget, and measured by the eval set (B-026, B-027, B-028).
- **Browser differences.** Web MIDI, Web Serial and AudioWorklet vary by engine. The platform layer detects
  them and falls back with a clear message; the desktop app covers the hardware cases (B-011, B-012).

### 9.3 Verified research facts

Checked on 12 December 2026 (research brief and registry lookups):

| Fact | Source |
| :--- | :--- |
| Tidal MerzA is arXiv 2409.07918 (Wilson, Fazekas, Wiggins, 2024); ALCAA is part of that paper | https://arxiv.org/abs/2409.07918 |
| Kouteili et al. (2025) report Pearson r = 0.0159 between raw code and audio embeddings | https://arxiv.org/abs/2508.05473 |
| The Strudel ICLC 2023 paper discusses the cost of rational time in JavaScript | https://doi.org/10.5281/zenodo.7842142 |
| Strudel is AGPL-3.0-or-later and owned by its contributors | https://codeberg.org/uzu/strudel |
| meyda 5.6.3, MIT, last published in 2024 | https://github.com/meyda/meyda |
| essentia.js 0.1.3, AGPL-3.0, last release in 2021, about 10 MB unpacked | https://github.com/MTG/essentia.js |
| Essentia's pre-trained models are CC BY-NC-ND 4.0: no commercial use, no changes | https://essentia.upf.edu/models/LICENSE |
| VexFlow 5.11.0, MIT | https://github.com/vexflow/vexflow |
| yjs 13.6.33, y-websocket 3.1.0, y-codemirror.next 0.3.6, y-webrtc 10.3.0, all MIT | https://github.com/yjs/yjs |
| Hocuspocus is MIT and self-hostable | https://github.com/ueberdosis/hocuspocus |
| Astryx (`@astryxdesign/core` 0.7.23) is MIT, React 19, in beta | https://github.com/meta/astryx |
| Apfelstrudel is real, AGPL-3.0, with a code-editing agent tool set | https://github.com/rcarmo/apfelstrudel |
| StruDAW is closed source; only its engine is open (AGPL-3.0) | https://strudaw.com, https://github.com/thevot/strudel-engine |
| Safari (WebKit) has no Web MIDI | https://caniuse.com/midi |
| Safari (WebKit) has no Web Serial | https://caniuse.com/web-serial |
| Chrome prompts for Local Network Access when an https page calls localhost | https://developer.chrome.com/blog/local-network-access |
| LM Studio's server needs `--cors` for browser calls | https://lmstudio.ai/docs/cli/server-start |
| GitHub rate-limits unauthenticated requests since May 2025 | https://github.blog/changelog/2025-05-08-updated-rate-limits-for-unauthenticated-requests/ |
| Dirt-Samples has no licence file; Clean-Samples is the alternative | https://github.com/tidalcycles/Dirt-Samples, https://github.com/tidalcycles/Clean-Samples |
| Electron `safeStorage` encrypts secrets with the OS keychain | https://www.electronjs.org/docs/latest/api/safe-storage |
| The DCO sign-off text | https://developercertificate.org |

Not yet verified: whether `crossOriginIsolated` holds under WKWebView, AudioWorklet in WebKitGTK, Electron
latency against WKWebView, theming Astryx from CSS variables, and the font licences (research brief).

---

## 10. Traceability to the original PRD

Every requirement of `docs/source/prd.md`, by section, with its fate and the backlog item that carries it.
"Kept" means the requirement stands as written; "changed" means the goal stands and the means differ;
"dropped" means it no longer applies. "Candidate" marks a gap with no backlog item yet.

| # | Original requirement (section) | Fate | Now | Backlog |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Zero-install, browser-native workstation (1) | Changed | Browser with no install, plus Electron desktop and Node; three channels | B-006, B-012, B-041, B-051 |
| 2 | Adopt Strudel's JavaScript port of Tidal's FRP model (1, 2) | Changed | Own clean-room engine, typed tree, rational `query` | B-046, B-047, B-048, B-054 |
| 3 | StruDAW-style visual DAW: timeline, piano roll, step sequencer, tracker, notation (1) | Kept | Views of the tree | B-017, B-022, B-023, B-035, B-036, B-037 |
| 4 | Closed-loop agent with Essentia.js and Meyda.js MIR (1) | Changed | Analysis from the tree plus Meyda; Essentia only as a separate program | B-025, B-029, B-055 |
| 5 | Affective RL inspired by Tidal MerzA (1, 3) | Changed | Deterministic valence/arousal mapping first; learned policy later | B-039 |
| 6 | Positioning matrix with Creamymusic on `superdough` and a "pure FRP AST" (1) | Changed | Matrix rewritten (1.1) | B-046 |
| 7 | Use `@strudel/core` to keep zero install, with TypeScript strictness (1) | Changed | Own `@creamymusic/core` in strict TypeScript | B-047, B-048 |
| 8 | Bi-directional AST-to-GUI sync via source locations (1, 2) | Changed | The tree is the source of truth; nodes carry spans | B-048, B-049, B-022, B-023 |
| 9 | Perceptual verification over text similarity (Kouteili et al.) (1) | Kept | Render and measure before going live | B-029, B-028 |
| 10 | `acorn` parse, string rewrite, location injection, `escodegen` (2) | Dropped | No JavaScript is parsed or run; text is mini-notation parsed to the tree | B-049, B-048 |
| 11 | Mini-notation parsed by a `peggy` grammar derived from `krill` (2) | Changed | Own parser from documented behaviour | B-049, B-054 |
| 12 | Five mini-notation operators: space, `[]`, `(k,n)`, `[,]`, `<>` (2) | Kept | Plus `*n`, `/n`, `~`, `!` | B-049, B-053 |
| 13 | Pattern as a pure function `queryArc(Arc) -> Hap[]` with whole, part, value (2) | Changed | `query(start, end)`, exact fractions, events carry node ID and span | B-047, B-048 |
| 14 | Time in cycles, seconds = cycles / cps, 1 cps = 60 BPM (2) | Changed | Formula kept; BPM conversion corrected to 240 × cps at four beats per cycle | B-047, B-026 |
| 15 | Combinators wrap, never mutate (2) | Kept | Transforms are tree nodes; queries are pure | B-047, B-048 |
| 16 | Lookahead scheduler: 50 ms tick, 100 ms minLatency, 50 to 150 ms horizon (2) | Changed | Own scheduler; values set by measurement | B-020, B-008 |
| 17 | Hot-swap on the next tick without stopping the transport (2) | Kept | Swap the tree | B-029, B-008 |
| 18 | Meyda: RMS, centroid, rolloff, 24-band loudness, in an AudioWorklet (3) | Kept | On rendered buffers and in a live panel | B-025, B-045 |
| 19 | Essentia.js WASM in a WebWorker: key, onsets, beat (3) | Changed | Key and onsets from the tree; Essentia only as a separate program | B-025, B-055 |
| 20 | Pre-trained TensorFlow.js embeddings for genre, mood, instrument (3) | Dropped | Model licence is CC BY-NC-ND | B-055 |
| 21 | Prompt with a curated Strudel API reference to stop hallucination (3) | Changed | Tool schemas and allow-list generated from the tree schema | B-026, B-027 |
| 22 | Providers OpenAI, Azure OpenAI, LM Studio (3) | Kept | Plus Anthropic and Ollama; user's own key | B-026, B-030, B-031 |
| 23 | Apfelstrudel-style tools (`get_pattern`, `set_pattern`, `modify_pattern`, `strudel_evaluate`, `play_music`, `stop_music`, `set_tempo`, `get_strudel_help`, `list_samples`) with AST targeting (3) | Changed | Tools on node IDs: get tree, apply operation, render, play, stop, set tempo, list samples, explain events | B-026, B-052 |
| 24 | Render 4 cycles faster than real time in an `OfflineAudioContext` worker (3) | Kept | Also in Node to WAV | B-051 |
| 25 | Measure key fit, RMS delta, Bark bands, centroid shift (3) | Kept | Plus onset density | B-025 |
| 26 | Hot-swap on pass with an undo snapshot; retry on fail (3) | Kept | Bounded by `MAX_STEPS` | B-029, B-018, B-026 |
| 27 | Arousal: density, Euclidean pulses, lpf, fast (3) | Kept | As tree operations | B-039 |
| 28 | Valence: mode shifts, chord voicings, sample banks (3) | Kept | As tree operations; voicings need tonal nodes | B-039, candidate C-2 |
| 29 | Syntactic safety: edits only on validated AST nodes (3) | Kept | Schema-checked operations | B-048, B-027 |
| 30 | `superdough` as the synthesis and sampling engine (4) | Changed | Own WebAudio engine | B-050 |
| 31 | Subtractive, additive and FM synthesis (4) | Kept | Sine, saw, square, triangle, noise, FM; additive not yet itemised | B-050, candidate C-3 |
| 32 | Sample banks from GitHub, including Dirt-Samples and TR-808/909 kits (4) | Changed | Licensed packs only, same-origin, cached offline | B-013 |
| 33 | WebAudio plus `OfflineAudioContext` (4) | Kept | Same graph for live, offline and Node | B-050, B-051 |
| 34 | Web MIDI output, CC automation (4) | Kept | Through the platform layer | B-011, B-012 |
| 35 | OSC over WebSockets to SuperDirt or SuperCollider (4) | Kept | Bridge in Electron; standalone bridge for web | B-012, B-044 |
| 36 | WebSerial and Csound WASM (4) | Kept | Csound only if it stays a separate LGPL module | B-044 |
| 37 | Per-voice ADSR, lpf/lpq, hpf/hpq, delay, reverb (4) | Kept | Event parameters | B-050 |
| 38 | Bus modulation with LFOs (`sine`, `saw`, `perlin`) on cutoff, pan, sends (4) | Kept | Continuous signals as tree nodes; no item yet | candidate C-1 |
| 39 | Four synchronised panels plus a 48 kHz mixer in one interface (5) | Kept | Docked layout | B-017, B-033 |
| 40 | Multi-tab CodeMirror editor, persistence, 100-step undo, pre-AI backups (5) | Kept | Undo on tree operations | B-018 |
| 41 | Active-token highlighting during playback (5) | Kept | From node spans | B-019 |
| 42 | 16/32-step sequencer, tracker, piano roll with snap and velocity, two-way (5) | Kept | Round-trip tests | B-022, B-023, B-036 |
| 43 | Arrangement timeline: clips, loop regions, scene transitions, playhead (5) | Kept | Clips and playhead itemised; loop regions and scene transitions not yet | B-035, candidate C-4 |
| 44 | Channel strips: fader, pan, mute/solo, VU meters (5) | Kept | Strips write tree operations | B-033, B-016 |
| 45 | VexFlow 5 notation (5) | Kept | | B-037 |
| 46 | Yjs CRDT collaboration over WebSockets (5) | Kept | Hocuspocus, y-webrtc as the serverless option | B-034, B-007 |
| 47 | Agent as a CRDT peer; spectator mode (5) | Kept | | B-038 |
| 48 | Target: scheduler under 5 ms per tick (6) | Kept | | B-020 |
| 49 | Target: 100 ms lookahead (6) | Changed | Measured, at or under 100 ms | B-020 |
| 50 | Target: offline MIR render under 200 ms per 4 cycles (6) | Kept | Render plus analysis | B-025, B-020 |
| 51 | Target: AST transpilation under 15 ms per evaluation (6) | Changed | Parse under 15 ms for 2,000 characters | B-049, B-020 |
| 52 | Target: 100 history steps per tab (6) | Kept | | B-018 |
| 53 | Target: collaborative sync under 50 ms (6) | Kept | p95 against a local server | B-034 |
| 54 | Six-package monorepo with a `mini-parser` package (6) | Changed | Seven packages: `mini` renamed, `platform` added | B-006 |
| 55 | Four-phase roadmap (7) | Changed | Phase 0 spike and walking skeleton added; items per phase | B-047, B-008 |
| 56 | Risk: float-to-rational time overhead, mitigated by strict TypeScript (7) | Kept | Rational from parse to query, benchmarked | B-047, B-020 |
| 57 | Risk: Essentia.js licence and binary size; keep AGPLv3 compliance (7) | Changed | Creamymusic is MIT; Essentia never linked | B-007, B-055, B-032 |
| 58 | Risk: LLM hallucination and latency (7) | Kept | Generated allow-list, bounded loop, eval set | B-027, B-026, B-028 |
| 59 | Risk: browser API fragmentation; capability detection with fallback (7) | Kept | Platform layer; Electron for hardware | B-011, B-012 |

New requirements, not in the original PRD: the platform package (B-011), headless rendering (B-051), MCP
access for outside agents (B-052), the clean-room protocol (B-054), the MIT licence and audit (B-007,
B-032), the design spec and controls (B-014, B-015, B-016, B-002), hosting and release (B-041, B-003, B-005,
B-042, B-040, B-043), and the name check (B-010).

Candidates with no backlog item yet (C-1 to C-5) are reported in the B-009 hand-back; this document does not
add them to the backlog:

- **C-1** Continuous signals and modulation (LFOs, noise, range) as tree nodes.
- **C-2** Tonal nodes: scales, modes and chord voicings.
- **C-3** Additive synthesis.
- **C-4** Loop regions and scene transitions on the timeline.
- **C-5** The text grammar for transforms outside the mini-notation string (section 3.4).

---

## Change log

- **2.0, 12 December 2026 (B-009).** Rewritten for Creamymusic's own engine (ADR-001).
  - Replaced the Strudel-based architecture: `@strudel/core`, the `acorn`/`escodegen` transpiler, the
    `peggy`/`krill` grammar and `superdough` are gone. The song is a typed JSON tree with node IDs; time is
    rational with a pure `query(start, end)`; mini-notation is the code surface; the engine renders in Node.
  - Seven packages instead of six: `mini-parser` became `mini`, and `platform` was added (B-006).
  - Scheduler figures are no longer inherited; they are targets measured by B-020.
  - Agent tools now work on node IDs instead of text, with schemas generated from the tree (B-026, B-027).
  - Analysis comes from the tree plus Meyda; Essentia.js and its pre-trained models are no longer linked
    (ADR-007, B-055).
  - Licence changed from AGPLv3 compliance to MIT with a DCO and no copyleft dependencies (ADR-006).
  - Sample banks limited to packs with a clear licence (B-013).
  - Corrected the tempo conversion (1 cps is 240 BPM at four beats per cycle, not 60 BPM).
  - Dropped the `dough`/`initDough` engine of the original documentation: the research brief found it does
    not exist publicly.
  - Added the verified research facts with URLs (9.3), the traceability table (10), user stories (2) and
    distribution (7).
- **1.0 (undated).** The original PRD, kept unchanged in `docs/source/prd.md`.
