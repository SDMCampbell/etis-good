"""Width sweeps: open a page and resize it from 320 to 1920px wide in 20px steps, checking at every width that
nothing makes the page scroll sideways, nothing sticks out of its box or off screen, and no script errors.
Then saves screenshots at 1440, 1024 and 390 to tools/out/ to look at.

  python3 tools/sweep.py                 every page below
  python3 tools/sweep.py home now        only those

Pages: home (in each of its three styles), resume, now, slop-city, made, listening, signs, amen, music, band,
fight_game, tower. Needs the local server (see common.py).
"""
import asyncio, sys
from playwright.async_api import async_playwright
from common import open_page, browser, skip_intro, report, OUT, T, RECENT

# general checks, on any page
GENERAL = """() => { const R=e=>e.getBoundingClientRect(), bad=[];
  // (a row meant to scroll sideways, like amen's styles on a phone, may hold things past the edge)
  const inScroller = e => { for (let a=e.parentElement; a && a!==document.body; a=a.parentElement) { const o=getComputedStyle(a).overflowX; if (o==='auto'||o==='scroll') return true; } return false; };
  document.querySelectorAll('h1, h2, p, a, button, img, .site-menu-slot').forEach(e => { const r=R(e);
    if (r.width && getComputedStyle(e).visibility!=='hidden' && !e.closest('.swarm-intro-cursor, .matrix, [hidden]') && !inScroller(e) && (r.right>innerWidth+1 || r.left<-1))
      bad.push((e.className && e.className.baseVal===undefined ? e.className : e.tagName)+' off screen at '+Math.round(r.left)+'..'+Math.round(r.right)); });
  return { over: document.documentElement.scrollWidth>innerWidth, bad: bad.slice(0,4) } }"""

# extra checks for some pages
EXTRA = {
  "home": """() => { const R=e=>e.getBoundingClientRect(), hit=(a,b)=>!(a.left>=b.right-0.5||a.right<=b.left+0.5||a.top>=b.bottom-0.5||a.bottom<=b.top+0.5), bad=[];
    const st=R(document.querySelector('.styles')), md=R(document.querySelector('.modes')), h1=R(document.querySelector('#content h1'));
    if (hit(st,md)) bad.push('style switch touches the mode bar'); if (hit(st,h1)||hit(md,h1)) bad.push('a bar touches the heading');
    document.querySelectorAll('a.item').forEach(it => { const r=R(it); it.querySelectorAll('.i-path,.i-name,.i-line,.i-long,.i-go,.i-pan,.i-icon,.i-num').forEach(c => { const q=R(c);
      if (q.width && (q.right>r.right+1||q.left<r.left-1||q.bottom>r.bottom+1||q.top<r.top-1)) bad.push(it.dataset.k+' '+c.className+' sticks out'); }); });
    return bad }""",
  "slop-city": """() => { const R=e=>e.getBoundingClientRect(), bad=[]; document.querySelectorAll('.o-tile').forEach(t => { const r=R(t);
    t.querySelectorAll('*').forEach(c => { const q=R(c); if (q.width && (q.right>r.right+1||q.left<r.left-1||q.bottom>r.bottom+1)) bad.push(t.querySelector('.o-name').textContent+' part sticks out'); }); });
    return bad }""",
  "now": """() => { const R=e=>e.getBoundingClientRect(), bad=[], c=document.querySelector('.n-cover');
    if (c) { const r=R(c); if (Math.abs(r.width-r.height)>1) bad.push('cover not square'); }
    const box=R(document.getElementById('content'));
    document.querySelectorAll('.n-prev-item').forEach(row => { const q=R(row); if (q.left<box.left-10||q.right>box.right+10) bad.push('previous-songs row outside the page'); });
    return bad }""",
}

PAGES = {   # name: (path, what /api/listening answers)
  "resume": ("/resume.html", None), "now": ("/now.html", T), "slop-city": ("/slop-city.html", None), "made": ("/made.html", None),
  "listening": ("/listening.html", None), "signs": ("/signs.html", None), "amen": ("/amen.html", None), "music": ("/music.html", None),
  "band": ("/band.html", None), "fight_game": ("/fight_game.html", None), "tower": ("/tower.html", None),
}


async def sweep(b, name, path, listening=None, kind=None):
    pg = await open_page(b, path, w=1920, h=900, listening=listening, recent=RECENT)
    await skip_intro(pg, 2000, 600)
    for _ in range(60):                 # /now: let the figures finish carrying the frame's bricks in (scattered for this width)
        if not await pg.evaluate("document.querySelectorAll('.n-brick.is-out').length"): break
        await pg.wait_for_timeout(250)
    problems = []
    for w in range(320, 1921, 20):
        await pg.set_viewport_size({"width": w, "height": 900}); await pg.wait_for_timeout(60)
        g = await pg.evaluate(GENERAL)
        bad = (["page scrolls sideways"] if g["over"] else []) + g["bad"]
        if (kind or name) in EXTRA: bad += await pg.evaluate(EXTRA[kind or name])
        if bad: problems.append((w, bad[:3]))
    for w in (1440, 1024, 390):
        await pg.set_viewport_size({"width": w, "height": 900}); await pg.wait_for_timeout(250)
        await pg.screenshot(path=str(OUT / f"{name}_{w}.png"), full_page=True)
    ok = report(f"{name}: widths 320-1920", problems + ([("errors", pg.errs[:3])] if pg.errs else []))
    await pg.context.close()
    return ok


async def main(names):
    async with async_playwright() as p:
        b = await browser(p)
        ok = True
        if not names or "home" in names:
            for st in ["directory", "tiles", "showcase"]:
                ok &= await sweep(b, "home-" + st, "/index.html#style=" + st, kind="home")
        for name, (path, listening) in PAGES.items():
            if not names or name in names: ok &= await sweep(b, name, path, listening)
        await b.close()
    print("screenshots in", OUT)
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main(sys.argv[1:]))
