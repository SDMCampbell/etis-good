"""Shared set-up for the page tests in tools/.

The pages are opened in headless Chromium (Playwright for Python) from a local server, with stand-ins for
everything outside the repo: Google Fonts are blocked, the Worker's /api/made, /api/listening and
/api/listening/recent answer with made-up data, Spotify covers are a drawn square, and Spotify's iframe API is a
small stub that makes an empty iframe. Nothing here talks to the real Spotify, the real AI or the live site.

Settings (environment variables):
  SITE      the local server to test, default http://127.0.0.1:8791 (python3 -m http.server 8791 from the repo)
  CHROMIUM  path to a Chromium/Chrome binary, if Playwright's own isn't installed (leave unset otherwise)
  HEADED=1  show the browser instead of running headless
Screenshots go to tools/out/ (ignored by git).
"""
import asyncio, json, os, time
from pathlib import Path
from playwright.async_api import async_playwright

SITE = os.environ.get("SITE", "http://127.0.0.1:8791").rstrip("/")
OUT = Path(__file__).resolve().parent / "out"
OUT.mkdir(exist_ok=True)
NOW_MS = int(time.time() * 1000)

# a made-up square "cover", drawn here so no real artwork is needed
COVER = b"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1d3b2a"/>
<circle cx="32" cy="32" r="20" fill="none" stroke="#39FF7A" stroke-width="3"/><circle cx="32" cy="32" r="4" fill="#39FF7A"/></svg>"""

# what /api/made answers (the home page's "Made already" line and the made page)
MADE = {"status": "ok", "sort": "recent", "total": 18, "from": 0, "next": None,
        "words": [{"word": w} for w in ["clam", "insurance", "excavator", "cow", "speedster", "mech", "dragon"]]}

# two made-up tracks for /api/listening
T = {"status": "playing", "name": "Sample Track", "artists": ["Sample Artist", "Another Artist"], "album": "Sample Album (Deluxe)",
     "art": "https://i.scdn.co/image/small1", "cover": "https://i.scdn.co/image/big1",
     "url": "https://open.spotify.com/track/sample1", "progress": 96000, "duration": 257448}
T2 = {"status": "playing", "name": "Next Sample", "artists": ["Second Artist"], "album": "Second Album",
      "art": "https://i.scdn.co/image/small2", "cover": "https://i.scdn.co/image/big2",
      "url": "https://open.spotify.com/track/sample2", "progress": 5000, "duration": 320000}

def track(i, name, artists, mins_ago, **kw):
    return {"name": name, "artists": artists, "album": "Album %d" % i, "art": "https://i.scdn.co/image/s%d" % i,
            "cover": "https://i.scdn.co/image/b%d" % i, "url": "https://open.spotify.com/track/t%d" % i,
            "at": NOW_MS - mins_ago * 60000, **kw}

# what /api/listening/recent answers ("previous songs" on /now)
RECENT = {"status": "ok", "tracks": [track(1, "Earlier Song", ["Artist A"], 3), track(2, "Another Earlier Song", ["Artist B", "Artist C"], 7),
          track(3, "A very long song title that goes on and on well past where a row can hold it (Extended Mix)", ["One", "Two", "Three"], 15),
          {"veiled": True, "at": NOW_MS - 30 * 60000}] + [track(10 + i, "Song %d" % i, ["Band %d" % i], 60 * (i + 1)) for i in range(8)]}

# what /api/apps answers (Slop City's deploy counts): made-up numbers for apps in assets/apps.js (one with no numbers here just shows no line)
APPS = {"status": "ok", "at": NOW_MS, "apps": {
    "bigboardenergy.dooged.com": {"deploys": 41, "updated": NOW_MS - 3 * 3600000},
    "iai.dooged.com": {"deploys": 8, "updated": NOW_MS - 3 * 86400000},
    "slicedup.dooged.com": {"deploys": 7, "updated": NOW_MS - 30 * 3600000},
    "mjs.dooged.com": {"deploys": None, "updated": NOW_MS - 20 * 60000},
    "fishin.dooged.com": {"deploys": 75, "updated": NOW_MS - 4 * 86400000},
    "snapling.dooged.com": {"deploys": 1, "updated": NOW_MS - 26 * 86400000},
    "faurmin.dooged.com": {"deploys": 2, "updated": NOW_MS - 40 * 86400000}}}

# Spotify's iframe API, stubbed: createController swaps the slot for an empty iframe; window.__stub.emit(name, data)
# fires player events ("playback_update" with {isPaused, position, duration}) for tests.
SPOTIFY_STUB = """(function(){ var L={}; var ctl={ addListener:function(n,f){(L[n]=L[n]||[]).push(f)}, loadEntity:function(u){ window.__stub.loads.push(u) }, play:function(){ window.__stub.plays++ }, pause:function(){}, resume:function(){}, togglePlay:function(){}, seek:function(){}, destroy:function(){} };
 window.__stub={loads:[],plays:0,opts:null,emit:function(n,d){(L[n]||[]).forEach(function(f){f({data:d})})}};
 var api={createController:function(el,opts,cb){ window.__stub.opts=opts; var f=document.createElement('iframe'); f.setAttribute('width',opts.width); f.setAttribute('height',opts.height); f.title='stub'; el.replaceWith(f); cb(ctl); setTimeout(function(){window.__stub.emit('ready')},50)}};
 setTimeout(function(){ if (window.onSpotifyIframeApiReady) window.onSpotifyIframeApiReady(api) }, 30); })();"""


async def browser(p):
    exe = os.environ.get("CHROMIUM")
    return await p.chromium.launch(executable_path=exe or None, headless=os.environ.get("HEADED") != "1")


async def open_page(b, path, w=1280, h=800, listening=None, recent=None, made=MADE, init=None, motion=None, recent_delay=0, apps=APPS):
    """Open a page of the site with the stand-ins in place. listening / recent / apps: what /api/listening,
    /api/listening/recent and /api/apps answer (a dict, or "500" for a failure). They can be changed while the page is open
    through pg.answers["listening"] / pg.answers["recent"] / pg.answers["apps"]. pg.errs collects script errors."""
    ctx = await b.new_context(viewport={"width": w, "height": h})
    pg = await ctx.new_page()
    pg.errs = []
    pg.answers = {"listening": listening if listening is not None else {"status": "idle"}, "recent": recent if recent is not None else {"status": "ok", "tracks": []}, "apps": apps}
    pg.on("pageerror", lambda e: pg.errs.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: pg.errs.append(m.text) if m.type == "error" and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)   # (not the browser's own notes of a failed request, which tests cause on purpose)

    async def answer(route, key, delay=0):
        if delay: await asyncio.sleep(delay)
        a = pg.answers[key]
        if a == "500": await route.fulfill(status=500, body="x")
        else: await route.fulfill(body=json.dumps(a), content_type="application/json")

    await pg.route("https://fonts.g*/**", lambda r: r.abort())
    await pg.route("https://i.scdn.co/**", lambda r: r.fulfill(body=COVER, content_type="image/svg+xml"))
    await pg.route("https://open.spotify.com/embed/iframe-api/v1", lambda r: r.fulfill(body=SPOTIFY_STUB, content_type="text/javascript"))
    await pg.route("**/api/made**", lambda r: r.fulfill(body=json.dumps(made), content_type="application/json"))
    await pg.route("**/api/listening", lambda r: answer(r, "listening"))
    await pg.route("**/api/listening/recent", lambda r: answer(r, "recent", recent_delay))
    await pg.route("**/api/apps", lambda r: answer(r, "apps"))
    if motion == "off": await pg.add_init_script("try{localStorage.setItem('motion','off')}catch(e){}")
    if init: await pg.add_init_script(init)
    await pg.goto(SITE + path)
    return pg


async def skip_intro(pg, before=1500, after=800):
    """Let the swarm start, press Esc (shows the page at once), and wait a moment."""
    await pg.wait_for_timeout(before); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(after)


def report(label, problems, extra=""):
    print(("PASS " if not problems else "FAIL ") + label + (" | " + extra if extra else "") + ("" if not problems else " | " + json.dumps(problems[:5], ensure_ascii=False)))
    return not problems
