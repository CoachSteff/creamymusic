# Security policy

## Reporting a vulnerability

Please do not report security problems in a public issue, discussion or pull request.

Open a private security advisory on GitHub instead: go to
https://github.com/CoachSteff/creamymusic/security/advisories/new (the **Security** tab of the repository,
then **Report a vulnerability**). Only the maintainer can see it.

Please include what you found, the steps to reproduce it, the version or commit you tested, and which part
is affected: the web studio, the desktop app, the CLI or the agent tools.

The maintainer replies in the advisory. Once a fix is ready, the advisory is published with credit to you,
unless you prefer to stay anonymous.

## Supported versions

Creamymusic has no stable release yet. Security fixes go into the `main` branch and the next release only.

## Scope

In scope: the code in this repository, and the hosted studio at https://creamymusic.coachsteff.live.

Out of scope: problems in a third-party dependency that are not made worse by how Creamymusic uses it
(please report those to that project; the dependencies are listed in
[docs/third-party.md](docs/third-party.md)), and anything that needs physical access to a user's machine.
