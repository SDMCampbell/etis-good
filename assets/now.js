// "Now playing" (now.html, /now): the track playing on Sam's Spotify right now, as a page the swarm builds, with
// Spotify's own player to listen along, which the swarm reacts to.
//
// What happens:
//   - the page asks /api/listening (worker/listening.js), the same answer the corner chip uses, and writes the
//     cover, title, artists, album, two buttons and a progress line into #content. Only then is the swarm started
//     (assets/swarm-page.js, loaded from here), so it has something to build.
//   - the cover sits in a frame of 24 small bricks that start scattered around it. The figures carry the bricks in;
//     when the last one lands the cover shows. Meanwhile the others type the title and build the rest.
//   - the progress line comes last: once the cover and the words are up, one figure draws it out to where the
//     track is, the times appear, and that figure stays on, walking the line to keep up with the track.
//   - while the visitor moves the pointer about the page, the figures react to it as they do on the home page.
//   - under it, "previous songs": the songs Sam played before this one, newest first, from Spotify's own list
//     (/api/listening/recent), each a link to the song on Spotify. The swarm builds each row's words; its cover
//     appears, whole, when they are up. Asked for when the page opens and again whenever the track changes.
//   - when the track changes (or stops, or starts) the page is written again and the swarm builds it again. An
//     answer that never came isn't a change: the page stays as it is.
//   - "play it here" loads Spotify's embedded player below, on demand. While the visitor's player plays, the
//     figures march round the cover's frame quickly and bob; paused, they stop where they stand; when the visitor jumps
//     to another point in the track, they leap outwards and come back. Before the player is opened they march slowly while Sam's
//     track plays, and do whatever their kind usually does when nothing is playing.
//
// Spotify's rules for artwork (developer.spotify.com/documentation/design) are why the cover is never cut up,
// moved, faded or covered: it appears whole, in one step, with nothing drawn on it, and the idle figures keep
// outside its frame. The title, artists and album are shown exactly as Spotify gives them, and link to Spotify.
// Everything from the Worker is written with textContent / setAttribute, never as HTML.
(function () {
  var content = document.getElementById("content"), slot = document.getElementById("npPlayer");
  var moves = window.MOTION !== false;
  var prev = null;                                             // the previous songs, newest first (null: none to show)
  var state = null, key = "", gen = 0, intro = null, started = false, timer = 0, last = 0, stopped = false;
  var ring = new Map();                                        // each figure's place in the circle
  var embed = { ctl: null, loading: false, url: null, playing: false, pos: 0, at: 0 }, scatterUntil = 0;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function https(u) { return typeof u === "string" && /^https:\/\//i.test(u) ? u : null; }
  function clock(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function keyOf(d) { return !d || d.status === "unknown" ? "unknown" : d.status !== "playing" ? "idle" : d.veiled ? "veiled" : [d.name, [].concat(d.artists || []).join("|"), d.url].join("\n"); }
  function where(d) { return d.duration ? Math.min(d.duration, d.progress + (Date.now() - d.seen)) : 0; }

  /* ---------------- writing the page ---------------- */
  var BRICKS = 24;
  function write(d) {
    [].slice.call(content.childNodes).forEach(function (n) { if (n !== slot) content.removeChild(n); });     // (Spotify's player stays put)
    var top = document.createDocumentFragment();
    if (!d || d.status !== "playing") {
      top.appendChild(el("p", "n-label", "now playing"));
      var unsure = !d || d.status === "unknown";
      top.appendChild(el("h1", "n-title", unsure ? "can't tell, right now" : "nothing, right now"));
      top.appendChild(el("p", "n-by", unsure ? "spotify hasn't said what sam is listening to. this page fills in when it does." : "sam isn't listening to anything at the moment. this page fills in when he is."));
      content.insertBefore(top, slot);
      slot.hidden = !embed.ctl;
      writePrev(d, true);
      return;
    }
    var by = (Array.isArray(d.artists) ? d.artists.map(String) : []).join(", "), url = d.veiled ? null : https(d.url), pic = d.veiled ? null : https(d.cover || d.art);
    var box = el("div", "now"), frame = el("div", "n-frame");
    // the cover: whole, never cropped (object-fit: contain), hidden until its frame is built
    var cover;
    if (pic) { cover = el("img", "n-cover"); cover.alt = d.album ? "Cover of " + d.album : "Album cover"; cover.width = 300; cover.height = 300; cover.referrerPolicy = "no-referrer"; cover.src = pic; }
    else { cover = el("span", "n-cover n-none", "♪"); cover.setAttribute("aria-hidden", "true"); }
    cover.style.visibility = "hidden";
    frame.appendChild(cover);
    for (var i = 0; i < BRICKS; i++) {                          // six bricks a side, clockwise from the top left
      var b = el("i", "n-brick"), side = Math.floor(i / 6), k = i % 6; b.setAttribute("aria-hidden", "true");
      b.dataset.side = side; b.style.setProperty("--k", side === 0 || side === 1 ? k : 5 - k);
      frame.appendChild(b);
    }
    var meta = el("div", "n-meta");
    meta.appendChild(el("p", "n-label", "sam is listening to"));
    meta.appendChild(el("h1", "n-title", d.veiled ? "something explicit" : String(d.name || "")));
    if (by && !d.veiled) meta.appendChild(el("p", "n-by", by));
    if (d.album && !d.veiled) meta.appendChild(el("p", "n-album", String(d.album)));
    var acts = el("p", "n-actions");
    if (url) {
      var play = el("button", "n-play", "play it here ▸"); play.type = "button"; play.onclick = openPlayer; acts.appendChild(play);
      var open = el("a", "n-open", "open on spotify ↗"); open.href = url; open.target = "_blank"; open.rel = "noopener noreferrer"; acts.appendChild(open);
    }
    if (acts.firstChild) meta.appendChild(acts);
    // Spotify's logo, as its guidelines ask wherever its content is shown: the official white file, unaltered, 110px
    // wide (70px is the least allowed), on a plain dark ground with clear space of half its height all round. It is
    // not something the swarm builds. If the file can't be loaded, the text link above stands in.
    var attr = el("div", "n-attr"), logo = el("img", "n-logo"); logo.alt = "Spotify"; logo.width = 110; logo.height = 30;
    logo.onerror = function () { attr.remove(); };
    logo.src = "assets/spotify-full-logo-white.svg";
    if (url) { var home = el("a"); home.href = url; home.target = "_blank"; home.rel = "noopener noreferrer"; home.setAttribute("aria-label", "Open this track on Spotify"); home.appendChild(logo); attr.appendChild(home); }
    else attr.appendChild(logo);
    meta.appendChild(attr);
    var prog = el("div", moves ? "n-prog is-waiting" : "n-prog"), bar = el("div", "n-bar"), fill = el("i");      // (shown last: see drawBar)
    bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-label", "How far through the track Sam is"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100");
    bar.appendChild(fill); prog.appendChild(bar); prog.appendChild(el("p", "n-time", ""));
    box.appendChild(frame); box.appendChild(meta); box.appendChild(prog);
    content.insertBefore(box, slot);
    writePrev(d, false);
    progress(d);
  }

  // "previous songs", after the player. Spotify's logo goes under the list when nothing is playing (there is none
  // above it then), as Spotify asks wherever its content is shown.
  function ago(t) {
    if (typeof t !== "number" || !(t > 0) || t > Date.now() + 3600000) return "";
    var m = Math.floor((Date.now() - t) / 60000);
    if (!(m >= 1)) return "just now";
    if (m < 60) return m + " min ago";
    var h = Math.floor(m / 60); if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
    var dd = Math.floor(h / 24); return dd === 1 ? "yesterday" : dd + " days ago";
  }
  function writePrev(d, logo) {
    var list = (prev || []).filter(function (t, i) {           // the song playing now isn't one of the previous ones
      if (!t || (!t.veiled && (typeof t.name !== "string" || !t.name))) return false;
      return !(i === 0 && d && d.status === "playing" && !d.veiled && !t.veiled && t.url && t.url === d.url);
    }).slice(0, 10);
    if (!list.length) return;
    var sec = el("section", "n-prev"), ol = el("ol", "n-prev-list"); sec.setAttribute("aria-labelledby", "nPrevH");
    var h = el("h2", "n-prev-h", "previous songs"); h.id = "nPrevH"; sec.appendChild(h);
    list.forEach(function (t) {
      var li = el("li"), url = t.veiled ? null : https(t.url), pic = t.veiled ? null : https(t.art || t.cover), row;
      if (url) { row = el("a", "n-prev-item"); row.href = url; row.target = "_blank"; row.rel = "noopener noreferrer"; }
      else row = el("div", "n-prev-item");
      var c;
      if (pic) { c = el("img", "n-prev-cover"); c.alt = ""; c.width = 48; c.height = 48; c.loading = "lazy"; c.referrerPolicy = "no-referrer"; c.src = pic; }
      else { c = el("span", "n-prev-cover n-prev-none", "♪"); c.setAttribute("aria-hidden", "true"); }
      var txt = el("span", "n-prev-text"), by = t.veiled ? "" : (Array.isArray(t.artists) ? t.artists.filter(function (a) { return typeof a === "string" && a; }) : []).join(", ");
      var when = ago(t.at);
      txt.appendChild(el("p", "n-prev-name", t.veiled ? "something explicit" : t.name));
      txt.appendChild(el("p", "n-prev-by", by && when ? by + " · " + when : by || when || " "));
      row.appendChild(c); row.appendChild(txt); li.appendChild(row); ol.appendChild(li);
    });
    sec.appendChild(ol);
    if (logo) {
      var attr = el("div", "n-attr"), img = el("img", "n-logo"); img.alt = "Spotify"; img.width = 110; img.height = 30;
      img.onerror = function () { attr.remove(); }; img.src = "assets/spotify-full-logo-white.svg"; attr.appendChild(img); sec.appendChild(attr);
    }
    content.appendChild(sec);
  }
  // Take a new list from the Worker. If the song that just ended isn't on it yet (Spotify can take a little while
  // to add it), it goes at the top, as played just now.
  function takePrev(r, before) {
    if (!r || r.status !== "ok" || !Array.isArray(r.tracks)) { if (r && r.status !== "ok") prev = null; return; }
    var list = r.tracks.slice();
    if (before && before.status === "playing" && !before.veiled && before.url && !(list[0] && list[0].url === before.url))
      list.unshift({ name: before.name, artists: before.artists, album: before.album, art: before.art, cover: before.cover, url: before.url, at: Date.now() });
    prev = list;
  }

  // the progress line and its times: set to where the track is, then left to run in one CSS transition
  function progress(d) {
    var fill = content.querySelector(".n-bar i"), time = content.querySelector(".n-time"), bar = content.querySelector(".n-bar");
    if (!fill || !d.duration) { if (time) time.textContent = ""; return; }
    var p = where(d), at = Math.max(0, Math.min(1, p / d.duration));
    bar.setAttribute("aria-valuenow", Math.round(at * 100));
    time.textContent = clock(p) + " / " + clock(d.duration);
    fill.style.transition = "none"; fill.style.transform = "scaleX(" + at + ")";
    if (!moves) return;
    void fill.offsetWidth;
    fill.style.transition = "transform " + Math.max(0, d.duration - p) + "ms linear"; fill.style.transform = "scaleX(1)";
  }
  setInterval(function () {                                    // the clock beside the line, once a second
    var time = content.querySelector(".n-time");
    if (time && state && state.status === "playing" && state.duration && !document.hidden) time.textContent = clock(where(state)) + " / " + clock(state.duration);
  }, 1000);

  /* ---------------- the frame: bricks carried in, then the cover ---------------- */
  function showCover() { var c = content.querySelector(".n-cover"), f = content.querySelector(".n-frame"); if (c) c.style.visibility = ""; if (f) f.classList.add("is-built"); }
  function scatter() {                                          // before the swarm starts: every brick out from its place, away from the cover
    var frame = content.querySelector(".n-frame"); if (!frame) return;
    var r = frame.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    [].forEach.call(frame.querySelectorAll(".n-brick"), function (b, i) {
      var q = b.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy, len = Math.hypot(dx, dy) || 1;
      var far = 150 + ((i * 53) % 160);                         // (a fixed spread, so it looks the same each time)
      // kept inside the window from side to side, so a phone's page never scrolls sideways while they wait
      var x = dx / len * far, room = document.documentElement.clientWidth;
      x = Math.max(8 - q.left, Math.min(room - 8 - q.right, x));
      b.style.transition = "none"; b.style.transform = "translate(" + Math.round(x) + "px," + Math.round(dy / len * far) + "px)"; b.classList.add("is-out");
    });
  }
  function assemble(g) {
    var bricks = [].slice.call(content.querySelectorAll(".n-brick.is-out"));
    function place(b) { b.classList.remove("is-out", "is-carried"); b.style.transition = ""; b.style.transform = ""; }
    function finish() { if (g !== gen) return; bricks.forEach(place); showCover(); drawBar(g); }
    if (!bricks.length) { showCover(); return; }
    if (!intro || !intro.act || !intro.units().length) { finish(); return; }
    var left = bricks.length, queue = bricks.slice(), mine = intro, over = false, EASE = "cubic-bezier(.45,.05,.25,1)";
    function landed() { if (--left <= 0 && !over) { over = true; finish(); } }
    setTimeout(function () { if (!over) { over = true; finish(); } }, 12000);              // never left half-built
    function work(a, moveTo) {
      return (async function () {
        var b;
        while (g === gen && !over && (b = queue.shift())) {
          var q = b.getBoundingClientRect();                    // where it lies now...
          await moveTo(a, q.left + scrollX, q.top + scrollY);
          if (g !== gen || over) return;
          b.style.transform = ""; var to = b.getBoundingClientRect();                       // ...and where it belongs
          b.style.transition = "none"; b.style.transform = "translate(" + (q.left - to.left) + "px," + (q.top - to.top) + "px)"; void b.offsetWidth;
          var ms = Math.max(320, Math.min(800, Math.hypot(q.left - to.left, q.top - to.top) * 1.6));
          b.classList.add("is-carried"); b.style.transition = "transform " + ms + "ms " + EASE; b.style.transform = "translate(0px, 0px)";
          await moveTo(a, to.left + scrollX, to.top + scrollY, ms);
          place(b); landed();
        }
      })();
    }
    var asked = [], deadline = performance.now() + 6000;
    (function hire() {
      if (g !== gen || over || !queue.length) return;
      mine.units().forEach(function (a, i) { if (i % 2 === 0 && asked.indexOf(a) < 0 && queue.length && mine.act(a, work)) asked.push(a); });   // half the swarm; the rest build the words
      if (performance.now() < deadline) setTimeout(hire, 150);
      else queue.splice(0).forEach(function (b) { b.style.transition = "transform 500ms " + EASE; b.style.transform = "translate(0px, 0px)"; setTimeout(function () { place(b); landed(); }, 520); });
    })();
  }

  // The progress line comes last. Once the cover is up and every word is built, one figure goes to the line's left
  // end and draws it out to where the track is; then the times appear, and that figure stays on, walking the line
  // to keep up with the track. If no figure is free, the line just appears.
  function drawBar(g) {
    var prog = content.querySelector(".n-prog"); if (!prog) return;
    function reveal() { prog.classList.remove("is-waiting", "is-drawing"); if (state && state.status === "playing") progress(state); }
    var t0 = performance.now();
    (function ready() {                                       // wait for the rest of the page (15 seconds at most)
      if (g !== gen) return;
      if (content.querySelector(".now [data-swarm-intro-pending]") && performance.now() - t0 < 15000) { setTimeout(ready, 150); return; }   // (not "previous songs": that may be off screen)
      if (!intro || !intro.act || !state || !state.duration) { reveal(); return; }
      var mine = intro, tries = 0;
      (function hire() {
        if (g !== gen) return;
        var ok = mine.units().some(function (a) { return mine.act(a, job); });
        if (!ok) { if (++tries < 40) setTimeout(hire, 250); else reveal(); }
      })();
    })();
    function job(b, moveTo, wait) {
      return (async function () {
        var bar = content.querySelector(".n-bar"), fill = bar && bar.querySelector("i"); if (!fill) { reveal(); return; }
        var r = bar.getBoundingClientRect();
        await go(b, moveTo, r.left + scrollX - 4, r.top + scrollY - 18);
        if (g !== gen) return;
        r = bar.getBoundingClientRect();
        var at = Math.max(0, Math.min(1, where(state) / state.duration)), ms = Math.max(500, Math.min(1400, r.width * at * 1.6));
        fill.style.transition = "none"; fill.style.transform = "scaleX(0)";
        prog.classList.remove("is-waiting"); prog.classList.add("is-drawing"); void fill.offsetWidth;
        fill.style.transition = "transform " + ms + "ms cubic-bezier(.45,.05,.25,1)"; fill.style.transform = "scaleX(" + at + ")";
        await moveTo(b, r.left + scrollX + r.width * at - 4, r.top + scrollY - 18, ms);
        if (g !== gen) return;
        reveal();
        while (g === gen && state && state.status === "playing") {                         // ...then walk the line
          r = bar.getBoundingClientRect(); at = Math.max(0, Math.min(1, where(state) / state.duration));
          await moveTo(b, r.left + scrollX + r.width * at - 4, r.top + scrollY - 18, 480);
          await wait(520);
        }
      })();
    }
  }

  /* ---------------- what the free figures do ---------------- */
  // Free figures keep to a square path 22px outside the cover's frame, like sentries, so they are never over the
  // cover, the words or Spotify's logo. How fast they go round says what is happening: slowly while Sam's track
  // plays, quickly (and bobbing in and out) while the visitor's player plays, not at all while that player is
  // paused or hasn't started. When the visitor jumps to another point in the track they leap outwards for a moment.
  //
  // The pointer: while the visitor moves it about the page (anywhere but over the cover), the figures do what they
  // do on the home page in this mode: orbit it, strike at it, zap it, line up level with it, or flee from it. Three
  // seconds after it stops moving, or once it leaves the window, they go back to the frame. They are kept off the
  // cover even then: a spot that would put one over it is moved to just outside the frame, and one whose way there
  // crosses the cover goes round it.
  var phase = 0, phaseAt = 0, pointer = null, POINTER_MS = 3000;
  addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") pointer = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { passive: true });
  document.addEventListener("mouseout", function (e) { if (!e.relatedTarget) pointer = null; });
  function offCover(p, r) {                                   // a spot over the frame, moved to just outside its nearest side
    var L = r.left + scrollX - 20, R = r.right + scrollX + 6, T = r.top + scrollY - 20, B = r.bottom + scrollY + 6;
    if (!(p.x > L && p.x < R && p.y > T && p.y < B)) return p;
    var d = [p.x - L, R - p.x, p.y - T, B - p.y], m = Math.min.apply(null, d), q = Object.assign({}, p);
    if (m === d[0]) q.x = L; else if (m === d[1]) q.x = R; else if (m === d[2]) q.y = T; else q.y = B;
    return q;
  }
  // A figure whose straight way to a spot crosses the cover goes round it instead, by the frame's nearest corner.
  function zone() {
    var f = content.querySelector(".n-frame"); if (!f) return null;
    var r = f.getBoundingClientRect();
    return { L: r.left + scrollX - 20, R: r.right + scrollX + 6, T: r.top + scrollY - 20, B: r.bottom + scrollY + 6 };
  }
  function crosses(x1, y1, x2, y2, z) {
    for (var k = 0; k <= 24; k++) { var x = x1 + (x2 - x1) * k / 24, y = y1 + (y2 - y1) * k / 24; if (x > z.L && x < z.R && y > z.T && y < z.B) return true; }
    return false;
  }
  function now_(a) {                                          // where a figure is this moment (it may be mid-move)
    var m = /matrix\(([^)]+)\)/.exec(getComputedStyle(a.el).transform); if (!m) return [a.x, a.y];
    m = m[1].split(","); return [+m[4], +m[5]];
  }
  function corner(a, x, y) {                                  // the corner to go by, or null if the way is clear
    var z = zone(); if (!z || a.x == null) return null;
    var at = now_(a), ax = at[0], ay = at[1];
    if (!crosses(ax, ay, x, y, z)) return null;
    var best = null, bd = 1e9;
    [[z.L - 6, z.T - 6], [z.R + 6, z.T - 6], [z.R + 6, z.B + 6], [z.L - 6, z.B + 6]].forEach(function (c) {
      if (crosses(ax, ay, c[0], c[1], z)) return;
      var d = Math.hypot(c[0] - ax, c[1] - ay) + Math.hypot(x - c[0], y - c[1]);
      if (d < bd) { bd = d; best = { x: c[0], y: c[1], d: Math.hypot(c[0] - ax, c[1] - ay) }; }
    });
    return best;
  }
  function round(a, p) {
    if (!p || !(p.ms > 30)) return p;                         // (an instant jump crosses nothing)
    var c = corner(a, p.x, p.y); if (!c) return p;
    var ms = Math.max(120, Math.min(600, c.d * .9));
    return { x: c.x, y: c.y, ms: ms, wait: ms };               // (and only then on to where it was going)
  }
  async function go(b, moveTo, x, y, ms) { var c = corner(b, x, y); if (c) await moveTo(b, c.x, c.y); return moveTo(b, x, y, ms); }

  function idle(a, now, modeIdle) { return round(a, place(a, now, modeIdle)); }
  function place(a, now, modeIdle) {
    if (!ring.has(a)) ring.set(a, ring.size);
    var i = ring.get(a), n = Math.max(ring.size, 8);
    var frame = content.querySelector(".n-frame");
    if (!frame || !state || state.status !== "playing") return null;                        // nothing playing: whatever these figures usually do
    var r = frame.getBoundingClientRect();
    if (modeIdle && pointer && performance.now() - pointer.t < POINTER_MS &&
        !(pointer.x > r.left - 10 && pointer.x < r.right + 10 && pointer.y > r.top - 10 && pointer.y < r.bottom + 10)) {
      var p = modeIdle(a, now);
      if (p) return offCover(p, r);                            // (a figure the mode leaves alone keeps marching)
    }
    var fast = !!embed.ctl && embed.playing, still = !!embed.ctl && !embed.playing, leap = now < scatterUntil;
    if (phaseAt) phase += (now - phaseAt) * (still ? 0 : fast ? .0013 : .00035);
    phaseAt = now;
    var cx = r.left + scrollX + r.width / 2, cy = r.top + scrollY + r.height / 2;
    var h = r.width / 2 + 22 + (leap ? 60 + ((i * 37) % 70) : fast ? Math.sin(now * .011 + i * 1.7) * 8 : 0);
    var u = (((i / n) * 4 + phase) % 4 + 4) % 4, side = Math.floor(u), f = u - side;
    var x = side === 0 ? -h + 2 * h * f : side === 1 ? h : side === 2 ? h - 2 * h * f : -h;
    var y = side === 0 ? -h : side === 1 ? -h + 2 * h * f : side === 2 ? h : h - 2 * h * f;
    return { x: cx + x - 6, y: cy + y - 6, ms: leap ? 200 : fast ? 130 : 220, wait: leap ? 60 : fast ? 50 : still ? 400 : 110 };
  }

  /* ---------------- Spotify's own player, on demand ---------------- */
  function openPlayer() {
    if (!state || state.status !== "playing" || !https(state.url)) return;
    slot.hidden = false;
    var note = document.getElementById("npNote");
    if (embed.ctl) { if (embed.url !== state.url) { embed.ctl.loadEntity(state.url); embed.url = state.url; } try { embed.ctl.play(); } catch (e) {} return; }
    if (embed.loading) return;
    embed.loading = true; note.textContent = "loading Spotify's player…";
    var url = state.url;
    window.onSpotifyIframeApiReady = function (api) {
      api.createController(document.getElementById("npEmbed"), { url: url, width: "100%", height: 152 }, function (ctl) {
        embed.ctl = ctl; embed.url = url; note.textContent = "";
        ctl.addListener("ready", function () { try { ctl.play(); } catch (e) {} });        // (a browser may still want a press on the player itself)
        ctl.addListener("playback_update", function (e) {
          var d = (e && e.data) || {}, t = performance.now(), pos = +d.position || 0;
          var due = embed.playing ? embed.pos + (t - embed.at) : embed.pos;
          if (embed.at && Math.abs(pos - due) > 2500) scatterUntil = t + 900;               // the visitor jumped to another point
          embed.playing = !d.isPaused; embed.pos = pos; embed.at = t;
        });
      });
    };
    var s = document.createElement("script"); s.src = "https://open.spotify.com/embed/iframe-api/v1"; s.async = true;
    s.onerror = function () { embed.loading = false; note.textContent = "Spotify's player couldn't be loaded. the track still opens on Spotify with the link above."; };
    document.body.appendChild(s);
  }

  /* ---------------- asking, and starting the swarm ---------------- */
  // An answer that says something, or, when none came (a failed request, or Spotify didn't say), what to go on
  // showing: the track that was playing, until half a minute after it is due to end; after that, "unknown".
  function known(d) {
    if (d && (d.status === "playing" || d.status === "idle" || d.status === "off")) return d;
    if (state && state.status === "playing" && Date.now() - state.seen < (state.duration ? state.duration - state.progress : 300000) + 30000) return state;
    return state && state.status === "idle" ? state : { status: "unknown" };
  }
  function show(d) {
    if (d && d === state) return;                               // (nothing new was learned)
    if (d && d.status === "playing") d.seen = Date.now();
    var k = keyOf(d), first = !started, changed = k !== key;
    state = d && d.status === "playing" ? d : { status: k }; key = k;
    if (first || changed) {
      gen++; ring = new Map();
      write(state);
      if (embed.ctl && !embed.playing && https(state.url) && embed.url !== state.url) { try { embed.ctl.loadEntity(state.url); embed.url = state.url; } catch (e) {} }   // a paused player follows along
      if (first) { started = true; start(); }
      else if (window.SWARM_PAGE.relaunch && moves) { scatter(); window.SWARM_PAGE.relaunch(); }
      else showCover();
    } else if (state.status === "playing") progress(state);
  }
  window.SWARM_PAGE = {
    targets: "h1, h2, p:not(.n-time)", logo: "doog", idle: idle,                                // (the times come with the line, last)
    onLaunch: function (i) { intro = i; var g = gen; if (content.querySelector(".n-brick.is-out")) assemble(g); else { showCover(); drawBar(g); } }
  };
  function start() {                                            // the swarm set-up, once there is a page for it to build
    if (!moves) { showCover(); }
    else scatter();
    var s = document.createElement("script"); s.src = "assets/swarm-page.js"; document.body.appendChild(s);
  }

  function again(ms) { clearTimeout(timer); if (!stopped) timer = setTimeout(ask, ms); }
  function getPrev() {
    return (window.LISTENING_MOCK ? Promise.resolve(window.LISTENING_RECENT_MOCK ? window.LISTENING_RECENT_MOCK() : null)
      : fetch("/api/listening/recent", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; })).catch(function () { return null; });
  }
  function within(p, ms) { return Promise.race([p, new Promise(function (res) { setTimeout(res, ms); })]); }   // (undefined if too slow)
  var firstPrev = getPrev(), tookFirst = false;
  firstPrev.then(function late(r) {                           // a list slower than the page: shown without the swarm
    if (tookFirst) return;
    if (!started) { setTimeout(function () { late(r); }, 200); return; }
    tookFirst = true; takePrev(r, null);
    if (!content.querySelector(".n-prev")) writePrev(state, !state || state.status !== "playing");
  });
  function ask() {
    clearTimeout(timer);
    if (document.hidden && started) return;
    last = Date.now();
    var got = window.LISTENING_MOCK ? Promise.resolve(window.LISTENING_MOCK()) : fetch("/api/listening", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; });
    var late = setTimeout(function () { if (!started) show(null); }, 2500);                 // a slow answer doesn't hold the page up
    got.then(function (d) {
      clearTimeout(late); d = known(d);
      var before = state, changing = started && keyOf(d) !== key;
      // the list before the page is written: on the first load (a second at most), and when the track changes
      // (after a moment, so Spotify has added the song that just ended; five seconds at most)
      var wait = !started ? within(firstPrev, 1000) : changing ? within(new Promise(function (r) { setTimeout(r, 2500); }).then(getPrev), 5000) : null;
      return Promise.resolve(wait).then(function (r) {
        if (!started && r !== undefined) tookFirst = true;
        if (r !== undefined && (changing || !started)) takePrev(r, changing ? before : null);
        else if (changing) takePrev({ status: "ok", tracks: prev || [] }, before);
        return d;
      });
    }).then(function (d) {
      var held = d === state;
      show(d);
      if (d.status === "off") { stopped = true; return; }
      if (d.status === "playing" && !held) again(d.duration ? Math.max(5000, Math.min(30000, d.duration - d.progress + 2000)) : 30000);
      else again(60000);
    }).catch(function () { clearTimeout(late); show(known(null)); again(120000); });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) clearTimeout(timer);
    else if (!stopped) { again(Date.now() - last > 10000 ? 0 : 10000); if (state && state.status === "playing") progress(state); }
  });
  window.__now = { pointer: function () { return pointer; }, show: show, ask: ask, state: function () { return state; }, embed: embed, scatter: function () { scatterUntil = performance.now() + 900; } };   // test hook
  ask();
})();
