# Creamymusic

Creamymusic is an agent-first algorithmic music workstation: you write patterns, and an AI agent reads and edits
them with you. The engine is original, clean-room work (see [docs/clean-room.md](docs/clean-room.md)).

- Hosted app: https://creamymusic.coachsteff.live
- Repository: https://github.com/CoachSteff/creamymusic
- Licence: MIT ([LICENSE](LICENSE)); contributions need a DCO sign-off ([CONTRIBUTING.md](CONTRIBUTING.md)).
- Brand: the CoachSteff name and the "Designed by CoachSteff" signature are reserved ([TRADEMARKS.md](TRADEMARKS.md)).
- Changes: [CHANGELOG.md](CHANGELOG.md); every change ships as a tagged release.
- Third-party licences: [docs/third-party.md](docs/third-party.md), regenerated with `npm run third-party`.
- Code of conduct: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Security reports: [SECURITY.md](SECURITY.md).

## Getting started

Node 22.18 or later on the 22 line, or 23.6 or later: the `cream` CLI runs its TypeScript source directly, and those are the first releases that strip types without a flag.

```bash
npm ci
npm run typecheck
npm test
npm run dev        # studio on http://localhost:4150
```

Browser tests run the studio in Chromium, Firefox and WebKit with Playwright. Install the browsers once with
`npx playwright install chromium firefox webkit`, then run `npm run test:e2e`.

Render a pattern to a WAV without a browser, from mini-notation (`.mini`, `.txt`) or a pattern document (`.json`):

```bash
npx cream render pattern.mini --cycles 4 -o out.wav    # --cps (default 0.5), --sample-rate (44100), --json
```

Drum names (bd, sd, hh, ...) play the studio's CC0 bank in `packages/ui-studio/public/samples`; `--samples <dir>`
points both `cream render` and `cream mcp` at another folder with the same `manifest.json` layout. The CLI and the
studio decode the WAVs through one pure-TypeScript path (audio-engine's `bank.ts`), so both play the same samples.

Outside agents (Claude Code, Codex, any MCP client) can build and render patterns headlessly through an MCP server
on stdio. Point the client at `npx --prefix <this repo> cream mcp` (optionally `cream mcp pattern.mini` to start from
a file); `render` with `"out": "song.wav"` writes the WAV. play, stop and set_tempo need the studio.

The macOS desktop app builds with `npm run desktop:build` and is tested with `npm run test:desktop`
([docs/desktop.md](docs/desktop.md)).

## Layout

The npm workspaces live in `packages/`. Each is a placeholder for now.

| Package | Purpose |
|---|---|
| `@creamymusic/core` | Pattern core: time, events, combinators |
| `@creamymusic/mini` | Mini-notation parser |
| `@creamymusic/audio-engine` | Synth voices, sampler and effects: one DSP code path for Node (WAV) and the browser (AudioWorklet) |
| `@creamymusic/cli` | The `cream` command: `cream render` turns a pattern into a WAV through audio-engine's `render()`; `cream mcp` serves the agent tools over MCP |
| `@creamymusic/mir-analyzer` | Onsets, tempo, key |
| `@creamymusic/agent-brain` | The agent layer |
| `@creamymusic/ui-studio` | The studio web app (Vite, React 19, Tailwind v4) |
| `@creamymusic/platform` | One interface for MIDI, serial, OSC, LLM and storage, with capability detection (ADR-005) |
| `@creamymusic/desktop` | The macOS desktop app: Electron shell, OSC bridge and LLM proxy in the main process ([docs/desktop.md](docs/desktop.md)) |

`spikes/` holds throwaway experiments and is not part of the workspaces.
