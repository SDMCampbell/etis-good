// Slop City: a tile for each app in assets/apps.js. Each tile then gets a small line at its foot saying how many times its app has been deployed and how long ago
// the last one was ("Deploy 22 - 1 hour ago"), from /api/apps (worker/apps.js, which reads Cloudflare's own
// records). The page's line at the top then holds the order: "by last updated", "by most deploys" or "A to Z", a
// button that steps through the three, remembered in localStorage.slopSort. If /api/apps has nothing (no token set, an error,
// an app it doesn't know), the page stays as it was drawn: tiles in the list's order, no lines, no button.
// window.APPS_MOCK stands in for /api/apps in the preview.
(function () {
  var grid = document.getElementById("tiles"), note = document.querySelector(".o-note");
  if (!grid || !note) return;
  var of = new Map();                                                  // each tile's app
  var tiles = (window.APPS || []).map(function (app) {
    var a = document.createElement("a"); a.className = "o-tile"; a.href = "https://" + app.host + "/"; a.style.setProperty("--tile", app.color);
    a.innerHTML = '<svg class="o-icon" viewBox="0 0 48 48" aria-hidden="true">' + app.icon + "</svg>";
    [["o-name", app.name], ["o-desc", app.line], ["o-host", app.host], ["o-go", "open ↗"]].forEach(function (p) {
      var s = document.createElement("span"); s.className = p[0]; s.textContent = p[1]; if (p[0] === "o-go") s.setAttribute("aria-hidden", "true"); a.appendChild(s);
    });
    of.set(a, app); grid.appendChild(a);
    return a;
  });
  var SORTS = ["updated", "deploys", "az"], LABEL = { updated: "by last updated", deploys: "by most deploys", az: "A to Z" };
  var info = new Map(), sort = "updated";
  try { var saved = localStorage.getItem("slopSort"); if (SORTS.indexOf(saved) >= 0) sort = saved; } catch (e) {}

  // like the made page: under a day in hours, then in days on the visitor's calendar
  function ago(ms) {
    var now = new Date(), d = new Date(ms);
    if (now - d < 864e5) { var h = Math.floor((now - d) / 36e5); return h < 1 ? "<1 hour ago" : h === 1 ? "1 hour ago" : h + " hours ago"; }
    var days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return days <= 0 ? "today" : days === 1 ? "1 day ago" : days + " days ago";
  }

  function lines(apps) {
    tiles.forEach(function (a) {
      var s = apps[of.get(a).host], n = s && typeof s.deploys === "number" && s.deploys >= 0 ? Math.floor(s.deploys) : null;
      var t = s && typeof s.updated === "number" && s.updated > 0 && s.updated < Date.now() + 36e5 ? s.updated : null;
      info.set(a, { deploys: n, updated: t });
      var old = a.querySelector(".o-stats"); if (old) old.remove();
      if (n === null && t === null) return;
      var el = document.createElement("span"); el.className = "o-stats";
      // two pieces that each stay on one line, so a narrow tile breaks at the dash and nowhere else
      [n === null ? "" : "Deploy " + n, t === null ? "" : (n === null ? "updated " : "") + ago(t)].filter(Boolean).forEach(function (txt, i) {
        if (i) el.appendChild(document.createTextNode(" - "));
        var part = document.createElement("span"); part.textContent = txt; el.appendChild(part);
      });
      if (t !== null) el.title = "last deployed " + new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
      a.appendChild(el);                                               // at the foot of the tile, under "open"
    });
  }

  function order() {
    var key = sort === "deploys" ? "deploys" : "updated";
    var sorted = tiles.slice().sort(sort === "az" ? function (x, y) { return of.get(x).name.localeCompare(of.get(y).name, undefined, { sensitivity: "base" }); } : function (x, y) {
      var a = info.get(x)[key], b = info.get(y)[key];
      if (a === null && b === null) return tiles.indexOf(x) - tiles.indexOf(y);
      if (a === null) return 1; if (b === null) return -1;
      return b - a || tiles.indexOf(x) - tiles.indexOf(y);            // most / newest first; ties keep the list's order
    });
    sorted.forEach(function (a) { grid.appendChild(a); });
  }

  function header(refocus) {
    note.textContent = "other apps, each on its own subdomain, ";
    var b = document.createElement("button"); b.type = "button"; b.id = "sort";
    var next = SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length];
    b.textContent = LABEL[sort];
    b.title = "change the order to " + LABEL[next];
    b.onclick = function () {
      sort = next;
      try { localStorage.setItem("slopSort", sort); } catch (e) {}
      order(); header(true);
    };
    note.appendChild(b); note.appendChild(document.createTextNode(". all in progress."));
    if (refocus) b.focus();
  }

  var ask = window.APPS_MOCK ? Promise.resolve(window.APPS_MOCK()) : fetch("/api/apps").then(function (r) { return r.ok ? r.json() : null; });
  ask.then(function (d) {
    if (!d || d.status !== "ok" || !d.apps || typeof d.apps !== "object") return;
    lines(d.apps);
    var known = 0; info.forEach(function (v) { if (v.deploys !== null || v.updated !== null) known++; });
    if (!known) return;
    order(); header(false);
  }).catch(function () {});
  window.__slop = { sort: function () { return sort; }, info: info };     // test hook
})();
