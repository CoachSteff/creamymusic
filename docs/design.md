# Creamymusic design spec

*B-014, 12 December 2026; CS-Workx colours restored as written under B-067 the same day.*

This spec sets the look of Creamymusic: its themes, its two densities, its code font, its track colours and its
meters. Every value is derived from the CS-Workx design tokens (`CoachSteff/designed-by-coachsteff`, `tokens/variables.css`).
Creamymusic never edits those tokens and never copies the design system's files: that repository is private and
unlicensed until B-002, so this spec names each CS-Workx token and records the value it resolves to.

Controls come from Astryx, themed with these tokens (B-015). The knob, the dB fader and the meter are built for
Creamymusic (B-016). Both are out of scope here; this spec is what they theme against.

The files that belong to this spec:

| File | What it is |
|---|---|
| [`docs/design/tokens.json`](design/tokens.json) | the source: every colour token as a formula over CS-Workx tokens |
| [`scripts/design-check.mjs`](../scripts/design-check.mjs) | resolves the formulas, checks WCAG AA, checks this file and the specimen against them |
| [`docs/design/specimen.html`](design/specimen.html) | the three themes side by side; `?theme=light`, `?theme=dark` or `?theme=stage` shows one |
| [`docs/design/specimen-light.png`](design/specimen-light.png), [`-dark`](design/specimen-dark.png), [`-stage`](design/specimen-stage.png), [`-all`](design/specimen-all.png) | screenshots, headless Chrome, 560 px wide per theme |
| [`docs/design/controls-light.png`](design/controls-light.png), [`-dark`](design/controls-dark.png), [`-stage`](design/controls-stage.png); [`docs/design/astryx-light.png`](design/astryx-light.png), [`-dark`](design/astryx-dark.png), [`-stage`](design/astryx-stage.png) | the specimen's control sections, from `SHOTS=1` (`e2e/controls.pw.ts`) and `SPECIMEN_SHOTS=1` (`e2e/specimen.pw.ts`) |
| [`docs/design/studio/`](design/studio/), [`docs/design/templates/`](design/templates/) | the studio's screens and the design system's templates beside them: see "The screens, beside the templates" |
| [`docs/design/contrast.txt`](design/contrast.txt) | the saved output of the check |

Run `node scripts/design-check.mjs` after any change. `--table` prints the token table below and `--css` prints the
theme blocks for the specimen, so neither is typed by hand.

## Notebook, not a cockpit, and still a DAW

The CS-Workx language says a screen should feel like a well-made notebook, not a cockpit. A mixer, a piano roll and
a timeline are cockpits by nature: many small controls, many colours, everything visible at once. Creamymusic needs
both, so the resolution is a rule about *where* density and colour may live, not a compromise in between.

**The frame is a notebook; the data inside a panel may be a cockpit.** Concretely:

1. **Notebook is the default.** A new session opens with the code editor and the agent chat only (until the chat
   is built, the code editor alone: B-210), in comfort density: 14 px text, 16 px panel padding, Fraunces titles,
   one blue thing to click (Play). The DAW panels
   (mixer, piano roll, timeline, tracker) are closed until the user or the agent opens one.
2. **Density is a property of a panel, never of the app.** Tool panels switch to dense mode (12 px text, 24 px rows,
   4 px gaps, 6 px corners). The chrome around them, the top bar, the sidebar, tabs and dialogs, stays in comfort
   density in every case, so the app never as a whole becomes a cockpit.
3. **Colour lives on data, never on chrome.** Track colours appear only on things that belong to a track: a 4 px
   stripe, a clip edge and a 20% clip tint. Meter colours appear only inside a meter well. Buttons, tabs, menus and
   panel headers use the neutral ramp and the one accent. So the colour budget of a screen grows with the music on
   it, not with the interface.
4. **Labels carry the meaning; colour helps.** Every track colour sits beside the track name; every meter has a dB
   scale and a CLIP label. This is CS-Workx principle 2 ("colour is never the only signal"), and it is also what lets
   the track palette borrow hues that are state colours elsewhere without changing their meaning (see below).
5. **Stage-dark removes, it does not add.** The performance theme drops the background one step darker, keeps the
   same layout and adds no new colours, so a set played on a projector looks like the notebook with the lights off.

A test for any new screen: hide every dense panel. What remains must look like a CS-Workx app. Then open them all:
the chrome must not have changed.

## Themes

Three themes share one set of token names. Light and dark are the CS-Workx modes unchanged. Stage-dark is new and
is derived by continuing the CS-Workx dark neutral ramp: dark `--color-surface` `#474747`, `--color-paper` `#393939`
and `--color-paper-alt` `#2B2B2B` step down by 14 (0x0E) per channel, so stage-dark takes the next two steps, `#1D1D1D` for
the page and `#0F0F0F` for panel chrome, and moves every dark surface one step down. Stage-dark's page, `#1D1D1D`,
is darker than `#393939`. It is still charcoal, not pure black, so borders and shadows keep working.

Theme selection follows the CS-Workx rule: follow the OS for light or dark, allow an override, and apply it before
first paint. Stage-dark is never chosen automatically; the user picks it, or a "perform" action sets it.

### Colour tokens

The table is generated by `node scripts/design-check.mjs --table`. "Derived from" names the CS-Workx token; `+ n%`
means n% of the second token mixed into the first in sRGB; "(light)" or "(dark)" names the CS-Workx mode a value is
taken from where it differs from the theme's own. `--color-ink`, `--color-paper` and the other neutrals are taken in
the dark mode for stage-dark.

| Token | Role | Derived from (CS-Workx) | Light | Dark | Stage-dark |
|---|---|---|---|---|---|
| `--cm-bg` | page and workspace background | light `--color-paper`; dark `--color-paper`; stage `--color-paper-alt` (dark) stepped 1× further from `--color-paper` (dark) | `#FBF9F6` | `#393939` | `#1D1D1D` |
| `--cm-bg-alt` | sidebar, panel chrome, alternating rows | light `--color-paper-alt`; dark `--color-paper-alt`; stage `--color-paper-alt` (dark) stepped 2× further from `--color-paper` (dark) | `#F0EBE2` | `#2B2B2B` | `#0F0F0F` |
| `--cm-surface` | editor, cards, channel strips, fields | light `--color-surface`; dark `--color-surface`; stage `--color-paper-alt` (dark) | `#FFFFFF` | `#474747` | `#2B2B2B` |
| `--cm-raised` | menus, popovers, dialogs | light `--surface-raised`; dark `--surface-raised`; stage `--color-paper` (dark) | `#FFFFFF` | `#424242` | `#393939` |
| `--cm-border` | hairlines (decorative separators only) | light `--color-border`; dark `--color-border`; stage `--color-surface` (dark) | `#E6DFD4` | `#575757` | `#474747` |
| `--cm-border-strong` | hover and panel edges (decorative) | light `--color-border-strong`; dark `--color-border-strong`; stage `--color-border` (dark) | `#CFC6B8` | `#6E6E6E` | `#575757` |
| `--cm-fg` | primary text | `--color-ink` | `#1B1A17` | `#FBF9F6` | `#FBF9F6` |
| `--cm-fg-soft` | secondary text, labels, line numbers | `--color-ink-soft` | `#524C42` | `#C2BDB6` | `#C2BDB6` |
| `--cm-fg-faint` | disabled text, ticks, slider tracks (never readable text) | `--color-ink-faint` | `#8A8378` | `#9E978D` | `#9E978D` |
| `--cm-accent` | the one accent: primary fill, focus ring, selection | `--color-signature` | `#00BFFF` | `#00BFFF` | `#00BFFF` |
| `--cm-accent-soft` | sounding-token highlight, callouts | `--color-signature-soft` | `#E3F4FB` | `#1E4250` | `#1E4250` |
| `--cm-on-accent` | text on the accent fill (CS-Workx rule: white on blue) | `--color-on-signature` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `--cm-link` | links, eyebrows and labels on every ground, cards included (CS-Workx rule: blue text) | `--color-signature` | `#00BFFF` | `#00BFFF` | `#00BFFF` |
| `--cm-playhead` | playhead and focus edge | light `--color-ink`; dark `--color-signature`; stage `--color-signature` | `#1B1A17` | `#00BFFF` | `#00BFFF` |
| `--cm-success` | success text, code strings | `--color-success` | `#1F6B47` | `#7FD1A2` | `#7FD1A2` |
| `--cm-error` | error text | `--color-error` | `#A62B2B` | `#FF9A9A` | `#FF9A9A` |
| `--cm-track-1` | track colour 1 | light `--color-crimson`; dark `--color-crimson` + 45% `--color-paper` (light); stage `--color-crimson` + 25% `--color-paper` (light) | `#A61C38` | `#CC7F8E` | `#BB5368` |
| `--cm-track-2` | track colour 2 | light `--color-orange` + 20% `--color-ink` (light); dark `--color-orange`; stage `--color-orange` | `#C8671F` | `#F37A21` | `#F37A21` |
| `--cm-track-3` | track colour 3 | light `--color-sunflower` + 45% `--color-ink` (light); dark `--color-sunflower`; stage `--color-sunflower` | `#987C0B` | `#FFCC01` | `#FFCC01` |
| `--cm-track-4` | track colour 4 | light `--color-lime` + 35% `--color-ink` (light); dark `--color-lime`; stage `--color-lime` | `#7B9009` | `#AED002` | `#AED002` |
| `--cm-track-5` | track colour 5 | light `--color-leaf` + 10% `--color-ink` (light); dark `--color-leaf` + 5% `--color-paper` (light); stage `--color-leaf` | `#5E912C` | `#6DA338` | `#659E2E` |
| `--cm-track-6` | track colour 6 | light (`--color-leaf` + 50% `--color-signature`) + 20% `--color-ink` (light); dark `--color-leaf` + 50% `--color-signature`; stage `--color-leaf` + 50% `--color-signature` | `#2E917D` | `#33AF97` | `#33AF97` |
| `--cm-track-7` | track colour 7 | light `--color-signature` + 50% `--color-purple`; dark (`--color-signature` + 50% `--color-purple`) + 30% `--color-paper` (light); stage (`--color-signature` + 50% `--color-purple`) + 5% `--color-paper` (light) | `#3F60FF` | `#778EFC` | `#4868FF` |
| `--cm-track-8` | track colour 8 | light `--color-purple`; dark `--color-purple` + 50% `--color-paper` (light); stage `--color-purple` + 25% `--color-paper` (light) | `#7E00FF` | `#BD7DFB` | `#9D3EFD` |
| `--cm-meter-well` | meter trough, same in every theme | `--color-on-sunflower` | `#1B1A17` | `#1B1A17` | `#1B1A17` |
| `--cm-meter-safe` | level below -12 dBFS | `--color-leaf` | `#659E2E` | `#659E2E` | `#659E2E` |
| `--cm-meter-warn` | level -12 to -3 dBFS | `--color-sunflower` | `#FFCC01` | `#FFCC01` | `#FFCC01` |
| `--cm-meter-hot` | level above -3 dBFS and the clip lamp | `--color-crimson` + 15% `--color-paper` (light) | `#B33D55` | `#B33D55` | `#B33D55` |
| `--cm-meter-peak` | peak-hold line | `--color-paper` (light) | `#FBF9F6` | `#FBF9F6` | `#FBF9F6` |

### The accent and the CS-Workx brand rules (B-067)

The accent is the CS-Workx signature blue `#00BFFF` in light, dark and stage-dark, with its CS-Workx hover shade
`--color-signature-strong` `#0A9BD4` and tint `--color-signature-soft` (`#E3F4FB` light, `#1E4250` dark). The three
CS-Workx brand rules apply as written: white text on the blue fill (`--color-on-signature`); blue text for links,
eyebrows and labels on light grounds; and blue links on dark grounds, cards included. All three are carried by
`--cm-on-accent` and `--cm-link`.

**Decision (Steff, 12 December 2026).** These pairs sit below WCAG AA in places, and Steff accepts that as a
designer's call: the colours work and are visible enough. The check lists them as accepted with their ratios and
does not gate them; every other pair stays gated at AA.

| Brand pair | Light | Dark | Stage-dark |
|---|---|---|---|
| white on the blue fill | 2.12:1 | 2.12:1 | 2.12:1 |
| blue text on the page (`--cm-bg`) | 2.02:1 | 5.44:1 | 7.94:1 |
| blue text on panel chrome (`--cm-bg-alt`) | 1.79:1 | 6.67:1 | 9.03:1 |
| blue text on cards (`--cm-surface`) | 2.12:1 | 4.38:1 | 6.67:1 |
| blue text on menus and dialogs (`--cm-raised`) | 2.12:1 | 4.74:1 | 5.44:1 |

History: B-014 departed from these rules for AA, B-064 wrote options, B-066 tried `#0088FF`/`#0091FF`; B-067 returned to the CS-Workx colours as written (Steff, 12 December 2026).

## Dense mode

Two densities, one language (CS-Workx principle 4). Comfort is the CS-Workx app density; dense goes one step
further down the same scales for tool panels only. Apply it with a `dense` class on the panel. On a coarse pointer,
every control keeps `--touch-min` (44 px) in both densities.

| Token | Comfort | Dense | Derived from (CS-Workx) |
|---|---|---|---|
| `--cm-text` | 14 px | 12 px | `--text-sm` (app body); dense `--text-xs` (dense app text) |
| `--cm-leading` | 1.6 | 1.35 | `--leading-body`; dense `--leading-snug` |
| `--cm-row` | 32 px | 24 px | `--space-8`; dense `--space-6` |
| `--cm-control` | 32 px | 24 px | `--space-8`; dense `--space-6` |
| `--cm-pad` | 16 px | 8 px | `--space-4` (app card padding); dense `--space-2` |
| `--cm-gap` | 12 px | 4 px | `--space-3`; dense `--space-1` |
| `--cm-radius` | 10 px | 6 px | `--radius-md` (app buttons); dense `--radius-sm` (chips) |
| `--cm-touch` | 44 px | 44 px | `--touch-min` |

Panels and cards keep `--radius-lg` (16 px) and the 1 px hairline in both densities. Section labels inside a dense
panel follow the CS-Workx app section label: 12 px, semibold, uppercase, `--tracking-wide`, in `--cm-fg-soft`.

## Mono font for code

CS-Workx has no mono token, so `--cm-font-mono` is new. It follows the shape of `--font-body`: a system stack with
robust fallbacks that holds up offline and costs no download.

| Token | Value | Derived from (CS-Workx) |
|---|---|---|
| `--cm-font-mono` | `ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, "Liberation Mono", monospace` | `--font-body` (system-stack pattern) |
| `--cm-text-code` | 16 px in the canvas (the code editor, B-231); 14 px comfort, 12 px dense elsewhere | `--text-base`; `--text-sm`; dense `--text-xs` |
| `--cm-leading-code` | 1.6 comfort, 1.35 dense | `--leading-body`; dense `--leading-snug` |

Code uses one hue beyond the neutrals. Keywords are `--cm-fg` at `--weight-semibold`; comments are `--cm-fg-soft`
in italic; strings are `--cm-success`; line numbers are `--cm-fg-soft`. The token that is sounding now (B-019) gets
`--cm-accent-soft` behind it and a 2 px `--cm-playhead` underline (ink in light, blue in dark and stage-dark).
A bundled OFL mono font, if Steff wants one, is a later choice; its licence must be checked as the research brief
lists for Fraunces and Inter.

## Track colours

Eight colours, one per track, in this order (track 9 reuses track 1). Six come straight from the CS-Workx supporting
palette, which gives eight well-spaced hues once two mixes fill the gaps: teal (`--color-leaf` with
`--color-signature`) and indigo (`--color-signature` with `--color-purple`). The pure accent is deliberately not a
track colour, so blue keeps meaning "click me".

Each theme then adjusts lightness only: the smallest mix with `--color-ink` (light) or with light `--color-paper`
(dark, stage-dark), in 5% steps, that reaches 3:1 against the page, the panel chrome and the surface of that theme.
The values are in the table above (`--cm-track-1` to `--cm-track-8`).

**State colours keep their meaning.** In CS-Workx, crimson means failed, sunflower queued and so on. A crimson
track does not mean a failed track, because a track colour only ever appears on track data, always next to the track
name, and never as a dot, pill or badge. Track state (muted, armed, errored) is shown with a labelled control or a
CS-Workx `StatusPill`, never by recolouring the track.

How a track colour is used: a 4 px stripe at the start of the row or strip, a 3 px left edge on each clip, and the
clip body as 20% of the track colour mixed into `--cm-surface`, with `--cm-fg` text on it (4.5:1 or better, checked).

## Meter colours, an exception to the one-accent rule

CS-Workx allows one accent, and supporting colours only as states. Level meters break that rule on purpose: they use
green, yellow and red, derived from `--color-leaf`, `--color-sunflower` and `--color-crimson`.

**Why.** A meter is read out of the corner of the eye while performing, and green, yellow, red is the convention in
every mixer and audio interface a musician has used. A single-accent meter would make a clipping signal look the
same as a healthy one until the user reads the numbers, which on stage they will not. The three colours also map onto
CS-Workx meanings the system already has: leaf is "live, running", sunflower "needs a look soon", crimson "error".
The exception is narrow: these colours appear only inside a meter well and on the CLIP lamp, never on chrome.

| Zone | Level | Token |
|---|---|---|
| safe | below -12 dBFS | `--cm-meter-safe` |
| warn | -12 to -3 dBFS | `--cm-meter-warn` |
| hot | above -3 dBFS, and the CLIP lamp | `--cm-meter-hot` |
| peak hold | a 2 px line | `--cm-meter-peak` |

The well is `--color-on-sunflower`, the fixed near-black `#1B1A17`, in every theme, so a meter looks the same in
light, dark and stage-dark and the performer never relearns it. Against that well every segment clears 3:1; crimson
needs 15% light `--color-paper` mixed in to get there. Colour is never alone: the meter has a dB scale beside it and
the lamp says CLIP in words, in light paper on the hot colour when lit and `--cm-fg-faint` when not. The zone boundaries are a
starting point for B-016, which owns the meter's ballistics.

## Step grid and piano roll: polymeter and width (B-104)

Layers of different step counts (polymeter, such as `bd*4, hh*6`) share one set of columns: the least common
multiple of their counts. A coarser layer's cell spans several columns, so the cells of every layer line up with
the time they play at; in polymeter the beat gaps every fourth column are left out, because a beat does not line up
across layers. Each cell's label says which of its own layer's steps it is ("bd, step 2 of 4").

Both views show up to **64 columns** (`GRID_MAX_STEPS`, `ROLL_MAX_STEPS`); one step count in the grid stays 4, 8 or
16. 64 covers four bars of sixteenths and the common polymeters (3 against 4, 8 against 6, 16 against 12), while a
column keeps its 1.25 rem minimum, about 20 px, enough to click. Wider than
the panel, the grid and the roll scroll sideways instead of squeezing their columns. While the shown code plays,
the roll marks the step heard now with the sounding highlight (`--cm-accent-soft`) and a 2 px `--cm-playhead`
edge, and scrolls to keep it in view. A polymeter whose common count passes 64 opens read-only with a reason that
names the limit.

## The app framework: the studio's shell regions (B-079)

The studio's shell follows the design system's app framework: `CoachSteff/designed-by-coachsteff` release
**v2.0.0, commit `0ae066a`**, `ai-context/APP_FRAMEWORK.md` (sections 1 to 5) and `ai-context/DESIGN_RULES.md`
(section 6, app density, and section 7, the signature). The sizes below are the ones APP_FRAMEWORK.md v2.0.0 writes,
and its `tokens/variables.css` declares the same (`--sidebar-width`, `--sidebar-width-compact`, `--topbar-height`,
`--statusbar-height`). Where the studio differs, the reason is given, and every difference keeps the demo screen
(1800x1040 at devicePixelRatio 2) as it was. [`e2e/shell-regions.pw.ts`](../packages/ui-studio/e2e/shell-regions.pw.ts)
measures each region in light, dark and stage at 1800x1040 and 1440x900, in the three browsers.

| Region | Framework | The studio part that fills it | Size in the studio | Before B-079 |
|---|---|---|---|---|
| Sidebar | `.sidebar`, 15rem, rail 3.5rem | the library column (`panel-library`), which opens as its rail (`library-rail`) | 15rem (240 px, resizable 180 to 480 px); rail 3.5rem | 240 px; rail 49 px |
| Top bar | `.topbar`, 3.25rem | the banner: the brand, the Panels toggles and the theme | 3.25rem, its hairline included | 49 px |
| View | `.shell__view`, the rest | the docked area (`main.cm-body`): the canvas (`panel-code`) with its view switcher | the rest | the rest |
| Panel | `.panel`, 20rem (`--wide` 24rem) | the Agent column (`panel-chat`), hidden until the agent chat is built (B-210) | 20rem by default (resizable 240 to 720 px) | 360 px |
| Drawer | `.drawer`, content height | the tool panels docked under the canvas (step grid, piano roll, arpeggiator, keyboard) and the mixer across the view | each panel's stored height | unchanged |
| Status bar | `.statusbar`, 2rem | the footer: About, Source on GitHub, then "Designed by CoachSteff" | 2rem in 12 px type, the signature last, bottom right, in ink | 39 px in 14 px type, the signature bottom left |

The open item in the library tree is a raised card (surface and a small shadow), as v2.0.0 draws the active nav item;
the bar on its left edge is gone.

Differences, each kept on purpose:

1. **The top bar spans the window, above the library**, and the brand sits in it; in the framework the sidebar is
   full height and carries the brand in its head. The library opens as its rail (the notebook default), so a brand
   in the sidebar head would fold into an icon and the audience would not read the product's name.
2. **The Panels toggles live in the top bar**, where the framework keeps no layout toggles. The demo script docks
   panels from there; each docked panel also closes from its own header (Hide), as the framework asks. A closed
   tool panel has no rail of its own yet (B-243).
3. **The theme switch is a select (Light, Dark, Stage)**, not three icons for system, light and dark: Stage is the
   studio's third theme and has no icon in the framework. There is no language switch, avatar or Share menu: the
   studio is English only and has no accounts.
4. **The sidebar holds one tree** (projects, songs, tabs) rather than brand, create action, sections, pinned and
   recent: the studio has one screen, so its library is its navigation. It folds with Ctrl+B (Cmd+B on macOS,
   B-075), not Cmd+\, and its rail is one button with an icon and a vertical "Library" label, as the framework's
   panel rails are drawn.
5. **The drawer is the docked tool panels**, each at a stored height you drag, several at once, not one drawer at
   content height: a step grid or a keyboard has no content height that fits the window, so B-214 and B-215 sized
   them for the demo screen.
6. **The view has 8 px around its panel cards**, not the framework's 16 to 24 px, so the canvas keeps its width for
   the step grid and the piano roll (B-214, B-231).
7. **The status bar's left holds About and Source on GitHub**, not state. The transport's state (playing, samples
   loaded) stays in the canvas's Play row (B-212), where the performer looks. State on the left is B-241.
8. **The signature is plain text**, without the mark and the link to coachsteff.live: no CoachSteff logo enters
   this repository (the design system's `TRADEMARKS.md`), and the studio keeps the signature it showed. The About
   dialog does not end with the signature card yet (B-242).
9. **No sheets on small screens**: below 1024 px the panels stay docked, below 768 px the library stays a column,
   and the desktop app has no View > Status Bar item yet. The studio is built for the desktop from 1024 px
   (`e2e/canvas-width.pw.ts`). Sheets are B-245, the menu item B-244.

### The screens, beside the templates (B-079, B-220)

Every studio screen this spec shows is photographed from a cold load of the starter song, as the audience sees it,
in each theme at the demo screen's two sizes (1800x1169 full screen and 1800x1040 windowed) and at 1440x900, all at
devicePixelRatio 2. `npm run screenshots -w @creamymusic/ui-studio` regenerates them
([`e2e/screenshots.pw.ts`](../packages/ui-studio/e2e/screenshots.pw.ts), skipped unless `SCREENSHOTS=1`); the
screens themselves are listed once, in [`e2e/design-screens.ts`](../packages/ui-studio/e2e/design-screens.ts).
[`e2e/design-screens.pw.ts`](../packages/ui-studio/e2e/design-screens.pw.ts) checks the same screens in the three
browsers: no clipped text at any of the three sizes, axe with no violations in every theme (apart from the brand
pairs the design check accepts), and from a cold load to Play a layout shift under 0.1 (Chromium measures it; in
Firefox and WebKit the shell's boxes must hold still).

| Screen | Light | Dark | Stage |
|---|---|---|---|
| Code | [1800x1169](design/studio/code-light-1800x1169.png) · [1800x1040](design/studio/code-light-1800x1040.png) · [1440x900](design/studio/code-light-1440x900.png) | [1800x1169](design/studio/code-dark-1800x1169.png) · [1800x1040](design/studio/code-dark-1800x1040.png) · [1440x900](design/studio/code-dark-1440x900.png) | [1800x1169](design/studio/code-stage-1800x1169.png) · [1800x1040](design/studio/code-stage-1800x1040.png) · [1440x900](design/studio/code-stage-1440x900.png) |
| Arrange | [1800x1169](design/studio/arrange-light-1800x1169.png) · [1800x1040](design/studio/arrange-light-1800x1040.png) · [1440x900](design/studio/arrange-light-1440x900.png) | [1800x1169](design/studio/arrange-dark-1800x1169.png) · [1800x1040](design/studio/arrange-dark-1800x1040.png) · [1440x900](design/studio/arrange-dark-1440x900.png) | [1800x1169](design/studio/arrange-stage-1800x1169.png) · [1800x1040](design/studio/arrange-stage-1800x1040.png) · [1440x900](design/studio/arrange-stage-1440x900.png) |
| Step grid | [1800x1169](design/studio/step-grid-light-1800x1169.png) · [1800x1040](design/studio/step-grid-light-1800x1040.png) · [1440x900](design/studio/step-grid-light-1440x900.png) | [1800x1169](design/studio/step-grid-dark-1800x1169.png) · [1800x1040](design/studio/step-grid-dark-1800x1040.png) · [1440x900](design/studio/step-grid-dark-1440x900.png) | [1800x1169](design/studio/step-grid-stage-1800x1169.png) · [1800x1040](design/studio/step-grid-stage-1800x1040.png) · [1440x900](design/studio/step-grid-stage-1440x900.png) |
| Piano roll | [1800x1169](design/studio/piano-roll-light-1800x1169.png) · [1800x1040](design/studio/piano-roll-light-1800x1040.png) · [1440x900](design/studio/piano-roll-light-1440x900.png) | [1800x1169](design/studio/piano-roll-dark-1800x1169.png) · [1800x1040](design/studio/piano-roll-dark-1800x1040.png) · [1440x900](design/studio/piano-roll-dark-1440x900.png) | [1800x1169](design/studio/piano-roll-stage-1800x1169.png) · [1800x1040](design/studio/piano-roll-stage-1800x1040.png) · [1440x900](design/studio/piano-roll-stage-1440x900.png) |
| Arpeggiator | [1800x1169](design/studio/arpeggiator-light-1800x1169.png) · [1800x1040](design/studio/arpeggiator-light-1800x1040.png) · [1440x900](design/studio/arpeggiator-light-1440x900.png) | [1800x1169](design/studio/arpeggiator-dark-1800x1169.png) · [1800x1040](design/studio/arpeggiator-dark-1800x1040.png) · [1440x900](design/studio/arpeggiator-dark-1440x900.png) | [1800x1169](design/studio/arpeggiator-stage-1800x1169.png) · [1800x1040](design/studio/arpeggiator-stage-1800x1040.png) · [1440x900](design/studio/arpeggiator-stage-1440x900.png) |
| Keyboard | [1800x1169](design/studio/keyboard-light-1800x1169.png) · [1800x1040](design/studio/keyboard-light-1800x1040.png) · [1440x900](design/studio/keyboard-light-1440x900.png) | [1800x1169](design/studio/keyboard-dark-1800x1169.png) · [1800x1040](design/studio/keyboard-dark-1800x1040.png) · [1440x900](design/studio/keyboard-dark-1440x900.png) | [1800x1169](design/studio/keyboard-stage-1800x1169.png) · [1800x1040](design/studio/keyboard-stage-1800x1040.png) · [1440x900](design/studio/keyboard-stage-1440x900.png) |
| Library and mixer open | [1800x1169](design/studio/library-mixer-light-1800x1169.png) · [1800x1040](design/studio/library-mixer-light-1800x1040.png) · [1440x900](design/studio/library-mixer-light-1440x900.png) | [1800x1169](design/studio/library-mixer-dark-1800x1169.png) · [1800x1040](design/studio/library-mixer-dark-1800x1040.png) · [1440x900](design/studio/library-mixer-dark-1440x900.png) | [1800x1169](design/studio/library-mixer-stage-1800x1169.png) · [1800x1040](design/studio/library-mixer-stage-1800x1040.png) · [1440x900](design/studio/library-mixer-stage-1440x900.png) |

The same spec photographs the design system's matching templates (v2.0.0, `0ae066a`) at 1800x1040, light and dark
(the templates have no stage theme), with the self-hosted Fraunces and Inter and no network. The CoachSteff mark
beside the signature and the logo images are hidden before each capture: no CoachSteff logo enters this repository.
The templates' lucide icons stay.

| Template | Light | Dark | The studio screen it matches |
|---|---|---|---|
| `templates/canvas-studio.html`, the main one | [light](design/templates/canvas-studio-light.png) | [dark](design/templates/canvas-studio-dark.png) | every canvas view above, Code first |
| `templates/library.html` | [light](design/templates/library-light.png) | [dark](design/templates/library-dark.png) | Library and mixer open (the library is a column, not a page) |
| `templates/settings.html` | [light](design/templates/settings-light.png) | [dark](design/templates/settings-dark.png) | none: the studio has no Settings screen; the About dialog stands in for Info > About |

Side by side, the differences the shell list above does not already cover. None was fixed in this pass: each is
either the studio's own decision or a change of type or colour that is not safe the evening before the demo.

10. **Type.** The templates set titles in Fraunces and text in Inter; the studio names both but never loads them, so
    it shows Iowan Old Style and the system font (B-247).
11. **The canvas is a card with a header**, its title and the view switcher in it, inside the padded view. The
    template's canvas is the view itself, a dotted stage with floating tools, and its one primary action is a pill
    at the bottom centre. The studio's one primary, Play, sits at the top left of the canvas in the Play row
    (B-214), where the performer's eye and hand already are, and keeps its rounded-rectangle shape.
12. **Panel headers** carry a Fraunces title at 16 px (14 px dense) on a header sized by its content. The
    template's panel head is as tall as the top bar, with an Inter title and an accent icon.
13. **Controls are comfort size in the chrome**, 32 px with 14 px text, where the template's app density uses small
    buttons with 12 px text. The studio's "Dense mode" above decides density per panel.
14. **Pressed toggles and the checked view segment are filled with ink**; the template draws a pressed segment as a
    raised surface on a tint and a pressed chip as a blue tint. Those are colour choices the studio already made
    (the contrast check gates them), so rule 12 keeps them.
15. **The status bar's About and Source on GitHub read as blue links**; the template's status items are soft ink.
    They are links, and the accent is the colour of a link.
16. **The library column has bordered action buttons** (New song, New project, Rename, Delete) and a line naming
    the open song, where the template's sidebar has one quiet create item and a `…` menu per document. The template's
    library page (folder tiles, rows with a bulk bar) has no counterpart: the studio's songs live in the column.
17. **There is no Agent panel** beside the canvas until the agent chat is built (B-210), where the template shows its
    assistant.

## Type, space, shape and motion

Everything else is CS-Workx unchanged: Fraunces for screen and panel titles (`--font-display`), Inter for the rest
(`--font-body`), the 4 px spacing grid, `--radius-lg` cards, 1 px hairlines, soft warm shadows, 180 ms with
`--ease`, nothing bounces, and no motion under `prefers-reduced-motion`. Numbers in meters, faders and the transport
use tabular figures. The status bar carries "Designed by CoachSteff", bottom right (PRD, section 6).

## Contrast check

`node scripts/design-check.mjs` checks, in all three themes: body and secondary text, links, success and error on
every ground; text on the accent and on the accent tint; pressed toggles; text on all eight clip tints; the CLIP lamp
labels (all 4.5:1); and the faint ink, playhead and focus edge, slider thumb, eight track stripes and four meter
colours (all 3:1). The CS-Workx brand pairs are listed as accepted by Steff with their ratios, not gated (see above). It uses the same WCAG 2 formula as `designed-by-coachsteff/scripts/check.mjs`. That script reads only
its own repository's files, so it cannot check Creamymusic's tokens; the equivalent lives in this repository. When
the design system is on the machine (default `~/Developer/designed-by-coachsteff`, or `CSWORKX_DS`), the check also
confirms every recorded CS-Workx value still matches the master, so drift there shows up here.
