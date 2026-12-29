# etis-good

Personal bio / résumé site for **Samuel Campbell**, Full Stack Web Developer.
Live: https://etis-good.samueldcampbell.workers.dev

Stripped back to the bare minimum as a starting point for a new idea.

```
index.html               the home page: every page of the site, in one of three layouts
resume.html              the résumé (/resume)
assets/resume-data.js    the content (edit here only)
assets/content.js        renders the content into plain HTML
assets/matrix.js         the animated background (one scene per mode)
assets/swarm-intro.js    swarm-intro (MIT, Swarnadeep Roy), compiled from its src/index.ts, with a small local patch (see below)
assets/samurai.js        the "samurai" mode
assets/robot.js          the "robot" mode
assets/site.css          styles
assets/og.png            share image
sw.js                    removes the old site's service worker for returning visitors
assets/make.js           "make": the one-word box, the loader, and the swarm drawn as a made icon
worker/index.js          the Worker: /make/WORD and /api/make/WORD (everything else is still static files)
worker/maker.js          asks the AI for a word's icon (or answers from samples, with MAKER = "mock")
worker/check.js          rebuilds the AI's answer from allowed shapes, numbers and colours before it's kept
worker/plural.js         pairs a word with its plural, so the two share one icon
worker/kit.js            the behaviour kit as the AI sees it: every attack, idle and particle, with a line on each
assets/make-kit.js       the behaviour kit itself: plays those attacks, idles and particles (made pages only)
made.html                "made already": every word made so far, as tiles (the word and its icon)
worker/samples.js        hand-drawn icons: the example shown to the AI, and the mock maker's answers
assets/home.js           the home page's list of pages, and the style switch that has the swarm carry them to a new layout
assets/swarm-page.js     the swarm set-up the résumé and home pages share: modes, toggles, idle behaviour, launch()
now.html                 "now playing" (/now): the current track as a page the swarm builds, with Spotify's own player
assets/now.js            that page: writes it from /api/listening, starts the swarm, and has it react to the player
assets/spotify-*.svg     Spotify's own logo files (full logo and icon, white), unaltered: see Now playing
assets/listening.js      "sam is listening to": the chip on the résumé page showing what's playing on Sam's Spotify
worker/listening.js      the Worker's side of it: asks Spotify what's playing, and connects the Spotify account
listening.html           the owner's page for connecting or disconnecting Spotify (/listening; not in the menu)
wrangler.jsonc           how Cloudflare runs it: the Worker, the store for made words, and the limits
slop-city.html           Slop City (/slop-city, once /other): tiles linking to Sam's apps on their own subdomains
assets/apps.js           the one list of Sam's apps: Slop City and the home page both draw their tiles from it
assets/slop-city.js      draws the Slop City tiles, each one's deploy line, and the order switch at the top
worker/apps.js           /api/apps: each app's deploy count and last update, from Cloudflare's records
.assetsignore            the files here that aren't part of the website
CLAUDE.md                ground rules and a map of the site for Claude Code (not part of the website)
tools/                   local checks: width sweeps, the home page's style switch, /now, the Worker's Spotify routes
                         against a stand-in Spotify (see tools/README.md; not part of the website)
```

## Home

The front page (`/`, `index.html`) lists every page of the site, with **make** and **made already** first, under the description, and the résumé next. The description ends with a **Slop City** button to `/slop-city`. The résumé itself is at `/resume` (`resume.html`); `/make/WORD` pages are the résumé too.

**style**, at the top left, picks one of three layouts: **directory** (a listing, one row per page), **tiles** (a card per page, in its group) and **showcase** (a tall band with a picture for make, the résumé, amen and wars, and small cards for the rest, the other apps last under their own heading). The choice is remembered on that device; a link can set it with `#style=NAME`. It opens in tiles.

All three are the same elements. `assets/home.js` writes each page as one `<a class="item">` holding every part any layout needs, and the stylesheet in `index.html` decides which parts show and where, from `html[data-style]`. Changing the layout therefore changes no content: every piece that is on screen before or after the change is held where it was, a free figure flies to its corner, and the two travel to its new place together. Pieces the swarm hasn't built yet aren't carried; they are built where they now belong when the visitor scrolls to them. With animation off, the layout just changes.

- Everything the résumé page's swarm does works here too (the modes, make, swarm size, type, fight, skip): both pages load `assets/swarm-page.js`, which used to be an inline script in the résumé page.
- The swarm library gained one thing for this: `pause(true)` now also holds an ordinary swarm (nothing new is started until `pause(false)`), so no piece is being built while it is moved.
- The "made already" line and the make picture show the number of words made and the latest few, read from `/api/made?sort=recent`.
- The showcase's pictures are pictures: nothing in them plays.
- To add a page or change the wording, edit `PAGES` in `assets/home.js`.
- The last tile under music, **Suno**, links out to Sam's songs at https://suno.com/@dooged, in Suno's sunset red-orange (`#FF4929`), with an original drawing of a setting sun over sound waves.

## Listening

While a track is playing on Sam's Spotify, the home page and the résumé show a small chip in the bottom-left corner: **sam is listening to**, with the cover, the title, the artist and a thin line for how far through the track is. The chip links to the site's own "now playing" page (`/now`); the Spotify icon on it links to the track on Spotify. When nothing is playing (or it's paused, or it's a podcast or an ad) there is no chip at all.

How it works:

1. `assets/listening.js`, loaded last on both pages, asks `/api/listening`. Nothing waits on it: the page builds as usual, and if the first request is slow or fails there is simply no chip. A later one that fails, or that Spotify doesn't answer (`{status: "unknown"}`, as against `"idle"`, nothing playing), leaves the chip as it was until half a minute after its track is due to end. It asks again when the track is due to end, or every 30 seconds while one plays, every minute while nothing does, and not at all while the tab is hidden or if Spotify was never connected.
2. `worker/listening.js` asks Spotify's Web API for the track currently playing on the connected account and passes on only what the chip shows. It reuses each answer for up to 30 seconds (per Cloudflare location), so Spotify is asked about twice a minute at most from each, however many visitors there are. There is no AI in this and nothing to pay per visit.
3. The chip is fixed to the corner, so it never moves the page the swarm is building.

**Setting it up** (once; `/listening` shows the same steps and the exact redirect address):

1. In the Spotify developer dashboard, create an app that uses the Web API, with the redirect address `https://<the site>/api/listening/callback`.
2. In the Cloudflare dashboard, add the app's keys as the secrets `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`. They must never be committed.
3. Open `/listening`, type the owner's password (the `REMAKE_KEY` secret, the same one **remake** uses) and press **connect spotify**. Spotify asks for two permissions: reading what is currently playing (`user-read-currently-playing`) and what was played recently (`user-read-recently-played`, for "previous songs" on `/now`); the site can't see anything else or control playback. A connection made before the second permission was added keeps working for the chip, but "previous songs" stays off (`/listening` says so) until **connect spotify** is pressed again. The tokens Spotify returns are kept in the `MADE` store under `s:`.

Things to know:

- **Spotify ends the connection six months after the sign-in**, however much it is used. The chip then stops showing and `/listening` says to connect again.
- **disconnect** on `/listening` (password needed) forgets the tokens and takes the chip off the site.
- **Explicit tracks show like any other.** That is `LISTENING_EXPLICIT: "show"` in `wrangler.jsonc`. Set it to `"veil"` and a track Spotify marks explicit shows as "something explicit", with no title, artist, cover or link.
- Only music shows. Podcast episodes and ads count as nothing playing.
- Nothing from Spotify is trusted: text is cut to length, links must be https addresses on Spotify's own hosts, and the page writes everything with `textContent` / `setAttribute`.
- Only someone with the password can attach a Spotify account: the sign-in carries a one-time value that the Worker hands out only after checking the password, and the callback is ignored without it.

## Now playing

`/now` ("now playing" under music in the menu) shows the track playing on Sam's Spotify as a page the swarm builds, and the songs before it.

- `assets/now.js` asks `/api/listening` (the same answer the corner chip uses, which now also carries the large cover) and writes the cover, title, artists, album, two buttons and a progress line. Only then does it start the swarm, by loading `assets/swarm-page.js`, so there is something to build. All the modes, make, swarm size, type and fight work here too.
- The cover sits in a frame of 24 small bricks that start scattered around it. Half the figures carry the bricks in while the others type the title and build the rest; when the last brick lands, the cover shows. The progress line comes last: once the cover and every word are up, one figure draws it out from the left end to where the track is, the times appear, and that figure stays on, walking the line to keep up with the track.
- When the track changes, or playback stops or starts, the page is written again and the swarm builds it again. With nothing playing it says so, and the figures do whatever their kind usually does. A check that fails isn't a change: the page keeps the track up until half a minute after it is due to end, and only then says it can't tell.
- **Previous songs**, under the track: the last ten songs Sam played, newest first, each with its cover, artists and how long ago, and each a link to the song on Spotify. They come from `/api/listening/recent`, which reads Spotify's own "recently played" list (songs played for 30 seconds or more, so it includes ones played while nobody was on the site), shows a song played twice in a row once, and is reused for a minute or until the track changes. The page asks for it on load and again a few seconds after each track change; if Spotify hasn't added the song that just ended yet, the page puts it at the top itself. The swarm builds each row's words, and a row's cover appears whole, in one step, once they are up; the covers sit above the swarm's layer, so no figure is drawn over them. With nothing playing, the list still shows, with Spotify's logo under it. If the list can't be had (an old connection without the permission, an error), the section is simply left out.
- **play it here** loads Spotify's own embedded player between the track and "previous songs" (nothing from Spotify loads until it is pressed). The figures keep to a square path just outside the cover's frame, and how they go round follows the visitor's player: playing, they march quickly and bob; paused, they stop where they stand; when the visitor jumps to another point in the track, they leap outwards and come back. Before the player is opened they march slowly.
- **The pointer:** while the visitor moves it about the page (anywhere but over the cover), the figures do what they do on the home page in that mode: orbit it, strike at it, zap it, line up level with it, or flee it. Three seconds after it stops, or once it leaves the window, they go back to the frame. They are kept off the cover even then: a spot over it is moved to just outside the frame, and a figure whose way somewhere crosses the cover goes round by the frame's nearest corner. (`SWARM_PAGE.idle` is handed the mode's own idle as a third argument for this.)
- **← home**, top left, goes back to the home page. A paused player follows Sam to his next track; a playing one is left alone.
- **Spotify's rules for artwork** (developer.spotify.com/documentation/design) shape the page: the cover is never cropped, cut up, animated or covered. It appears whole, in one step, 10px clear of its frame, with nothing drawn on it, and idle figures keep outside the frame. The title, artists and album are shown exactly as Spotify gives them (no upper-casing) and link to Spotify.
- **Spotify's logo** is shown wherever its content is, as the same guidelines ask: the full logo on this page (110px wide; 70px is the least allowed) and the icon on the corner chip (21px, the least allowed, because the full logo doesn't fit there). Both are Spotify's own white files, unaltered (`assets/spotify-full-logo-white.svg`, `assets/spotify-icon-white.svg`, from the downloads on that page), on a plain dark ground with clear space of half the icon's height all round, never on artwork, and not something the swarm builds. They are Spotify's trademarks, used under its guidelines; don't redraw, recolour or resize them below those sizes.
- Two hooks were added to `assets/swarm-page.js` for this page: `SWARM_PAGE.idle` (where a free figure should go) and `SWARM_PAGE.rebuild()` (the same figures build the page again).

## Make

**make**, next to the modes, opens a big box that takes one word: 2 to 24 letters, typed by hand. Spaces, digits and symbols are dropped as they're typed, and pasting or dropping text in is refused. Enter, or **make it**, goes straight to `/make/WORD`; **made already** beside it opens the list of every word made. That page is the résumé built by a swarm of the word: `/make/snakes` is built by snakes.

How it works:

1. `/make/WORD` is answered by the Worker with the résumé page itself. The page holds its content back behind a small loader (three hopping squares, and "cooking up your page at" with the page's link) and asks `/api/make/WORD` for the word's icon.
2. The first time anyone asks for a word, the Worker asks an AI (Claude, through the Anthropic API) to draw it: a few shapes on a 32 x 32 canvas, two colours, which way it faces, and how it gets around (walk, hop, slither, float, fly, swim, roll, bounce, scuttle or drift). The answer is kept in a Cloudflare KV store, so every later visit to that link is instant and costs nothing.
3. `assets/make.js` draws the icon on every cursor and moves it the way the icon says: snakes slither, frogs hop, ghosts float. Type, fight, swarm size and click-to-rebuild all work as in the other modes.

**Each thing is drawn once.** Made icons are kept for good, so `/make/snakes` never asks the AI again. A word and its plural share one icon: it is kept under the singular (`snake`), and the other form is kept as a pointer to it, so whichever is asked for second costs nothing. `worker/plural.js` guesses the other form by rule (snakes, foxes, ponies, wolves, mice) to look it up before asking the AI, and the AI also returns the word's singular, which catches the plurals no rule covers. To have a word drawn again, delete its `w:WORD` entry from the `MADE` store in the Cloudflare dashboard.

**Made already** (`/made`, linked from the make box) shows every icon made so far, A to Z, each tile linking to its page. "A to Z" in the line under the heading is a button: it switches the order to "by last made" (newest first) and back, and the choice is remembered on that device. Each tile comes with how long ago it was last made ("last made 3 days ago"; in hours, "last made 5 hours ago" or "last made <1 hour ago", when that is under a day and the time was stored) and a **remake** button. Remake is the site owner's: it asks for a password, and the Worker draws the word again from scratch (icon and behaviour), replacing what was stored, only if the password matches its `REMAKE_KEY` secret. That secret is set in the Cloudflare dashboard, like `ANTHROPIC_API_KEY`, and must never be committed; with no `REMAKE_KEY` set, remake is switched off. Five wrong tries shut a visitor out for an hour. If the AI declines or fails, the one from before stays. Remakes aren't counted against the limits on new words, since only the owner can ask for them. It reads `/api/made`, which lists 36 at a time. Plurals and refused words aren't listed. The icons idle on the spot, and the one under the pointer sets off the way it moves.

**Behaviour comes from a kit.** In the same call that draws the icon, the AI picks how the thing behaves: its **attack** (how it builds each piece of the page: a dragon breathes, a knight slashes, a frog stomps), its **idle** (sleep, perch, guard, circle the pointer...), the **particle** the attack is made of and its colour, an **emote** it gives off now and then, and the point on its drawing the attack comes from. The kit has 18 attacks, 19 idles and 25 particles (8,550 combinations before colour and emote). `worker/kit.js` describes them to the AI; `assets/make-kit.js` plays them on one canvas, and is fetched only by a made page, alongside its icon, so no other page loads it. Picking costs a few dozen tokens; describing the kit adds about a thousand tokens to each new word's prompt.

- An icon drawn before the kit existed gets its behaviour chosen the first time it is next visited, by a small cheap model (`TRAIT_MODEL`) that is shown the drawing; that is stored too.
- To try other choices on any made word, end its link with `#kit=ATTACK,IDLE,PARTICLE,EMOTE` (leave any of them empty to keep the word's own): `/make/dragon#kit=zap,dance,star`. Nothing is stored.
- Adding to the kit: write the attack, idle or particle in `assets/make-kit.js`, add its name and one-line description to `worker/kit.js`, and the AI can choose it for the next new word.
- Each stored word also carries what its call took (`cost`: model, tokens in and out, milliseconds), visible at `/api/make/WORD`.

Guard rails:

- **Nothing the AI returns is trusted.** `worker/check.js` rebuilds the icon from a short list of allowed shapes, clamped numbers and `#rrggbb` colours, and the page draws it with `setAttribute`, never as HTML.
- **Only a real noun gets a swarm.** The AI declines anything that isn't a real word (made-up words, random letters, misspellings) or doesn't name a thing (a word that is only a verb, adjective and so on), and the page says why. Four or more letters with no vowel among them are turned away without asking the AI at all.
- **Words that shouldn't be drawn are refused**: offensive words, the names of brands, products and characters (every design here is original), and real people's names. Every refusal is kept, so asking again costs nothing. (When the AI won't answer at all, which can happen with a harmless word, that is kept for a day only.) The optional `BLOCKLIST` variable (comma-separated) refuses words without asking the AI at all.
- **New words are capped**: `VISITOR_NEW_WORDS_PER_HOUR` per visitor and `DAILY_NEW_WORDS` for the whole site, both in `wrangler.jsonc`. Visitors are counted by a hash of their address that changes daily; no addresses are stored.
- Only the site's own page can ask for a new word, and made pages are marked `noindex`.

Setting it up (once): the Worker needs the secret `ANTHROPIC_API_KEY`, added in the Cloudflare dashboard under the Worker's Settings, Variables and Secrets (type: Secret). It must never be committed. The KV store (`MADE`) is created by the first deploy.

Trying it locally, with no AI and no cost: `npx wrangler dev --var MAKER:mock`, then open `/make/snakes` (also cats, ghosts, frogs, fish, birds, crabs, balls; any other word gets a blob, since the mock can't tell a real noun from a made-up word; `badword`, `brandname`, `notaword` and `quickly` are refused).

## Modes

Each mode is a different way of using the swarm library. Pick one with the switch at the top right (remembered) or a link ending in `#mode=NAME`.

- **normal**: swarm-intro's default. The cursors gather round the `doog` badge, then build every element.
- **samurai** (`#mode=samurai`): every cursor is an animated stick-figure samurai with a sheathed sword. Each one is posed every frame from how it's actually moving: a ready stance when standing still, a ninja sprint (pitched forward, arms swept straight back) when moving sideways, levitating upright with arms eased out when moving up, and a controlled crouched descent with a hand on the hilt when moving down. When one reaches an element it builds it with an iaijutsu strike: it sinks into the low iai-goshi crouch at the top-left corner as its thumb breaks the scabbard's seal, vanishes through the element leaving a thin hairline cut along its diagonal, reappears at the bottom-right corner low with the blade out and sheathes it slowly as it rises, and at the click the cut flares and the content appears (the library's `buildPause` / `revealPause` options give it the time). Taking an element apart after a click is still a reverse slash. It's still swarm-intro underneath; `samurai.js` restyles its cursors and selection boxes (rules in `site.css`) and watches its DOM to draw and sheathe the swords.

**Swarm size**: the number next to the mode switch sets how many cursors there are: click it and type a new one (Enter or clicking away applies it, Esc cancels), or use the arrow keys (1–30, remembered; more than that is just clutter). The page stays as it is: figures fly in from the edges or leave by the nearer side until the number is right, and one that is told to go in the middle of a job finishes it first.

- **robot** (`#mode=robot`): every cursor is an animated stick-figure robot in a jet-powered suit (an original design): a solid helmet with a visor slit, an armoured chest and a thruster pack. Hovering on boot jets when still, boosting along upright with its boosters angled back when moving sideways, rising upright with palm and boot jets firing down, and dropping in a powered crouch with the jets braking. To build an element it braces, aims a palm and fires a beam into a glowing energy frame until the element blasts into existence.

- **wizard** (`#mode=wizard`): every cursor is an animated stick-figure wizard (an original design): a tall pointed hat, a short beard, a long robe with a wavy floating hem, and a wooden staff topped with a glowing orb, all in an arcane violet. Wizards never walk; they float. Hovering upright when still, gliding with a forward lean when moving sideways (robe and hat tip streaming out behind), levitating with arms spread when rising, and a slow, controlled descent with the robe billowing up. To build an element it rears back with its free hand raised and points the staff, sending a crackling bolt into a glowing rune frame; the element appears in a violet flash with a scatter of sparkles.

- **ninja** (`#mode=ninja`): every cursor is an animated stick-figure ninja (an original design): a masked head with a glinting eye slit, a red headband whose tails stream out behind, and a short sword slung across the back. A low ready crouch when still, a deep-leaning sprint (leaving fading afterimages at speed) when moving sideways, a tucked somersault when rising, and a drop with arms up and out when falling. To build an element it does a **flying serpent kick** straight through it: airborne, body leaning back, front leg driven out straight and the other tucked, streaking across the selection box with speed lines and afterimages; the element lands with a sharp little shake.

**When there's nothing to build**, the swarm stays on screen and each mode idles its own way (Esc or Skip shows the whole page at once; the figures stay):
**normal** circles the mouse pointer in two rings turning opposite ways (or the middle of the screen when the pointer isn't on it);
**samurai** walk to a neat line down the right side of the screen and wait poised in a low iaijutsu stance, katana sheathed at the hip with one hand on the hilt, ready to draw. If the mouse pointer comes near, one strikes, staged after real iai and anime's "invisible cut": it sinks into iai-goshi (the low crouch) as its thumb breaks the scabbard's seal, a sliver of blade gleaming, and holds, coiled; then it's gone, leaving only a thin, still hairline across the pointer; it reappears low with the blade out and sheathes it slowly as it rises; and only at the click does the cut flare and fall apart (several in range take turns);
**robot** wander the screen, and any robot the mouse pointer comes near stops, turns and fires bursts of its laser at it;
**wizard** drift into an evenly spaced horizontal line across the screen (halfway up, or level with the mouse pointer while it's on the page) and float there cross-legged in meditation, staff hovering beside them, while a wave rolls endlessly along the line;
**ninja** vanish in a puff of smoke and lurk at the edges of the screen, almost invisible but for their eyes: flat against a side wall with their backs to it, gripping it behind them, or crouched along the bottom. Every few seconds, or the moment the mouse pointer comes near, they vanish again and turn up somewhere else, away from the pointer. This needed a small patch to `swarm-intro.js`, marked "etis-good patch": an `idle` option that
says where an idle cursor goes.

**The swarm and its plan** are two things in the library. The swarm is the figures: it is there from `swarmIntro()` until `destroy()`, with or without anything to build. The plan is what it has to build (`root` and `targets`, or `targets: false` for nothing, as in Bug Hunt); it is over once everything in it has been built or `skip()` is called, and the Skip button shows for exactly that long. A living swarm is changed with `swarm.resize(n)`, `swarm.sides(on)` (fight) and `swarm.plan({ type })` (take the page on again, from nothing). `a.rank()` says which of the figures one is, of how many, for a place in a line or a ring.

**Click to rebuild**: while the swarm is on screen, clicking a piece of the page (anything but a link or control) sends the nearest free worker to take it apart: the build in reverse, starting from its bottom-right corner and dragging back to the top-left, with typed text deleted from the end (normal) or the element cut away (samurai, who turn and cut back up-left) blasted away (robot) or blasted apart by a bolt of magic (wizard) or kicked apart (ninja). After a short pause a different worker builds it again the usual way. This is another patch to `swarm-intro.js`: `swarmIntro()` now also returns `rework(el)`. The **type** toggle next to the swarm size (remembered; switching it has the same figures build the page again) switches every mode to typing all of the text in, character by character, long multi-line blocks included (and deleting it backwards on a click). Underneath, a `type` option controls this: the figure modes turn it off (they show text whole), and text that wraps onto more than one line is always faded in rather than typed, because typing it sent the cursor zigzagging back through the middle of the block.

**Fight** (the toggle next to "type", remembered; a link can switch it on for that visit with `?fight=1` or `#fight=1`, e.g. `/#mode=samurai&fight=1`, or off with `fight=0`, without changing the visitor's saved choice; it starts and stops with the page as it stands): the swarm splits into two teams, marked `data-team` on each cursor. Half of it, rounded down, attacks (drawn in red): attackers never build, but whenever they're rested they pick an element on screen and tear it down (the build in reverse). The rest, including the odd one, defend: they build the page, rush any attacker whose teardown has started (catching it in time cancels the attack, restores the element with a flash, and knocks the attacker back, stunned for a few seconds), and rebuild whatever the attackers did manage to tear down. It's roughly balanced: defenders stop around a third of the attacks, and usually only one or two elements are down at any moment. Clicking still works mid-fight. This is another patch to `swarm-intro.js` (the `fight` option).

**Reduced motion**: a visitor whose device is set to reduce motion first sees a full-screen notice and nothing else, with two choices: *play it anyway* (the full animated page) or *show it without animation* (the page, still, with a one-line reminder at the top that keeps the way back to the animation). The choice is remembered.

**What each one is doing**: every cursor, in every mode, carries its current state as `data-state` on its element (and `state` on the library's agent): `intro` (swarming the logo at the start), `moving` (on its way to a job), `building`, `unbuilding` (taking an element apart after a click), `idle`, or a more specific idle activity (`zapping` for a robot firing at the pointer, `striking` for a samurai's iaijutsu at it). In a fight there are also `attacking` (an attacker on its way to tear something down), `defending` (a defender chasing an attacker) and `stunned`. In the figure modes, `data-pose` also says how the figure is drawn at that moment, e.g. `run`, `slash`, `meditate`, `blast`, `cast`, `lurk` or `wall`.

**Where each one is**: an agent has a `goal` (`{x, y}`, the spot it was last sent to; a move sets it at once and the glide follows) and `at()` (`[x, y]`, where it is this moment, mid-move or not). `place(x, y)` puts it somewhere with no glide, for a page that moves a unit itself, frame by frame (Bug Hunt's cursors, the sign's tracing). The figure scripts, which only have the element, use `swarmIntro.at(element)`.

**What state each piece is in**: everything the swarm builds has a record in the library. `swarmIntro.piece(el)` gives `{ built, owner, armor }` (`isBuilt(el)` for short; `allBuilt(root)` for everything inside an element), and `swarmIntro.setPiece(el, { built, owner, armor })` changes it. Each change fires a `swarm:piece` event on the element, with what happened (`built`, `gone` or `changed`) and which figure did it, if one did: the figures' flourishes hang on that. `swarm.busy(el)` says whether a figure sent with `order()` is still on it. The attributes `data-swarm-intro-pending`, `data-owner` and `data-armor` are written from the record for the stylesheets; scripts don't touch them.

**What each figure is working on**: every build and teardown has a record, from the moment a figure sets off until it's over. `swarmIntro.work(element)` gives the one a figure has in hand (or null): the `piece` and its `rect`, `how` (`build` or `unbuild`), the `phase` (`aim`, `drag`, `reveal`, `appear`, or `undo` for a teardown) and `w`/`h`, how big its box is this moment. The figure scripts and the kit animate from that. `a.free()` says whether a figure has nothing to do. `swarm.hire(fn)` offers a job to whoever is free first (or, with `{ all: true }`, to every figure as it comes free), and `swarm.settled()` is a promise for when no build is under way: the home page uses both to change its layout, `/now` the first to put up its frame and progress line.

Each mode has its own background, all moving the same way (drifting down, fainter behind the text; they don't react to the mouse): **normal** is the matrix glyph rain, **samurai** is cherry blossom petals tumbling down from a sakura branch in the top-left corner, **robot** is deep space, a twinkling starfield with faint, distant asteroids drifting through it, and **wizard** is an arcane night sky, with glowing motes of gold and violet light drifting and swaying down among slowly falling twinkles, and **ninja** is a moonlit night in the rain, thin streaks slanting down past a pale moon.

In samurai, robot, wizard and ninja modes the figures also collide: overlapping samurai shove each other apart, and two that run into each other fast clash, with a spark and both knocked back. swarm-intro still decides every cursor's real route, so this is done with a small offset on each figure that springs back to its cursor; a figure that's mid-cut or firing holds its line.

To add a mode: add its name to `MODES` in `index.html` and `resume.html` (the script in each one's head), a button in each one's `.modes` nav, and its setup in `assets/swarm-page.js`.

Everything from earlier versions (the text rain, drones, tractor mode, the version history and the alternate rooms) is still in the git history.

Run locally: `python -m http.server 8765`, then open http://localhost:8765.

## Swarm Wars (`/fight_game`)

A separate page with no résumé content (`fight_game.html`), in the page menu. It runs swarm-intro and all four figure modes at once: two swarms fight over a field of glowing code panels, each panel a swarm target.

- **The field**: a 24 x 12 grid of about 120 panels. Each side has a fortress that starts built in its colour (corner towers, brick walls with a gate facing the middle, a keep in the centre); between them is a mirrored no-man's-land of empty panels.
- **Spawning**: one row of buttons per side (up to 18 a side); units march in from their own edge. **Auto battle** keeps both sides spawning (mostly fighters, a few sentinels and warders, the losing side a bit faster). **Reset** starts over.
- **Roles** (the `traits` option; lives show as pips under each unit):
  - **cursor**, swarmer (2 lives, fast): grabs empty panels first; defends nearby.
  - **samurai**, duelist (4 lives, hits for 2): hunts enemy units, raiders first, and duels them with its iaijutsu; defends from far away.
  - **robot**, sentinel (5 lives, slow): plants itself on one of its fortress panels (keep, then towers, then walls). That panel can't be torn down while it stands, and it lasers any enemy that comes close. To take the panel, an enemy has to beat it in a duel.
  - **wizard**, warder (2 lives): holds a spot in its fortress and casts a ward circle; every one of its team's panels inside is shielded the same way. It also **repels**: anyone coming into the ward is hit with a bolt and blasted back out past its edge, stunned for a moment (no damage; a teardown in progress is called off). Ninjas can dodge it, and a unit duelling the wizard itself isn't pushed out, since beating the wizard is how a ward is broken.
  - **ninja**, raider (2 lives, very fast): ignores the middle and goes for the enemy's keep and towers; dodges half of all interceptions and duels with a smoke blink.
- **Everyone** also rushes enemies on their way to tear down their team's panels (a clash costs the raider lives equal to the defender's hits), tears down enemy panels with their mode's teardown, and builds empty panels with their mode's build. Shielded panels are outlined with a ◆. At 0 lives a unit is deleted in a burst of glyphs.
- **Winning a round**: take the enemy keep. A keep is sealed (double outline) while its side holds at least two of its four towers, and fortress pieces are armoured: a tower takes 3 teardowns, a keep 5 (pips in the corner show the armour left, 2 and 4 to start with; each teardown costs one, cracks show the damage, and the piece falls to the next teardown once they are gone). When a keep falls, the loser's units are deleted one by one and its panels glitch and collapse; the winner's swarm flies into formation and spells out **GREEN WINS** / **RED WINS** across the field (its survivors, topped up with extra cursors in its colour); then both fortresses rise again from the keeps outwards and the next round starts. The header keeps the round score. In auto battle, rounds run about 30-60 seconds.
- **How it fits together**: the library's `add({team, kind})` spawns a unit at any time; each mode script can be scoped to its own kind (`samuraiMode({ scoped: true })`, keyed on the cursor's `data-kind`), and every mode rule in `site.css` has a per-unit twin keyed on `data-kind` / `data-side`, so all the figures share one page in team colours.

## Swarm Band (`/band`)

Make music by spawning the swarm (`band.html`), in the page menu as "band".

- **The grid**: a 16-step sequencer, one row per sound, with a playhead sweeping left to right. A built note sounds when the playhead reaches it (Web Audio, all synthesised; the bass and chords follow a 4-bar cycle of A minor, A minor, F, G, and the lead stays on the A minor pentatonic so any pattern fits).
- **The players**: each kind of unit is a musician with its own rows: robots drum (kick, snare), cursors play bass, samurai tick the hats, wizards stab chords, ninjas play the lead. Use + and − to add or remove players (up to 4 of a kind). A part only sounds while it has at least one player; its rows dim otherwise, and the notes are kept.
- **How they write**: every couple of seconds a free player builds a note in its rows, weighted towards where that sound usually falls (kick on the beat, snare on 2 and 4, chords off the beat), up to a size that grows with the number of players; after that it now and then takes a note apart so the part keeps changing. Between jobs the players walk along their rows with the playhead. Clicking a square has a player add or remove that note. Tempo, pause and "clear the notes" are in the header.
- Built on the library's puppet mode: `order(agent, el, "unbuild")` and `remove(agent)` were added for it.

## Amen (`/amen`)

The Amen break, taken apart (`amen.html`), in the page menu as "amen". Everything is in the one file. It deliberately does **not** load the swarm library: the figures and their effects sat on top of the slices and the phone edit sheet, so this is the one page without them.

- **The sound**: `assets/amen-break.wav`, four bars of the recording (16-bit mono, 137 bpm, about 600 KB), made from the four natural-tempo one-bar cuts in the KAN Samples "Amen Break Tribute" pack. Each bar was resampled by at most 1.5% to the same length so that 32 equal slices sit on the grid. The page reads the WAV by hand at load and uses it as the default break ("the recording" in the picker). If the file can't be loaded it falls back to "synthesized": five drums (kick, snare, ghost note, ride, crash) made as sample arrays, placed on a 64-step grid in Gregory Coleman's pattern and mixed down at 136 bpm; that one is always in the picker too. Either way the loop is cut into 32 eighth-note slices, each classed as mostly kick, snare or ride by its low-frequency share and energy, which sets its colour everywhere. The "original" style plays a break at its own tempo.
- **The engine**: a pattern of 32 slots, each naming a slice plus reverse, repeat (×1–4), pitch and mute. A look-ahead scheduler plays it; slices that follow on from each other carry on as one unbroken sound, anything else is a 3 ms crossfade.
- **Header**: views, play, tempo, `sound ▾`, more. The sound panel holds the break picker, `+ add yours`, pitch, "faster is higher, like a record", grit (saturation, then fewer bits) and tone (a low-pass). A length row appears only for your own files.
- **Styles**: original, hip hop, hardcore, jungle, drum & bass, breakcore. Each sets a cut, a tempo, grit and tone; the tooltip has the history. `chop it up` makes a random jungle-style cut; `undo` (also ctrl+z) steps back. On phones the row scrolls sideways.
- **Three views of the same state** (`?view=chop|drum|orbit`, remembered; the old `?view=time` falls back to slices):
  - **slices** (default): the original strip on top, your version below as 4 bars × 8. Tap a slice to open its editor beside it (a bottom sheet on phones, with the grid shrunk to stay visible above it): sound ◀ ▶, pitch, repeat, reverse, mute, reset. Drag to swap; drag a slice down from the strip. Keys `1–8 q–i a–k z–,` hit the slots; arrows move, Alt+arrow moves the slot.
  - **drum hits**: the 64-step hit grid. Any edit is mixed down again, so the slices follow. `halftime`, `double`, `fill`, `clear`, `reset hits`.
  - **circle**: one ring per bar under a sweeping playhead, with the styles row on top. Drag a ring (or focus the circle and use the arrow keys) to turn that bar; drag the hub to scrub; spin ½×, 1×, 2× or backwards.
- **Your own breaks**: `+ add yours` in the sound panel, or drop audio files anywhere. Leading silence is trimmed; the length (1, 2, 4 or 8 bars) is whichever puts the tempo nearest 145 bpm, and can be corrected in the panel. A kit for the drum-hits view is lifted from the file's own slices. Files stay in the browser.

## Swarm Sign (`/signs`)

A sign written by the swarm (`signs.html`; `/other` was once its address, and an old `/other?say=...` link still opens the sign with its message, by way of Slop City's page).

- **The board**: 59 x 15 pixels, two lines of a 5 x 7 pixel font (up to 10 characters a line; the second line is gold). The page works out which pixels the text needs; 24 units (every kind) each take the nearest pixel that's wrong, building the missing ones and taking apart the ones that shouldn't be lit, with their own animations. When the sign is right they line up underneath and rest.
- **What it says**: by default the time and date (in the visitor's own time zone), so the swarm rewrites the changed digits every minute. Type a message (up to 20 characters: letters, numbers and `. , : ! ? ' - + / *`, where `*` is a heart) and the swarm rewrites the sign. The message goes into the address as `?say=...`, so "copy link" gives a link that opens with your message being written: e.g. `/signs?say=HELLO+WORLD`.
- **Style: trace**: the "style" button switches from pixels to trace, where the swarm *is* the writing. Every stroke of every letter gets one to three figures (all one kind per letter, more on longer strokes) that run along it non-stop, round a loop or there and back, leaving a fading light trail, so the letter stays drawn while they move. When the text changes, figures on unchanged letters keep running; the rest walk to their new strokes, extras fade out and new ones run in. It's saved for next time and goes in the link as `?style=trace` (e.g. `/signs?say=HI&style=trace`).
- With reduced motion (and no "play it anyway" choice saved from the résumé page), the sign just shows the text, with a "play it anyway" button to bring the swarm in. The music pages follow the same saved choice for their backgrounds.

**Page menu**: every page has a "more" dropdown in its top right (`assets/menu.js`): résumé, then three groups, each a submenu: **games** (wars = `/fight_game`, tower), **music** (now playing, amen, band) and **misc** (signs); then **slop city** (`/slop-city`), a link of its own. On a wide screen with a mouse a submenu opens to the side as you point at it (or on a click); on a phone it opens in place, and the current page's group starts open. Esc closes a submenu, then the menu.

## Slop City (`/slop-city`)

`slop-city.html`, in the page menu as "slop city" (the page was called Other, at `/other`, until 2026-12-19; the Worker sends `/other` and `/other.html` there, keeping the query): tiles linking to applications that live on their own subdomains. The apps are listed once, in `assets/apps.js` (address, name, a one-line description, colour, a small original line drawing), and this page draws a tile for each. The home page draws its "slop city" group from the same list, so adding or renaming an app is one edit there. (That group has the key `elsewhere` in `GROUPS` in `assets/home.js`, where its heading, "slop city · all in progress", is set.) The page's own line says they are all in progress too. No swarm on this page.

**Deploy lines and order.** Each tile shows, at its foot, how many times its app has been deployed and how long ago the last one was ("Deploy 22 - 1 hour ago"), and the line at the top holds the order: **by last updated**, **by most deploys** or **A to Z**, a button like the made page's that steps through the three, remembered in the browser. The numbers come from `/api/apps` (`worker/apps.js`), which reads Cloudflare's own records, not GitHub: it lists the account's custom domains (each subdomain and the Worker behind it), then each Worker's builds, and counts the successful production deploys (not failed, preview or pull-request builds); "updated" is when the newest one finished, or, for a Worker deployed by hand, when it was last changed. Only subdomains of the site's own domain (`APPS_DOMAIN` in `wrangler.jsonc`) are counted, so a new app's numbers are there as soon as its subdomain is live (its tile comes from `assets/apps.js`). The answer is refreshed every 10 minutes in the background, and one more than an hour old (after a quiet spell) is replaced before it is shown, waiting 3 seconds at most. It needs two secrets in the Cloudflare dashboard, never in this repository: `CF_API_TOKEN` (an API token with one read-only permission, Account › Workers Metadata › Read) and `CF_ACCOUNT_ID`. Without them, or if Cloudflare can't be reached, the page shows the list's own order, no lines, no button. Nothing links to GitHub.

## Bug Hunt (`/tower`)

`tower.html`, in the page menu as "tower" (the old `/new` address redirects here). Bugs crawl in from every edge towards the core in the middle of the screen, and the swarm defends it with each kind's **attack** (not their build animations). **You place the defenders**: pick a kind in the header and click anywhere to put one there (up to 24; a ring shows its range; "clear the swarm" starts over). Click a defender to select it: its range ring follows it around, labelled, until you click somewhere else. It begins with a small crew scattered round the core. Each kind fights its own way:

- **robot**, a turret: plants itself exactly where you put it; the longest range (its laser); the bug fries.
- **wizard**: drifts slowly round its spot; long range; a bolt from its staff that splashes bugs close by; the bug is zapped apart.
- **samurai**: guards its spot; when a bug comes within range it does the iaijutsu (crouch, vanish), cuts straight through it and lands on the far side, sheathes there, then walks back. The bug freezes where it was cut and falls apart in two halves at the click of the sheath. Three points a hit.
- **ninja**: blinks in puffs of smoke from spot to spot near where you put it (leaning towards the closest bug), and flies at bugs with a **serpent kick**: airborne, leg driven out straight, it leaps through the bug and lands past it (two points); the bug is booted away spinning.
- **cursor**: never stops: patrols the whole screen, heading for a bug no other cursor is after (or wandering when there's none), dashing in to click it (a ripple); the bug is squashed flat.

Bugs come in waves that grow and speed up: plain bugs (NullPointer, OffByOne, Typo, 404, NaN), fast zig-zagging glitches (RaceCondition, Flaky), Heisenbugs that jump somewhere else now and then so attacks aimed at them can miss, and slow, tough Memory Leaks that leave a trail. A bug that reaches the core costs integrity; at 0 it's a kernel panic and the core reboots a couple of waves back. "Release bugs" throws in a handful at once. Built on the library's puppet mode, with `act(agent, fn)` for the cursor's dash and the samurai's dash-through (the cursors' patrol is drawn every frame); the ninja's kick is a pose any page can call with `data-kick` (until when).
