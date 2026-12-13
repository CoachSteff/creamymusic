# The desktop app

Creamymusic's macOS app is the web studio inside Electron (ADR-002), with the desktop implementation of the
platform contract (ADR-005). Its code is in `packages/desktop`; the contract side is
`packages/platform/src/desktop.ts` and `bridge.ts`. Backlog item: B-012.

## Build and test

```bash
npm run desktop:build   # studio build, esbuild bundles, @electron/packager
npm run test:desktop    # Playwright _electron against the packaged app
```

The build writes `packages/desktop/build/out/Creamymusic-darwin-arm64/Creamymusic.app`. It is **unsigned**:
the binary carries only the linker's ad-hoc signature and no Developer ID, so it runs on the Mac that built
it but Gatekeeper refuses it after a download. Signing and notarising are B-005.

## Measured (12 December 2026, macOS 27.3, Apple silicon)

| | |
|---|---|
| Electron | 45.7.0 (latest on npm on 12 Dec 2026) |
| Packager | @electron/packager 20.3.1 |
| `.app` on disk | 253.3 MiB (`du -sk`: 259 364 KiB) |
| of which Electron Framework and helpers | 251.9 MiB (`Contents/Frameworks`) |
| of which the studio and main process | 1.1 MiB (`Contents/Resources/app.asar`) |

So the size is almost all Chromium. The research brief's "about 300 MB" had no source (ADR-002); this is the
measured figure for an arm64-only build. A universal (arm64 and x64) build would be about twice as large.

## How it is put together

- **The page** is the built studio, served from `app://creamymusic/` by a `protocol.handle` handler
  (`src/protocol.ts`), not from `file://`. The handler serves only files inside the bundled renderer folder
  and sends the Content Security Policy as a header (`src/csp.ts`).
- **The CSP** has `connect-src 'self'`, so the page cannot call an LLM provider or any other origin itself.
  The inline theme script is allowed by its sha256 hash. `script-src` still has `'unsafe-eval'` because ajv
  compiles the pattern-tree validators with `new Function` when `@creamymusic/core` loads; precompiled
  validators (B-063) will let it go.
- **The preload** (`src/preload.ts`) exposes one typed object, `window.creamymusicDesktop` (the
  `DesktopBridge` type in `@creamymusic/platform`), with `versions`, `osc.send` and `llm.complete`, `setKey`,
  `hasKey`, `forgetKey`. Each is one `ipcRenderer.invoke` on a named channel; `ipcRenderer` itself never
  crosses the bridge.
- **The main process** (`src/main.ts`) checks that every IPC call comes from the `app://creamymusic` page
  (`src/ipc.ts`), grants only the `midi` and `midiSysex` permissions and only to that origin, denies new
  windows and navigation away from the app, and blocks `<webview>`.
- **The window** runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
  `webSecurity: true` (`src/window.ts`).

## MIDI

Chromium's Web MIDI inside Electron talks to CoreMIDI, so the desktop platform reuses the web MIDI code. The
main process grants the permission, so the list appears without a prompt. The About dialog, under "This
browser", has a "Show MIDI outputs" button that lists every output and then follows outputs plugged in or removed (B-138).

On the build Mac on 12 December 2026 CoreMIDI had one destination, "Steff's Mac Studio Bluetooth", checked
independently with a short Swift script calling `MIDIGetNumberOfDestinations`. The app listed exactly that.
The IAC Driver bus was **offline**, so "IAC Driver" did not appear, and no system setting was changed. Turn
it on in Audio MIDI Setup (Window, Show MIDI Studio, IAC Driver, "Device is online") and run
`EXPECT_IAC=1 npm run test:desktop` to have the test require it. Two further tests prove the list is wired:
a unit test and an e2e test, each with a stubbed `requestMIDIAccess`.

## OSC

`src/osc.ts` is a clean-room OSC 1.0 encoder and decoder, written from the specification
(https://opensoundcontrol.stanford.edu/spec-1_0.html) and tested against its example messages byte for
byte. Integers in int32 range go out as `i`, other numbers as `f` (float32), strings as `s` (UTF-8), byte
arrays as `b`, booleans as `T` or `F`. Bundles are not built yet. `src/osc-bridge.ts` sends each message as one
UDP datagram with `node:dgram`, to an IP address or `localhost` only. The e2e test sends `/creamymusic/test`
to 127.0.0.1:57120, SuperCollider's default port, and decodes what arrives.

## LLM

The `llm:request` channel carries an `LlmRequest` to the main process, which checks its shape, adds the key
and calls the provider with `net.fetch`, using the provider table of `@creamymusic/platform`. Keys are held
in main-process memory only for now; keeping them with `safeStorage` (ADR-003) is later work. For tests,
`CREAMYMUSIC_LLM_URL_<PROVIDER>` in the main process's environment points a provider at another URL; the e2e
test uses it to aim the app at a local stub server, so no real provider is ever called. A second test shows
the CSP blocking `fetch('https://api.anthropic.com/...')` from the page, with a network-layer guard that
would cancel and record the request if the CSP ever let it through.

## Known limits

- The Electron fuses are left at their defaults, so the packaged app still accepts `--inspect` and
  `ELECTRON_RUN_AS_NODE`. Playwright needs those to drive it; flip the fuses for release builds with
  signing (B-005).
- Serial reports "not wired into the desktop app yet": Electron needs a `select-serial-port` handler, which
  belongs with the hardware bridges (B-044).
- The window closes the app on macOS too (no dock-only state yet).
