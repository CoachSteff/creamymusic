# Product Requirement Document: Cream – Agentic AI-Driven Algorithmic Music Workstation

## 1. Resolving the Live-Coding, DAW, and Open-Loop AI Divide

Computer music production currently splits across three incompatible paradigms, each imposing structural friction on creative exploration. Traditional Digital Audio Workstations (DAWs) rely on mouse-driven timelines and static MIDI grids that hinder rapid algorithmic experimentation, whereas pure live-coding environments—such as TidalCycles, Sonic Pi, and Strudel—deliver mathematical abstraction and dynamic pattern manipulation through code but impose steep syntax barriers and omit intuitive graphical arrangement tools. At the same time, generative AI music systems fail along two complementary axes: open-loop Large Language Models (LLMs) emit audio code without perceiving the resulting acoustic output, producing syntactic errors, spectral clutter, and dynamic collisions, while text-to-audio diffusion models output static rasterized waveforms that cannot be structurally edited, isolated per track, or controlled in real time.

Cream is specified as a zero-install, browser-native algorithmic music workstation and agentic AI co-creation environment designed to unify these three paradigms into a single coherent architecture:

1. **Functional Reactive Pattern Engine**: Cream adopts Strudel's JavaScript port of TidalCycles' continuous-cycle Functional Reactive Programming (FRP) model to represent rhythms, melodies, and control modulations as pure temporal functions.
2. **Bi-Directional Visual DAW Ergonomics**: Cream integrates StruDAW's visual studio paradigm—combining a multi-track arrangement timeline, interactive piano roll, 16/32-step sequencer and tracker, and VexFlow 5 sheet music notation—with exact Abstract Syntax Tree (AST) source-location synchronization.
3. **Closed-Loop Agentic AI with Browser-Native MIR**: Cream closes the perceptual gap between code and sound by embedding WebAssembly-compiled Music Information Retrieval (MIR) via Essentia.js and real-time spectral analysis via Meyda.js inside an offline fast-rendering verification loop, paired with affective reinforcement learning models inspired by Tidal-MerzA.

### Ecosystem Positioning and Architectural Trade-Offs

Evaluating Cream against existing live-coding platforms and AI music environments clarifies the architectural boundaries and design decisions required for the workstation. The comparative matrix below contrasts core runtimes, audio engines, pattern models, AI capabilities, and user interfaces across six systems.

| System / Platform | Core Runtime & Language | Audio & Synthesis Engine | Pattern Representation Model | AI & Agent Integration | User Interface & Visual Feedback |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TidalCycles** | Haskell runtime | SuperCollider / SuperDirt via OSC | Pure Functional Reactive Programming (FRP); continuous temporal cycles | Third-party extensions (e.g., Tidal-MerzA dynamic affective agents) | Text editor REPL (Vim/VS Code); external visualizers |
| **Strudel** | Web JavaScript (`acorn` AST + `peggy` parser) | Native WebAudio API via `superdough`; Web MIDI, OSC, Csound | Ported Tidal FRP cycle model (`queryArc` over time spans) | Open-loop LLM prompting (standard code generation) | Web REPL; interactive MiniREPLs; active code highlighting |
| **Sonic Pi** | Ruby DSL on local runtime | SuperCollider synthesis engine | Imperative live loops; thread sleep scheduling | Community scripts; external API wrappers | Custom desktop IDE; scope visualizer; educational GUI |
| **StruDAW** | Browser JS / Strudel core | WebAudio API (`superdough` / custom sample maps) | Strudel mini-notation + visual parameter abstractions | Basic text assistance | Multi-track DAW, Piano Roll, Step Sequencer, Tracker, VexFlow 5 Notation, Yjs CRDT |
| **Apfelstrudel** | Node/Bun + Strudel REPL | WebAudio API via Strudel | Native Strudel pattern syntax | Agent Chat UI; OpenAI / Azure / LM Studio; structural code edits | Multi-tab REPL; session persistence; step-wise undo/redo |
| **Cream (Target)** | Web JS / TS + WebAssembly backend | Dual Engine: `superdough` WebAudio + `OfflineAudioContext` fast worker | Pure FRP AST + Bi-directional Synchronized Visual Graph Engine | Closed-Loop Agentic System (LLM + Essentia.js / Meyda MIR feedback + Affective RL) | Hybrid DAW: Multi-tab REPL, Piano Roll, Tracker, Arrangement Timeline, VexFlow 5, Yjs CRDT |

Three strategic takeaways govern Cream's architecture based on this ecosystem analysis:

* **Zero-Install Browser Accessibility over Native Toolchains**: TidalCycles leverages Haskell's strong type system for terse algorithmic expression, but installing Haskell, SuperCollider, and SuperDirt creates substantial onboarding friction. Adopting Strudel's modular JavaScript core (`@strudel/core`) preserves zero-install browser execution while supporting TypeScript strictness to mitigate JavaScript's rational-number performance trade-offs identified in the Strudel ICLC 2023 architecture study.
* **Bi-Directional AST-to-GUI Synchronization**: Pure code REPLs excel at Euclidean rhythms, pattern rotation, and procedural harmony, yet struggle with global song arrangement, micro-timing adjustments, and multi-track mixing. Building on StruDAW's proof of concept, Cream enforces precise bi-directional mapping between AST source locations and visual DAW widgets so graphical edits mutate code and code edits update visual views without state drift.
* **Perceptual Verification over Text-Space Similarity**: Empirical research on code-to-audio embedding alignment (Kouteili et al., 2025) demonstrates that raw code embeddings (`distilroberta-base`) and raw audio embeddings (`wav2vec2`) exhibit virtually no linear or rank-order correlation (Pearson $r = 0.0159$, Spearman $\rho = 0.0409$), confirming that text-based LLM evaluation cannot predict acoustic outcomes. Cream therefore pairs LLM tool-call generation with offline WebAudio rendering and Essentia.js/Meyda.js MIR extraction to validate harmonic, rhythmic, and spectral quality before modifying live playback.

---

## 2. Core Pattern Engine and Functional Reactive Programming (FRP) Architecture

Cream's pattern engine ports TidalCycles' continuous-cycle paradigm to JavaScript and TypeScript, treating time as an infinite, continuous dimension measured in unit cycles rather than discrete sequencer ticks.

### AST Transpilation and Mini-Notation DSL Pipeline

User-authored JavaScript and agent-generated pattern expressions pass through a deterministic multi-stage compilation pipeline before execution:

1. **Primary JavaScript Parsing**: Raw input code is parsed by `acorn` into an initial JavaScript Abstract Syntax Tree (AST).
2. **Source-Location Injection and Normalization**: Structural rewrite rules transpile double-quoted and backtick strings into explicit mini-notation factory calls while injecting exact character offsets via `withMiniLocation` helpers, enabling real-time syntax highlighting during playback and bi-directional GUI mapping. Bare note identifiers are normalized into string literals, and `escodegen` serializes the transformed AST back into executable JavaScript.
3. **Mini-Notation PEG Parsing**: At evaluation time, wrapped string primitives invoke a Domain Specific Language (DSL) parser generated by `peggy` (derived from Strudel's `krill` PEG grammar), converting compact rhythmic strings into a hierarchical pattern AST.

This mini-notation parser supports five core structural operators:

* **Space separation**: Divides a cycle into equal sequential temporal segments (for example, `"c3 e3 g3"` allocates one-third of a cycle to each note).
* **Square brackets (`[]`)**: Creates nested temporal subdivisions (for example, `"c3 [e3 g3]"` divides the second half of the cycle into two quarter-cycle events).
* **Euclidean patterns (`e(pulses, steps)`)**: Distributes pulses evenly across steps using Bjorklund's Euclidean rhythm algorithm (for example, `"bd(3,8)"` for a three-over-eight clave).
* **Polyrhythmic layering (`[,]`)**: Stacks concurrent parallel patterns within a single mini-notation expression.
* **Angle brackets (`<>`)**: Alternates elements sequentially across cycle boundaries, selecting one item per cycle.

### Functional Reactive Temporal Mechanics and Lookahead Scheduling

In Cream, a `Pattern` is not a mutable data array; it is a pure, stateless function mapping a continuous time interval to an array of discrete events. Time $t$ is represented in continuous fractional cycles ($\mathbb{Q}$ or $\mathbb{R}$), and physical wall-clock time in seconds is governed by Cycles Per Second ($cps$):

$$\text{Time}_{\text{seconds}} = \frac{t_{\text{cycle}}}{cps}$$

By default, $cps = 1.0$, corresponding to $60\text{ BPM}$ in standard 4/4 meter where one cycle equals one measure. Every `Pattern` exposes a pure query interface:

$$\text{queryArc}: \text{Arc}(\text{start}, \text{end}) \to \text{Array}(\text{Hap})$$

Each `Arc` defines a half-open continuous interval $[t_{\text{start}}, t_{\text{end}})$, and each returned `Hap` (Happenstance) carries three immutable properties: `whole` (the complete theoretical onset-to-offset arc $[t_1, t_2)$), `part` (the active sub-span $[t_{1,\text{sub}}, t_{2,\text{sub}})$ clipped by query boundaries or slicing combinators), and `value` (a key-value payload specifying note pitch, sample name, filter cutoff, gain, and effect parameters). Because patterns are stateless pure functions, combinators never mutate existing instances; instead, they wrap the child pattern to transform incoming query arcs or outgoing `Hap` arrays.

To maintain sample-accurate playback despite browser main-thread jitter, Cream implements Strudel's decoupled lookahead scheduler. A background timer fires every $50\text{ms}$ (`interval`) and queries events ahead of real time using a minimum lookahead buffer (`minLatency`) of $100\text{ms}$, yielding a total scheduling horizon of $50\text{ms}$ to $150\text{ms}$. Each queried event is scheduled on the WebAudio `AudioContext` clock at:

$$T_{\text{audio\_start}} = T_{\text{hap\_begin}} + \text{minLatency}$$

Because pattern evaluation is stateless, live code edits or agent-applied updates simply swap the active pattern reference; the next $50\text{ms}$ scheduler tick queries the new pattern seamlessly without stopping the transport clock or introducing audio dropouts.

---

## 3. Closed-Loop Agentic AI Architecture and Browser-Native MIR Pipeline

Standard LLM music assistants operate open-loop, generating code solely from text context without acoustic awareness—a limitation that leads to spectral masking, out-of-key clashes, harsh timbres, and hallucinated API calls. Cream resolves this through a dual-state closed-loop architecture that synchronizes two representations of the active composition: the **symbolic code AST** and an **acoustic MIR state matrix** extracted directly from synthesized audio.

### Browser-Native MIR Pipeline: Meyda.js and Essentia.js WASM

Cream combines two complementary browser-native MIR libraries to balance real-time responsiveness with deep structural analysis:

* **Real-Time Frame Analysis via Meyda.js**: Running on the live WebAudio thread or inside an `AudioWorkletNode` over frame buffers of 512 to 2048 samples, Meyda.js provides low-overhead timbral telemetry across its 20 built-in MIR extractors. Cream tracks **Root Mean Square (RMS)** for amplitude and dynamic energy, **Spectral Centroid** for perceived brightness, **Spectral Rolloff** (the frequency threshold below which 99% of spectral energy resides), and **24-band Bark Loudness** to monitor sub-bass, midrange, and high-frequency energy balance in real time.
* **Offline Structural and Tonal Analysis via Essentia.js (WebAssembly)**: Compiled from Essentia's C++ codebase via Emscripten with Kiss FFT as its sole external dependency, Essentia.js exposes over 200 algorithms in WebAssembly. Executing inside a dedicated background `WebWorker` to avoid main-thread blocking or garbage collection pauses, Essentia.js analyzes multi-second candidate renders for **Key and Scale Estimation** (preventing harmonic clashes), **Onset Detection and Beat Tracking** (verifying rhythmic density, syncopation, and tempo stability), and **Pre-trained TensorFlow.js Embeddings** (scoring genre similarity, mood vectors, and instrument classification).

### Offline Fast-Rendering and Agent Verification Loop

When a user issues a natural-language instruction—such as *"Make the bass line punchier and add an ambient counter-melody in Dorian scale"*—Cream executes a five-stage closed-loop verification workflow:

1. **Prompt Orchestration**: The Agent Orchestration Engine forwards the user request, current active pattern state, and curated Strudel API reference constraints (following the `STRUDEL_REFERENCE.md` pattern to prevent hallucinated functions) to the configured LLM Reasoning Agent (supporting OpenAI, Azure OpenAI, or local LM Studio endpoints).
2. **AST Tool-Call Generation**: Rather than emitting raw text strings, the agent mutates and tests the composition via structured AST tool calls—extending Apfelstrudel's tool harness (`get_pattern`, `set_pattern`, `modify_pattern`, `strudel_evaluate`, `play_music`, `stop_music`, `set_tempo`, `get_strudel_help`, `list_samples`) with AST node targeting so syntactic validity is guaranteed.
3. **Faster-Than-Real-Time Offline Rendering**: The candidate pattern AST is evaluated inside an off-thread `OfflineAudioContext` worker, rendering 4 cycles of audio faster than real time without interrupting live playback.
4. **Multi-Modal MIR Extraction**: Essentia.js and Meyda.js analyze the rendered audio buffer to measure key/scale alignment, RMS energy delta, Bark band distribution, and spectral centroid shifts.
5. **Constraint Evaluation and Hot-Swap**: If the extracted MIR metrics satisfy the target musical constraints, the Agent Orchestration Engine hot-swaps the validated AST into the main REPL editor and synchronized visual panels (after creating an automatic undo snapshot). If validation fails, the MIR diagnostic metrics are appended to the LLM context buffer for an automated refinement iteration.

### Affective Reinforcement Learning and Syntactic Safety

Incorporating the ALCAA framework and Tidal-MerzA dual-agent reinforcement learning architecture (Wilson et al., 2024), Cream maps high-level expressive intent onto continuous **valence** (emotional tone) and **arousal** (energy) control axes:

* **Arousal Modulation**: Dynamically adjusts pattern density, increments pulse counts in Euclidean rhythms (`euclid(e, n)`), opens low-pass filter cutoffs (`lpf`), and accelerates temporal subdivisions (`fast(k)`).
* **Valence Modulation**: Shifts musical modes (for example, transitioning from Locrian to Lydian), alters chord voicings (`.voicings('lefthand')`), and swaps sample banks.
* **Syntactic Safety Constraints**: All affective and LLM transformations operate exclusively on validated AST nodes via tool calls, eliminating unclosed quotes, mismatched brackets, and runtime parser crashes during live performance.

---

## 4. Audio Engine and Hybrid DSP Signal Pipeline

Cream's audio subsystem is engineered for zero-install browser synthesis, per-event graph flexibility, and external studio interoperability.

The core synthesis and sampling engine is `superdough`, Strudel's native WebAudio engine. As documented in the Strudel ICLC 2023 architecture evaluation, `superdough` replaces deprecated wrappers like Tone.js and WebDirt with a fire-and-forget WebAudio graph per `Hap` event, supporting subtractive, additive, and FM synthesis alongside dynamic JSON-mapped sample banks (including GitHub-hosted collections such as `Dirt-Samples` and Roland TR-808/TR-909 drum kits).

To integrate with hybrid hardware and desktop studio setups, Cream supports four output protocols alongside native WebAudio:

* **WebAudio API**: Default in-browser synthesis and sample playback via `superdough`, plus `OfflineAudioContext` rendering for MIR verification.
* **Web MIDI API**: Routes pattern events and MIDI CC automation directly to external hardware synthesizers, drum machines, and local DAWs in Chromium-based browsers.
* **Open Sound Control (OSC)**: Streams OSC messages over WebSockets to local SuperDirt or SuperCollider servers, preserving compatibility with existing TidalCycles rigs.
* **WebSerial and Csound WASM**: Enables direct serial control of microcontrollers (such as Arduino and Bela) and embedded Csound WebAssembly orchestra synthesis.

Every pattern stream passes through a configurable WebAudio insert and master DSP chain. Per-voice shaping includes ADSR envelopes (`adsr`), resonant low-pass filters (`lpf`, `lpq`), and high-pass filters (`hpf`, `hpq`). Time-based spatial processing provides stereo delay lines (`delay`, `delaytime`, `delayfeedback`) and algorithmic reverb (`room`, `size`). Continuous parameter automation is handled via bus modulation (`bmod`), allowing LFO signals such as `sine`, `saw`, and `perlin` noise to modulate filter cutoffs, stereo panning, and effect sends in real time.

---

## 5. User Interface, Bi-Directional DAW Ergonomics, and Real-Time Collaboration

To eliminate the usability divide between live-coding REPLs and traditional DAWs, Cream unifies four synchronized workspace panels alongside a 48 kHz studio mixer inside a single browser interface:

1. **Multi-Tab Code REPL Editor**: Inspired by Apfelstrudel, this panel provides a CodeMirror-based multi-tab editor with automatic browser session persistence (`LocalStorage`/`IndexedDB`), 100-step non-destructive undo/redo history per tab (with automatic pre-AI backups), and real-time `withMiniLocation` active-token highlighting.
2. **Bi-Directional Piano Roll, Step Sequencer, and Tracker**: Drawing on StruDAW's visual ergonomics, users can program beats on a 16/32-step grid, edit micro-timing and hexadecimal note triggers in a demoscene-style tracker, or drag notes on an interactive piano roll with snap-to-grid and velocity lanes. Every graphical edit mutates the underlying AST node in the REPL, and every code edit immediately re-renders the visual grid.
3. **Multi-Track Arrangement Timeline and Studio Mixer**: A global timeline enables users to organize pattern clips across tracks, define loop regions, and schedule live scene transitions with synchronized playhead tracking, paired with channel strips featuring volume faders, stereo pan, mute/solo controls, and calibrated VU meters.
4. **Interactive Sheet Music Notation**: Powered by VexFlow 5, this panel renders algorithmic melodies and harmonic progressions into standard musical staff notation in real time, supporting music theory inspection and educational workflows.

Real-time collaboration is built on Conflict-free Replicated Data Types (CRDTs) using the `Yjs` framework over low-latency WebSockets. Rather than treating the AI as an isolated sidebar utility, Cream connects the autonomous agent as a virtual CRDT peer collaborator. Human performers and AI agents can edit separate code tabs, adjust arrangement clips, or modulate mixer channel strips simultaneously without state conflicts or overwrites, while also supporting spectator modes for live-coded performances.

---

## 6. Non-Functional Requirements, Performance Targets, and Monorepo Architecture

Cream's real-time audio and agentic verification guarantees depend on strict latency budgets and clean package boundaries.

### Target Performance Indicators

The table below defines the quantitative performance targets and corresponding architectural constraints for Cream's core subsystems.

| Metric / Parameter | Target Specification | Technical Constraint & Implementation Strategy |
| :--- | :--- | :--- |
| **Scheduler Overhead** | $< 5\text{ms}$ execution time per tick | $50\text{ms}$ interval loop aligned to WebAudio `AudioContext` clock offsets; minimal garbage collection allocations |
| **Audio Lookahead Latency** | $100\text{ms}$ buffer window | Decouples main-thread UI rendering from WebAudio event scheduling ($50\text{ms}$–$150\text{ms}$ total horizon) |
| **Offline MIR Analysis Render** | $< 200\text{ms}$ per 4 cycles | `OfflineAudioContext` fast worker paired with Essentia.js WASM binaries in background `WebWorker` threads |
| **AST Transpilation Speed** | $< 15\text{ms}$ per code evaluation | Incremental `acorn` AST parsing and lightweight `peggy` PEG mini-notation compilation |
| **Session State Persistence** | 100 history steps per tab | `LocalStorage` / `IndexedDB` persistence with automatic tab backups prior to AI edits |
| **Collaborative Sync Latency** | $< 50\text{ms}$ network propagation | `Yjs` CRDT binary diff synchronization over low-latency WebSockets |

### Monorepo Module Architecture

To ensure maintainability, independent testability, and clean separation between audio DSP, MIR analysis, and UI rendering, Cream is structured as a six-package TypeScript/JavaScript monorepo:

* **`@cream/core`**: Implements the pure FRP `Pattern` engine, `queryArc` execution, rational/continuous cycle clock math, and immutable `Hap` event structures.
* **`@cream/mini-parser`**: Houses the `peggy` PEG grammar definitions and compiles mini-notation strings into source-located pattern ASTs.
* **`@cream/audio-engine`**: Integrates `superdough`, WebAudio insert/master DSP routing, dynamic sample bank loaders, `OfflineAudioContext` rendering, and Web MIDI / OSC / WebSerial / Csound WASM bridges.
* **`@cream/mir-analyzer`**: Wraps Meyda.js for live `AudioWorkletNode` spectral telemetry and Essentia.js WebAssembly modules for background `WebWorker` tonal, rhythmic, and ML embedding analysis.
* **`@cream/agent-brain`**: Manages LLM provider adapters (OpenAI, Azure, LM Studio), AST tool-call orchestration, offline MIR verification loops, and Tidal-MerzA affective reinforcement learning policies.
* **`@cream/ui-studio`**: Delivers the browser studio shell, integrating the multi-tab CodeMirror REPL, bi-directional Piano Roll, 16/32-step Sequencer/Tracker, Multi-Track Timeline, VexFlow 5 notation, and `Yjs` CRDT collaboration layer.

---

## 7. Implementation Roadmap and Technical Risk Mitigations

Engineering delivery is organized into four sequential phases, each establishing a verifiable functional milestone before introducing higher-level intelligence and multi-user state.

### Four-Phase Release Roadmap

1. **Phase 1: Core Pattern Engine and WebAudio Pipeline**: Implement `@cream/core`, `@cream/mini-parser`, and `@cream/audio-engine`. Deliver `acorn` AST transpilation with `withMiniLocation`, `peggy` mini-notation parsing, the $50\text{ms}/100\text{ms}$ lookahead scheduler, and `superdough` WebAudio synthesis with remote sample bank loading.
2. **Phase 2: Visual DAW Workspace and Bi-Directional Synchronization**: Build `@cream/ui-studio` with the multi-tab CodeMirror REPL, 100-step session persistence, interactive Piano Roll, 16/32-step Sequencer/Tracker, and Multi-Track Arrangement Timeline. Finalize exact bi-directional AST-to-GUI synchronization.
3. **Phase 3: Closed-Loop Agentic AI and WASM MIR Integration**: Deploy `@cream/mir-analyzer` and `@cream/agent-brain`. Integrate Meyda.js real-time frame analysis, Essentia.js WASM background `WebWorker` extraction, `OfflineAudioContext` 4-cycle fast rendering, and the automated AST tool-call verification loop.
4. **Phase 4: Collaborative Engine and Affective Refinement**: Integrate `Yjs` CRDT synchronization over WebSockets for multi-user jams and virtual AI peer collaboration, deploy Tidal-MerzA valence-arousal reinforcement learning controls, and enable real-time VexFlow 5 staff notation rendering.

### Key Technical Risks and Mitigations

Delivering a browser-native agentic DAW introduces four specific technical risks documented across the underlying research and reference implementations:

* **JavaScript Floating-Point to Rational Time Overhead**: As identified in the Strudel ICLC 2023 study, JavaScript's dynamic typing can trigger late, CPU-intensive conversions from floating-point numbers to rational time ratios. Cream mitigates this by enforcing TypeScript strict typing in `@cream/core` to keep cycle arithmetic in rational representations from initial parse through `queryArc`.
* **Essentia.js Licensing and Binary Footprint**: Essentia.js is distributed under the AGPLv3 license (matching Strudel and StruDAW) and compiles over 200 C++ algorithms. Cream must isolate `@cream/mir-analyzer` in custom minimal Embind WASM builds containing only required extractors (key/scale, onset/beat, MFCC/embeddings) to keep initial browser load times low, while maintaining AGPLv3 license compliance across the workspace.
* **LLM API Hallucination and Latency**: LLMs frequently invent non-existent Strudel combinators or incur high multi-turn latency during live performance. Cream constrains the agent to curated API reference prompts and structured AST tool calls, and bounds offline `OfflineAudioContext` verification to 4-cycle renders under the $200\text{ms}$ MIR budget.
* **Browser API Fragmentation**: Web MIDI and `AudioWorklet` capabilities vary across browser engines (with Web MIDI historically limited to Chromium-based browsers). Cream's `@cream/audio-engine` and `@cream/mir-analyzer` will feature capability detection that gracefully falls back to WebAudio synthesis and `WebWorker` offline analysis on non-Chromium browsers.
