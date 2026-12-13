# Progress

## 2026-12-12 22:51 — Sprints 1 to 3 (lead 261212-misty-topaz)
- Done: B-051, B-027, B-063, B-073, B-013, B-007, B-089, B-081, B-025, B-085, B-022, B-093, B-091, B-020, B-026, B-023.
- Verified: main eee63b8 had 759 unit tests and 212 web e2e tests passing, licences clean, desktop 9/9 on a re-run.
- Next: sprint 4 with B-100, B-105, B-102, B-052 and B-086.
- Risk: e2e flakes under load (B-100, B-105).

## 2026-12-13 00:50 — Sprints 4 and 5 (lead 261212-jade-heath)
- Done: B-102, B-105, B-077, B-075, B-052, B-076, B-078, B-109, B-086. B-100 part 1 merged (five e2e flake causes fixed).
- Verified: main da41e70 has 848 unit tests and a full web e2e run of 414 passed, 0 failed; licences clean; desktop 5/5 runs at load 52-95.
- Next: B-100 attempt 2 (Firefox page.reload stall), then sprint 6 from the P3 quality items (B-106, B-116, B-127, B-110, B-117).
- Risk: load from parallel workers (150-280 on 18 CPUs) makes Firefox tests time out; B-127 addresses it.

## 2026-12-13 03:40 — Sprints 6 to 9 (lead 261213-ready-lagoon)
- Done: B-106, B-116, B-117, B-127, B-110 (sprint 6); B-130, B-129, B-114, B-123, B-107 (sprint 7); B-108, B-134, B-122, B-135, B-132, B-100, B-131 (sprint 8); B-137, B-145, B-138, B-139, B-133 (sprint 9).
- Verified: main 32bf301 has 957 unit tests, a full web e2e run of 501 passed, 0 failed, 33 skipped, licences clean, design check PASS, desktop 9/9 built from main in a throwaway worktree.
- Fixed on the way: the Firefox reload stall (the service worker re-fetched every page URL on each load) and a data-loss bug (typing in a reopened song was never stored, B-139).
- Next: sprint 10 with B-143, B-147, B-149, B-141 and B-142.
- Risk: Steff's desktop app still runs a build from before B-139 until the orchestrator relaunches it.

## 2026-12-13 04:25 — Sprints 10 to 12 (lead 261213-steady-swan)
- Done: B-147, B-143, B-141, B-149, B-142 (sprint 10); B-095 (groom, duplicate of B-130), B-119, B-120, B-097, B-098, B-121, B-124 (sprint 11); B-128, B-099, B-112, B-125, B-115 (sprint 12).
- Verified: main 3cbd75c has 994 unit tests, a full web e2e run of 534 passed, 0 failed, 33 skipped, licences 311/0, design check PASS. Desktop not rerun (no item touched packages/desktop since 9c60408).
- Fixed on the way: a renderer crash on sound names such as "constructor" with no bank (B-098); keys left lit after Stop (B-121); the closed-tabs stack wiped on every song switch (B-112).
- Next: sprint 13 from Ready P3 (B-126, B-111, B-118, B-084, B-087) or the P4 follow-ups B-146 to B-161.

## 2026-12-13 06:32 — Sprints 13 to 15 (lead 261213-plain-comet)
- Done: B-087, B-151, B-126, B-103 (sprint 13); B-111, B-088, B-113, B-104 (sprint 14); B-162, B-164, B-136, B-033 (sprint 15).
- Verified: main 7b77456 has 1185 unit tests, a full web e2e run of 635 passed, 0 failed, 40 skipped, licences 311/0, design check PASS; desktop 10/10 built from 1fdf711 in a throwaway worktree.
- New for users: piano roll note editing, polymeter in grid and roll, a 64-step roll with playhead, the mixer (^gain, ^pan, ^mute, ^solo), samples in tune (root notes, freq), song reordering, agent MIDI tools, Restart MIDI.
- Fixed on the way: the Gemini gate mangled `c3@2` (the CLI expands @-includes), so the diff now goes in a file; a library bug where an Escape-cancelled drag swallowed every click (B-113).
- Next: sprint 16 from B-172 (grid and roll see through mixer nodes), B-165, B-166, B-160, B-167.

## 2026-12-13 08:25 — Sprints 16 to 18 (lead 261213-lively-glass)
- Done: B-084, B-163, B-160, B-172, B-152 (sprint 16); B-170, B-177, B-168, B-156, B-167 (sprint 17); B-183, B-090 (sprint 18).
- Verified: main 0f3fa5d (code) has 1245 unit tests, a full web e2e run of 713 passed, 0 failed, 40 skipped, licences 311/0, design check PASS. Desktop not rerun (no item touched packages/desktop).
- New for users: grid and roll edit layers with mixer settings; new and moved notes stay audible under solo and mute; a sustain key; sample root notes shown; project reordering with Undo move; Restart MIDI in the keyboard panel; an 808-style analogue kit rendered by our own code.
- Held, unmerged: B-182, B-032, B-035 on their branches, because the Gemini gate returns 402 (prepaid credits depleted) since 08:09.
- Decided: Steff approved the mixer words ^gain, ^pan, ^mute and ^solo as named.
- Next: once Gemini works, gate and merge B-182, B-032, B-035; then sprint 19 from P3 B-192, B-193, B-194 if any remain pickable.
