# ADR-002: Electron for the desktop app, not Tauri

- Status: accepted, 12 December 2026, by Steff
- Backlog: B-007 (this record), B-012 (the Electron shell), B-011 (the platform layer)

## Context

Cream ships as a hosted web app, a desktop app (macOS first) and a self-hostable repo, all from one
codebase. Hardware matters to a music coder: MIDI controllers and synths through Web MIDI, and boards such
as microcontrollers through Web Serial.

The two candidate desktop shells differ in which browser engine they run.

1. **Tauri uses the system webview.** On macOS that is WebKit through WKWebView, on Linux WebKitGTK, and on
   Windows WebView2, which is Chromium [3]. A minimal Tauri app can be under 600 KB because it does not
   bundle a browser engine [4].
2. **WebKit has neither Web MIDI nor Web Serial.** MDN's compatibility data lists both as not supported in
   Safari, on macOS and on iOS [1][2][5]. The WebKit bug for Web MIDI is still open [6], and WebKit's
   official standards position on Web Serial is "oppose" [7]. So a Tauri app on macOS and Linux would need a
   native bridge for both.
3. **The Tauri MIDI plugin is young.** `tauri-plugin-midi` emulates Web MIDI over Tauri's IPC. Its crate is
   at 0.3.1, last updated 21 October 2026 [8][9]. There is no matching serial bridge in this record.
4. **Electron embeds Chromium and Node.js** in its binary [10], the same engine family as the hosted app in
   Chrome. It supports Web Serial through the `select-serial-port` session event [11] and grants Web MIDI
   through the `midi` and `midiSysex` permissions [12].

## Considered options

1. **Tauri.** Small binaries and a Rust core. On macOS and Linux it lacks Web MIDI and Web Serial, so Cream
   would maintain native bridges and a second code path for hardware.
2. **Electron.** One engine (Chromium) for the hosted app and the desktop app, with MIDI and serial built in,
   and Node.js in the main process for UDP (OSC) and LLM calls. The cost is a larger download, since every
   app ships its own Chromium.
3. **No desktop app, a PWA only.** Lighter, but Safari still has no MIDI or serial [1][2]. Whether Cream
   gets a PWA is open (B-040) and not decided here.

## Decision

Cream's desktop app uses Electron (Steff, 12 Dec 2026). Tauri is not used.

## Consequences

- **One engine to test.** The hosted app in Chromium and the desktop app behave the same for audio, MIDI and
  serial. Firefox and Safari users of the hosted app still need graceful fallbacks (B-011).
- **Bigger downloads.** Electron ships Chromium with every app, where Tauri reuses the system webview [4][10].
  The research brief put the figures at about 300 MB against about 60 MB; that number was not traced to a
  source, so it is not relied on here. B-012 measures the real size of the `.app`.
- **Node.js in the main process.** The OSC bridge (UDP) and LLM calls run there (ADR-005, ADR-003).
- **Security work.** The renderer runs with context isolation [13], and only the platform interface of
  ADR-005 is exposed to it.
- **Signing.** Steff has an Apple Developer ID, so the macOS app can be signed and notarised (B-005).

## Corrections to the research brief

- The brief says "the only MIDI plugin is an early work in progress". The npm package of that name still
  says "Still a huge WIP" (last published January 2024), but the Rust crate has moved on to 0.3.1, updated
  21 October 2026 [8][9]. It is still pre-1.0, so the decision stands.
- Firefox now supports Web Serial on desktop, since Firefox 151 of 19 May 2026 [2][14]. The note in B-044
  ("WebSerial works only in Chromium and Electron") is therefore out of date. This does not change the
  decision: the gap is WebKit, which is what Tauri uses on macOS and Linux.

## Sources

Retrieved 12 December 2026. MDN's compatibility data was read from `@mdn/browser-compat-data` 8.1.13
(10 December 2026).

1. https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API
2. https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API
3. https://v2.tauri.app/reference/webview-versions/
4. https://v2.tauri.app/start/
5. https://github.com/mdn/browser-compat-data/blob/main/api/MIDIAccess.json and
   https://github.com/mdn/browser-compat-data/blob/main/api/Serial.json
6. https://bugs.webkit.org/show_bug.cgi?id=107250
7. https://github.com/WebKit/standards-positions/issues/199
8. https://github.com/specta-rs/tauri-plugin-midi
9. https://docs.rs/crate/tauri-plugin-midi/latest
10. https://www.electronjs.org/docs/latest/
11. https://www.electronjs.org/docs/latest/tutorial/devices
12. https://www.electronjs.org/docs/latest/api/session
13. https://www.electronjs.org/docs/latest/tutorial/context-isolation
14. https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/151
