// Slop City: each tile gets a line saying how many times its app has been deployed and how long ago it was last
// updated ("38 deploys · updated 2 days ago"), from /api/apps (worker/apps.js, which reads Cloudflare's own
// records). The page's line at the top then holds the order: "by last updated" or "by most deploys", a button that
// switches between the two, remembered in localStorage.slopSort. If /api/apps has nothing (no token set, an error,
// an app it doesn't know), the page stays as written: tiles in their own order, no lines, no button.
// window.APPS_MOCK stands in for /api/apps in the preview.
(function () {
  var grid = document.getElementById("tiles"), note = document.querySelector(".o-note");
  if (!grid || !note) return;
  var tiles = [].slice.call(grid.querySelectorAll("a.o-tile"));
  var info = new Map(), sort = "updated";
  try { if (localStorage.getItem("slopSort") === "deploys") sort = "deploys"; } catch (e) {}

  // like the made page: under a day in hours, then in days on the visitor's calendar
  function ago(ms) {
    var now = new Date(), d = new Date(ms);
    if (now - d < 864e5) { var h = Math.floor((now - d) / 36e5); return h < 1 ? "<1 hour ago" : h === 1 ? "1 hour ago" : h + " hours ago"; }
    var days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return days <= 0 ? "today" : days === 1 ? "1 day ago" : days + " days ago";
  }
  function host(a) { try { return new URL(a.href).hostname.toLowerCase(); } catch (e) { return ""; } }

  function lines(apps) {
    tiles.forEach(function (a) {
      var s = apps[host(a)], n = s && typeof s.deploys === "number" && s.deploys >= 0 ? Math.floor(s.deploys) : null;
      var t = s && typeof s.updated === "number" && s.updated > 0 && s.updated < Date.now() + 36e5 ? s.updated : null;
      info.set(a, { deploys: n, updated: t });
      var old = a.querySelector(".o-stats"); if (old) old.remove();
      if (n === null && t === null) return;
      var el = document.createElement("span"); el.className = "o-stats";
      // two pieces that each stay on one line, so a narrow tile breaks at the dot and nowhere else
      [n === null ? "" : n + (n === 1 ? " deploy" : " deploys"), t === null ? "" : "updated " + ago(t)].filter(Boolean).forEach(function (txt, i) {
        if (i) el.appendChild(document.createTextNode(" · "));
        var part = document.createElement("span"); part.textContent = txt; el.appendChild(part);
      });
      if (t !== null) el.title = "last deployed " + new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
      var at = a.querySelector(".o-host"); a.insertBefore(el, at ? at.nextSibling : a.querySelector(".o-go"));
    });
  }

  function order() {
    var key = sort === "deploys" ? "deploys" : "updated";
    var sorted = tiles.slice().sort(function (x, y) {
      var a = info.get(x)[key], b = info.get(y)[key];
      if (a === null && b === null) return tiles.indexOf(x) - tiles.indexOf(y);
      if (a === null) return 1; if (b === null) return -1;
      return b - a || tiles.indexOf(x) - tiles.indexOf(y);            // most / newest first; ties keep the page's order
    });
    sorted.forEach(function (a) { grid.appendChild(a); });
  }

  function header(refocus) {
    note.textContent = "other apps, each on its own subdomain, ";
    var b = document.createElement("button"); b.type = "button"; b.id = "sort";
    b.textContent = sort === "deploys" ? "by most deploys" : "by last updated";
    b.title = sort === "deploys" ? "change the order to by last updated" : "change the order to by most deploys";
    b.onclick = function () {
      sort = sort === "deploys" ? "updated" : "deploys";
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
