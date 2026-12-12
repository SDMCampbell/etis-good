// The site's Worker. Everything is still served as static files, except "make":
//
//   /make/<word>        the résumé page, told to build itself with a swarm of <word>s (index.html does the rest)
//   /api/make/<word>    GET: the stored icon for a word, or {status: "none"} if nobody has made it yet
//                       POST: make it now (asks the AI once, checks what comes back, stores it for good)
//
// A word is 2-24 letters, a-z. Each one is drawn once and kept in the MADE key-value store, so a link costs
// nothing after its first visit. New words are capped per visitor per hour and per day for the whole site
// (see wrangler.jsonc), so nobody can run up a bill.
//
// Nothing the AI returns is trusted: check() below rebuilds the icon from a short list of allowed shapes,
// numbers and colours, and the page draws it with setAttribute (never as HTML).
import { ask } from "./maker.js";
import { check } from "./check.js";

const WORD = /^[a-z]{2,24}$/;
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    let m;
    if ((m = /^\/make\/([^/]+)\/?$/.exec(url.pathname))) return page(m[1], url, env);
    if (/^\/make\/?$/.test(url.pathname)) return Response.redirect(url.origin + "/#make", 302);
    if ((m = /^\/api\/make\/([^/]+)$/.exec(url.pathname))) return api(m[1], req, env);
    return env.ASSETS.fetch(req);
  }
};

// /make/<word>: the résumé page itself. Its links are relative ("assets/site.css"), so a <base> points them
// back at the site root; made pages stay out of search engines.
async function page(raw, url, env) {
  const word = raw.toLowerCase();
  if (!WORD.test(word)) return Response.redirect(url.origin + "/#make", 302);
  if (raw !== word || url.pathname.endsWith("/")) return Response.redirect(url.origin + "/make/" + word, 301);
  const res = await env.ASSETS.fetch(new Request(url.origin + "/", { headers: { accept: "text/html" } }));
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

  const stored = await env.MADE.get("w:" + word, "json");
  if (stored) return json(stored, 200, stored.status === "ready" ? { "cache-control": "public, max-age=300" } : {});
  if (req.method === "GET" || req.method === "HEAD") {
    return (await env.MADE.get("p:" + word)) ? json({ status: "pending" }, 202) : json({ status: "none" });
  }
  if (req.method !== "POST") return json({ status: "bad" }, 405);

  // only this site's own page may ask for a new word
  const site = req.headers.get("sec-fetch-site"), origin = req.headers.get("origin");
  if ((site && site !== "same-origin") || (origin && origin !== new URL(req.url).origin)) return json({ status: "bad" }, 403);

  if (blocked(word, env)) return keep(env, word, { status: "refused", why: "offensive" });
  if (await env.MADE.get("p:" + word)) return json({ status: "pending" }, 202);     // someone else is making it right now

  // limits on new words: per visitor per hour, and per day for the whole site
  const now = new Date(), day = now.toISOString().slice(0, 10), hour = now.toISOString().slice(0, 13);
  const who = "v:" + hour + ":" + (await hash((req.headers.get("cf-connecting-ip") || "local") + "|" + day));
  const [mine, today] = (await Promise.all([env.MADE.get(who), env.MADE.get("d:" + day)])).map((n) => +n || 0);
  const perVisitor = +env.VISITOR_NEW_WORDS_PER_HOUR || 5, perDay = +env.DAILY_NEW_WORDS || 40;
  if (mine >= perVisitor) return json({ status: "limit", scope: "you", message: "That's enough new words from you for now. Try again in an hour." }, 429);
  if (today >= perDay) return json({ status: "limit", scope: "site", message: "The maker has made its fill for today. Try again tomorrow." }, 429);

  await Promise.all([
    env.MADE.put("p:" + word, "1", { expirationTtl: 60 }),
    env.MADE.put(who, String(mine + 1), { expirationTtl: 3600 }),
    env.MADE.put("d:" + day, String(today + 1), { expirationTtl: 172800 })
  ]);
  try {
    const answer = await ask(word, env);
    if (answer && answer.ok === false) return keep(env, word, { status: "refused", why: refusal(answer.why) });
    const icon = check(answer);
    if (!icon) throw new Error("the drawing didn't pass the checks");
    return keep(env, word, { status: "ready", word, made: day, ...icon });
  } catch (err) {
    console.error("make " + word + ": " + (err && err.message));
    return json({ status: "error", message: "The maker couldn't draw that one. Try again in a bit." }, 502);
  } finally {
    await env.MADE.delete("p:" + word);
  }
}

async function keep(env, word, value) { await env.MADE.put("w:" + word, JSON.stringify(value)); return json(value); }
const refusal = (why) => (["offensive", "brand", "person"].includes(why) ? why : "unclear");

// an optional list of words to refuse without asking the AI: the BLOCKLIST variable, comma-separated
function blocked(word, env) {
  return String(env.BLOCKLIST || "").toLowerCase().split(/[\s,]+/).filter(Boolean).some((b) => word.includes(b));
}
async function hash(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
