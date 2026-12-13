# Samples

Every sample pack Creamymusic loads, and under which licence. Samples ship to users, so only CC0-1.0,
public-domain, MIT, BSD or Apache-2.0 material is allowed, or one-shots rendered by our own engine (MIT).
Anything else, CC-BY included, is Steff's decision and is not shipped until she makes it (B-013).

## Packs in the starter bank

The starter bank lives in `packages/ui-studio/public/samples/`. Its `manifest.json` lists every file with its
sha256, size, upstream URL and licence; `src/samples.test.ts` checks every file against it.

| Pack | SPDX licence | Source | Licence text | Files | Size |
|---|---|---|---|---|---|
| Versilian Community Sample Library (VCSL), Versilian Studios | CC0-1.0 | https://github.com/sgossner/VCSL | https://github.com/sgossner/VCSL/blob/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE | 8 | 3,014,182 bytes |
| samples-flbass, Bernard Gray (a Clean-Samples pack) | CC0-1.0 | https://github.com/cleary/samples-flbass | https://github.com/cleary/samples-flbass/blob/f0c5f4ee19c2825060a5d5bfda9508f601e81b20/LICENSE | 2 | 177,244 bytes |
| Creamymusic analogue kit, an 808-style drum kit rendered by our own code | MIT | `packages/ui-studio/scripts/analogue-kit.ts` | the repository's `LICENSE` | 5 | 233,948 bytes |
| **Total** | | | | **15** | **3,425,374 bytes** |

What each name plays (`bd:1` picks the second file; the index wraps around):

| Name | Pack | Files |
|---|---|---|
| `bd` | VCSL, Bass Drum 1 | `BDrumNew_hit_v5_rr1_Sum.wav`, `BDrumNew_hit_v3_rr1_Sum.wav` |
| `sd` | VCSL, Snare Drum Modern 2 and 1 | `Snare3M_HitSN_v4_rr1_Mid.wav`, `Snare2_HitSN_v5_rr1_Mid.wav` |
| `hh` | VCSL, Hi-Hat Cymbal (closed) | `HiHat_HitC_v2_rr1_Mid.wav`, `HiHat_Close_rr1_Mid.wav` |
| `oh` | VCSL, Hi-Hat Cymbal (open) | `HiHat_HitO_rr1_Mid.wav` |
| `cp` | VCSL, Claps | `Clap_rr1.wav` |
| `flbass` (tonal) | samples-flbass | `01_c2_finger_short_neck.wav` (C2), `08_c3_finger_short_neck.wav` (C3) |
| `an_bd`, `an_sd`, `an_hh`, `an_oh`, `an_cp` | analogue kit | `analogue/an_bd.wav` and so on, one file each |

How the licences were verified (12 December 2026):

- **VCSL.** The repository's `LICENSE` is the CC0 1.0 Universal legal code, and its README says the whole
  collection is CC0, made by Versilian Studios LLC, who recorded it. The licensor is the maker.
- **samples-flbass.** The repository's `LICENSE` is CC0 1.0, and its `flbass.cleanmeta` names Bernard Gray as
  both copyright holder ("(c) 2021 Bernard Gray") and maintainer, with `"license": "CC0"`.
- **Analogue kit (B-090).** No recording and no third-party sample: `scripts/analogue-kit.ts` synthesises each
  one-shot from arithmetic alone, using the textbook recipes for analogue drum machines (a sine with a falling pitch
  for the kick, two damped tones plus high-passed noise for the snare, six detuned square waves through a high-pass
  for the hats, staggered noise bursts and a tail for the clap). It is Creamymusic's own code under MIT, and so are
  the WAVs it writes; the manifest's `rendered` line says so. It uses no `Math.sin`, `Math.exp` or random source,
  so it writes the same bytes on every machine, and `src/samples.test.ts` checks the shipped files against a fresh
  render. To change a sound, edit the script, run `node packages/ui-studio/scripts/analogue-kit.ts`, then the
  manifest and service-worker steps below.
- Every downloaded file is byte-identical to the upstream file at the pinned commit: its git blob hash matches the
  upstream tree entry. The files are unmodified; the manifest's per-sound `gain` sets their playback level.

To change the bank, put the files under `public/samples/<name>/`, add them to the table in
`packages/ui-studio/scripts/samples-manifest.mjs`, run `node packages/ui-studio/scripts/samples-manifest.mjs`,
then `npm run gen:sw-cache -w @creamymusic/ui-studio` (it renames the service worker's cache after the new
manifest; `src/sw.test.ts` fails until it has run), and update this page.

## Clean-Samples, folder by folder

Clean-Samples (https://github.com/tidalcycles/Clean-Samples) holds no samples itself: its `Clean-Samples.quark`
lists separate pack repositories. Its own `LICENSE` is GPL-3.0 and covers the quark and its script, not the
packs. Each pack was checked on its own:

| Pack | Licence found | Used |
|---|---|---|
| cleary/samples-flbass | CC0-1.0 (`LICENSE`, `.cleanmeta`; copyright holder is the licensor) | yes |
| cleary/samples-cello-bowed | CC0-1.0 (`LICENSE`, `.cleanmeta`) | no, not needed yet |
| cleary/samples-cello-plucked | CC0-1.0 (`LICENSE`, `.cleanmeta`; recorded by Trevor Exter, licensed by the maintainer) | no |
| thgrund/samples-ukulele | CC0-1.0 (`LICENSE`, `.cleanmeta`; copyright holder is the licensor) | no, not needed yet |
| tidalcycles/sounds-repetition | CC0-1.0 | no, speech synth sounds |
| tidalcycles/sounds-tr808-fischer | CC0-1.0 in `LICENSE` and `_soundmeta`, but see below | no, question for Steff |
| lannzach/sounds-wavestab | no `LICENSE` file | no |
| tidalcycles/sounds-Dirty | no licence | no |

**The TR-808 question.** `sounds-tr808-fischer` is marked CC0 by the Clean-Samples maintainer, but every
`_soundmeta` file names "(c) Michael Fischer / Technopolis" as the copyright holder, and Fischer's own 1994
readme calls the set "absolutely free" without granting a licence. Nothing shows that Fischer dedicated it to
the public domain, so it is not shipped. The analogue kit above gives Creamymusic electronic 808-style drums instead (B-090).

Dirt-Samples is not used anywhere: it has no licence.

## Offline

The studio's service worker (`packages/ui-studio/public/sw.js`) caches the studio and the whole bank on the
first visit, so a reload plays offline. The desktop app serves the same files from disk over `app://`.
On that first visit the page puts the sample files it fetched into the worker's cache itself, and the worker
caches the rest only after that, so each file downloads once. The cache is named `creamymusic-` plus the first
16 hex digits of the manifest's SHA-256; a changed bank gets a new cache, and the new worker deletes the older
`creamymusic-*` caches when it activates (B-086).
