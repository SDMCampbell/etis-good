"""The now playing page (/now), with made-up answers standing in for the Worker and Spotify:
  - the build: frame of bricks, cover shown whole, the progress line last, no figure over the cover;
  - "previous songs": rows, links, covers waiting for their words, the song playing now not listed;
  - a track change with Spotify's player open (same player kept, the song that ended goes on top);
  - a check that fails: the page keeps the track, until it must be over;
  - nothing playing, an old connection ("scope"), failures, a slow list, animation off, hostile text;
  - each figure mode.
Needs the local server (see common.py). Screenshots go to tools/out/.

  python3 tools/now_page.py
"""
import asyncio, sys, time
from playwright.async_api import async_playwright
from common import open_page, browser, skip_intro, report, OUT, T, T2, RECENT, NOW_MS

LOOK = """() => { const R=e=>e.getBoundingClientRect(), s=document.querySelector('.n-prev'), c=document.querySelector('.n-cover');
  const rows=s ? [...s.querySelectorAll('.n-prev-item')] : [];
  const out={ title:(document.querySelector('.n-title')||{}).textContent, rows: rows.length, links: rows.filter(r=>r.tagName==='A').length,
    first: rows.slice(0,2).map(r=>r.querySelector('.n-prev-name').textContent), logoInList: !!(s && s.querySelector('.n-logo')),
    hiddenCovers: rows.filter(r=>getComputedStyle(r.querySelector('.n-prev-cover')).visibility==='hidden').length,
    pendingTop: document.querySelectorAll('.now [data-swarm-intro-pending]').length, prog: (document.querySelector('.n-prog')||{className:'-'}).className,
    over: document.documentElement.scrollWidth>innerWidth, injected: document.querySelectorAll('#content img[src^=x], #content b, #content script').length };
  if (c) { const cr=R(c); out.figuresOnCover=[...document.querySelectorAll('.swarm-intro-cursor')].filter(k=>{const q=R(k), x=q.left+2, y=q.top+2; return x>cr.left&&x<cr.right&&y>cr.top&&y<cr.bottom}).length;
    out.coverShown=getComputedStyle(c).visibility==='visible'; }
  return out }"""

async def main():
    ok = True
    async with async_playwright() as p:
        b = await browser(p)

        # 1. the build, with no Esc: the progress line must come after the rest
        for mode in ["normal", "samurai", "robot", "wizard", "ninja"]:
            pg = await open_page(b, "/now.html", h=720, listening=T, recent=RECENT, init=f"try{{localStorage.setItem('mode','{mode}')}}catch(e){{}}")
            t0 = time.time(); line = None; d = {}
            while time.time() - t0 < 25:
                d = await pg.evaluate(LOOK)
                if d["prog"] == "n-prog": line = time.time() - t0; break
                await pg.wait_for_timeout(250)
            problems = []
            if line is None: problems.append("progress line never shown")
            if d.get("pendingTop"): problems.append("top of the page not built when the line came in")
            if d.get("figuresOnCover"): problems.append("a figure over the cover")
            if not d.get("coverShown"): problems.append("cover not shown")
            ok &= report(f"build ({mode})", problems + pg.errs[:2], f"line at {line and round(line, 1)}s, {d.get('rows')} previous songs")
            if mode == "normal": await pg.screenshot(path=str(OUT / "now_built.png"))
            await pg.context.close()

        # 2. previous songs, after Esc
        pg = await open_page(b, "/now.html", listening=T, recent=RECENT); await skip_intro(pg, 1500, 5000)
        d = await pg.evaluate(LOOK)
        ok &= report("previous songs", ([] if d["rows"] == 10 else [f"{d['rows']} rows, not 10"]) + ([] if d["links"] == 9 else [f"{d['links']} links, not 9 (one is veiled)"])
                     + (["covers still hidden"] if d["hiddenCovers"] else []) + pg.errs[:2], f"first: {d['first']}")
        await pg.screenshot(path=str(OUT / "now_previous.png"), full_page=True); await pg.context.close()

        # 3. the song playing now at the top of Spotify's list isn't shown as a previous song
        r2 = dict(RECENT, tracks=[dict(RECENT["tracks"][0], url=T["url"], name=T["name"])] + RECENT["tracks"][1:])
        pg = await open_page(b, "/now.html", listening=T, recent=r2); await skip_intro(pg, 1500, 2500)
        d = await pg.evaluate(LOOK)
        ok &= report("song playing now not listed", [] if d["first"] and d["first"][0] != T["name"] else ["it is listed"])
        await pg.context.close()

        # 4. a track change with the player open: same player, the song that ended goes on top
        te = dict(T, progress=T["duration"] - 4000)
        pg = await open_page(b, "/now.html", listening=te, recent=RECENT); await skip_intro(pg, 1500, 1500)
        await pg.click(".n-play"); await pg.wait_for_timeout(600)
        await pg.evaluate("window.__frame = document.querySelector('#npPlayer iframe')")
        pg.answers["listening"] = T2
        await pg.wait_for_timeout(9000)
        d = await pg.evaluate(LOOK); same = await pg.evaluate("document.querySelector('#npPlayer iframe') === window.__frame")
        ok &= report("track change with the player open", ([] if d["title"] == T2["name"] else ["title not changed"]) + ([] if same else ["player replaced"])
                     + ([] if d["first"] and d["first"][0] == T["name"] else ["ended song not on top"]) + pg.errs[:2])
        await pg.context.close()

        # 5. a check that fails isn't a track change: the page stays, until the track must be over
        for label, bad in [("Spotify doesn't say", {"status": "unknown"}), ("the request fails", "500")]:
            pg = await open_page(b, "/now.html", listening=T, recent=RECENT); await skip_intro(pg, 1500, 1000)
            await pg.evaluate("window.__title = document.querySelector('.n-title')")
            pg.answers["listening"] = bad
            await pg.evaluate("window.__now.ask()"); await pg.wait_for_timeout(800)
            same = await pg.evaluate("document.querySelector('.n-title') === window.__title && window.__now.state().status === 'playing'")
            await pg.evaluate("window.__now.state().seen -= 600000; window.__now.ask()"); await pg.wait_for_timeout(5500)
            gone = await pg.evaluate("document.querySelector('.n-title').textContent")
            pg.answers["listening"] = {"status": "idle"}
            await pg.evaluate("window.__now.ask()"); await pg.wait_for_timeout(5500)
            idle = await pg.evaluate("document.querySelector('.n-title').textContent")
            ok &= report("a failed check: " + label, ([] if same else ["page rewritten"]) + ([] if gone.startswith("can't tell") else ["after the track: " + gone])
                         + ([] if idle.startswith("nothing") else ["once Spotify answers: " + idle]) + pg.errs[:2])
            await pg.context.close()

        # 6. other states
        hostile = {"status": "ok", "tracks": [{"name": "<img src=x onerror=alert(1)>", "artists": ["<b>x</b>", 5, None], "art": "javascript:alert(1)", "url": "http://open.spotify.com/x", "at": "bad"},
                                              {"name": None}, {}, {"veiled": True, "at": NOW_MS}, {"name": "Fine", "artists": ["A"], "at": NOW_MS - 120000}]}
        cases = [("nothing playing", {"status": "idle"}, RECENT, {}, lambda d: d["rows"] and d["logoInList"]),
                 ("old connection (scope)", T, {"status": "scope"}, {}, lambda d: d["rows"] == 0),
                 ("list request fails", T, "500", {}, lambda d: d["rows"] == 0),
                 ("Spotify off", {"status": "off", "why": "none"}, {"status": "off", "why": "none"}, {}, lambda d: d["rows"] == 0),
                 ("list 3s slow", T, RECENT, {"recent_delay": 3}, lambda d: d["rows"] == 10),
                 ("animation off", T, RECENT, {"motion": "off"}, lambda d: d["rows"] == 10),
                 ("hostile text", T, hostile, {}, lambda d: d["rows"] == 3 and not d["injected"])]
        for label, listening, recent, kw, good in cases:
            pg = await open_page(b, "/now.html", listening=listening, recent=recent, **kw); await skip_intro(pg, 1500, 4500)
            d = await pg.evaluate(LOOK)
            ok &= report(label, ([] if good(d) else [d]) + (["page scrolls sideways"] if d["over"] else []) + pg.errs[:2])
            await pg.context.close()
        await b.close()
    print("screenshots in", OUT)
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main())
