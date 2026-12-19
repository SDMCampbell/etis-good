// A stand-in for the three Cloudflare API calls worker/apps.js makes, for local tests (tools/worker_apps.py drives it).
// Run: node tools/fake_cloudflare.mjs   (port 8898, or FAKE_CLOUDFLARE_PORT)
// Point wrangler dev at it with --var CF_API_URL:http://127.0.0.1:8898 --var CF_API_TOKEN:test-token --var CF_ACCOUNT_ID:acct
// What it answers is set by POSTing JSON to /_set ({domains, scripts, builds: {tag: [build, ...]}, mode}); /_get
// returns its state (calls counted).
import http from "node:http";
const S = { mode: "ok", domains: [], scripts: [], builds: {}, calls: {} };
const send = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const ok = (result, result_info) => ({ success: true, errors: [], messages: [], result, ...(result_info ? { result_info } : {}) });
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  let raw = ""; for await (const c of req) raw += c;
  if (url.pathname === "/_set") { Object.assign(S, JSON.parse(raw || "{}")); S.calls = {}; return send(res, 200, { ok: true }); }
  if (url.pathname === "/_get") return send(res, 200, S);
  const count = (k) => { S.calls[k] = (S.calls[k] || 0) + 1; };
  if (req.headers.authorization !== "Bearer test-token") return send(res, 403, { success: false, errors: [{ code: 10000, message: "Authentication error" }] });
  if (S.mode === "500") return send(res, 500, { success: false, errors: [{ code: 1, message: "boom" }] });
  let m;
  if ((m = /^\/accounts\/([^/]+)\/workers\/domains$/.exec(url.pathname))) { count("domains"); return send(res, 200, ok(S.domains)); }
  if ((m = /^\/accounts\/([^/]+)\/workers\/scripts$/.exec(url.pathname))) { count("scripts"); return send(res, 200, ok(S.scripts)); }
  if ((m = /^\/accounts\/([^/]+)\/builds\/workers\/([^/]+)\/builds$/.exec(url.pathname))) {
    count("builds");
    if (S.mode === "builds500") return send(res, 500, { success: false, errors: [{ code: 1, message: "boom" }] });
    const all = S.builds[decodeURIComponent(m[2])] || [], per = Math.min(200, +url.searchParams.get("per_page") || 50), page = +url.searchParams.get("page") || 1;
    const slice = all.slice((page - 1) * per, page * per);
    return send(res, 200, ok(slice, { count: slice.length, page, per_page: per, total_count: all.length, total_pages: Math.max(1, Math.ceil(all.length / per)) }));
  }
  send(res, 404, { success: false, errors: [{ code: 7003, message: "no such path " + url.pathname }] });
}).listen(+process.env.FAKE_CLOUDFLARE_PORT || 8898, "127.0.0.1", () => console.log("fake cloudflare on " + (+process.env.FAKE_CLOUDFLARE_PORT || 8898)));
