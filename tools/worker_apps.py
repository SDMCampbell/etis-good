"""The Worker's /api/apps (Slop City's deploy counts) against the stand-in Cloudflare API in tools/fake_cloudflare.mjs.
Nothing real is called and no real token is used.

Start both first, from the repo folder, in two terminals:
  node tools/fake_cloudflare.mjs
  npx wrangler dev --port 8787 --var MAKER:mock --var CF_API_URL:http://127.0.0.1:8898 --var CF_API_TOKEN:test-token --var CF_ACCOUNT_ID:acct --var APPS_DOMAIN:dooged.com
then:
  python3 tools/worker_apps.py

The Worker keeps its answer in memory and in its local store for 10 minutes (and waits for a fresh one once it is
over an hour old). To start each case from a clean slate
this script deletes the stored answer from wrangler's local store and appends a comment to worker/apps.js so wrangler
reloads it; it always puts worker/apps.js back as it was. Don't edit that file while it runs.
"""
import atexit, json, shutil, signal, subprocess, sys, time, urllib.request, urllib.error
from pathlib import Path

W = "http://127.0.0.1:8787"; F = "http://127.0.0.1:8898"
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "worker" / "apps.js"
ORIG = SRC.read_bytes(); N = [0]  # bytes, so Windows line endings never creep in
NPX = shutil.which("npx") or "npx"  # npx.cmd on Windows
def restore(*_): SRC.write_bytes(ORIG)
atexit.register(restore)
signal.signal(signal.SIGINT, lambda *_: sys.exit(1))

def req(url, data=None, method=None):
    r = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None, headers={"content-type": "application/json"}, method=method)
    try:
        with urllib.request.urlopen(r, timeout=20) as f: return json.loads(f.read() or b"null")
    except urllib.error.HTTPError as e: return json.loads(e.read() or b"null")
def fake(**kw): return req(F + "/_set", kw)
def state(): return req(F + "/_get")
def fresh():
    """a new isolate with no stored answer: the stored copy is deleted from wrangler's local store, and a changed
    file makes wrangler reload the Worker (its memory goes)"""
    subprocess.run("npx wrangler kv key delete apps:stats --binding MADE --local", shell=True, cwd=ROOT, capture_output=True)
    N[0] += 1; SRC.write_bytes(ORIG + b"// test reload %d\n" % N[0]); time.sleep(3.5)
def apps(): return req(W + "/api/apps")
OK = [True]
def check(label, cond, got):
    print(("PASS " if cond else "FAIL ") + label + ("" if cond else " | got " + json.dumps(got, ensure_ascii=False)[:400]))
    OK[0] &= bool(cond)

H = 3600 * 1000
NOW = int(time.time() * 1000)
iso = lambda ms: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(ms / 1000))
def build(ago_h, outcome="success", deploy="npx wrangler deploy", source="push"):
    t = NOW - int(ago_h * H)
    return {"build_uuid": "b%d" % t, "created_on": iso(t - 60000), "stopped_on": iso(t), "build_outcome": outcome, "status": "stopped",
            "build_trigger_metadata": {"branch": "main", "build_trigger_source": source, "deploy_command": deploy}}

DOMAINS = [{"hostname": h, "service": s, "enabled": True} for h, s in [
    ("slicedup.dooged.com", "slicedup"), ("iai.dooged.com", "mobile-stickfiguregame"), ("fishin.dooged.com", "fishin"),
    ("snapling.dooged.com", "snapling"), ("mjs.dooged.com", "mechaijutsu"), ("bigboardenergy.dooged.com", "big-board-energy"),
    ("dooged.com", "etis-good"), ("old.example.com", "someone-else")]]
SCRIPTS = [{"id": n, "tag": "tag-" + n, "modified_on": iso(NOW - 50 * H)} for n in
           ["slicedup", "mobile-stickfiguregame", "fishin", "snapling", "mechaijutsu", "big-board-energy", "etis-good", "someone-else"]]
BUILDS = {
    "tag-slicedup": [build(30), build(31, "fail"), build(40), build(41, deploy="npx wrangler versions upload"), build(50, source="pull_request")],
    "tag-mobile-stickfiguregame": [build(70)] * 1 + [build(80 + i) for i in range(7)],
    "tag-fishin": [build(5 + i) for i in range(450)],          # three pages of 200
    "tag-snapling": [build(2)],
    "tag-mechaijutsu": [],                                       # deployed by hand: no builds
    "tag-big-board-energy": [build(1, "fail")],
}

try:
    try: state(); req(W + "/api/made")
    except Exception as e: sys.exit("Start fake_cloudflare.mjs and wrangler dev first (see the top of this file): " + str(e))

    fake(mode="ok", domains=DOMAINS, scripts=SCRIPTS, builds=BUILDS); fresh()
    d = apps(); a = d.get("apps", {})
    check("ok", d.get("status") == "ok", d)
    check("only the site's subdomains", set(a) == {x["hostname"] for x in DOMAINS[:6]}, sorted(a))
    check("slicedup: 2 production deploys (not the failed, preview or pull-request ones)", a.get("slicedup.dooged.com", {}).get("deploys") == 2, a.get("slicedup.dooged.com"))
    check("slicedup: updated = newest production build", abs(a["slicedup.dooged.com"]["updated"] - (NOW - 30 * H)) < 2000, a["slicedup.dooged.com"])
    check("fishin: 450 builds across three pages", a.get("fishin.dooged.com", {}).get("deploys") == 450, a.get("fishin.dooged.com"))
    check("mech game: no builds -> no count, updated from the Worker's last change", a.get("mjs.dooged.com") == {"deploys": None, "updated": NOW - 50 * H - (NOW - 50 * H) % 1000}, a.get("mjs.dooged.com"))
    check("agent board: only a failed build -> no count", a.get("bigboardenergy.dooged.com", {}).get("deploys") is None, a.get("bigboardenergy.dooged.com"))
    c = dict(state()["calls"]); apps(); apps()
    check("held: Cloudflare not asked again", state()["calls"] == c, [c, state()["calls"]])

    # how old a stored answer may be: under 10 minutes, kept; 10 to 60, shown at once and refreshed behind;
    # over an hour, the request waits for a fresh one
    def stored(age_min):
        old = {"at": NOW - int(age_min * 60000), "body": {"status": "ok", "at": 1, "apps": {"old.dooged.com": {"deploys": 1, "updated": 1}}}}
        subprocess.run([NPX, "wrangler", "kv", "key", "put", "apps:stats", json.dumps(old), "--binding", "MADE", "--local"], cwd=ROOT, capture_output=True)
        N[0] += 1; SRC.write_bytes(ORIG + b"// test reload %d\n" % N[0]); time.sleep(3.5)
    fake(mode="ok", domains=DOMAINS, scripts=SCRIPTS, builds=BUILDS)
    stored(5); d = apps(); check("5-minute-old answer: kept, Cloudflare not asked", "old.dooged.com" in d.get("apps", {}) and not state()["calls"], [d, state()["calls"]])
    stored(30); d = apps(); time.sleep(1.5); d2 = apps()
    check("30-minute-old answer: shown at once, then refreshed", "old.dooged.com" in d.get("apps", {}) and "slicedup.dooged.com" in d2.get("apps", {}), [d, d2])
    stored(120); d = apps(); check("2-hour-old answer: the request waits for a fresh one", "slicedup.dooged.com" in d.get("apps", {}), d)
    fake(mode="500"); stored(120); t0 = time.time(); d = apps(); t1 = time.time() - t0; d2 = apps()
    check("2-hour-old answer, Cloudflare down: old one shown, no long wait, not asked again at once", "old.dooged.com" in d.get("apps", {}) and t1 < 3.5 and "old.dooged.com" in d2.get("apps", {}), [d, round(t1, 1), state()["calls"]])

    fake(mode="builds500", domains=DOMAINS, scripts=SCRIPTS, builds=BUILDS); fresh()
    d = apps(); check("builds failing: still answers, dates from the Worker's last change", d.get("status") == "ok" and d["apps"]["snapling.dooged.com"]["deploys"] is None, d)
    fake(mode="500"); fresh()
    check("Cloudflare down with nothing stored: error, no crash", apps().get("status") == "error", apps())
    fake(mode="ok", domains=[{"hostname": "x.dooged.com"}, {"hostname": 5, "service": "a"}, None, {"hostname": "evil.dooged.com.example.com", "service": "a"}], scripts=[None, {"id": "a"}], builds={}); fresh()
    d = apps(); check("odd data: only well-formed subdomains", d.get("status") == "ok" and list(d["apps"]) == [], d)
finally:
    restore()
print("(also: with CF_API_TOKEN unset, /api/apps answers {status: off}; run wrangler dev without the CF_ vars to see it)")
sys.exit(0 if OK[0] else 1)
