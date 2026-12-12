# Creamymusic

Creamymusic is an agent-first algorithmic music workstation: you write patterns, and an AI agent reads and edits
them with you. The engine is original, clean-room work (see [docs/clean-room.md](docs/clean-room.md)).

- Hosted app: https://creamymusic.coachsteff.live
- Repository: https://github.com/CoachSteff/creamymusic
- Licence: MIT ([LICENSE](LICENSE)); contributions need a DCO sign-off ([CONTRIBUTING.md](CONTRIBUTING.md)).

## Getting started

Node 22 or later.

```bash
npm ci
npm run typecheck
npm test
npm run dev        # studio on http://localhost:4150
```

Browser tests run the studio in Chromium, Firefox and WebKit with Playwright. Install the browsers once with
`npx playwright install chromium firefox webkit`, then run `npm run test:e2e`.

## Layout

The npm workspaces live in `packages/`. Each is a placeholder for now.

| Package | Purpose |
|---|---|
| `@creamymusic/core` | Pattern core: time, events, combinators |
| `@creamymusic/mini` | Mini-notation parser |
| `@creamymusic/audio-engine` | Synth voices, sampler and effects: one DSP code path for Node (WAV) and the browser (AudioWorklet) |
| `@creamymusic/mir-analyzer` | Onsets, tempo, key |
| `@creamymusic/agent-brain` | The agent layer |
| `@creamymusic/ui-studio` | The studio web app (Vite, React 19, Tailwind v4) |
| `@creamymusic/platform` | One interface for MIDI, serial, OSC, LLM and storage, with capability detection (ADR-005) |

`spikes/` holds throwaway experiments and is not part of the workspaces.
