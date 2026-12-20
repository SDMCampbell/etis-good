# tools/: local checks for the site

Tests that open the site in headless Chromium, with made-up stand-ins for everything outside the repo (the Worker's
APIs, Spotify, Google Fonts). Nothing here calls the real Spotify, the real AI or the live site, and nothing here
needs a real key or password. This folder is not part of the website (`.assetsignore` keeps it off Cloudflare).

## Set-up, once

```
pip install playwright
python3 -m playwright install chromium
```

If Playwright's own Chromium can't be installed, point `CHROMIUM` at any Chrome or Chromium binary instead.

On Windows, use whichever Python you installed Playwright into for every command below (often `python`, not
`python3`: `python3` and `py` can be a different install from the Microsoft Store), and a temp folder of your own
in place of `/tmp/dry`. Everything else runs as written, in PowerShell or Git Bash.

## The page checks

Start a plain local server from the repo folder (the pages are static; the tests stand in for the Worker):

```
python3 -m http.server 8791
```

Then, in a second terminal, also from the repo folder:

| command | what it checks | time |
|---|---|---|
| `python3 tools/sweep.py` | every page, resized from 320 to 1920px wide in 20px steps: nothing scrolls sideways, nothing sticks out of its box or off screen, no script errors (the home page in all three styles) | ~2 min |
| `python3 tools/sweep.py home now` | the same, for the pages named | |
| `python3 tools/home_styles.py` | the home page's directory / tiles / showcase switch: each change finishes, nothing left mid-move, in every figure mode | ~1 min |
| `python3 tools/slop_city.py` | `/slop-city`: each tile's deploy line, the order switch (click, Enter, remembered), and the page as written when there are no numbers | ~20 s |
| `python3 tools/now_page.py` | `/now`: the build (progress line last, no figure over the cover), "previous songs", a track change with the player open, nothing playing, failures, hostile text, every figure mode | ~2 min |

Each line prints `PASS` or `FAIL` with what went wrong; the exit code is 0 only if all passed. Screenshots are saved
in `tools/out/` (ignored by git): look at them, don't just trust the checks.

Settings: `SITE` (default `http://127.0.0.1:8791`), `CHROMIUM`, `HEADED=1` to watch the browser.

## The Worker's Spotify routes

`tools/worker_listening.py` runs the real Worker (`wrangler dev`) against `tools/fake_spotify.mjs`, a stand-in for
Spotify's sign-in and Web API, with made-up keys. Three terminals, from the repo folder:

```
node tools/fake_spotify.mjs
npx wrangler dev --port 8787 --var MAKER:mock --var REMAKE_KEY:local-test-key --var SPOTIFY_CLIENT_ID:test-id --var SPOTIFY_CLIENT_SECRET:test-secret --var SPOTIFY_ACCOUNTS_URL:http://127.0.0.1:8899 --var SPOTIFY_API_URL:http://127.0.0.1:8899
python3 tools/worker_listening.py
```

It covers connecting (password, both permissions asked for), `/api/listening` (playing, paused, podcasts, ads,
errors, hostile data, the held answer) and `/api/listening/recent` (repeats, the hold, old connections without the
permission, errors) and disconnecting. To start each case fresh it briefly appends a comment to
`worker/listening.js` so wrangler reloads, and always puts the file back.

## The Worker's /api/apps

`tools/worker_apps.py` runs the real Worker against `tools/fake_cloudflare.mjs`, a stand-in for the three Cloudflare
API calls it makes (custom domains, Workers, builds), with a made-up token. From the repo folder:

```
node tools/fake_cloudflare.mjs
npx wrangler dev --port 8787 --var MAKER:mock --var CF_API_URL:http://127.0.0.1:8898 --var CF_API_TOKEN:test-token --var CF_ACCOUNT_ID:acct --var APPS_DOMAIN:dooged.com
python3 tools/worker_apps.py
```

It covers which subdomains count, which builds count as deploys (failed, preview and pull-request ones don't), a
Worker deployed by hand, paging past 200 builds, the hour's hold, and Cloudflare failing. Like the Spotify test it
briefly changes `worker/apps.js` to make wrangler reload, and puts it back.

## Also useful

- `npx wrangler dev --var MAKER:mock` runs the whole site with the Worker and a stand-in for the AI (see "Make" in
  the main README). `--var REMAKE_KEY:local-test-key` sets a made-up remake password.
- `npx wrangler deploy --dry-run --outdir /tmp/dry` checks the Worker builds without deploying.
