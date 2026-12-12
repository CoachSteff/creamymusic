# @creamymusic/audio-engine

Turns timed sound events into stereo audio. The voices and effects are pure TypeScript DSP, so one code
path renders offline in Node (`renderOffline`, then `encodeWav` for a 44.1 kHz WAV) and in the browser
(`renderInBrowser`: an `OfflineAudioContext` drives the same `Engine` inside an AudioWorklet, `src/worklet.ts`).
The two renders are bit-identical (`npm run test:browser`).

`render(doc, { cycles, cps, sampleRate })` is the one path from a pattern document to audio: it validates the
document, queries cycles 0 to `cycles`, and renders exactly round(cycles / cps × sampleRate) frames (defaults
0.5 cps and 44.1 kHz). In Node it renders in-process; pass `workletUrl` in the browser and the same events go
through `renderInBrowser`. It returns the channels plus `{ renderMs, cycles, frames, sampleRate }`. The `cream`
command (`@creamymusic/cli`) and the browser check both call it.

Written clean-room (see `docs/clean-room.md`) from general DSP literature: additive band-limited
oscillators, the RBJ Audio EQ Cookbook biquads, a Schroeder-Moorer reverb, a linear ADSR and
Marsaglia's xorshift32 for seeded noise.

## Event parameters

An event is `{ time, duration, params }`, with times in seconds; the gate is the duration. `soundEvents()`
turns `@creamymusic/core` query results into these events. The parameters are in `src/params.ts`:

| Group | Parameters |
|---|---|
| Source | `s`: `sine`, `sawtooth`, `square`, `triangle`, `noise`, `fm`, or a sample name; `note` (MIDI) or `freq` (Hz); `fmh`, `fmi`; `speed`; `seed` |
| Envelope | `attack`, `decay`, `sustain`, `release` |
| Filters | `lpf` with `lpq`, `hpf` with `hpq` |
| Mix | `gain`, `pan` (0 left, 0.5 centre, 1 right) |
| Sends | `delay` with `delaytime` and `delayfeedback`; `room` with `roomsize` |

## Tests and golden references

`npm test` compares a render of each case in `test/cases.ts` (7 sources, 6 processors) with the 16-bit WAV
in `test/golden/`; the difference must stay at or below −60 dB (RMS of the difference relative to the
reference). After an intended change in the sound, regenerate the references and commit them:

```sh
npm run golden -w @creamymusic/audio-engine
```

The browser check needs the pinned Chromium once (`npx playwright-core install chromium-headless-shell`),
then `npm run test:browser -w @creamymusic/audio-engine` renders every case in headless Chromium and
compares it with the Node render.
