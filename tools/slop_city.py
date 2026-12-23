"""Slop City (/slop-city): each tile's deploy line ("Deploy 22 - 1 hour ago", at the tile's foot), and the order
switch in the line at the top ("by last updated" / "by most deploys" / "A to Z"), with made-up answers standing in
for /api/apps:
  - the lines and the starting order; a click switches the order and keeps the keyboard on the button; the choice
    is remembered after a reload;
  - no answer (no token, an error, odd data): the page as written, no lines, no button;
  - an app the answer doesn't know keeps its place after the known ones.
Needs the local server (see common.py). Screenshots go to tools/out/.

  python3 tools/slop_city.py
"""
import asyncio, sys
from playwright.async_api import async_playwright
from common import open_page, browser, report, OUT, APPS, NOW_MS

LOOK = """() => ({ note: document.querySelector('.o-note').textContent, button: !!document.getElementById('sort'),
  order: [...document.querySelectorAll('#tiles a.o-tile')].map(a => a.querySelector('.o-name').textContent),
  lines: [...document.querySelectorAll('#tiles a.o-tile')].map(a => (a.querySelector('.o-stats') || {}).textContent || ''),
  focus: document.activeElement && document.activeElement.id, saved: localStorage.getItem('slopSort'),
  over: document.documentElement.scrollWidth > innerWidth })"""
PAGE_ORDER = ["Agent Board & Lounge", "Mobile Samurai", "Mobile Slice", "Desktop Mech Game", "Mobile Fishin", "Snapling", "Faurmin"]

async def main():
    ok = True
    async with async_playwright() as p:
        b = await browser(p)
        pg = await open_page(b, "/slop-city.html", w=1440, h=900); await pg.wait_for_timeout(800)
        d = await pg.evaluate(LOOK)
        want = ["Desktop Mech Game", "Agent Board & Lounge", "Mobile Slice", "Mobile Samurai", "Mobile Fishin", "Snapling", "Faurmin"]
        ok &= report("starts by last updated", ([] if d["order"] == want else [d["order"]]) + ([] if "by last updated" in d["note"] else [d["note"]]) + pg.errs[:2], d["note"])
        ok &= report("tile lines", [] if d["lines"][0] == "updated <1 hour ago" and d["lines"][1] == "Deploy 41 - 3 hours ago" and d["lines"][5] == "Deploy 1 - 26 days ago" else [d["lines"]], " | ".join(d["lines"]))
        last = await pg.evaluate("[...document.querySelectorAll('#tiles a.o-tile')].every(a => a.lastElementChild.classList.contains('o-stats') || !a.querySelector('.o-stats'))")
        ok &= report("line at the foot of each tile", [] if last else ["not last"])
        await pg.screenshot(path=str(OUT / "slop_by_updated.png"), full_page=True)
        await pg.click("#sort"); await pg.wait_for_timeout(200); d = await pg.evaluate(LOOK)
        want = ["Mobile Fishin", "Agent Board & Lounge", "Mobile Samurai", "Mobile Slice", "Faurmin", "Snapling", "Desktop Mech Game"]
        ok &= report("click: by most deploys", ([] if d["order"] == want else [d["order"]]) + ([] if "by most deploys" in d["note"] else [d["note"]]) + ([] if d["focus"] == "sort" else ["focus lost"]) + ([] if d["saved"] == "deploys" else ["not saved"]))
        await pg.screenshot(path=str(OUT / "slop_by_deploys.png"), full_page=True)
        await pg.click("#sort"); await pg.wait_for_timeout(200); d = await pg.evaluate(LOOK)
        want = sorted(PAGE_ORDER, key=str.lower)
        ok &= report("click again: A to Z", ([] if d["order"] == want else [d["order"]]) + ([] if "A to Z" in d["note"] else [d["note"]]) + ([] if d["focus"] == "sort" and d["saved"] == "az" else ["focus or save"]))
        await pg.screenshot(path=str(OUT / "slop_az.png"), full_page=True)
        await pg.reload(); await pg.wait_for_timeout(800); d = await pg.evaluate(LOOK)
        ok &= report("remembered after a reload", [] if d["order"] == want and "A to Z" in d["note"] else [d])
        await pg.focus("#sort"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(200); d = await pg.evaluate(LOOK)
        ok &= report("Enter steps back round to by last updated", [] if d["order"][0] == "Desktop Mech Game" and "by last updated" in d["note"] and d["focus"] == "sort" else [d])
        await pg.context.close()

        for label, ans in [("no token (off)", {"status": "off", "why": "unset"}), ("error", "500"), ("odd data", {"status": "ok", "apps": {"x": 1, "iai.dooged.com": {"deploys": "lots", "updated": "soon"}}}),
                           ("not JSON-shaped", {"status": "ok", "apps": None})]:
            pg = await open_page(b, "/slop-city.html", apps=ans); await pg.wait_for_timeout(800); d = await pg.evaluate(LOOK)
            ok &= report("fallback: " + label, ([] if d["order"] == PAGE_ORDER else [d["order"]]) + (["button shown"] if d["button"] else []) + ([] if not any(d["lines"]) else [d["lines"]]) + pg.errs[:2], d["note"])
            await pg.context.close()

        part = {"status": "ok", "apps": {"snapling.dooged.com": {"deploys": 3, "updated": NOW_MS - 3600000 * 2}, "iai.dooged.com": {"deploys": 9, "updated": NOW_MS - 86400000 * 9}}}
        pg = await open_page(b, "/slop-city.html", apps=part); await pg.wait_for_timeout(800); d = await pg.evaluate(LOOK)
        ok &= report("only some apps known", [] if d["order"] == ["Snapling", "Mobile Samurai", "Agent Board & Lounge", "Mobile Slice", "Desktop Mech Game", "Mobile Fishin", "Faurmin"] else [d["order"]], " | ".join(d["lines"]))
        await pg.context.close()
        await b.close()
    print("screenshots in", OUT)
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main())
