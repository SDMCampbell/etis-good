// The home page (index.html): one list of the site's pages, shown in one of three layouts, picked with the
// "style" switch at the top left: directory (a listing, one row per page), tiles (a card per page) and showcase
// (a tall band for the main pages, each with a small picture of the page, and small cards for the rest).
//
// All three are the same elements. Each page is one <a class="item"> holding every part any layout needs (its
// address, a drawing, its name, a short line, a longer one, a button label, a picture panel), and the stylesheet in
// index.html decides which parts show and where, from html[data-style]. So changing the layout changes no content:
// the pieces just have somewhere new to be, and the swarm carries them there (restyle(), at the bottom).
//
// To add a page: add an entry to PAGES. To change the wording: edit it here. (Slop City's apps: assets/apps.js.)
(function () {
  var R = window.RESUME, el = document.getElementById("content");
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var GREEN = "#39FF7A", RED = "#FF5C70", BLUE = "#6FD6FF", GOLD = "#F5D547";
  var SUNO = "#FF4929";   // Suno's sunset red-orange, for its tile only
  // Small original line drawings, 48 x 48, drawn in each page's colour.
  var ICON = {
    resume: '<rect x="10" y="6" width="28" height="36" rx="2"/><path d="M16 15h16M16 22h16M16 29h10"/>',
    make: '<path d="M8 36h32M14 30V14h8a5 5 0 0 1 0 10h-8M30 12v6M27 15h6M36 22v4M34 24h4"/>',
    made: '<rect x="6" y="6" width="14" height="14" rx="2"/><rect x="28" y="6" width="14" height="14" rx="2"/><rect x="6" y="28" width="14" height="14" rx="2"/><rect x="28" y="28" width="14" height="14" rx="2"/>',
    wars: '<path d="M8 40V18l6-4 6 4v6h8v-6l6-4 6 4v22Z"/><path d="M20 40v-8h8v8"/>',
    tower: '<ellipse cx="24" cy="27" rx="9" ry="12"/><path d="M24 15v24M15 22l-7-4M33 22l7-4M15 30H7M33 30h8M17 37l-6 5M31 37l6 5M19 12l-3-5M29 12l3-5"/>',
    now: '<rect x="6" y="6" width="24" height="24" rx="2"/><circle cx="18" cy="18" r="6"/><circle class="solid" cx="18" cy="18" r="1.5"/><path d="M6 38h36M6 43h20"/><path d="M36 10v14M41 14v10"/>',
    amen: '<path d="M6 30V18M12 38V10M18 28V20M24 42V6M30 31V17M36 36V12M42 28V20"/>',
    band: '<circle cx="12" cy="16" r="4"/><path d="M12 20v12M6 40l6-8 6 8"/><circle cx="36" cy="16" r="4"/><path d="M36 20v12M30 40l6-8 6 8"/><circle cx="24" cy="10" r="4"/><path d="M24 14v14M18 38l6-10 6 10"/>',
    suno: '<path d="M10 30a14 14 0 0 1 28 0"/><path d="M4 30h40"/><path d="M24 8v5M11 14l3.5 3.5M37 14l-3.5 3.5M5 22h4M39 22h4"/><path d="M8 37q4-3 8 0t8 0t8 0t8 0M14 43q3-2 6 0t6 0t6 0"/>',
    signs: '<rect x="5" y="12" width="38" height="24" rx="2"/><path d="M12 19v10M12 19h5v10M23 19v10M29 19h6M32 19v10" stroke-dasharray="1 4"/>'
  };

  // The groups, in order, and the pages. k: its name here; href: where it goes; path: its address as the directory
  // shows it; line: the short description; long: the showcase's longer one (pages with a "pan" get a band there);
  // go: the label on its button.
  var GROUPS = [["make", "make"], ["start", "start here"], ["games", "games"], ["music", "music"], ["misc", "misc"], ["elsewhere", "slop city", "all in progress"]];      // (a third entry: a note beside the heading)
  var PAGES = [
    { k: "resume", g: "start", c: GREEN, href: "resume.html", path: "/resume", name: "Résumé", line: "Experience, skills and how to reach me.",
      long: "Experience, skills and how to reach me, built in front of you by cursors, samurai, robots, wizards or ninjas.", go: "read the résumé →", pan: "resume" },
    { k: "make", g: "make", c: GREEN, feat: true, href: "resume.html#make", path: "/make", name: "Make", line: "Type one word. An AI draws it, and a swarm of it builds the page.",
      long: "Type one word. An AI draws it and picks how it moves and attacks, and a swarm of it builds the page.", go: "make one →", pan: "make" },
    { k: "made", g: "make", c: GREEN, href: "made.html", path: "/made", name: "Made already", line: "Every word made so far.", go: "see them ↗" },
    { k: "wars", g: "games", c: RED, href: "fight_game.html", path: "/fight_game", name: "Wars", line: "An auto-battler: two swarms fight over a fortress.",
      long: "An auto-battler: two swarms of cursors, samurai, robots, wizards and ninjas fight over a fortress.", go: "watch a round →", pan: "wars" },
    { k: "tower", g: "games", c: RED, href: "tower.html", path: "/tower", name: "Bug Hunt", line: "Tower defence: place units, hold off waves of bugs.", go: "play ↗" },
    { k: "now", g: "music", c: BLUE, href: "now.html", path: "/now", name: "Now Playing", line: "What Sam is listening to right now, built by the swarm.", go: "open ↗" },
    { k: "amen", g: "music", c: BLUE, href: "amen.html", path: "/amen", name: "Amen", line: "The Amen break, sliced: chop it, reverse it, change its era.",
      long: "Four bars, thirty-two slices. Chop it, reverse it, or hear it the way each era cut it.", go: "open amen →", pan: "amen" },
    { k: "band", g: "music", c: BLUE, href: "band.html", path: "/band", name: "Band", line: "Spawn figures to make music: robots drum, ninjas take the lead.", go: "play ↗" },
    { k: "suno", g: "music", c: SUNO, href: "https://suno.com/@dooged", path: "suno.com/@dooged", name: "Suno", line: "Cooking up copyright free music for games", go: "listen ↗" },
    { k: "signs", g: "misc", c: GOLD, href: "signs.html", path: "/signs", name: "Signs", line: "A clock, or your message, built by figures.", go: "open ↗" }
  ];
  // Slop City's apps come from the list its own page uses (assets/apps.js)
  (window.APPS || []).forEach(function (a) {
    ICON[a.k] = a.icon;
    PAGES.push({ k: a.k, g: "elsewhere", c: a.color, href: "https://" + a.host + "/", path: a.host, name: a.name, line: a.line, go: "open ↗" });
  });

  // The showcase's pictures. They are pictures, not the pages themselves: nothing in them plays or moves the swarm.
  var PAN = {
    resume: function () {
      return R.jobs.slice(0, 3).map(function (j) {
        return '<span class="p-job"><b>' + esc(j.role) + "</b> @ " + esc(j.company) + "<small>" + esc(j.start) + " – " + esc(j.end) + "</small></span>";
      }).join("");
    },
    make: function () { return '<span class="p-word">dragon</span><span class="p-cap" id="homeMadeCap" hidden>made already</span><span class="p-chips" id="homeMadeChips"></span>'; },
    amen: function () {
      var cols = [GREEN, BLUE, GOLD, BLUE, GREEN, GREEN, GOLD, BLUE], out = "";
      for (var i = 0; i < 32; i++) out += '<i style="background:' + cols[(i * 3 + (i >> 3)) % 8] + ";opacity:" + (i % 5 ? ".85" : ".4") + '"></i>';
      return '<span class="p-grid">' + out + '</span><span class="p-cap">original · hip hop · hardcore · jungle · drum &amp; bass · breakcore</span>';
    },
    wars: function () {
      var seed = 7, out = "";
      function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      for (var k = 0; k < 24; k++) out += '<i style="left:' + Math.round(k < 12 ? 4 + rnd() * 34 : 60 + rnd() * 34) + "%;top:" + Math.round(6 + rnd() * 84) + "%;background:" + (k < 12 ? GREEN : RED) + '"></i>';
      return '<span class="p-field"><u></u>' + out + '</span><span class="p-cap">defenders · fortress · attackers</span>';
    },
  };

  var html = '<header class="intro"><h1>' + esc(R.name) + '</h1><p class="title">' + esc(R.title) + " · " + esc(R.location) + '</p><p class="summary">' + esc(R.summary) + " " + esc(R.tagline) + ' <a class="slop-link" href="slop-city.html">Slop City</a></p></header>';
  var band = 0;
  GROUPS.forEach(function (g) {
    html += '<section class="grp" data-g="' + g[0] + '"><h2><span class="g-name">' + esc(g[1]) + "</span>" + (g[2] ? ' <span class="g-note">· ' + esc(g[2]) + "</span>" : "") + "</h2>";
    PAGES.filter(function (p) { return p.g === g[0]; }).forEach(function (p) {
      var out = /^https:/.test(p.href), num = p.pan ? ++band : 0;
      html += '<a class="item' + (p.feat ? " feat" : "") + (p.pan ? " has-pan" + (num % 2 ? "" : " flip") : "") + '" data-k="' + p.k + '" href="' + esc(p.href) + '"' + (out ? ' rel="noopener"' : "") + ' style="--tile:' + p.c + '">' +
        '<span class="i-path">' + esc(p.path) + "</span>" +
        '<svg class="i-icon" viewBox="0 0 48 48" aria-hidden="true">' + ICON[p.k] + "</svg>" +
        '<span class="i-body">' + (num ? '<span class="i-num">' + ("0" + num).slice(-2) + " · " + esc(p.name.toLowerCase()) + "</span>" : "") +
        '<span class="i-main"><b class="i-name">' + esc(p.name) + '</b><span class="i-line">' + esc(p.line) + "</span>" + (p.long ? '<span class="i-long">' + esc(p.long) + "</span>" : "") + "</span>" +
        '<span class="i-go">' + esc(p.go) + "</span></span>" +
        (p.pan ? '<span class="i-pan" aria-hidden="true">' + PAN[p.pan]() + "</span>" : "") + "</a>";
    });
    html += "</section>";
  });
  html += '<footer><p><a href="mailto:' + esc(R.email) + '">' + esc(R.email) + "</a></p></footer>";
  el.innerHTML = html;

  // How many words have been made, and the latest few: from the same list the "made already" page shows.
  // (A preview with no Worker behind it stands in with window.MADE_MOCK.) If it can't be had, nothing is added.
  (window.MADE_MOCK ? Promise.resolve(window.MADE_MOCK(0, "recent")) : fetch("/api/made?sort=recent", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }))
    .then(function (d) {
      if (!d || d.status !== "ok" || !d.total) return;
      var words = (d.words || []).map(function (w) { return String(w.word); }).filter(function (w) { return /^[a-z]{2,24}$/.test(w); });
      var line = el.querySelector('[data-k="made"] .i-line');
      if (line) line.textContent = "Every word made so far: " + d.total + (d.total === 1 ? " word" : " words") + (words.length ? ". Latest: " + words.slice(0, 3).join(", ") + "." : ".");
      var chips = document.getElementById("homeMadeChips"), cap = document.getElementById("homeMadeCap");
      if (chips && words.length) { words.slice(0, 6).forEach(function (w) { var s = document.createElement("span"); s.textContent = w; chips.appendChild(s); }); cap.hidden = false; }
    }).catch(function () {});

  // "Make" opens the one-word box right here (assets/make.js); its link, the box on the résumé page, is the fallback.
  el.querySelector('[data-k="make"]').addEventListener("click", function (e) { if (typeof window.makeBox === "function") { e.preventDefault(); window.makeBox(); } });

  /* ---------------- the style switch ---------------- */
  var STYLES = ["directory", "tiles", "showcase"], root = document.documentElement;
  var STYLE = root.getAttribute("data-style"), intro = null, switching = false, settleAll = null;
  var buttons = [].slice.call(document.querySelectorAll(".styles [data-style]"));
  function mark() { buttons.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.style === STYLE); }); }
  function apply(next) {
    STYLE = next; root.setAttribute("data-style", next); mark();
    try { localStorage.setItem("homeStyle", next); } catch (e) {}
    // a style that came from a link (#style=NAME) is dropped from the address, so a reload keeps the new choice
    if (/(^|[#&])style=/.test(location.hash)) {
      var rest = location.hash.replace(/^#/, "").split("&").filter(function (p) { return p && !/^style=/.test(p); }).join("&");
      history.replaceState(null, "", location.pathname + location.search + (rest ? "#" + rest : ""));
    }
  }
  mark();
  buttons.forEach(function (b) { b.onclick = function () { restyle(b.dataset.style); }; });

  // swarm-page.js starts the swarm (and starts it again when the swarm size, "type" or "fight" changes)
  window.SWARM_PAGE = {
    targets: "h1,h2,p,a",                        // a page's whole <a> is one piece: built as one, carried as one
    onLaunch: function (i) { if (settleAll) settleAll(); intro = i; }
  };

  // Change the layout. The elements stay the same; the stylesheet gives each a new place, and the swarm carries
  // them there: every piece that is on screen before or after is held where it was (a transform), a free figure
  // flies to its corner, and the two travel to the new place together. Pieces the swarm hasn't built yet aren't
  // carried: they are built where they now belong when the visitor scrolls to them. With animation off, or before
  // the swarm has started, the layout just changes.
  function restyle(next) {
    if (STYLES.indexOf(next) < 0 || next === STYLE || switching) return;
    var units = intro && window.MOTION !== false && intro.units && intro.act && intro.pause ? intro.units() : [];
    if (!units.length) { apply(next); return; }
    switching = true; root.classList.add("restyling");
    var mine = intro, over = false;
    mine.pause(true);                                           // nothing new is started while the pieces move
    var EASE = "cubic-bezier(.45,.05,.25,1)";                   // the same curve the figures fly on, so they stay together
    var carries = [], left = 0;
    function settle(c) { c.el.classList.remove("is-waiting", "is-carried"); c.el.style.transition = ""; c.el.style.transform = ""; }
    function finish() {
      if (over) return; over = true;
      carries.forEach(settle); switching = false; settleAll = null; root.classList.remove("restyling");
      try { mine.pause(false); } catch (e) {}
    }
    settleAll = finish;
    setTimeout(finish, 9000);                                   // whatever happens, the page is never left half-moved

    // builds under way (each has a selection box on screen) finish first, 2.5 seconds at most
    var t0 = performance.now();
    (function waitForBuilds() {
      if (over) return;
      if (document.querySelector(".swarm-intro-box:not(.is-done)") && performance.now() - t0 < 2500) { setTimeout(waitForBuilds, 80); return; }
      move();
    })();

    function move() {
      var els = [].slice.call(el.querySelectorAll("h1, h2, header p, a.item, footer p"));
      function onScreen(r) { return r.width > 0 && r.bottom > 0 && r.top < innerHeight; }
      var before = els.map(function (e) { return e.getBoundingClientRect(); });
      apply(next);
      els.forEach(function (e, i) {
        if (window.swarmIntro && !swarmIntro.isBuilt(e)) return;                 // not built yet
        var a = before[i], b = e.getBoundingClientRect();
        if (!b.width) return;                                                   // not part of this layout
        if (!a.width) { if (e.animate) e.animate([{ opacity: 0 }, { opacity: 1 }], 400); return; }   // new to it
        if (!onScreen(a) && !onScreen(b)) return;
        var ay = onScreen(a) ? a.top : a.top < 0 ? -a.height - 40 : innerHeight + 40;      // from off screen: from just past the edge
        var dx = a.left - b.left, dy = ay - b.top;
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
        e.style.transition = "none"; e.style.transform = "translate(" + dx + "px," + dy + "px)"; e.classList.add("is-waiting");
        carries.push({ el: e, fx: a.left + scrollX, fy: ay + scrollY, tx: b.left + scrollX, ty: b.top + scrollY,
          ms: Math.max(380, Math.min(950, Math.hypot(dx, dy) * .9)) });
      });
      left = carries.length;
      if (!left) { finish(); return; }
      var queue = carries.slice().sort(function (p, q) { return p.ty - q.ty; });
      function landed() { if (--left <= 0) finish(); }
      // one figure's job: fetch pieces until there are none left
      function work(a, moveTo) {
        return (async function () {
          var c;
          while (!over && (c = queue.shift())) {
            await moveTo(a, c.fx, c.fy);
            if (over) return;
            c.el.classList.remove("is-waiting"); c.el.classList.add("is-carried");
            c.el.style.transition = "transform " + c.ms + "ms " + EASE; c.el.style.transform = "translate(0px, 0px)";
            await moveTo(a, c.tx, c.ty, c.ms);
            settle(c); landed();
          }
        })();
      }
      // every free figure is given the job; the busy ones are asked again. Pieces nobody has come for after
      // four seconds slide over by themselves.
      var asked = [], deadline = performance.now() + 4000;
      (function hire() {
        if (over) return;
        mine.units().forEach(function (a) { if (asked.indexOf(a) < 0 && queue.length && mine.act(a, work)) asked.push(a); });
        if (!queue.length) return;
        if (performance.now() < deadline) { setTimeout(hire, 120); return; }
        queue.splice(0).forEach(function (c) {
          c.el.classList.remove("is-waiting"); c.el.style.transition = "transform 500ms " + EASE; c.el.style.transform = "translate(0px, 0px)";
          setTimeout(function () { settle(c); landed(); }, 520);
        });
      })();
    }
  }
  window.__home = { restyle: restyle, style: function () { return STYLE; }, busy: function () { return switching; } };   // test hook
})();
