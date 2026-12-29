// /api/apps: how often, and how lately, each app on Slop City has been deployed, read from Cloudflare's own
// records (the apps are Workers on this same Cloudflare account). Nothing comes from GitHub, and no repository
// name or link is ever shown.
//
//   GET /api/apps   {status: "ok", at, apps: {"<hostname>": {deploys, updated}, ...}}
//                   deploys: how many successful production builds the app's Worker has had (null when its deploys
//                   don't go through Cloudflare's GitHub builds); updated: when the newest of them finished (or,
//                   failing that, when the Worker was last changed), in milliseconds.
//                   {status: "off", why: "unset"} when the token below isn't set, and the page shows nothing new.
//
// How: one call lists the account's custom domains (each hostname and the Worker behind it), one lists its Workers
// (to get each one's tag), then one call per app lists its builds. Only hostnames under the site's own domain
// (APPS_DOMAIN in wrangler.jsonc, whichever address the visitor used) are kept. The answer is kept in the MADE store and reused for 10 minutes. After that the next visitor still gets it at
// once while a fresh one is fetched in the background; but an answer more than an hour old (after a quiet spell) is
// not shown while a fresh one can be had: the request waits for it, 3 seconds at most. About 9 calls to Cloudflare's
// API per refresh, so at most about 1,300 a day, far under its limits; one write to the store per refresh.
//
// Needs two secrets, set in the Cloudflare dashboard (never in this repository):
//   CF_API_TOKEN    an API token with one permission, Account > Workers Metadata > Read (read-only)
//   CF_ACCOUNT_ID   the account's ID
// CF_API_URL exists only so tests can point at a stand-in (tools/fake_cloudflare.mjs).

const HOLD = 10 * 60 * 1000;            // how long an answer counts as fresh
const OLD = 60 * 60 * 1000;             // older than this, wait (briefly) for a fresh one rather than show it
const WAIT = 3000;                      // how long a request will wait for that
const KEY = "apps:stats";
let memo = null;                        // {at, body}, the last answer in this isolate's memory
let busy = null;                        // a refresh under way

export async function apps(req, env, ctx, h) {
  if (req.method !== "GET" && req.method !== "HEAD") return h.json({ status: "bad" }, 405);
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) return h.json({ status: "off", why: "unset" });
  if (!memo && env.MADE) memo = await env.MADE.get(KEY, "json").catch(() => null);
  const age = memo ? Date.now() - memo.at : Infinity;
  if (age >= HOLD) {
    const job = busy || (busy = refresh(env, new URL(req.url).hostname).finally(() => { busy = null; }));
    if (ctx && ctx.waitUntil) ctx.waitUntil(job);         // (finishes even if this request stops waiting)
    if (!memo) await job;                                 // nothing to show yet: wait for the first answer
    else if (age >= OLD) await Promise.race([job, new Promise((r) => setTimeout(r, WAIT))]);   // long out of date: wait a little for a fresh one
  }
  if (!memo) return h.json({ status: "error" }, 200, { "cache-control": "no-store" });
  return h.json(memo.body, 200, { "cache-control": "public, max-age=60" });
}

async function refresh(env, host) {
  try {
    const body = await gather(env, host);
    memo = { at: Date.now(), body };
    if (env.MADE) await env.MADE.put(KEY, JSON.stringify(memo));
  } catch (err) {
    console.error("apps: " + (err && err.message));
    // keep the old one, served without waiting, and try again in 2 minutes (no one waits on a Cloudflare that's down)
    if (memo) memo = { at: Date.now() - HOLD + 2 * 60 * 1000, body: memo.body };
  }
}

async function gather(env, host) {
  const site = String(env.APPS_DOMAIN || host.replace(/^www\./, "")).toLowerCase();   // e.g. dooged.com
  const [domains, scripts] = await Promise.all([cf(env, "/workers/domains"), cf(env, "/workers/scripts")]);
  const tags = new Map((Array.isArray(scripts) ? scripts : []).map((s) => [s && s.id, s]));
  const out = {};
  const wanted = (Array.isArray(domains) ? domains : []).filter((d) => d && typeof d.hostname === "string" && d.enabled !== false
    && d.hostname.toLowerCase().endsWith("." + site) && d.service);
  await Promise.all(wanted.map(async (d) => {
    const script = tags.get(d.service);
    let deploys = null, updated = null;
    if (script && script.tag) {
      const builds = await allBuilds(env, script.tag).catch(() => null);
      if (builds) {
        const done = builds.filter(production);
        if (done.length) {
          deploys = done.length;
          updated = Math.max(...done.map((b) => Date.parse(b.stopped_on || b.created_on) || 0)) || null;
        } else deploys = null;
      }
    }
    if (!updated && script) updated = Date.parse(script.modified_on) || null;
    out[d.hostname.toLowerCase()] = { deploys, updated };
  }));
  return { status: "ok", at: Date.now(), apps: out };
}

// a build that put a new version live: it succeeded, came from a push (not a pull request), and deployed (a
// preview build only uploads a version)
function production(b) {
  if (!b || b.build_outcome !== "success") return false;
  const m = b.build_trigger_metadata || {};
  if (m.build_trigger_source === "pull_request") return false;
  return !/versions\s+upload/.test(String(m.deploy_command || ""));
}

async function allBuilds(env, tag) {
  const all = [];
  for (let page = 1; page <= 5; page++) {                 // 200 a page; 1,000 builds is plenty
    const { result, info } = await cf(env, "/builds/workers/" + encodeURIComponent(tag) + "/builds?per_page=200&page=" + page, true);
    if (Array.isArray(result)) all.push(...result);
    if (!info || !info.total_pages || page >= info.total_pages) break;
  }
  return all;
}

async function cf(env, path, withInfo) {
  const base = String(env.CF_API_URL || "https://api.cloudflare.com/client/v4").replace(/\/$/, "");
  const res = await fetch(base + "/accounts/" + encodeURIComponent(env.CF_ACCOUNT_ID) + path, {
    headers: { authorization: "Bearer " + env.CF_API_TOKEN, accept: "application/json" }
  });
  const d = await res.json().catch(() => null);
  if (!res.ok || !d || d.success === false) throw new Error(path.split("?")[0] + " answered " + res.status);
  return withInfo ? { result: d.result, info: d.result_info } : d.result;
}
