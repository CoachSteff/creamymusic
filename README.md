# Cream

Cream is an agent-first algorithmic music workstation: you write patterns, and an AI agent reads and edits
them with you. The engine is original, clean-room work (see [docs/clean-room.md](docs/clean-room.md)).

- Hosted app: https://cream.coachsteff.live
- Repository: https://github.com/CoachSteff/cream
- Licence: MIT ([LICENSE](LICENSE)); contributions need a DCO sign-off ([CONTRIBUTING.md](CONTRIBUTING.md)).

## Getting started

Node 22 or later.

```bash
npm ci
npm run typecheck
npm test
npm run dev        # studio on http://localhost:4150
```

## Layout

The npm workspaces live in `packages/`. Each is a placeholder for now.

| Package | Purpose |
|---|---|
| `@cream/core` | Pattern core: time, events, combinators |
| `@cream/mini` | Mini-notation parser |
| `@cream/audio-engine` | WebAudio synthesis and samples |
| `@cream/mir-analyzer` | Onsets, tempo, key |
| `@cream/agent-brain` | The agent layer |
| `@cream/ui-studio` | The studio web app (Vite, React 19, Tailwind v4) |
| `@cream/platform` | Electron, MIDI, OSC and storage bridges |

`spikes/` holds throwaway experiments and is not part of the workspaces.
