# Creamymusic design spec

*B-014, 12 December 2026; brand rules revised under B-064 and the accent changed to `#0088FF` (light) and `#0091FF` (dark) under B-066 the same day. Status: three choices open for Steff (see the brand rules below).*

This spec sets the look of Creamymusic: its themes, its two densities, its code font, its track colours and its
meters. Every value is derived from the CS-Workx design tokens (`CS-Workx/ui-design-system`, `tokens/variables.css`), except the
accent blue and its two shades, which are Creamymusic's own (B-066, see "The accent" below).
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
| [`docs/design/brand-options.html`](design/brand-options.html), [`brand-options.png`](design/brand-options.png) | B-064, redone for `#0088FF` and `#0091FF` in B-066: the CS-Workx brand rules that cannot pass AA, and the options for each |
| [`docs/design/contrast.txt`](design/contrast.txt) | the saved output of the check |

Run `node scripts/design-check.mjs` after any change. `--table` prints the token table below and `--css` prints the
theme blocks for the specimen, so neither is typed by hand.

## Notebook, not a cockpit, and still a DAW

The CS-Workx language says a screen should feel like a well-made notebook, not a cockpit. A mixer, a piano roll and
a timeline are cockpits by nature: many small controls, many colours, everything visible at once. Creamymusic needs
both, so the resolution is a rule about *where* density and colour may live, not a compromise in between.

**The frame is a notebook; the data inside a panel may be a cockpit.** Concretely:

1. **Notebook is the default.** A new session opens with the code editor and the agent chat only, in comfort
   density: 14 px text, 16 px panel padding, Fraunces titles, one blue thing to click (Play). The DAW panels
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
| `--cm-accent` | the one accent: primary fill, focus ring, selection | `--color-signature` (Creamymusic value) | `#0088FF` | `#0091FF` | `#0091FF` |
| `--cm-accent-soft` | sounding-token highlight, callouts | `--color-signature-soft` (Creamymusic value) | `#E6F3FF` | `#253A4B` | `#253A4B` |
| `--cm-on-accent` | text on the accent fill (B-064 option 1A, pending Steff) | `--color-on-sunflower` | `#1B1A17` | `#1B1A17` | `#1B1A17` |
| `--cm-link` | link text on page, chrome and raised grounds (B-066 option 3A, pending Steff) | `--color-ink` | `#1B1A17` | `#FBF9F6` | `#FBF9F6` |
| `--cm-link-card` | link text on cards (--cm-surface) | `--color-ink` | `#1B1A17` | `#FBF9F6` | `#FBF9F6` |
| `--cm-link-mark` | link underline (decorative; the underline, not its colour, marks the link) | `--color-signature` (Creamymusic value) | `#0088FF` | `#0091FF` | `#0091FF` |
| `--cm-playhead` | playhead and focus edge (dark is ink: B-066, the dark blue is 2.87:1 on cards) | light `--color-ink`; dark `--color-ink`; stage `--color-signature` (Creamymusic value) | `#1B1A17` | `#FBF9F6` | `#0091FF` |
| `--cm-success` | success text, code strings | `--color-success` | `#1F6B47` | `#7FD1A2` | `#7FD1A2` |
| `--cm-error` | error text | `--color-error` | `#A62B2B` | `#FF9A9A` | `#FF9A9A` |
| `--cm-track-1` | track colour 1 | light `--color-crimson`; dark `--color-crimson` + 45% `--color-paper` (light); stage `--color-crimson` + 25% `--color-paper` (light) | `#A61C38` | `#CC7F8E` | `#BB5368` |
| `--cm-track-2` | track colour 2 | light `--color-orange` + 20% `--color-ink` (light); dark `--color-orange`; stage `--color-orange` | `#C8671F` | `#F37A21` | `#F37A21` |
| `--cm-track-3` | track colour 3 | light `--color-sunflower` + 45% `--color-ink` (light); dark `--color-sunflower`; stage `--color-sunflower` | `#987C0B` | `#FFCC01` | `#FFCC01` |
| `--cm-track-4` | track colour 4 | light `--color-lime` + 35% `--color-ink` (light); dark `--color-lime`; stage `--color-lime` | `#7B9009` | `#AED002` | `#AED002` |
| `--cm-track-5` | track colour 5 | light `--color-leaf` + 10% `--color-ink` (light); dark `--color-leaf` + 5% `--color-paper` (light); stage `--color-leaf` | `#5E912C` | `#6DA338` | `#659E2E` |
| `--cm-track-6` | track colour 6 | light `--color-leaf` + 50% `--color-signature` (Creamymusic value); dark (`--color-leaf` + 50% `--color-signature` (Creamymusic value)) + 10% `--color-paper` (light); stage `--color-leaf` + 50% `--color-signature` (Creamymusic value) | `#339397` | `#47A2A1` | `#339897` |
| `--cm-track-7` | track colour 7 | light `--color-signature` (Creamymusic value) + 50% `--color-purple`; dark (`--color-signature` (Creamymusic value) + 50% `--color-purple`) + 35% `--color-paper` (light); stage (`--color-signature` (Creamymusic value) + 50% `--color-purple`) + 15% `--color-paper` (light) | `#3F44FF` | `#8187FC` | `#5B63FE` |
| `--cm-track-8` | track colour 8 | light `--color-purple`; dark `--color-purple` + 50% `--color-paper` (light); stage `--color-purple` + 25% `--color-paper` (light) | `#7E00FF` | `#BD7DFB` | `#9D3EFD` |
| `--cm-meter-well` | meter trough, same in every theme | `--color-on-sunflower` | `#1B1A17` | `#1B1A17` | `#1B1A17` |
| `--cm-meter-safe` | level below -12 dBFS | `--color-leaf` | `#659E2E` | `#659E2E` | `#659E2E` |
| `--cm-meter-warn` | level -12 to -3 dBFS | `--color-sunflower` | `#FFCC01` | `#FFCC01` | `#FFCC01` |
| `--cm-meter-hot` | level above -3 dBFS and the clip lamp | `--color-crimson` + 15% `--color-paper` (light) | `#B33D55` | `#B33D55` | `#B33D55` |
| `--cm-meter-peak` | peak-hold line | `--color-paper` (light) | `#FBF9F6` | `#FBF9F6` | `#FBF9F6` |

### The accent: `#0088FF` in light, `#0091FF` in dark (B-066)

**Decision (Steff, 12 December 2026): the accent is `#0088FF` in light mode and `#0091FF` in dark mode**, in place of
the CS-Workx signature blue. Stage-dark takes the dark value: it is a dark theme, and nothing in this spec argues for
a third blue. This is a Creamymusic value only; the CS-Workx design system keeps its own blue and is not touched. In
`tokens.json` the accent and its two shades sit under `override`, per mode, so they replace the CS-Workx
`--color-signature` family wherever a formula names it, and the master comparison in section [1] of the check no
longer covers them. The table above marks them "(Creamymusic value)".

The two shades are recomputed per mode from the new accent, with the mix that best reproduces the CS-Workx shade from
the CS-Workx blue, rounded to 5% steps:

| Shade | Formula | Light | Dark and stage-dark | Used for |
|---|---|---|---|---|
| `--color-signature` | the accent | `#0088FF` | `#0091FF` | `--cm-accent`, `--cm-link-mark`, stage `--cm-playhead`, tracks 6 and 7 |
| `--color-signature-strong` | signature + 20% light `--color-ink` | `#0572D1` | `#0579D1` | hover shade; options 1B and 2B |
| `--color-signature-soft` | light: signature + 90% light `--color-surface`; dark: signature + 85% dark `--color-paper-alt` | `#E6F3FF` | `#253A4B` | `--cm-accent-soft` |

Tracks 6 and 7 mix in the accent, so their lightness steps were redone by the track rule below: in light both now
need no ink at all (track 6 was 20%); in dark track 6 takes 10% light paper (was 0%) and track 7 35% (was 30%); in
stage-dark track 7 takes 15% (was 5%).

**What the new blues change, plainly.** Both are darker than the CS-Workx blue, which cuts both ways:

1. **White on the fill now passes 3:1, but not 4.5:1.** White on `#0088FF` is 3.52:1 and on `#0091FF` 3.23:1. That is
   enough for large text and for the button shape itself, not for the 12 px button labels the app uses. See rule 1.
2. **Blue body text fails on light and dark grounds alike.** `#0088FF` reaches 3.35:1 on the light paper and 2.96:1
   on paper-alt; `#0091FF` reaches 3.57:1 on the dark page and 2.87:1 on dark cards. Blue link text in dark, which
   B-064 restored, now fails on every dark ground and passes only on the stage-dark page and chrome. See rules 2
   and 3.
3. **The dark playhead and focus edge are now ink, not blue.** `#0091FF` on the dark card is 2.87:1, under the 3:1 a
   focus indicator needs, so `--cm-playhead` in dark is `--color-ink`, as it already was in light. In stage-dark the
   blue passes on every ground it marks (5.21:1, 5.93:1, 4.38:1) and stays.

The computed ratio of the accent on every ground it is used on:

| Accent as | on | Ratio | Needs | Verdict |
|---|---|---|---|---|
| light fill `#0088FF`, under ink `#1B1A17` (`--cm-on-accent`) | the fill | 4.94:1 | 4.5 | passes |
| dark fill `#0091FF`, under ink | the fill | 5.38:1 | 4.5 | passes |
| light fill, under white | the fill | 3.52:1 | 4.5 | large text and UI only (rule 1) |
| dark fill, under white | the fill | 3.23:1 | 4.5 | large text and UI only (rule 1) |
| `#0088FF` underline, eyebrow bar, focus ring | light paper `#FBF9F6` | 3.35:1 | 3 | passes as a mark; fails 4.5 for text |
| `#0088FF` underline | light paper-alt `#F0EBE2` | 2.96:1 | decorative | reported; the underline, not its colour, marks the link |
| `#0088FF` underline, focus ring | white `#FFFFFF` | 3.52:1 | 3 | passes as a mark; fails 4.5 for text |
| `#0091FF` underline, focus ring | dark paper `#393939` | 3.57:1 | 3 | passes as a mark; fails 4.5 for text |
| `#0091FF` underline | dark chrome `#2B2B2B` | 4.38:1 | 3 | passes as a mark; fails 4.5 for text |
| `#0091FF` underline | dark raised `#424242` | 3.11:1 | 3 | passes as a mark; fails 4.5 for text |
| `#0091FF` underline | dark card `#474747` | 2.87:1 | decorative | reported; too low for the playhead, hence ink there |
| `#0091FF` playhead, focus edge, underline | stage page `#1D1D1D` | 5.21:1 | 3 | passes, also as text |
| `#0091FF` playhead, focus edge, underline | stage chrome `#0F0F0F` | 5.93:1 | 3 | passes, also as text |
| `#0091FF` playhead, focus edge, underline | stage card `#2B2B2B` | 4.38:1 | 3 | passes as a mark; fails 4.5 for text |
| `#0091FF` underline | stage raised `#393939` | 3.57:1 | 3 | passes as a mark; fails 4.5 for text |
| `#0088FF` inset bar (option 1C) | ink `#1B1A17` | 4.94:1 | 3 | passes |

These rows come from sections [2] and [2b] of the check.

### The CS-Workx brand rules: what is kept, and what cannot be (B-064, redone in B-066)

Creamymusic must pass WCAG AA and axe with no violations (PRD, section 6). Steff chose to keep the CS-Workx brand
rules and find compliant ways to honour them (12 December 2026). Each rule below is either restored in a form that
passes, or shown by its computed ratio to be impossible, with at most three compliant options that stay closest to
the brand look. B-066 redid every ratio and every option for `#0088FF` and `#0091FF`. The ratios come from
`node scripts/design-check.mjs`, section [2b], which also checks that this file and
[`brand-options.html`](design/brand-options.html) quote them. The options are shown side by side in
[`brand-options.html`](design/brand-options.html) and [`brand-options.png`](design/brand-options.png).

**One pattern runs through the options.** The new hover shade, `--color-signature-strong`, is dark enough to carry
white labels (4.85:1 light, 4.50:1 dark) and blue text on the light paper and white (4.61:1, 4.85:1), but not on
paper-alt (4.08:1). A blue that passes as text on every light ground would be a new shade, about `#0867B9`
(signature + 30% ink, 4.84:1 on paper-alt); it is a clear blue, far from the teal `#0A6E8F` Steff retired on 9 October
2026. In dark the reverse holds: a blue that passes as text on every dark ground is a new, lighter shade, about
`#71C0FB`, as light as the CS-Workx blue Creamymusic just left. The recommended options keep the accent itself and
change what sits on it or beside it; none of them adds a shade.

#### 1. White text on the accent fill: passes 3:1, not 4.5:1

| Pair | Ratio | Verdict |
|---|---|---|
| white on the light fill `#0088FF` | 3.52:1 | large text (24 px, or 18.7 px bold) and UI only; app buttons use 12 px labels, so it fails there |
| white on the dark fill `#0091FF` | 3.23:1 | the same |

Options:

| Option | What changes | Ratio | Brand cost |
|---|---|---|---|
| **1A, recommended** | the fill stays the accent; the label is `--color-on-sunflower` ink `#1B1A17` | 4.94:1 light, 5.38:1 dark | the blue button looks identical from across the room; only the label turns dark. The light margin is slim |
| 1B | white label on the hover shade `--color-signature-strong` as the resting fill | 4.85:1 light (`#0572D1`), 4.50:1 dark (`#0579D1`) | keeps the CS-Workx white label and needs no new shade, but the fill is a darker blue than the accent, hover needs yet another, darker shade, and the dark ratio sits exactly on the 4.5:1 line |
| 1C | white label on an ink fill, with a 3 px accent inset bar, as on the active nav item | 17.40:1, bar 4.94:1 | the primary button turns dark; blue becomes a marker, not a fill |

The specimen uses 1A until Steff chooses (`--cm-on-accent`).

#### 2. Blue text on light grounds: cannot pass

| Pair | Ratio | Verdict |
|---|---|---|
| `#0088FF` text on light `--color-paper` | 3.35:1 | large text only |
| `#0088FF` text on light `--color-paper-alt` | 2.96:1 | fails, below 3:1 |
| `#0088FF` text on white `--color-surface` | 3.52:1 | large text only |

Options:

| Option | What changes | Ratio | Brand cost |
|---|---|---|---|
| **2A, recommended for links** | link text is ink, underlined 2 px in `#0088FF` (`--cm-link-mark`) | 16.56:1 on paper, 14.66:1 on paper-alt; the underline is 3.35:1 on paper and 2.96:1 on paper-alt | the blue stays on every link as its underline; the underline, not its colour, marks the link (WCAG 1.4.1) |
| 2B | blue text in the hover shade `#0572D1` on paper and white; none on paper-alt | 4.61:1 on paper, 4.85:1 on white; 4.08:1 on paper-alt, which fails, so sidebars and rows keep ink | no new shade, and links really are blue, but a link turns ink when it sits on paper-alt |
| **2C, recommended for eyebrows and badges** | eyebrows in `--color-ink-soft` with a 16 x 3 px accent bar before them (the CS-Workx SigRule, small); badges ink on `--color-signature-soft` `#E6F3FF` | 8.09:1 eyebrow, 15.44:1 badge | blue stays as a mark beside the words rather than in them |

The specimen uses 2A for links and 2C for eyebrows and badges.

#### 3. Blue links in dark and stage-dark: fail on every dark ground

CS-Workx dark links are blue, and B-064 restored them. With `#0091FF` that restoration no longer holds anywhere in
dark:

| Pair | Ratio | Verdict |
|---|---|---|
| `#0091FF` link on dark `--color-paper` (the page) | 3.57:1 | fails for text |
| `#0091FF` link on dark `--color-paper-alt` (panel chrome) | 4.38:1 | fails for text |
| `#0091FF` link on dark `--surface-raised` (menus, dialogs) | 3.11:1 | fails for text |
| `#0091FF` link on dark `--color-surface` (cards) | 2.87:1 | fails, below 3:1 |
| `#0091FF` link on the stage-dark page `#1D1D1D` | 5.21:1 | passes |
| `#0091FF` link on stage-dark chrome `#0F0F0F` | 5.93:1 | passes |
| `#0091FF` link on stage-dark cards `#2B2B2B` | 4.38:1 | fails for text |
| `#0091FF` link on stage-dark raised `#393939` | 3.57:1 | fails for text |

Options:

| Option | What changes | Ratio | Brand cost |
|---|---|---|---|
| **3A, recommended** | in dark and stage-dark, link text is ink with the `#0091FF` underline on every ground, the same rule as in light (2A) | 10.99:1 on the dark page, 8.84:1 on cards; underline 3.57:1 on the page, 3.11:1 raised, 2.87:1 on cards (decorative there) | one link rule in every theme; blue stays as the underline. **Reverses B-064's blue link text in dark**, which the new blue forces |
| 3B | links in `--color-signature` + 45% light `--color-paper` = `#71C0FB` on every dark ground | 5.85:1 page, 7.17:1 chrome, 4.71:1 cards, 5.09:1 raised | **a new shade outside the token ramp**, as light as the CS-Workx blue Creamymusic just left, so dark links would undo the switch in effect |
| 3C | blue link text kept only on the stage-dark page and chrome, ink with the blue underline everywhere else | 5.21:1, 5.93:1 | no new shade, but blue text survives on two grounds of one theme only, and needs one more token |

The specimen uses 3A: `--cm-link` and `--cm-link-card` are ink in every theme until Steff chooses.

#### History

Until 12 December 2026 the accent was the CS-Workx signature blue `#00BFFF`. B-066 first replaced it with
`#24A0ED` (Steff, 12 December 2026), then, the same day and before that was committed, with `#0088FF` in light and
`#0091FF` in dark (Steff, 12 December 2026). Every ratio and option above is for the last pair; the `#00BFFF`
numbers are in git history (commit `375208a`).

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
| `--cm-text-code` | 14 px comfort, 12 px dense | `--text-sm`; dense `--text-xs` |
| `--cm-leading-code` | 1.6 comfort, 1.35 dense | `--leading-body`; dense `--leading-snug` |

Code uses one hue beyond the neutrals. Keywords are `--cm-fg` at `--weight-semibold`; comments are `--cm-fg-soft`
in italic; strings are `--cm-success`; line numbers are `--cm-fg-soft`. The token that is sounding now (B-019) gets
`--cm-accent-soft` behind it and a 2 px `--cm-playhead` underline (ink in light and dark, blue in stage-dark).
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

## Type, space, shape and motion

Everything else is CS-Workx unchanged: Fraunces for screen and panel titles (`--font-display`), Inter for the rest
(`--font-body`), the 4 px spacing grid, `--radius-lg` cards, 1 px hairlines, soft warm shadows, 180 ms with
`--ease`, nothing bounces, and no motion under `prefers-reduced-motion`. Numbers in meters, faders and the transport
use tabular figures. The footer and Settings > About carry "Designed by CoachSteff" (PRD, section 6).

## Contrast check

`node scripts/design-check.mjs` checks, in all three themes: body and secondary text, links, success and error on
every ground; text on the accent and on the accent tint; pressed toggles; text on all eight clip tints; the CLIP lamp
labels (all 4.5:1); and the faint ink, playhead and focus edge, slider thumb, eight track stripes and four meter
colours (all 3:1). Section [2b] reports each CS-Workx brand rule as written and gates each B-064/B-066 option (see above). It uses the same WCAG 2 formula as `ui-design-system/scripts/check.mjs`. That script reads only
its own repository's files, so it cannot check Creamymusic's tokens; the equivalent lives in this repository. When
the design system is on the machine (default `~/Developer/ui-design-system`, or `CSWORKX_DS`), the check also
confirms every recorded CS-Workx value still matches the master, so drift there shows up here. The accent family
under `override` is Creamymusic's own and is not compared (B-066).
