// The site's Worker. Everything is still served as static files, except "make" and "listening":
//
//   /make/<word>        the résumé page, told to build itself with a swarm of <word>s (resume.html does the rest)
//   /api/make/<word>    GET: the stored icon for a word, or {status: "none"} if nobody has made it yet
//                       POST: make it now (asks the AI once, checks what comes back, stores it for good)
//                       POST ...?remake=1, with the owner's password in an x-remake-key header: draw a made word
//                       again from scratch and replace what's stored. The password is the REMAKE_KEY secret, set
//                       in the Cloudflare dashboard (never in this repository); without it nothing can be remade.
//   /api/made           GET: the icons made so far, a page at a time, A to Z or (&sort=recent) newest first (for
//                       the "made already" page, /made)
//   /api/listening      what is playing on the owner's Spotify right now, for the "sam is listening to" line on
//                       the résumé page; /api/listening/recent, the songs before it, for /now; and /api/listening/connect, /callback and /disconnect, which attach the
//                       Spotify account (owner only, same password as remake). All of it is in worker/listening.js.
//   /api/apps           how many times, and how lately, each app on Slop City has been deployed, from Cloudflare's
//                       own records (worker/apps.js; needs the CF_API_TOKEN and CF_ACCOUNT_ID secrets).
//
// A word is 2-24 letters, a-z, and has to be a real noun: the AI declines anything that isn't a word or doesn't
// name a thing, and that answer is kept too, so a nonsense word is only ever asked about once. Each one is drawn once and kept in the MADE key-value store, so a link costs
// nothing after its first visit. New words are capped per visitor per hour and per day for the whole site
// (see wrangler.jsonc), so nobody can run up a bill.
//
// One icon per thing: a word and its plural share a drawing. The icon is kept under the singular ("w:snake"),
// and the other form ("w:snakes") is kept as a pointer to it, so whichever is asked for second costs nothing.
//
// Along with the drawing the AI chooses the thing's behaviour from a kit (worker/kit.js; played by
// assets/make-kit.js): how it attacks, what it does when idle, and so on. An icon drawn before the kit existed gets
// its behaviour chosen the first time it is next asked for, by a small cheap model, and that is kept too. What each
// call took (tokens and milliseconds) is kept with the word as "cost".
//
// Nothing the AI returns is trusted: check() below rebuilds the icon from a short list of allowed shapes,
// numbers and colours, and the page draws it with setAttribute (never as HTML).
import { ask, choose } from "./maker.js";
import { check, traits } from "./check.js";
import { singulars, plurals, singularFrom } from "./plural.js";
import { listening } from "./listening.js";
import { apps } from "./apps.js";

const WORD = /^[a-z]{2,24}$/;
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    let m;
    if ((m = /^\/make\/([^/]+)\/?$/.exec(url.pathname))) return page(m[1], url, env);
    if (/^\/make\/?$/.test(url.pathname)) return Response.redirect(url.origin + "/#make", 302);
    if ((m = /^\/api\/make\/([^/]+)$/.exec(url.pathname))) return api(m[1], req, env);
    if (url.pathname === "/api/made") return made(url, env);
    if (/^\/api\/listening(\/|$)/.test(url.pathname)) return listening(req, env, url, { json, locked, foreign });
    if (url.pathname === "/api/apps") return apps(req, env, ctx, { json });
    // the Slop City page was /other until 2026-12-19: old links (and old sign links, which it passes on) still work
    if (/^\/other(\.html|\/)?$/.test(url.pathname)) return Response.redirect(url.origin + "/slop-city" + url.search, 301);
    return env.ASSETS.fetch(req);
  }
};

// /make/<word>: the résumé page itself. Its links are relative ("assets/site.css"), so a <base> points them
// back at the site root; made pages stay out of search engines.
async function page(raw, url, env) {
  const word = raw.toLowerCase();
  if (!WORD.test(word)) return Response.redirect(url.origin + "/#make", 302);
  if (raw !== word || url.pathname.endsWith("/")) return Response.redirect(url.origin + "/make/" + word, 301);
  const res = await env.ASSETS.fetch(new Request(url.origin + "/resume", { headers: { accept: "text/html" } }));
  if (!res.ok) return res;
  const out = new HTMLRewriter()
    .on("head", { element(e) { e.prepend('<base href="/"><meta name="robots" content="noindex">', { html: true }); } })
    .on("title", { element(e) { e.setInnerContent(word + " · Samuel Campbell"); } })
    .transform(res);
  const headers = new Headers(out.headers);
  headers.set("cache-control", "no-cache");
  return new Response(out.body, { status: 200, headers });
}

async function api(raw, req, env) {
  const word = raw.toLowerCase();
  if (!WORD.test(word)) return json({ status: "bad", message: "One word, 2 to 24 letters." }, 400);
  if (!env.MADE) return json({ status: "error", message: "The maker has no storage yet." }, 503);
  // POST ...?remake=1 (the "remake" button on the made page): draw a word that's already made again, from scratch.
  // Only for whoever knows the password; checked a few lines down, once it's known to be this site's own page asking.
  const again = req.method === "POST" && new URL(req.url).searchParams.get("remake") === "1";

  let stored = await find(env, word);
  const remake = again && stored && stored.status === "ready";
  if (stored && !remake) {
    if (stored.status === "ready" && !stored.attack) stored = await behave(env, stored);
    return json(stored);
  }
  if (req.method === "GET" || req.method === "HEAD") {
    return (await env.MADE.get("p:" + word)) ? json({ status: "pending" }, 202) : json({ status: "none" });
  }
  if (req.method !== "POST") return json({ status: "bad" }, 405);

  // only this site's own page may ask for a new word
  if (foreign(req)) return json({ status: "bad" }, 403);

  if (remake) { const no = await locked(req, env); if (no) return no; }
  const key = remake ? stored.word : word;                  // a remake goes to wherever the icon is kept (snake, for snakes)
  if (!remake) {
    if (blocked(word, env)) return keep(env, word, { status: "refused", word, why: "offensive" });
    if (gibberish(word)) return keep(env, word, { status: "refused", word, why: "notword" });
    // already made in its other number (snake for snakes, or snakes for snake)? Then it's the same icon, at no cost.
    const kin = await related(env, word);
    if (kin) return point(env, word, kin.status === "ready" && !kin.attack ? await behave(env, kin) : kin);
  }
  if (await env.MADE.get("p:" + key)) return json({ status: "pending" }, 202);      // someone else is making it right now

  // limits on new words: per visitor per hour, and per day for the whole site. (A remake needs the password
  // instead, so it isn't counted: the limits are there to cap what strangers can spend.)
  const now = new Date(), day = now.toISOString().slice(0, 10), hour = now.toISOString().slice(0, 13);
  const kept = remake ? { kept: true } : {};                // tells the page the icon from before is still there
  if (remake) await env.MADE.put("p:" + key, "1", { expirationTtl: 60 });
  else {
    const who = "v:" + hour + ":" + (await visitor(req, day));
    const [mine, today] = (await Promise.all([env.MADE.get(who), env.MADE.get("d:" + day)])).map((n) => +n || 0);
    const perVisitor = +env.VISITOR_NEW_WORDS_PER_HOUR || 5, perDay = +env.DAILY_NEW_WORDS || 40;
    if (mine >= perVisitor) return json({ status: "limit", scope: "you", message: "That's enough new words from you for now. Try again in an hour." }, 429);
    if (today >= perDay) return json({ status: "limit", scope: "site", message: "The maker has made its fill for today. Try again tomorrow." }, 429);
    await Promise.all([
      env.MADE.put("p:" + key, "1", { expirationTtl: 60 }),
      env.MADE.put(who, String(mine + 1), { expirationTtl: 3600 }),
      env.MADE.put("d:" + day, String(today + 1), { expirationTtl: 172800 })
    ]);
  }
  const stamp = { made: day, at: now.toISOString() };       // "last made", for the made page
  try {
    const { answer, cost } = await ask(key, env);
    if (remake) {
      // A remake only ever swaps one drawing for another: if the AI declines this time, or its drawing doesn't
      // pass, the one from before stays.
      const fresh = answer && answer.ok !== false ? check(answer) : null;
      if (!fresh) throw new Error("the remake gave nothing to keep");
      if (cost) fresh.cost = cost;
      return keep(env, key, { status: "ready", word: key, ...stamp, first: stored.first || stored.made, remade: (+stored.remade || 0) + 1, ...fresh });
    }
    // the AI wouldn't answer at all, which can happen with a harmless word: remembered for a day, then it can be tried again
    if (answer && answer.ok === false && answer.why === "declined") {
      const no = { status: "refused", word, why: "declined", ...(cost && { cost }) };
      await put(env, word, no, { expirationTtl: 86400 });
      return json(no);
    }
    if (answer && answer.ok === false) return keep(env, word, { status: "refused", word, why: refusal(answer.why), ...(cost && { cost }) });
    const icon = check(answer);
    if (!icon) throw new Error("the drawing didn't pass the checks");
    if (cost) icon.cost = cost;
    // keep it under the singular the AI gives for the word (mice -> mouse), with the word itself pointing there
    const one = singularFrom(answer.singular, word);
    if (one === word) return keep(env, word, { status: "ready", word, ...stamp, ...icon });
    const had = await find(env, one);                       // an irregular plural of something already made
    if (had) return point(env, word, had);
    await put(env, one, { status: "ready", word: one, ...stamp, ...icon });
    return point(env, word, { status: "ready", word: one, ...stamp, ...icon });
  } catch (err) {
    console.error((remake ? "remake " : "make ") + key + ": " + (err && err.message));
    return json({ status: "error", message: remake ? "Couldn't remake that one just now. The one from before is still there." : "The maker couldn't draw that one. Try again in a bit.", ...kept }, 502);
  } finally {
    await env.MADE.delete("p:" + key);
  }
}

// true when a request comes from anywhere but one of this site's own pages
function foreign(req) {
  const site = req.headers.get("sec-fetch-site"), origin = req.headers.get("origin");
  return !!((site && site !== "same-origin") || (origin && origin !== new URL(req.url).origin));
}

// The password for a remake: the x-remake-key header has to match the REMAKE_KEY secret. Returns nothing if it
// does, or the answer to send back if it doesn't. Five wrong tries from one visitor shut them out for the hour, so
// the password can't be guessed at speed. The password is never logged, stored or sent back.
async function locked(req, env) {
  if (!env.REMAKE_KEY) return json({ status: "off", message: "Remake is switched off." }, 403);
  const now = new Date().toISOString(), tries = "k:" + now.slice(0, 13) + ":" + (await visitor(req, now.slice(0, 10)));
  const wrong = +(await env.MADE.get(tries)) || 0;
  if (wrong >= 5) return json({ status: "locked", message: "Too many wrong tries. Try again in an hour." }, 429);
  if (await same(req.headers.get("x-remake-key") || "", String(env.REMAKE_KEY))) return null;
  await env.MADE.put(tries, String(wrong + 1), { expirationTtl: 3600 });
  return json({ status: "denied", message: "Wrong password." }, 403);
}
// compares two strings without the time taken giving away how much of one matches the other
async function same(a, b) {
  const enc = new TextEncoder(), [x, y] = (await Promise.all([a, b].map((v) => crypto.subtle.digest("SHA-256", enc.encode(v))))).map((d) => new Uint8Array(d));
  let diff = 0; for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
// a visitor, as a hash of their address that changes daily (no addresses are stored)
function visitor(req, day) { return hash((req.headers.get("cf-connecting-ip") || "local") + "|" + day); }

// Every entry is written with a one-letter label (i: an icon, a: a pointer to one, r: a refused word), so the
// "made already" list can tell them apart from the key list alone, without opening each one. An icon's label also
// carries when it was last made (t, in milliseconds), so the list can be put in that order the same way.
const KIND = { ready: "i", alias: "a", refused: "r" };
const madeAt = (v) => (v.at && Date.parse(v.at)) || (/^\d{4}-\d\d-\d\d$/.test(v.made || "") && Date.parse(v.made + "T00:00:00Z")) || 0;
function put(env, word, value, life) {
  const metadata = { k: KIND[value.status] || "r" };
  if (metadata.k === "i") metadata.t = madeAt(value);
  return env.MADE.put("w:" + word, JSON.stringify(value), { metadata, ...life });
}
async function keep(env, word, value) { await put(env, word, value); return json(value); }

// An icon drawn before the behaviour kit existed: have the small model choose its attack, idle and the rest, once,
// and keep them with it. If that can't be done just now, the icon goes out with plain defaults and is asked about
// again later (at most once every ten minutes).
async function behave(env, entry) {
  const plain = () => ({ ...entry, ...traits(null, entry) });
  if (await env.MADE.get("t:" + entry.word)) return plain();
  await env.MADE.put("t:" + entry.word, "1", { expirationTtl: 600 });
  try {
    const { answer, cost } = await choose(entry.word, entry, env);
    const full = { ...entry, ...traits(answer, entry), ...(cost && { chose: cost }) };
    await put(env, entry.word, full);
    return full;
  } catch (err) {
    console.error("behaviour for " + entry.word + ": " + (err && err.message));
    return plain();
  }
}

// What is stored for a word, following a pointer to its other number. Null if nothing is.
async function find(env, word) {
  let v = await env.MADE.get("w:" + word, "json");
  if (v && v.status === "alias") v = await env.MADE.get("w:" + v.of, "json");
  if (!v || v.status === "alias") return null;
  return v.word ? v : { ...v, word };                       // (entries from before words were paired have no "word")
}
// Something already stored for the same thing in its other number: the singular of a plural-looking word, or a
// plural that was stored under its own spelling (before words were paired) and whose drawing is named this word.
async function related(env, word) {
  for (const s of singulars(word)) { const v = await find(env, s); if (v) return v; }
  for (const p of plurals(word)) { const v = await find(env, p); if (v && v.status === "ready" && v.name === word) return v; }
  return null;
}
// Store a word as a pointer to an entry that already exists, and answer with that entry.
async function point(env, word, value) {
  await put(env, word, { status: "alias", of: value.word });
  return json(value);
}

// /api/made?from=N: the icons made so far, PAGE at a time: A to Z, or with &sort=recent the most recently made
// first. Only real icons are listed: no pointers (a plural shows once, under the word its icon is kept as) and no
// refused words. The key list carries each entry's label and when it was last made, so only the icons on the page
// being asked for are opened. Entries from before a label (or its time) existed are opened to find out, and
// labelled then.
const PAGE = 36;
async function made(url, env) {
  if (!env.MADE) return json({ status: "error", message: "The maker has no storage yet." }, 503);
  const from = Math.max(0, Math.floor(+url.searchParams.get("from") || 0)), recent = url.searchParams.get("sort") === "recent";
  const words = [], opened = new Map();
  let cursor, unlabelled = 0, untimed = 0;
  do {
    const page = await env.MADE.list({ prefix: "w:", cursor });
    for (const key of page.keys) {
      const word = key.name.slice(2), meta = key.metadata || {};
      let kind = meta.k, t = meta.t;
      // no label yet (always looked into, a few at a time), or an icon with no time yet (only when the order needs it)
      if ((!kind && unlabelled < 8) || (recent && kind === "i" && t === undefined && untimed < 200)) {
        if (kind) untimed++; else unlabelled++;
        const v = await env.MADE.get(key.name, "json");
        if (v) { kind = KIND[v.status] || "r"; t = madeAt(v); opened.set(word, v); await put(env, word, v); }
      }
      if (kind === "i") words.push({ word, t: t || 0 });
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  if (recent) words.sort((a, b) => b.t - a.t || (a.word < b.word ? -1 : 1));       // (the key list is already A to Z)
  const slice = words.slice(from, from + PAGE).map((w) => w.word);
  const got = await Promise.all(slice.map((w) => opened.get(w) || env.MADE.get("w:" + w, "json")));
  const icons = [];
  got.forEach((v, i) => {
    if (v && v.status === "ready") icons.push({ word: slice[i], made: v.made, at: v.at, name: v.name, move: v.move, faces: v.faces, color: v.color, accent: v.accent, shapes: v.shapes });
  });
  // never cached: a remake shows at once
  return json({ status: "ok", sort: recent ? "recent" : "az", total: words.length, from, next: from + PAGE < words.length ? from + PAGE : null, words: icons });
}
const refusal = (why) => (["offensive", "brand", "person", "notword", "notnoun"].includes(why) ? why : "unclear");

// Letters that can't be a word, refused without asking the AI: four or more with no vowel or y among them (wcgj),
// or one letter four times running. Shorter ones go to the AI, since initials can name a thing (tv, dvd).
const gibberish = (word) => (word.length >= 4 && !/[aeiouy]/.test(word)) || /(.)\1\1\1/.test(word);

// an optional list of words to refuse without asking the AI: the BLOCKLIST variable, comma-separated
function blocked(word, env) {
  return String(env.BLOCKLIST || "").toLowerCase().split(/[\s,]+/).filter(Boolean).some((b) => word.includes(b));
}
async function hash(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
