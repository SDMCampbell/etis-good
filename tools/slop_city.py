"""Slop City (/slop-city): each tile's deploy line ("Deploy 22 - 1 hour ago", at the tile's foot), and the order
switch in the line at the top ("by last updated" / "by most deploys" / "A to Z"), with made-up answers standing in
for /api/apps:
  - the lines and the starting order; a click switches the order and keeps the keyboard on the button; the choice
    is remembered after a reload;
  - no answer (no token, an error, odd data): the page as written, no lines, no button;
  - an app the answer doesn't know keeps its place after the known ones;
  - the home page's group lists the same apps.
Needs the local server (see common.py). Screenshots go to tools/out/.

  python3 tools/slop_city.py
"""
import asyncio, sys
from playwright.async_api import async_playwright
from common import open_page, browser, report, OUT, APPS, NOW_MS

LOOK = """() => ({ note: document.querySelector('.o-note').textContent, button: !!document.getElementById('sort'),
  order: [...document.querySelectorAll('#tiles a.o-tile')].map(a => new URL(a.href).hostname.split('.')[0]),
  lines: [...document.querySelectorAll('#tiles a.o-tile')].map(a => (a.querySelector('.o-stats') || {}).textContent || ''),
  focus: document.activeElement && document.activeElement.id, saved: localStorage.getItem('slopSort'),
  over: document.documentElement.scrollWidth > innerWidth })"""
LIST = "() => APPS.map(a => [a.host.split('.')[0], a.name])"     # the apps, from assets/apps.js

def by(field, page, known=APPS["apps"]):
    """the order the tiles should be in: highest first, then the apps with no number, in the list's order"""
    n = lambda h: (known.get(h + ".dooged.com") or {}).get(field)
    return sorted([h for h in page if n(h) is not None], key=lambda h: -n(h)) + [h for h in page if n(h) is None]

async def main():
    ok = True
    async with async_playwright() as p:
        b = await browser(p)
        pg = await open_page(b, "/slop-city.html", w=1440, h=900); await pg.wait_for_timeout(800)
        d = await pg.evaluate(LOOK); names = dict(await pg.evaluate(LIST)); page = list(names)
        want = by("updated", page); line = dict(zip(d["order"], d["lines"]))
        ok &= report("starts by last updated", ([] if d["order"] == want else [d["order"]]) + ([] if "by last updated" in d["note"] else [d["note"]]) + pg.errs[:2], d["note"])
        ok &= report("tile lines", [] if line["mjs"] == "updated <1 hour ago" and line["bigboardenergy"] == "Deploy 41 - 3 hours ago" and line["snapling"] == "Deploy 1 - 26 days ago" else [d["lines"]], " | ".join(d["lines"]))
        last = await pg.evaluate("[...document.querySelectorAll('#tiles a.o-tile')].every(a => a.lastElementChild.classList.contains('o-stats') || !a.querySelector('.o-stats'))")
        ok &= report("line at the foot of each tile", [] if last else ["not last"])
        await pg.screenshot(path=str(OUT / "slop_by_updated.png"), full_page=True)
        await pg.click("#sort"); await pg.wait_for_timeout(200); d = await pg.evaluate(LOOK)
        want = by("deploys", page)
        ok &= report("click: by most deploys", ([] if d["order"] == want else [d["order"]]) + ([] if "by most deploys" in d["note"] else [d["note"]]) + ([] if d["focus"] == "sort" else ["focus lost"]) + ([] if d["saved"] == "deploys" else ["not saved"]))
        await pg.screenshot(path=str(OUT / "slop_by_deploys.png"), full_page=True)
        await pg.click("#sort"); await pg.wait_for_timeout(200); d = await pg.evaluate(LOOK)
        want = sorted(page, key=lambda h: names[h].lower())
        ok &= report("click again: A to Z", ([] if d["order"] == want else [d["order"]]) + ([] if "A to Z" in d["note"] else [d["note"]]) + ([] if d["focus"] == "sort" and d["saved"] == "az" else ["focus or save"]))
        await pg.screenshot(path=str(OUT / "slop_az.png"), full_page=True)
        await pg.reload(); await pg.wait_for_timeout(800); d = await pg.evaluate(LOOK)
        ok &= report("remembered after a reload", [] if d["order"] == want and "A to Z" in d["note"] else [d])
        await pg.focus("#sort"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(200); d = await pg.evaluate(LOOK)
        ok &= report("Enter steps back round to by last updated", [] if d["order"] == by("updated", page) and "by last updated" in d["note"] and d["focus"] == "sort" else [d])
        await pg.context.close()

        for label, ans in [("no token (off)", {"status": "off", "why": "unset"}), ("error", "500"), ("odd data", {"status": "ok", "apps": {"x": 1, "iai.dooged.com": {"deploys": "lots", "updated": "soon"}}}),
                           ("not JSON-shaped", {"status": "ok", "apps": None})]:
            pg = await open_page(b, "/slop-city.html", apps=ans); await pg.wait_for_timeout(800); d = await pg.evaluate(LOOK)
            ok &= report("fallback: " + label, ([] if d["order"] == page else [d["order"]]) + (["button shown"] if d["button"] else []) + ([] if not any(d["lines"]) else [d["lines"]]) + pg.errs[:2], d["note"])
            await pg.context.close()

        part = {"status": "ok", "apps": {"snapling.dooged.com": {"deploys": 3, "updated": NOW_MS - 3600000 * 2}, "iai.dooged.com": {"deploys": 9, "updated": NOW_MS - 86400000 * 9}}}
        pg = await open_page(b, "/slop-city.html", apps=part); await pg.wait_for_timeout(800); d = await pg.evaluate(LOOK)
        ok &= report("only some apps known", [] if d["order"] == by("updated", page, part["apps"]) else [d["order"]], " | ".join(d["lines"]))
        await pg.context.close()

        # the home page's group is the same apps, in the list's order, with the same words
        ROW = "(sel, n, l) => [...document.querySelectorAll(sel)].map(a => [a.href, a.querySelector(n).textContent, a.querySelector(l).textContent])"
        pg = await open_page(b, "/index.html"); home = await pg.evaluate("() => (%s)('[data-g=elsewhere] a.item', '.i-name', '.i-line')" % ROW); await pg.context.close()
        pg = await open_page(b, "/slop-city.html", apps="500"); await pg.wait_for_timeout(500)
        slop = await pg.evaluate("() => (%s)('a.o-tile', '.o-name', '.o-desc')" % ROW); await pg.context.close()
        ok &= report("the home page lists the same apps", [] if slop and home == slop else [home, slop], "%d apps" % len(slop))
        await b.close()
    print("screenshots in", OUT)
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main())
