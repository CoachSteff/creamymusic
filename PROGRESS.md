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
