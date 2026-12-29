// "Sam is listening to": the track playing right now on the site owner's Spotify account, for the résumé page.
//
//   /api/listening              GET: {status: "playing", name, artists, album, art, cover, url, progress, duration}
//                               or {status: "playing", veiled: true, ...} for a track Spotify marks explicit
//                               or {status: "idle"}  nothing playing, paused, a podcast or an ad
//                               or {status: "unknown"}  Spotify didn't say (down, too busy, an odd answer): the
//                               pages leave up what they were showing
//                               or {status: "off"}   Spotify isn't connected (why: unset, none or expired)
//   /api/listening/recent       GET: {status: "ok", tracks: [{name, artists, album, art, url, at}, ...]}, the songs
//                               played before this one, newest first (Spotify's own "recently played" list, so it
//                               includes songs played while nobody was on the site), or {status: "scope"} when the
//                               connection was made before this permission was asked for (connect again), or "off"
//   /api/listening/connect      POST with the owner's password in an x-remake-key header (the same REMAKE_KEY
//                               secret as "remake"): answers with the address of Spotify's own sign-in page
//   /api/listening/callback     where Spotify sends the owner back afterwards: the code it brings is traded for
//                               tokens, which are kept in the MADE store under "s:"
//   /api/listening/disconnect   POST with the password: forgets the tokens, and the line leaves the page
//
// Set up once (the page at /listening walks through it): a Spotify app at developer.spotify.com whose redirect
// address is this site's /api/listening/callback, its two keys added in the Cloudflare dashboard as the secrets
// SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET (never in this repository), then "connect" on /listening.
// Spotify ends a connection six months after the sign-in, however much it is used: the line then goes away, and
// /listening says to connect again.
//
// What it costs the site: nothing waits on this. The page asks after it has loaded; this Worker remembers
// Spotify's answer for up to 30 seconds (per Cloudflare location), so Spotify is asked at most about twice a
// minute from each, however many people are looking. If Spotify is slow, down or says no, the answer is "unknown".
//
// Two permissions are asked for: user-read-currently-playing (what is playing) and user-read-recently-played (the
// last songs played, for "previous songs" on /now). Nothing else: this can't see playlists or control playback. Nothing from Spotify reaches the page unchecked: text is cut to length and
// links must be https addresses on Spotify's own hosts (and the page writes them with textContent/setAttribute).

const ACCOUNTS = "https://accounts.spotify.com", API = "https://api.spotify.com";
const SCOPE = "user-read-currently-playing user-read-recently-played";
const RECENT = 12, RECENT_HOLD = 60000;   // how many previous songs, and how long that list is reused
const HOLD = 30000;                     // how long an answer is reused, in ms

// this isolate's memory: the last answer and the access token in use (both also survive without it)
let memo = null;                        // {until, at, body}
let access = null;                      // {token, until}
let recentMemo = null;                  // {until, body}: the "previous songs" list

export async function listening(req, env, url, h) {
  const path = url.pathname.replace(/\/$/, "");
  if (path === "/api/listening") {
    if (req.method !== "GET" && req.method !== "HEAD") return h.json({ status: "bad" }, 405);
    return h.json(await now(env));
  }
  if (path === "/api/listening/recent") {
    if (req.method !== "GET" && req.method !== "HEAD") return h.json({ status: "bad" }, 405);
    return h.json(await recent(env));
  }
  if (path === "/api/listening/callback") return callback(env, url);
  if (path === "/api/listening/connect" || path === "/api/listening/disconnect") {
    if (req.method !== "POST") return h.json({ status: "bad" }, 405);
    if (h.foreign(req)) return h.json({ status: "bad" }, 403);                 // only this site's own page may ask
    if (!env.MADE) return h.json({ status: "error", message: "There's no storage yet." }, 503);
    const no = await h.locked(req, env); if (no) return no;                    // ...and only with the password
    return path.endsWith("/connect") ? connect(env, url, h) : disconnect(env, h);
  }
  return h.json({ status: "bad" }, 404);
}

const accounts = (env) => String(env.SPOTIFY_ACCOUNTS_URL || ACCOUNTS).replace(/\/$/, "");     // (the two _URL
const api = (env) => String(env.SPOTIFY_API_URL || API).replace(/\/$/, "");                    //  variables are for tests)
const keys = (env) => (env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET ? "Basic " + btoa(env.SPOTIFY_CLIENT_ID + ":" + env.SPOTIFY_CLIENT_SECRET) : null);
const callbackAt = (origin) => origin + "/api/listening/callback";

/* ---------------- what's playing ---------------- */

// The answer for the page: the remembered one while it's fresh, else Spotify's. Progress is moved on by however
// long the answer has been held, so the page's progress line is right whenever it asks.
async function now(env) {
  const t = Date.now();
  if (!memo || t >= memo.until) {
    let body, hold = HOLD;
    try { ({ body, hold = HOLD } = await ask(env)); }
    catch (err) { console.error("listening: " + (err && err.message)); body = { status: "unknown" }; }
    memo = { at: Date.now(), until: Date.now() + hold, body };
  }
  const b = memo.body;
  if (b.status !== "playing") return b;
  return { ...b, progress: Math.min(b.duration, b.progress + (Date.now() - memo.at)) };
}

async function ask(env) {
  if (!keys(env) || !env.MADE) return { body: { status: "off", why: "unset" }, hold: 60000 };
  const auth = await env.MADE.get("s:auth", "json");
  if (!auth || !auth.refresh) return { body: { status: "off", why: (await env.MADE.get("s:gone")) ? "expired" : "none" }, hold: 60000 };

  const res = await spotify(env, auth, "/v1/me/player/currently-playing");
  if (!res) return { body: { status: "off", why: "expired" }, hold: 60000 };
  if (res.status === 429) {                                  // asked too often: wait as long as Spotify says (5 minutes at most)
    const wait = Math.min(300, Math.max(30, +res.headers.get("retry-after") || 30));
    return { body: { status: "unknown" }, hold: wait * 1000 };
  }
  if (res.status === 204) return { body: { status: "idle" } };         // nothing is playing
  if (res.status !== 200) return { body: { status: "unknown" } };
  const body = shape(await res.json(), env);
  // a new track: the one before it has just joined "previous songs", so that list is asked for afresh
  if (memo && memo.body && memo.body.status === "playing" && (body.status !== "playing" || body.url !== memo.body.url || body.name !== memo.body.name)) recentMemo = null;
  // ask again as soon as the track is over, if that's sooner than the usual hold
  const hold = body.status === "playing" && body.duration ? Math.max(5000, Math.min(HOLD, body.duration - body.progress + 1500)) : HOLD;
  return { body, hold };
}

// GET a Web API address with a working access token (a new one, once, if Spotify says the one in use ran out).
// null when the connection is over.
async function spotify(env, auth, path) {
  let token = await bearer(env, auth);
  if (!token) return null;
  let res = await fetch(api(env) + path, { headers: { authorization: "Bearer " + token } });
  if (res.status === 401) {                                  // the access token ran out early: get another, once
    access = null; await env.MADE.delete("s:access");
    token = await bearer(env, auth);
    if (!token) return null;
    res = await fetch(api(env) + path, { headers: { authorization: "Bearer " + token } });
  }
  return res;
}

// Spotify's answer, cut down to what the page shows. Only music counts: a podcast episode, an ad or a pause is "idle".
function shape(d, env) {
  const t = d && d.item;
  if (!d || !d.is_playing || d.currently_playing_type !== "track" || !t || typeof t.name !== "string") return { status: "idle" };
  const duration = Math.max(0, Math.floor(+t.duration_ms || 0)), progress = Math.min(duration, Math.max(0, Math.floor(+d.progress_ms || 0)));
  // A track Spotify marks explicit keeps its name to itself (this is a résumé), unless LISTENING_EXPLICIT is "show".
  if (t.explicit && String(env.LISTENING_EXPLICIT || "").toLowerCase() !== "show") return { status: "playing", veiled: true, progress, duration };
  return { status: "playing", ...track(t), progress, duration };
}
const text = (s, n) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");
// one track's name, artists, album, covers and link, checked
function track(t) {
  const artists = (Array.isArray(t.artists) ? t.artists : []).map((a) => text(a && a.name, 80)).filter(Boolean).slice(0, 4);
  const album = t.album || {};
  // the cover: the smallest one that is still sharp at the size it's shown (40px, doubled for sharp screens)
  const covers = (Array.isArray(album.images) ? album.images : []).filter((i) => i && spotifyHost(i.url, /(^|\.)(scdn\.co|spotifycdn\.com)$/));
  covers.sort((a, b) => (+a.width || 0) - (+b.width || 0));
  const cover = covers.find((i) => (+i.width || 0) >= 80) || covers[covers.length - 1];
  const link = t.external_urls && t.external_urls.spotify;
  return {
    name: text(t.name, 160), artists, album: text(album.name, 160),
    art: cover ? cover.url : null, cover: covers.length ? covers[covers.length - 1].url : null,      // (cover: the largest, for /now)
    url: spotifyHost(link, /^open\.spotify\.com$/) ? link : null
  };
}

/* ---------------- previous songs ---------------- */

// Spotify's "recently played" list (songs played for 30 seconds or more, newest first), cut down to RECENT songs.
// The same song played twice in a row shows once. Reused for a minute, or until the track playing changes.
async function recent(env) {
  if (recentMemo && Date.now() < recentMemo.until) return recentMemo.body;
  let body, hold = RECENT_HOLD;
  try { ({ body, hold = RECENT_HOLD } = await askRecent(env)); }
  catch (err) { console.error("listening: recent: " + (err && err.message)); body = { status: "ok", tracks: [] }; hold = 30000; }
  recentMemo = { until: Date.now() + hold, body };
  return body;
}
async function askRecent(env) {
  if (!keys(env) || !env.MADE) return { body: { status: "off", why: "unset" } };
  const auth = await env.MADE.get("s:auth", "json");
  if (!auth || !auth.refresh) return { body: { status: "off", why: (await env.MADE.get("s:gone")) ? "expired" : "none" } };
  // connected before this permission was asked for: say so without asking Spotify (it would only refuse)
  if (typeof auth.scope === "string" && !/\buser-read-recently-played\b/.test(auth.scope)) return { body: { status: "scope" } };
  const res = await spotify(env, auth, "/v1/me/player/recently-played?limit=30");
  if (!res) return { body: { status: "off", why: "expired" } };
  if (res.status === 403) return { body: { status: "scope" } };                              // the token doesn't carry the permission
  if (res.status === 429) return { body: { status: "ok", tracks: [] }, hold: Math.min(300, Math.max(30, +res.headers.get("retry-after") || 30)) * 1000 };
  if (res.status !== 200) return { body: { status: "ok", tracks: [] }, hold: 30000 };
  const d = await res.json().catch(() => null);
  const show = String(env.LISTENING_EXPLICIT || "").toLowerCase() === "show", tracks = [];
  let before = null;
  for (const it of (d && Array.isArray(d.items) ? d.items : [])) {
    const t = it && it.track, at = Date.parse(it && it.played_at);
    if (!t || typeof t.name !== "string" || !at) continue;
    const id = String(t.id || t.uri || t.name);
    if (id === before) continue;                             // (played twice in a row: once is enough)
    before = id;
    tracks.push(t.explicit && !show ? { veiled: true, at } : { ...track(t), at });
    if (tracks.length >= RECENT) break;
  }
  return { body: { status: "ok", tracks } };
}
function spotifyHost(u, host) {
  try { const p = new URL(u); return p.protocol === "https:" && host.test(p.hostname) && u.length < 300; } catch (e) { return false; }
}

/* ---------------- tokens ---------------- */

// A working access token: the one in memory, else the one in the store, else a new one from the refresh token.
// Returns null when Spotify says the connection is over (six months on, or access was taken away): the tokens
// are dropped and the owner has to connect again.
async function bearer(env, auth) {
  const t = Date.now();
  if (access && t < access.until) return access.token;
  const kept = await env.MADE.get("s:access", "json");
  if (kept && kept.token && t < kept.until) { access = kept; return kept.token; }
  const res = await fetch(accounts(env) + "/api/token", {
    method: "POST", headers: { authorization: keys(env), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: auth.refresh })
  });
  const d = await res.json().catch(() => null);
  if (res.status === 400 && d && d.error === "invalid_grant") {
    await Promise.all([env.MADE.delete("s:auth"), env.MADE.delete("s:access"), env.MADE.put("s:gone", new Date().toISOString())]);
    access = null;
    return null;
  }
  if (!res.ok || !d || !d.access_token) throw new Error("Spotify wouldn't refresh the token (" + res.status + ")");
  // if Spotify hands over a new refresh token, the old one may stop working: keep the new one
  if (d.refresh_token && d.refresh_token !== auth.refresh) await env.MADE.put("s:auth", JSON.stringify({ ...auth, refresh: d.refresh_token }));
  await hold(env, d);
  return access.token;
}
// keep an access token until a minute before it runs out (they last an hour)
async function hold(env, d) {
  const life = Math.max(120, Math.floor(+d.expires_in || 3600));
  access = { token: d.access_token, until: Date.now() + (life - 60) * 1000 };
  await env.MADE.put("s:access", JSON.stringify(access), { expirationTtl: life });
}

/* ---------------- connecting (the owner only) ---------------- */

// Step one: a one-time "state" value is kept for ten minutes and sent to Spotify with the sign-in. Spotify sends
// it back with the owner, and only a callback that brings a kept one is listened to. So nobody without the
// password can attach a Spotify account to the site.
async function connect(env, url, h) {
  if (!keys(env)) return h.json({ status: "unset", message: "Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Cloudflare first." }, 409);
  const state = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
  await env.MADE.put("s:state:" + state, url.origin, { expirationTtl: 600 });
  const to = new URL(accounts(env) + "/authorize");
  to.search = new URLSearchParams({ response_type: "code", client_id: env.SPOTIFY_CLIENT_ID, scope: SCOPE, redirect_uri: callbackAt(url.origin), state });
  return h.json({ status: "go", url: String(to) });
}

// Step two: back from Spotify. Whatever happens, the owner lands on /listening, which says how it went.
async function callback(env, url) {
  const back = (how) => Response.redirect(url.origin + "/listening#" + how, 302);
  const state = url.searchParams.get("state") || "", code = url.searchParams.get("code");
  if (!env.MADE || !keys(env) || !/^[0-9a-f]{48}$/.test(state)) return back("failed=state");
  const origin = await env.MADE.get("s:state:" + state);
  if (!origin) return back("failed=state");
  await env.MADE.delete("s:state:" + state);
  if (!code) return back("failed=denied");                   // "cancel" on Spotify's page
  try {
    const res = await fetch(accounts(env) + "/api/token", {
      method: "POST", headers: { authorization: keys(env), "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: callbackAt(origin) })
    });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d || !d.access_token || !d.refresh_token) { console.error("listening: connect was refused (" + res.status + ")"); return back("failed=token"); }
    await Promise.all([env.MADE.put("s:auth", JSON.stringify({ refresh: d.refresh_token, since: new Date().toISOString(), scope: typeof d.scope === "string" ? d.scope.slice(0, 300) : "" })), env.MADE.delete("s:gone")]);
    await hold(env, d);
    memo = null; recentMemo = null;
    return back("connected");
  } catch (err) {
    console.error("listening: connect failed: " + (err && err.message));
    return back("failed=token");
  }
}

async function disconnect(env, h) {
  await Promise.all([env.MADE.delete("s:auth"), env.MADE.delete("s:access"), env.MADE.delete("s:gone")]);
  access = null; memo = null; recentMemo = null;
  return h.json({ status: "disconnected" });                 // (not "off": that is also the answer when no password is set)
}
