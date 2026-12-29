# CLAUDE.md: working on etis-good

Sam's (Samuel Campbell's) personal site: a home page, his résumé, and a set of toys built on a "swarm" of little
figures that build each page. Live at https://dooged.com (also https://etis-good.samueldcampbell.workers.dev).
The README has the detail on every page and feature; this file is the rules and the map.

## Ground rules (Sam's; always)

- **Commit, don't push.** Commit locally as `Samuel Campbell <SamuelDCampbell@gmail.com>`. Push to `main` only
  when Sam says "push" (or "push it", "push it up"). A push deploys: Cloudflare rebuilds the live site from `main`
  in about 2 to 4 minutes. After a push, wait for that and check the live page changed. When work is done and
  committed, ask in one line whether to push it, naming the commit.
- **No secrets in the repo.** It is public. Never put a key, token or password in any file, `wrangler.jsonc`
  included. The secrets live in Cloudflare only: `ANTHROPIC_API_KEY`, `REMAKE_KEY`, `SPOTIFY_CLIENT_ID`,
  `SPOTIFY_CLIENT_SECRET`, `CF_API_TOKEN`, `CF_ACCOUNT_ID`. Claude never asks for, is given, types or handles any of them, including the remake
  password, and never types it into the live site. Tests use made-up values (`local-test-key`, `test-id`).
- **Original designs only.** No copied characters, brands, logos or artwork. Draw new things. The one exception:
  Spotify's own logo files (`assets/spotify-*.svg`), used unaltered, never redrawn or edited.
- **No GitHub link** anywhere on the site. Sam removed it on purpose.
- **Test before saying it's done.** Run the checks in `tools/` (see tools/README.md) and look at the screenshots.
  For anything laid out in a grid, sweep every width from 320 to 1920px, not a few sizes, and look at whole pages,
  not just the part that changed.
- **Say which choices were yours.** When Sam's request leaves something open (a colour, a drawing, wording, a
  placement), pick something sensible, build it, and tell him in a line what you chose. Use his wording word for
  word when he gives it.

## Map

Static HTML/CSS/JS with no build step or framework, served by a Cloudflare Worker (`worker/index.js`) that only
handles a few routes; everything else is a file. Cloudflare serves `/page` for `page.html`.

| page | file | notes |
|---|---|---|
| `/` home | `index.html`, `assets/home.js` | every page in one of three layouts (directory / tiles / showcase); the swarm carries pieces when it changes. `PAGES` and `GROUPS` in home.js list the pages |
| `/resume` | `resume.html` | content in `assets/resume-data.js` (the only place to edit it), rendered by `assets/content.js` |
| `/make/WORD`, `/made` | `assets/make.js`, `assets/make-kit.js`, `made.html`, `worker/maker.js`, `check.js`, `kit.js`, `plural.js`, `samples.js` | an AI draws one icon per word (once, kept in KV), and a swarm of it builds the résumé |
| `/now`, `/listening` | `now.html`, `assets/now.js`, `assets/listening.js`, `listening.html`, `worker/listening.js` | what's playing on Sam's Spotify; "previous songs"; the corner chip; `/listening` is the owner's connect page |
| `/slop-city` | `slop-city.html`, `assets/apps.js`, `assets/slop-city.js`, `worker/apps.js` | tiles linking to Sam's apps on subdomains (was `/other`; the Worker redirects), each with "Deploy N - X ago" from Cloudflare's records and a sort in the top line (last updated / most deploys / A to Z). The apps are listed once, in `assets/apps.js`; the home page's "slop city" group uses the same list |
| games, music, misc | `fight_game.html`, `tower.html`, `band.html`, `amen.html`, `signs.html` | wars, bug hunt, band, the Amen break, signs; music also has a Suno tile linking out to https://suno.com/@dooged |

- **The swarm:** `assets/swarm-intro.js` is a vendored MIT library, heavily patched; every change is marked
  `etis-good patch`. `assets/swarm-page.js` is the set-up the home and résumé pages share (modes, toggles, idle,
  `window.SWARM_PAGE` hooks). Figure modes: `samurai.js`, `robot.js`, `wizard.js`, `ninja.js`.
- **Menu:** `assets/menu.js`, on every page.
- **Worker routes:** `/make/*`, `/api/make/*`, `/api/made`, `/api/listening`, `/api/listening/recent`,
  `/api/listening/connect|callback|disconnect`, `/api/apps`, and the `/other` redirect. Store: KV `MADE` (`w:WORD`
  for icons; `s:auth`, `s:access`, `s:state:*`, `s:gone` for Spotify; `apps:stats` for Slop City's numbers). Settings in `wrangler.jsonc`; `.assetsignore` lists
  files that aren't part of the site.

## Things that bite

- The swarm only builds elements that are visible when its plan is made (at the start, or by `swarm.plan()`); an
  element added later just appears. A page with nothing to build says `targets: false`.
- A swarm lives until `destroy()`. Don't start another to change one: use `swarm.resize(n)`, `swarm.sides(on)` and
  `swarm.plan({ type })`. A figure's number is `a.rank().i`, which moves up when others leave: don't store it.
- A figure has a `goal` (`a.goal.x`/`.y`, where it was last sent) and a place (`a.at()` gives `[x, y]`, where it is
  this moment, mid-move or not). To move one frame by frame, use `a.place(x, y)`; don't write its transform.
- Each piece the swarm builds has a record in the library: `swarmIntro.piece(el)` gives `{ built, owner, armor }`.
  Change it only with `swarmIntro.setPiece(el, {...})`, and listen for `swarm:piece` to hear of changes. Scripts
  never read or write `data-swarm-intro-pending`, `data-owner` or `data-armor`: those are written from the record,
  for the stylesheets.
- What a figure is building is a record too: `swarmIntro.work(element)` (`piece`, `rect`, `how`, `phase`, `w`, `h`), or
  null. Don't work it out from the selection boxes; they are only for show. `a.free()` says if a figure has nothing to
  do; to get one for a job, `swarm.hire(fn)` rather than asking again and again.
- Spotify's rules: show cover art whole (no cropping, overlays, animation, or figures drawn over it), link
  metadata back to Spotify, show Spotify's logo or icon with its content.
- `/amen` has no swarm, on purpose. Its recording comes from a sample pack whose licence Sam has accepted; don't
  add more files from that pack without asking.
- The Spotify connection lasts six months, then Sam reconnects at `/listening`. A change to the permissions
  asked for (`SCOPE` in `worker/listening.js`) also needs him to reconnect: tell him.
- `/now` and the home page are wide pages with fixed bars: check narrow phones (320 to 400px) every time.
