"""The Worker's Spotify routes (/api/listening, /api/listening/recent, connect, disconnect) against the stand-in
Spotify in tools/fake_spotify.mjs. Nothing real is called and no real key or password is used.

Start both first, from the repo folder, in two terminals:
  node tools/fake_spotify.mjs
  npx wrangler dev --port 8787 --var MAKER:mock --var REMAKE_KEY:local-test-key \\
      --var SPOTIFY_CLIENT_ID:test-id --var SPOTIFY_CLIENT_SECRET:test-secret \\
      --var SPOTIFY_ACCOUNTS_URL:http://127.0.0.1:8899 --var SPOTIFY_API_URL:http://127.0.0.1:8899
then:
  python3 tools/worker_listening.py

The Worker keeps answers and tokens in memory. To start a case from a clean slate this script appends a comment to
worker/listening.js so wrangler reloads it, and puts the file back as it was when it ends (even on an error or
Ctrl-C). Don't edit that file while it runs.
"""
import atexit, json, signal, sys, time, urllib.request, urllib.error
from pathlib import Path

W = "http://127.0.0.1:8787"; F = "http://127.0.0.1:8899"; KEY = "local-test-key"
SRC = Path(__file__).resolve().parent.parent / "worker" / "listening.js"
ORIG = SRC.read_bytes(); N = [0]  # bytes, so Windows line endings never creep in
def restore(*_):
    SRC.write_bytes(ORIG)
atexit.register(restore)
signal.signal(signal.SIGINT, lambda *_: sys.exit(1))

def req(url, data=None, headers={}, method=None):
    r = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=10) as f: return json.loads(f.read() or b"null")
    except urllib.error.HTTPError as e: return json.loads(e.read() or b"null")
def fake(**kw): return req(F + "/_set", kw)
def state(): return req(F + "/_get")
def fresh():
    N[0] += 1; SRC.write_bytes(ORIG + b"// test reload %d\n" % N[0]); time.sleep(3.5)
def now(): return req(W + "/api/listening")
def recent(): return req(W + "/api/listening/recent")
OWNER = {"x-remake-key": KEY, "origin": W, "content-type": "application/json"}
def connect():
    d = req(W + "/api/listening/connect", {}, OWNER, "POST")
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a): return None
    op = urllib.request.build_opener(NoRedirect)
    loc = None
    for url in (d["url"],):
        try: op.open(url)
        except urllib.error.HTTPError as e: loc = e.headers["location"]
    try: op.open(loc)
    except urllib.error.HTTPError as e: return e.headers["location"]
OK = [True]
def check(label, cond, got):
    print(("PASS " if cond else "FAIL ") + label + ("" if cond else " | got " + json.dumps(got, ensure_ascii=False)[:300]))
    OK[0] &= bool(cond)

BASE = dict(mode="track", explicit=False, item=None, images=None, url=None, progress=61000, duration=252000, name="Sample Track",
            artists=["Sample Artist"], retryAfter=0, recentMode=None, scope=None, deny=False, expired=False, tokenFails=0)
REC = [dict(name="Song A", artists=["Artist A"], ago=4, id="a"), dict(name="Song A", ago=8, id="a"), dict(name="Song B", ago=12, id="b"),
       dict(name="Song C", ago=90, id="c")] + [dict(name="Old %d" % i, ago=200 + i * 5, id="o%d" % i) for i in range(20)]

try:
    try: req(F + "/_get"); req(W + "/api/listening")
    except Exception as e: sys.exit("Start fake_spotify.mjs and wrangler dev first (see the top of this file): " + str(e))

    # connecting
    fake(**BASE, recent=REC)
    check("connect needs the password", req(W + "/api/listening/connect", {}, {**OWNER, "x-remake-key": "wrong"}, "POST").get("status") in ("denied", "locked"), None)
    back = connect(); check("connect round trip", back and back.endswith("#connected"), back)
    check("asks Spotify for both permissions", "user-read-recently-played" in (state().get("lastAuth") or {}).get("scope", ""), state().get("lastAuth"))

    # /api/listening
    fresh(); a = now(); c0 = state()["calls"]["playing"]; now(); now()
    check("playing", a.get("status") == "playing" and a.get("name") == "Sample Track", a)
    check("answer held (Spotify not asked again)", state()["calls"]["playing"] == c0, state()["calls"])
    for label, kw, want in [("paused", dict(mode="paused"), "idle"), ("nothing playing", dict(mode="nothing"), "idle"), ("podcast", dict(mode="episode"), "idle"),
                            ("ad", dict(mode="ad"), "idle"), ("Spotify 500", dict(mode="500"), "unknown"), ("asked too often", dict(mode="429"), "unknown"), ("not JSON", dict(mode="garbage"), "unknown")]:
        fake(**{**BASE, **kw}); fresh(); d = now(); check("listening: " + label, d.get("status") == want, d)
    fake(**{**BASE, "item": {"name": "<img src=x>" + "A" * 400, "explicit": False, "duration_ms": 1000, "artists": [{"name": "<b>x</b>"}, None],
                             "album": {"name": "x", "images": [{"url": "javascript:alert(1)", "width": 300}, {"url": "https://evil.example/a.png", "width": 300}]},
                             "external_urls": {"spotify": "https://open.spotify.com.evil.example/x"}}}); fresh(); d = now()
    check("listening: hostile data cut down", d.get("art") is None and d.get("url") is None and len(d.get("name", "")) <= 160, d)

    # /api/listening/recent
    fake(**BASE, recent=REC); fresh(); d = recent()
    names = [t.get("name") for t in d.get("tracks", [])]
    check("recent: 12 songs, a repeat shown once", d.get("status") == "ok" and len(names) == 12 and names[:3] == ["Song A", "Song B", "Song C"], names)
    c0 = state()["calls"].get("recent", 0); recent(); recent()
    check("recent: held for a minute", state()["calls"].get("recent", 0) == c0, state()["calls"])
    for label, kw, want in [("old connection (403)", dict(recentMode="403"), "scope"), ("429", dict(recentMode="429"), "ok"), ("500", dict(recentMode="500"), "ok"), ("not JSON", dict(recentMode="garbage"), "ok")]:
        fake(**{**BASE, "recent": REC, **kw}); fresh(); d = recent(); check("recent: " + label, d.get("status") == want, d)
    fake(**{**BASE, "recent": REC, "scope": "user-read-currently-playing"}); connect(); fresh()
    c0 = state()["calls"].get("recent", 0); d = recent()
    check("recent: connected without the permission says so without asking Spotify", d.get("status") == "scope" and state()["calls"].get("recent", 0) == c0, d)

    # disconnecting
    fake(**BASE, recent=REC); connect()
    d = req(W + "/api/listening/disconnect", {}, OWNER, "POST")
    check("disconnect", d.get("status") == "disconnected" and now().get("status") == "off" and recent().get("status") == "off", [d, now(), recent()])
finally:
    restore()
sys.exit(0 if OK[0] else 1)
