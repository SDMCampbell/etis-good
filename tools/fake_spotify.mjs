// A stand-in for Spotify's accounts and API hosts, for local tests (tools/worker_listening.py drives it).
// Run: node tools/fake_spotify.mjs   (port 8899, or FAKE_SPOTIFY_PORT)
// Point wrangler dev at it with --var SPOTIFY_ACCOUNTS_URL:http://127.0.0.1:8899 --var SPOTIFY_API_URL:http://127.0.0.1:8899
// and the made-up app keys --var SPOTIFY_CLIENT_ID:test-id --var SPOTIFY_CLIENT_SECRET:test-secret.
// What it answers is set by POSTing JSON to /_set; /_get returns its state (calls counted, last requests seen).
import http from "node:http";
const S = { mode: "track", explicit: false, tokenFails: 0, expired: false, rotate: false, calls: { token: 0, playing: 0, authorize: 0 }, progress: 61000, startedAt: Date.now(),
  name: "Inner City Life", artists: ["Goldie", "Diane Charlemagne"], duration: 252000, validAccess: new Set(), refresh: "refresh-1", n: 0, retryAfter: 0, lastAuth: null, lastTokenBody: null };
const send = (res, code, body, headers = {}) => { res.writeHead(code, { "content-type": "application/json", ...headers }); res.end(body === null ? "" : JSON.stringify(body)); };
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  let raw = ""; for await (const c of req) raw += c;
  if (url.pathname === "/_set") { Object.assign(S, JSON.parse(raw || "{}")); if (JSON.parse(raw || "{}").progress !== undefined) S.startedAt = Date.now(); if (Array.isArray(S.validAccess)) S.validAccess = new Set(S.validAccess); return send(res, 200, { ok: true }); }
  if (url.pathname === "/_get") return send(res, 200, { ...S, validAccess: [...S.validAccess] });
  if (url.pathname === "/authorize") {            // the sign-in page: straight back with a code (or ?deny)
    S.calls.authorize++; S.lastAuth = Object.fromEntries(url.searchParams);
    const back = new URL(url.searchParams.get("redirect_uri"));
    if (S.deny) back.searchParams.set("error", "access_denied"); else back.searchParams.set("code", "code-" + (++S.n));
    back.searchParams.set("state", url.searchParams.get("state"));
    res.writeHead(302, { location: String(back) }); return res.end();
  }
  if (url.pathname === "/api/token") {
    S.calls.token++; const b = new URLSearchParams(raw); S.lastTokenBody = Object.fromEntries(b); S.lastTokenAuth = req.headers.authorization;
    if (req.headers.authorization !== "Basic " + Buffer.from("test-id:test-secret").toString("base64")) return send(res, 400, { error: "invalid_client" });
    if (S.tokenFails > 0) { S.tokenFails--; return send(res, 503, { error: "server_error" }); }
    if (b.get("grant_type") === "authorization_code") {
      if (!/^code-/.test(b.get("code") || "")) return send(res, 400, { error: "invalid_grant" });
      const t = "access-" + (++S.n); S.validAccess.add(t); S.expired = false;
      return send(res, 200, { access_token: t, token_type: "Bearer", scope: S.scope || "user-read-currently-playing user-read-recently-played", expires_in: 3600, refresh_token: S.refresh });
    }
    if (b.get("grant_type") === "refresh_token") {
      if (S.expired || b.get("refresh_token") !== S.refresh) return send(res, 400, { error: "invalid_grant", error_description: "Refresh token expired" });
      const t = "access-" + (++S.n); S.validAccess.add(t);
      const out = { access_token: t, token_type: "Bearer", scope: "user-read-currently-playing", expires_in: 3600 };
      if (S.rotate) { S.refresh = "refresh-" + (++S.n); out.refresh_token = S.refresh; }
      return send(res, 200, out);
    }
    return send(res, 400, { error: "unsupported_grant_type" });
  }
  if (url.pathname === "/v1/me/player/currently-playing") {
    S.calls.playing++;
    const tok = (req.headers.authorization || "").replace("Bearer ", "");
    if (!S.validAccess.has(tok)) return send(res, 401, { error: { status: 401, message: "The access token expired" } });
    if (S.mode === "429") return send(res, 429, { error: { status: 429 } }, { "retry-after": String(S.retryAfter || 7) });
    if (S.mode === "500") return send(res, 500, { error: {} });
    if (S.mode === "nothing") { res.writeHead(204); return res.end(); }
    if (S.mode === "garbage") { res.writeHead(200, { "content-type": "application/json" }); return res.end("{not json"); }
    const progress = Math.min(S.duration, S.progress + (S.mode === "paused" ? 0 : Date.now() - S.startedAt));
    if (S.mode === "episode") return send(res, 200, { is_playing: true, progress_ms: progress, currently_playing_type: "episode", item: null });
    if (S.mode === "ad") return send(res, 200, { is_playing: true, progress_ms: 0, currently_playing_type: "ad", item: null });
    const item = S.item || { name: S.name, explicit: S.explicit, duration_ms: S.duration, type: "track",
      artists: S.artists.map((n) => ({ name: n })), external_urls: { spotify: S.url || "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC" },
      album: { name: "Timeless", images: S.images || [{ url: "https://i.scdn.co/image/ab67616d0000b273aaaa", width: 640, height: 640 }, { url: "https://i.scdn.co/image/ab67616d00001e02aaaa", width: 300, height: 300 }, { url: "https://i.scdn.co/image/ab67616d00004851aaaa", width: 64, height: 64 }] } };
    return send(res, 200, { timestamp: Date.now(), progress_ms: progress, is_playing: S.mode !== "paused", currently_playing_type: "track", item });
  }
  if (url.pathname === "/v1/me/player/recently-played") {
    S.calls.recent = (S.calls.recent || 0) + 1; S.lastRecentQuery = url.search;
    const tok = (req.headers.authorization || "").replace("Bearer ", "");
    if (!S.validAccess.has(tok)) return send(res, 401, { error: { status: 401 } });
    if (S.recentMode === "403") return send(res, 403, { error: { status: 403, message: "Insufficient client scope" } });
    if (S.recentMode === "429") return send(res, 429, { error: { status: 429 } }, { "retry-after": "40" });
    if (S.recentMode === "500") return send(res, 500, { error: {} });
    if (S.recentMode === "garbage") { res.writeHead(200, { "content-type": "application/json" }); return res.end("{nope"); }
    const mk = (r, i) => ({ played_at: new Date(Date.now() - (r.ago || (i + 1) * 4) * 60000).toISOString(), context: null,
      track: r.raw || { id: r.id || "id" + i, name: r.name, explicit: !!r.explicit, duration_ms: 200000, type: "track", artists: (r.artists || ["Someone"]).map((n) => ({ name: n })),
        external_urls: { spotify: r.url || "https://open.spotify.com/track/id" + i }, album: { name: r.album || "An Album", images: r.images || [{ url: "https://i.scdn.co/image/big" + i, width: 640, height: 640 }, { url: "https://i.scdn.co/image/mid" + i, width: 300, height: 300 }, { url: "https://i.scdn.co/image/small" + i, width: 64, height: 64 }] } } });
    return send(res, 200, { items: (S.recent || []).map(mk), limit: 30 });
  }
  send(res, 404, { error: "no such path " + url.pathname });
}).listen(+process.env.FAKE_SPOTIFY_PORT || 8899, "127.0.0.1", () => console.log("fake spotify on 8899"));
