"""The home page's style switch: from a built page, switch directory / tiles / showcase back and forth and check
that each change finishes (the swarm carries the pieces) with nothing left mid-move, dimmed or overflowing, then
the same with each figure mode. Needs the local server (see common.py).

  python3 tools/home_styles.py
"""
import asyncio, sys
from playwright.async_api import async_playwright
from common import open_page, browser, report

STATE = """() => { const els=[...document.querySelectorAll('#content h1, #content h2, #content p, #content a.item')];
  return { style: document.documentElement.dataset.style, busy: window.__home.busy(),
    stuck: els.filter(e => e.style.transform || e.classList.contains('is-waiting') || e.classList.contains('is-carried')).length,
    over: document.documentElement.scrollWidth > innerWidth } }"""

async def switch(pg, to, maxwait=12000):
    t = 0; carried = 0
    await pg.click(f'.styles [data-style="{to}"]')
    while t < maxwait:
        await pg.wait_for_timeout(100); t += 100
        carried = max(carried, await pg.evaluate("document.querySelectorAll('.is-carried').length"))
        if not await pg.evaluate("window.__home.busy()"): break
    return t, carried

async def main():
    ok = True
    async with async_playwright() as p:
        b = await browser(p)
        for mode in ["normal", "samurai", "robot", "wizard", "ninja"]:
            pg = await open_page(b, "/index.html#style=tiles", init=f"try{{localStorage.setItem('mode','{mode}')}}catch(e){{}}")
            await pg.wait_for_timeout(7000)        # let the swarm build the top of the page
            problems, notes = [], []
            for to in (["directory", "showcase", "tiles", "showcase", "directory"] if mode == "normal" else ["directory", "tiles"]):
                t, carried = await switch(pg, to)
                await pg.wait_for_timeout(300); st = await pg.evaluate(STATE)
                notes.append(f"{to} {t/1000:.1f}s, {carried} carried")
                if st["busy"] or st["stuck"] or st["over"] or st["style"] != to: problems.append((to, st))
            ok &= report(f"style switches ({mode})", problems + ([("errors", pg.errs[:3])] if pg.errs else []), "; ".join(notes))
            await pg.context.close()
        await b.close()
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main())
