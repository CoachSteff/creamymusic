# Contributing to Creamymusic

Thank you for helping. Two rules come before anything else.

1. **Clean room.** Creamymusic's engine is original work. Read [docs/clean-room.md](docs/clean-room.md) before
   you touch `packages/core`, `packages/mini`, `packages/audio-engine` or `packages/mir-analyzer`. Never copy
   code from Strudel, TidalCycles or any other copyleft project.
2. **Sign off every commit.** Creamymusic is MIT-licensed. Add a Developer Certificate of Origin sign-off to each
   commit with `git commit -s`. It states that you have the right to contribute the code under the MIT
   licence (https://developercertificate.org).

Dependencies that ship to users at runtime must carry a permissive licence (MIT, ISC, BSD, Apache-2.0, or
OFL for fonts). Tools that only run at build time may also carry MPL-2.0, CC-BY-4.0 or BlueOak-1.0.0, for
example lightningcss through Tailwind and Vite (Steff, 12 Dec 2026). GPL, AGPL and LGPL packages are not
accepted anywhere. `npm run licences` checks package-lock.json against this rule and must pass before you commit.
After any dependency change, run `npm run third-party` to regenerate [docs/third-party.md](docs/third-party.md);
a test fails while it is out of date.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md). Report security problems privately, as
[SECURITY.md](SECURITY.md) describes, not in a public issue.

The work queue is [BACKLOG.md](BACKLOG.md). The decisions behind the design are in
[docs/decisions/](docs/decisions/).

## Running the browser tests

`npm run test:e2e` runs the web suite in Chromium, Firefox and WebKit. It uses a third of the machine's
logical CPUs as Playwright workers (6 on an 18-CPU Mac), because Playwright's default of half starves itself
on a loaded machine (B-127). Set `E2E_WORKERS` to choose another count, for example
`E2E_WORKERS=2 npx playwright test` inside `packages/ui-studio`. It takes a whole number of 1 or more; any
other value stops the run with an error. Set `STUDIO_PORT` to a free port in 4150-4159 when two worktrees
run the suite at once.

The suite is silent on the speakers (B-208): the config sets `VITE_CREAM_SILENT=1`, so the studio sends its
output through a zero-gain node in every browser, and Chromium also runs with `--mute-audio`. Set
`VITE_CREAM_SILENT=0` to hear a run.

A first visit opens the starter song "First Groove" (B-213), but the specs start from the plain single tab
`"bd hh sd hh"`: the config gives every browser context the cookie `creamymusic-plain-start=1`, which asks for it.
A spec that tests the first visit itself opts out with `test.use({ storageState: { cookies: [], origins: [] } })`,
as `e2e/starter.pw.ts` does.

To run one spec, or repeat it to hunt a flaky test, call Playwright from `packages/ui-studio`, not through
`npm run test:e2e` from the repo root, because npm does not pass flags such as `--repeat-each` or `--project`
on to Playwright from there (B-128):

```sh
cd packages/ui-studio
STUDIO_PORT=4152 npx playwright test e2e/keys.pw.ts --repeat-each=5 --project=chromium
```
