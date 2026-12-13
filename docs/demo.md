# Creamymusic demo script

*B-209, written 13 December 2026 for the showcase on Monday 14 December. About 6 minutes, 11 steps.*

The story: you write a beat in code, see it as a step grid, play a melody in a piano roll and on a keyboard, mix
it, and lay it out on a timeline. Every view edits the same code, and the code is always the truth. The agent
chat is not in the studio yet, so the agent is not shown (see "Left out" at the end).

Every step was walked in muted headless Chromium from a cold load (empty storage), at 1920x1080 in Light and at
1280x720 in Stage, with no console or page error. "Fragile" notes what went wrong or nearly did.

## Before the audience arrives

1. Use desktop Chrome at **1920x1080 or 1440x900**. At 1280x720 the mixer, the piano roll and the keyboard are cut
   off at the bottom of their panels.
2. Open the studio in a fresh window with empty storage (a new Chrome profile, or DevTools > Application > Clear
   site data), so it opens exactly as below: one song, one tab, the code `"bd hh sd hh"`, 120 BPM.
3. Pick the theme now, from **Theme** at the top right: Stage reads best on a projector. Step 10 can switch it live
   instead.
4. Turn the speakers up and test them with Play and Stop once; then clear site data again for a true cold open.
5. Close the library column if it is open (Cmd+B), and open no panels.

## The demo

### 1. Cold open (30 s)

- **Do:** show the studio as it loaded.
- **Audience sees:** Creamymusic at the top; the **Code** view in the middle with `"bd hh sd hh"`; Play, Stop,
  the status "Stopped · Samples loaded", and the tempo, 120 BPM; the view switcher (Code, Arrange, Step grid,
  Piano roll, Arpeggiator, Keyboard) at the top right of the canvas.
- **Say:** one line of code is a bar of music: bass drum, hi-hat, snare, hi-hat.
- **Fragile:** the Agent column on the right says "The agent chat is not built yet." and lists browser
  capabilities. Do not point at it; say the agent comes later if asked (findings F-01, F-02).

### 2. First sound (20 s)

- **Do:** click **Play**.
- **Audience hears:** the four-step beat, at once (first sound about 0.2 s after the click, measured).
- **Audience sees:** the status says "Playing"; the token that sounds is underlined in the code as it plays.
- **Fragile:** Play itself does not change look while playing (F-07); point at the moving underline instead.

### 3. Live coding: add a layer (45 s)

- **Do:** click at the end of the code, just before the closing `"`, and type `, ~ cp ~ cp`. Then press
  **Cmd+Enter**.
- **Audience hears:** nothing changes while you type; on Cmd+Enter a clap joins on beats 2 and 4.
- **Audience sees:** `"bd hh sd hh, ~ cp ~ cp"`; the comma stacks two layers that play together.
- **Fragile:** typed code is only heard after Cmd+Enter, and nothing on screen says so (F-08). Say "Cmd+Enter
  sends it". The status hint says Ctrl+Enter; on a Mac, Cmd+Enter works too (F-06). A typo such as a missing `]`
  shows a red message under the editor on Cmd+Enter and the old beat plays on: fix it and press Cmd+Enter again.

### 4. Code to grid (40 s)

- **Do:** click **Step grid** in the view switcher. Click the empty cell of row **bd**, step **3**.
- **Audience hears:** a second bass drum on step 3.
- **Audience sees:** rows bd, hh, sd and cp, four steps each; the cell turns dark.
- **Fragile:** click the switcher, not Cmd+3 (Chrome may take Cmd+1..8 for its own tabs; F-33). Cmd+Enter does
  not work in this view; use the Play and Stop buttons outside the code view (F-05).

### 5. Grid to code, and back (40 s)

- **Do:** click **Code**. Show that the grid rewrote the code: `"bd hh sd hh, ~ cp bd cp"`. Click just before the
  closing `"`, type `, ~ ~ ~ oh`, press **Cmd+Enter**, then click **Step grid** again.
- **Audience hears:** an open hi-hat on step 4.
- **Audience sees:** a new grid row, **oh**, with step 4 filled. Two-way: the grid writes the code, the code
  draws the grid.
- **Fragile:** do **not** add a second layer of a sound that is already there with another step count, such as
  `, hh*8`: the grid turns read-only and shows only a one-line reason (F-09). `oh` is safe.

### 6. A melody in the piano roll (60 s)

- **Do:** click **Code**, then **+** (New tab). The new tab is empty: click in its editor and type
  `"c3 e3 g3 ~, c2 ~ g2 ~"`, press **Cmd+Enter**. Double-click the tab name, type `Melody`, press Enter. Do the
  same on the first tab: `Beat`. Click **Melody** again, then **Piano roll** in the view switcher. Click the empty
  cell of **a3** at step **4** (top right, where the melody rests).
- **Audience hears:** a melody over a bass line (the beat stops: Play plays the open tab); then the melody gains a
  fourth note.
- **Audience sees:** notes by pitch and step; the new note appears; under the roll "Added a3, step 4.". Back in
  Code it reads `"c3 e3 g3 a3, c2 ~ g2 ~"`.
- **Fragile:** the roll puts a new note into whichever layer has a free step. Click a step where the melody rests
  (step 4); clicking a step the melody already fills puts the note in the bass layer instead (F-10). At 1920x1080
  the roll is small (F-11): zoom the browser (Cmd+plus) if the room is large, and reset (Cmd+0) after.

### 7. Play it on the keyboard (40 s)

- **Do:** click **Keyboard** in the view switcher. Under Instrument choose **flbass**. Click **C4**, then type
  **A S D F** on the computer keyboard.
- **Audience hears:** bass notes, one per key, over the playing melody.
- **Audience sees:** keys light up as they sound.
- **Fragile:** the computer keys play only while the keyboard has the focus: click a key first. Do not press
  "Connect MIDI input" unless a controller is plugged in and was tested: Chrome then asks for MIDI permission.

### 8. Mix it (50 s)

- **Do:** click **Code**, then **Mixer** in the Panels group at the top. Drag the line above the mixer up by about
  a third of the screen, until the faders show. Click **Mute** on **Track 2**. Drag Track 1's fader down and up.
- **Audience hears:** the bass drops out; the melody gets quieter and louder.
- **Audience sees:** two channel strips with live meters; the code now reads `[c2 ~ g2 ~]^mute`, and the fader
  adds `^gain(...)` to the melody. The mixer writes code too.
- **Fragile:** at its default height the mixer shows only the bottom of each strip, and after a click it can show
  only the pan and the buttons (F-04): the drag is needed. The fader is steep: a 40 px drag took the melody to
  -18 dB, so move it a little and bring it back up. Click **Mute** again to bring the bass back before step 9;
  the code returns exactly to what it was.

### 9. Arrange a song (70 s)

- **Do:** click **Mixer** in the Panels group to hide it. Click **Arrange** in the view switcher, then **New
  arrangement**. In the form: Clip of **Beat**, Bars **4**, click **Place clip**. Then Clip of **Melody**, On
  **New track**, At bar **3**, click **Place clip**. Click **Play**.
- **Audience hears:** the beat alone for two bars, then the melody joins over it; it loops after bar 6.
- **Audience sees:** two tracks with a Beat clip and a Melody clip, a playhead moving across the bars.
- **Fragile:** the clips take the tab names, which is why step 6 renamed them; without that they read "Tab 1" and
  "Tab 2" (F-31). Do not click **New arrangement** again: it opens another empty arrangement tab (F-28).

### 10. Stage theme (15 s)

- **Do:** while it plays, choose **Stage** under Theme (skip if you started in Stage).
- **Audience sees:** the whole studio goes dark charcoal, same layout: the performance look.

### 11. Close (20 s)

- **Do:** click **Stop**. Click **About** in the footer, then **Close**.
- **Audience sees:** "An agent-first algorithmic music workstation", MIT, free and open source, with the GitHub
  link.
- **Fragile:** About opens in the top-left corner, not centred (F-15).

## Left out, and why

- **The agent.** The studio's agent chat is not built ("The agent chat is not built yet."), so nothing in the
  studio shows it. Do not demo it.
- **Timeline** (in the Panels group). It shows a placeholder that names a backlog item (F-03). Arrange is the
  timeline; never click Timeline.
- **Show MIDI outputs** in the Agent column. Without a MIDI permission it says "MIDI could not start." (F-25).
- **Opening every panel at once.** At 1280x720 the code panel, with Play and Stop, disappears (F-26).
- **The arpeggiator.** It works, but a cold song has no arpeggiator and the empty state asks for code syntax
  (F-22); it adds a minute without adding a new idea.

## If something goes wrong

- **Silence after Play:** check the status. "Loading samples" means drums play as synths for a moment; it still
  sounds. If nothing sounds at all, check the system output and the volume, then Stop and Play.
- **A red message under the code:** the code does not parse; the old pattern keeps playing. Undo (Cmd+Z) and
  press Cmd+Enter.
- **A view says "Read only":** its reason is written next to it. Go back to Code, undo the last edit, Cmd+Enter.
- **Lost:** Stop, click Code. The code is always the whole truth.
