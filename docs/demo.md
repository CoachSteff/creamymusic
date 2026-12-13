# Creamymusic demo script

*B-209, written 13 December 2026 for the showcase on Monday 14 December; B-213 moved it onto the starter song;
B-219 checked it against the studio as merged (B-210 to B-216 and B-218); B-249 moved it onto the design system's
shell (the canvas-studio template). About 6 minutes, 11 steps.*

The story: a first visit opens a small song, **First Groove**, that already fills every view. You play its beat,
add to it in code and in a step grid, change its melody in a piano roll, play along on a keyboard, hear the whole
song in the arrangement, and mix it. Every view edits the same code, and the code is always the truth. The agent
chat is not in the studio yet: the Assistant rail on the far right says what it will do (see "Left out" at the end).

`e2e/demo-path.pw.ts` walks every step below, one test step each, from a cold load (empty storage) on the demo
screen, 1800x1040 at devicePixelRatio 2, muted, in Chromium, Firefox and WebKit, and checks what the audience sees
and hears, with no console or page error (B-219). "Fragile" notes what went wrong or nearly did.

## Before the audience arrives

1. Use desktop Chrome on the MacBook Pro's own screen, the window at about **1800x1040** (or full screen,
   1800x1169). That is the size the walk is tested at: nothing is cut off and the page does not scroll.
2. Open the studio in a fresh window with empty storage (a new Chrome profile, or DevTools > Application > Clear
   site data), so it opens exactly as below: the song **First Groove** in the project **My songs**, with the tabs
   **Beat**, **Bass**, **Melody**, **Chords** and **Arrangement**, Beat open, 120 BPM.
3. Pick the theme now, with the three icons at the top right: Light (sun), Dark (moon) or Stage (screen), the dark
   performance look. Step 10 switches to Stage live instead.
4. Turn the speakers up and test them with Play and Stop once; then clear site data again for a true cold open.
   Any edit is stored, so a reload after an edit opens the edited song, not a fresh one.
5. Keep the sidebar open (Cmd+B folds it and back), and open no panels: every rail on the right closed.

## The demo

### 1. Cold open (30 s)

- **Do:** show the studio as it loaded.
- **Audience sees:** Creamymusic at the top left, with **+ New song**, **Projects**, the views (Code, Arrange, Step
  grid, Piano roll, Arpeggiator, Keyboard) and First Groove under Recent; the song's name at the top, "120 BPM ·
  5 parts"; the **Code** view in the middle with the Beat tab:
  `"bd bd bd bd, ~ hh ~ hh ~ hh ~ hh, ~ sd ~ sd"`; the tabs Beat, Bass, Melody, Chords and Arrangement above it;
  Play, Stop, the status "Stopped · Samples loaded", and the tempo, 120 BPM; the rails on the right (Step grid,
  Piano roll, Arpeggiator, Keyboard, Mixer, Assistant); "Audio stopped" in the status bar.
- **Say:** one line of code is a bar of music. The commas stack three layers that play together: four bass drums,
  a hi-hat between them, a snare on beats 2 and 4. The other tabs hold the rest of the song.
- **Note:** the Assistant rail opens a panel that says what the assistant will do; the chat itself is not in the
  studio yet. Say the agent comes later if asked.

### 2. First sound (20 s)

- **Do:** click **Play**.
- **Audience hears:** the beat, at once: the first sound comes about 0.15 s after the click (the median of 5 cold
  loads of the production build in Chrome was 134 to 168 ms over six runs; `e2e/demo-path.pw.ts`, B-219).
- **Audience sees:** Play looks pressed, the status says "Playing" and the status bar "Audio running"; the tokens that sound are underlined in the
  code as they play.

### 3. Live coding: add a layer (45 s)

- **Do:** click at the end of the code, just before the closing `"`, and type `, ~ ~ ~ oh`. Then press
  **Cmd+Enter**.
- **Audience hears:** nothing changes while you type; on Cmd+Enter an open hi-hat joins on beat 4.
- **Audience sees:** while you type, "Edited: Cmd+Enter to hear it" beside Stop; after Cmd+Enter the note goes and
  the code reads `"bd bd bd bd, ~ hh ~ hh ~ hh ~ hh, ~ sd ~ sd, ~ ~ ~ oh"`: a fourth layer.
- **Fragile:** a typo such as a missing `]` shows a red message under the editor on Cmd+Enter and the old beat
  plays on: fix it and press Cmd+Enter again.

### 4. Code to grid (40 s)

- **Do:** click **Step grid** in the sidebar. Click the empty cell of row **hh**, step **7**.
- **Audience hears:** a quick run of three hi-hats at the end of the bar.
- **Audience sees:** rows bd, hh, sd and oh over eight steps; the bd, sd and oh rows have four wider steps each,
  the hh row eight. The cell turns dark.
- **Fragile:** click the switcher, not Cmd+3 (Chrome may take Cmd+1..8 for its own tabs; F-33).

### 5. Grid to code, and back (40 s)

- **Do:** click **Code**. Show that the grid rewrote the code: `~ hh ~ hh ~ hh hh hh`. Click just before the
  closing `"`, type `, ~ cp ~ cp`, press **Cmd+Enter**, then click **Step grid** again.
- **Audience hears:** a clap joins the snare on beats 2 and 4.
- **Audience sees:** a new grid row, **cp**, with steps 2 and 4 filled. Two-way: the grid writes the code, the code
  draws the grid.
- **Fragile:** do **not** add a second layer of a sound that is already there with another step count, such as
  `, hh*16`: the grid turns read-only and shows only a one-line reason (F-09). `cp` is safe.

### 6. The melody in the piano roll (60 s)

- **Do:** click the **Melody** tab above the grid, then **Piano roll** in the sidebar. Click **Play** (Play
  plays the open tab; beside Stop, "Another tab is playing" says so until then). Click the empty cell of **d5** at
  step **16** (top right, where the melody rests).
- **Audience hears:** the melody alone; then it gains a last note that leads back to the first.
- **Audience sees:** notes by pitch and step, long notes as longer bars; the new note appears; under the roll
  "Added d5, step 16.". Back in Code the Melody tab ends `bb4 d5"`.
- **Fragile:** the tab strip shows in every view (B-227), so there is no need to go back to Code to switch tabs.
  The roll names the black keys as the code writes them, so the Melody's rows read `eb5` and `bb4` (B-235).

### 7. Play it on the keyboard (40 s)

- **Do:** click **Keyboard** in the sidebar. Under Instrument choose **Bass guitar (flbass)**. Click **C4**, then type
  **A E F G** on the computer keyboard.
- **Audience hears:** a bass note for the click, then one per key, an octave lower (C, E-flat, F, G: the song's
  key), over the playing melody.
- **Audience sees:** keys light up as they sound.
- **Fragile:** the computer keys play only while the keyboard has the focus: click a key first. Do not press
  "Connect MIDI input" unless a controller is plugged in and was tested: Chrome then asks for MIDI permission.

### 8. The whole song (60 s)

- **Do:** click **Arrange** in the sidebar. It shows the Melody tab, a pattern, as read only: click
  **Open Arrangement** beside New arrangement (or the **Arrangement** tab above it). Click **Play**.
- **Audience hears:** the beat alone for two bars, the bass and the chords join at bar 3, the melody at bar 5; it
  loops after bar 8. Every edit made so far, the open hi-hat, the clap and the new melody note, is in it.
- **Audience sees:** four tracks with the clips Beat, Bass, Chords and Melody, and a playhead moving across the
  bars.
- **Do, then:** click the **Melody** clip and press **Alt+Left** twice. The melody now comes in at bar 3.
- **Fragile:** do not click **New arrangement**: it opens another empty arrangement tab (F-28). The tracks read
  "Track 1" to "Track 4", not the names of what they play (F-31). Alt+Left moves the clip only in Chrome and
  Firefox: Safari does not give a clicked clip the keys.

### 9. Mix it (50 s)

- **Do:** click the **Mixer** rail on the right; the panel opens beside the canvas. Click **Mute** on **Track 2**. Drag Track 4's **Level**
  fader down and up.
- **Audience hears:** the bass drops out; the melody gets quieter and louder.
- **Audience sees:** one channel strip per track, each with Level, Pan and live meters; in Code the arrangement
  now reads `^track(^clip(t2,2,6))^mute`, and the fader adds `^gain(...)` to the melody's track. The mixer writes
  code too.
- **Fragile:** click **Mute** again to bring the bass back; the code returns exactly to what it was.

### 10. Stage theme (15 s)

- **Do:** while it plays, click the Stage icon (the screen) in the theme switch at the top right (skip if you
  started in Stage).
- **Audience sees:** the whole studio goes dark charcoal, same layout: the performance look.

### 11. Close (20 s)

- **Do:** click **Stop**. Click **Settings** at the bottom of the sidebar, then **Close**.
- **Audience sees:** Settings, with About Creamymusic: "An agent-first algorithmic music workstation", MIT,
  free and open source, with the GitHub
  link; under "This browser", what this browser can do (MIDI, saving, offline, audio) in plain words.
- **Note:** Settings opens centred (B-215). For a moment "This browser" reads "Checking what this browser can do…".

## Left out, and why

- **The agent.** The studio's agent chat is not built (B-210): the Assistant panel only says what it will do. Do
  not demo it.
- **Show MIDI outputs**, in Settings under "This browser". Without a MIDI permission it says "MIDI could not start."
  (F-25).
- **Opening every panel at once.** It works (B-215 keeps Play and Stop in view), but on the demo screen each
  panel gets small and the story is lost.
- **The arpeggiator.** It works, and the Chords tab opens in it (the Chords tab, then Arpeggiator), but it adds a
  minute without adding a new idea. Show it only if there is time.

## If something goes wrong

- **Silence after Play:** check the status. "Loading samples" means drums play as synths for a moment; it still
  sounds. If nothing sounds at all, check the system output and the volume, then Stop and Play.
- **A red message under the code:** the code does not parse; the old pattern keeps playing. Undo (Cmd+Z) and
  press Cmd+Enter.
- **A view says "Read only":** its reason is written next to it. Go back to Code, undo the last edit, Cmd+Enter.
- **Lost:** Stop, click Code. The code is always the whole truth.
