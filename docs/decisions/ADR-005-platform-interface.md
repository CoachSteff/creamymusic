# ADR-005: One platform interface, with a web and a desktop implementation

- Status: accepted, 12 December 2026. Recorded from the research recommendation of 12 Dec 2026, which the
  backlog adopted (B-011, B-012). Steff has not made a separate, explicit choice between the options below.
- Backlog: B-007 (this record), B-011 (the web implementation), B-012 (the desktop implementation),
  B-044 (hardware bridges)

## Context

Cream runs the same studio in a browser and in Electron (ADR-002). Five capabilities differ between the two.

1. **MIDI.** Web MIDI works in Chromium and Firefox but not in Safari [1][2]. In Electron it is granted
   through the `midi` and `midiSysex` permissions [3].
2. **Serial.** Web Serial works in Chromium and, since Firefox 151, in desktop Firefox, but not in
   Safari [4][2]. In Electron it needs a `select-serial-port` handler [5].
3. **OSC.** OSC packets are naturally sent as UDP datagrams [6]. Web pages cannot open UDP sockets; the
   Direct Sockets proposal that would allow it is planned only for Isolated Web Apps [7]. So on the web OSC
   needs a small local bridge, while Electron can send UDP from Node.js in its main process [8].
4. **LLM.** On desktop calls go through the main process and the key is kept with `safeStorage`; on the web
   the key stays in browser storage (ADR-003).
5. **Storage.** Projects and keys are stored differently in a browser and on a desktop file system
   (ADR-003).

Electron's renderer runs with context isolation, so the page reaches the main process only through what a
preload script exposes [9].

## Considered options

1. **Feature checks spread through the studio code.** Quick to start, but every view would need to know
   which channel it runs in, and the agent tools would see different capabilities without a contract.
2. **One typed platform interface with two implementations.** The studio, the engine and the agents call
   `midi`, `serial`, `osc`, `llm` and `storage`. A web implementation and a desktop implementation provide
   them, and each reports which capabilities are available.
3. **Desktop only for hardware.** Simpler, but it would drop MIDI for every hosted user in Chromium and
   Firefox, where it works [1][2].

## Decision

Cream has one platform interface for MIDI, serial, OSC, LLM and storage, with a web implementation and a
desktop implementation. Code outside the platform layer never checks for a browser or for Electron.

## Consequences

- **Capability detection is part of the contract.** Each part reports "available" or "unavailable, and
  why", so the studio can show "MIDI unavailable in this browser" in Safari instead of failing (B-011).
- **The desktop implementation is a preload bridge.** It is exposed through context isolation [9] and is
  the only path from the renderer to Node.js.
- **OSC on the web needs a bridge.** A standalone OSC bridge (B-044) is a separate small program, written
  clean-room.
- **Agents and tests get a third implementation for free.** The headless renderer (B-051) can supply a fake
  platform, so the engine stays testable in Node without hardware.

## Sources

Retrieved 12 December 2026. MDN's compatibility data was read from `@mdn/browser-compat-data` 8.1.13
(10 December 2026).

1. https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API
2. https://github.com/mdn/browser-compat-data/blob/main/api/MIDIAccess.json and
   https://github.com/mdn/browser-compat-data/blob/main/api/Serial.json
3. https://www.electronjs.org/docs/latest/api/session
4. https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API
5. https://www.electronjs.org/docs/latest/tutorial/devices
6. https://opensoundcontrol.stanford.edu/spec-1_0.html
7. https://github.com/WICG/direct-sockets/blob/main/docs/explainer.md
8. https://nodejs.org/api/dgram.html
9. https://www.electronjs.org/docs/latest/tutorial/context-isolation
