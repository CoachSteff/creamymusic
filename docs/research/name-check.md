# Name check: "Cream", 12 December 2026

Backlog item B-010. Is "Cream" safe as the name of an open-source music coding app (hosted at
cream.coachsteff.live, a macOS desktop app, repo CoachSteff/cream), and is the npm scope `@cream` free?

This is not legal advice: it is a desk search of public registers, and a trademark attorney should
confirm before any filing or launch.

## How it was checked

All checks ran on 2026-12-12 against the registers themselves. EUIPO eSearch plus was read in a real
browser: the search "cream" returned 1,586 trade marks, all 16 pages of 100 were read, and every mark
listing Nice class 9 or 42 was kept, then the goods of the live exact "CREAM" marks were opened. USPTO was
read through the JSON search service behind tmsearch.uspto.gov (the same index the site's front end
uses), filtered on live marks in classes 009 and 042, plus a second query for every live mark whose
wordmark is exactly CREAM, in any class. TMview's API returned an empty body from the shell and its page
did not load in the browser in time, so EUIPO eSearch stands in for it: it covers EU trade marks and
international registrations designating the EU, but not the Benelux (BOIP) register. That one gap is
indirect: Benelux national marks were not searched. npm, GitHub and the App Store were queried by their
own APIs.

## Results

| # | Register | Query | URL | Checked | Result | Verdict |
|---|---|---|---|---|---|---|
| 1 | EUIPO eSearch plus | "cream", all marks; kept class 9 or 42 | https://euipo.europa.eu/eSearch/#basic/1+1+1+1/100+100+100+100/cream | 2026-12-12 | EUTM 009311895 **CREAM**, Cream Global Limited (London), registered, filed 12/08/2010, classes 9 and 41. Class 9 covers "computer software, computer software supplied from the Internet ... digital music provided from the Internet", "apparatus for recording, transmission, reproduction of sound". Class 41 covers recording studio services, DJ services, music festivals. | Identical word, identical goods (software, music): the main obstacle in the EU. |
| 2 | EUIPO eSearch plus | same | https://euipo.europa.eu/eSearch/#details/trademarks/000647024 | 2026-12-12 | EUTM 000647024 **cream** (figurative), Cream Global Limited, registered, filed 16/09/1997, classes 9, 16, 25, 41, 42. Class 9: "computer software; computer programs; apparatus for recording ... of sound; all such goods relating to music, entertainment and lifestyle, disc jockeys". Class 42 is only restaurant and bar services. Represented by Fieldfisher (Belgium) LLP, Brussels. | Second Cream Global mark on music software; an owner with active lawyers in Brussels. |
| 3 | EUIPO eSearch plus | same | https://euipo.europa.eu/eSearch/#details/trademarks/018594572 | 2026-12-12 | EUTMs 010324135, 018398998 and 018594572 **Cream / CREAM**, two individuals in Brussels, registered, classes 35, 41, 42. Class 42 covers "design and development of computer hardware and software; computer programming; design, installation, maintenance, updating and rental of computer software". | Identical word for software design in class 42, owned in Belgium: a second conflict. |
| 4 | EUIPO eSearch plus | same | https://euipo.europa.eu/eSearch/#details/trademarks/018444272 | 2026-12-12 | Other live exact CREAM marks touching class 9: 018444272 Cream (Faire Labs; 9 "recorded content", 35, 36 finance), W01705306 CREAM (LVDK; 9 eyewear), 019092222 CREAM (CORE Distribution; 9 helmets, 28). Live near-marks in 9/42: "icecream apps" 016205494 (Icecream Apps Ltd, 9, 35, 42), "IceCream" 013534417 (9, 38, 42), CREAM PRO, Cream Deluxe, Ace Cream, BUTTERCREAM. | Not about music software; they add noise, not a block. |
| 5 | USPTO | live marks matching "cream", classes 009 and 042 | https://tmsearch.uspto.gov/search/search-results?query=cream (index: `tmsearch.uspto.gov/prod-stage-v1-0-0/tmsearch`) | 2026-12-12 | 43 live hits. Only one exact CREAM: reg. 6518231, NovelKeys LLC, class 9 "mechanical keyboard switches". The rest are compounds (ICE CREAM SOCIAL software API in 42, CREAM CURTIS NFTs, CREAM CAMINO band recordings). | No US mark on "Cream" for music or general software in 9 or 42. |
| 6 | USPTO | live marks whose wordmark is exactly CREAM, any class | same index | 2026-12-12 | 13 live. Relevant to music: reg. 7256051 CREAM (an individual in Mexico), class 15 "electronic musical instruments; tuners for electronic musical instruments"; serial 97761211 CREAM, Cream Global Limited, class 41 "provision of digital music from the Internet", nightclub and live music events, still pending. | Adjacent music marks, not software; low risk in the US for now, but Cream Global is also filing there. |
| 7 | npm, package | `npm view cream name version` | https://www.npmjs.com/package/cream | 2026-12-12 | Taken (output below). Created 2012, last modified 2022, "Extending Coffeescripts' primitive objects to be more like Rails'". | Bare package name `cream` is taken; Cream does not need it if it uses a scope. |
| 8 | npm, scope | `npm view @cream/core`, `@cream/mini`; registry org and user endpoints | https://registry.npmjs.org/-/org/cream/package | 2026-12-12 | `@cream/core` and `@cream/mini` are 404, but the scope exists: the org and user endpoints answer `{}` where a free scope answers `{"error":"Scope not found"}`. https://www.npmjs.com/~cream (read in the browser; the shell gets a 403) shows an npm **user "cream", 0 packages**. | `@cream` is **taken**: only that user can publish under it. |
| 9 | npm, fallback scope | `@cream-music` | https://registry.npmjs.org/-/org/cream-music/package | 2026-12-12 | Org and user endpoints both `{"error":"Scope not found"}`; `@cream-music/core` and `@cream-music/mini` 404. Also free: `@creamcode`. | Fallback `@cream-music` is free. |
| 10 | GitHub | `cream in:name` plus music, audio, live-coding, synth, daw, sequencer | https://github.com/search?q=cream+in%3Aname+music&type=repositories | 2026-12-12 | 24,563 repos named cream overall, none a music coding tool. Music/audio: "Orra Cream Limiter" (Orra-Audio, installers for an audio limiter plugin, created July 2026), CreamMusic (an iOS music player, 0 stars), Creamplayer (a NetEase music downloader, 873 stars), small players. No live-coding, synth, DAW or sequencer repo named Cream. The GitHub org `cream` is the dormant "Cream Desktop Environment" (last push 2013). | Free in the live-coding space; one commercial audio plugin uses "Cream" in its product name. |
| 11 | Mac App Store | iTunes Search API, `entity=macSoftware`, countries be and us | https://itunes.apple.com/search?term=cream&entity=macSoftware&country=be | 2026-12-12 | No Mac app named Cream. Hits: CreamAudio Recorder and CreamAudio Analyzer (Siarhei Hladkou, Utilities, audio tools), ice cream games, a keyboard sound app. | No Mac app called "Cream"; "CreamAudio" is an audio app close in name. |
| 12 | App Store (iOS, context) | iTunes Search API, `entity=software`, country be | https://apps.apple.com/be/app/cream/id6738996164 | 2026-12-12 | "CREAM" by KINK, genre Music: the Cream channel of the Dutch radio station KINK. Also "Cream" by Cream Social LLC (social networking). | A music brand called Cream already reaches Benelux listeners. |

### npm output, verbatim

```
$ npm view cream name version
name = 'cream'
version = '0.0.26'

$ npm view @cream/core name version
npm error code E404
npm error 404 Not Found - GET https://registry.npmjs.org/@cream%2fcore - Not found

$ npm view @cream/mini name version
npm error code E404
npm error 404 Not Found - GET https://registry.npmjs.org/@cream%2fmini - Not found

$ curl -s https://registry.npmjs.org/-/org/cream/package
{}

$ curl -s https://registry.npmjs.org/-/user/cream/package
{}

$ curl -s https://registry.npmjs.org/-/org/zzqxnotascope123/package     # control: a scope nobody owns
{"error":"Scope not found"}

$ curl -s https://registry.npmjs.org/-/org/cream-music/package
{"error":"Scope not found"}

$ curl -s https://registry.npmjs.org/-/user/cream-music/package
{"error":"Scope not found"}

$ npm view @cream-music/core name version
npm error code E404
npm error 404 Not Found - GET https://registry.npmjs.org/@cream-music%2fcore - Not found
```

## Famous marks

The band Cream (Clapton, Bruce, Baker) holds no live US mark in the results above and no exact CREAM
mark of theirs turned up in the EU search. A band name protects recordings and performances, not
software, so on its own it would not block a coding tool. The real famous mark is a different Cream:
**Cream Global Limited**, the Liverpool dance-music brand behind the Cream club nights and the
Creamfields festival. It is a music brand, it holds EU marks that name computer software and digital
music, and it is filing in the US. That is the mark that matters for Cream the app.

## Overall verdict: STOP, for "Cream" on its own as the public brand

In the EU, where Steff and her users are, the same word is registered by a well-known music company
for computer software and digital music (rows 1 and 2), and by two Brussels individuals for software
design and programming (row 3). Same word, same goods, same market: that is the classic conflict
pattern, and being free and open source does not take a hosted web app and a desktop app outside "use
in the course of trade". The US is clearer (rows 5 and 6) and the App Store and GitHub have no direct
clash, but neither changes the EU picture.

What would move it to caution: keeping "Cream" only as an internal codename, or a clearly distinct
compound brand that an attorney clears. One open question for an attorney: Cream Global's class 9
software coverage was filed in 1997 and 2010, and if they have never sold software it may be open to a
non-use challenge after five years, but that is a fight, not a plan.

**npm:** `@cream` is taken (an existing user, row 8). Fallback scope: **`@cream-music`**, verified free
on 2026-12-12 by the same registry endpoints (row 9), with `@creamcode` also free. If the name changes,
check the new scope the same way before choosing it. Nothing was registered, reserved or claimed.
