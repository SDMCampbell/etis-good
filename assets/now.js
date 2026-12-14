// "Now playing" (now.html, /now): the track playing on Sam's Spotify right now, as a page the swarm builds, with
// Spotify's own player to listen along, which the swarm reacts to.
//
// What happens:
//   - the page asks /api/listening (worker/listening.js), the same answer the corner chip uses, and writes the
//     cover, title, artists, album, two buttons and a progress line into #content. Only then is the swarm started
//     (assets/swarm-page.js, loaded from here), so it has something to build.
//   - the cover sits in a frame of 24 small bricks that start scattered around it. The figures carry the bricks in;
//     when the last one lands the cover shows. Meanwhile the others type the title and build the rest.
//   - one figure walks along the progress line, staying where the track is.
//   - when the track changes (or stops, or starts) the page is written again and the swarm builds it again.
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
  var state = null, key = "", gen = 0, intro = null, started = false, timer = 0, last = 0, stopped = false;
  var ring = new Map();                                        // each figure's place in the circle
  var embed = { ctl: null, loading: false, url: null, playing: false, pos: 0, at: 0 }, scatterUntil = 0;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function https(u) { return typeof u === "string" && /^https:\/\//i.test(u) ? u : null; }
  function clock(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function keyOf(d) { return !d || d.status !== "playing" ? "idle" : d.veiled ? "veiled" : [d.name, [].concat(d.artists || []).join("|"), d.url].join("\n"); }
  function where(d) { return d.duration ? Math.min(d.duration, d.progress + (Date.now() - d.seen)) : 0; }

  /* ---------------- writing the page ---------------- */
  var BRICKS = 24;
  function write(d) {
    content.textContent = "";
    if (!d || d.status !== "playing") {
      content.appendChild(el("p", "n-label", "now playing"));
      content.appendChild(el("h1", "n-title", "nothing, right now"));
      content.appendChild(el("p", "n-by", "sam isn't listening to anything at the moment. this page fills in when he is."));
      slot.hidden = !embed.ctl;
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
    var prog = el("div", "n-prog"), bar = el("div", "n-bar"), fill = el("i");
    bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-label", "How far through the track Sam is"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100");
    bar.appendChild(fill); prog.appendChild(bar); prog.appendChild(el("p", "n-time", ""));
    box.appendChild(frame); box.appendChild(meta); box.appendChild(prog);
    content.appendChild(box);
    progress(d);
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
      b.style.transition = "none"; b.style.transform = "translate(" + Math.round(dx / len * far) + "px," + Math.round(dy / len * far) + "px)"; b.classList.add("is-out");
    });
  }
  function assemble(g) {
    var bricks = [].slice.call(content.querySelectorAll(".n-brick.is-out"));
    function place(b) { b.classList.remove("is-out", "is-carried"); b.style.transition = ""; b.style.transform = ""; }
    function finish() { if (g !== gen) return; bricks.forEach(place); showCover(); walker(g); }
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

  // one figure walks the progress line, staying where the track is
  function walker(g) {
    if (!intro || !intro.act || !state || !state.duration) return;
    var mine = intro, tries = 0;
    (function hire() {
      if (g !== gen) return;
      var ok = mine.units().some(function (a) {
        return mine.act(a, function (b, moveTo, wait) {
          return (async function () {
            while (g === gen && state && state.status === "playing") {
              var bar = content.querySelector(".n-bar"); if (!bar) return;
              var r = bar.getBoundingClientRect(), at = Math.max(0, Math.min(1, where(state) / state.duration));
              await moveTo(b, r.left + scrollX + r.width * at - 4, r.top + scrollY - 18, 480);
              await wait(520);
            }
          })();
        });
      });
      if (!ok && ++tries < 40) setTimeout(hire, 250);
    })();
  }

  /* ---------------- what the free figures do ---------------- */
  // Free figures keep to a square path 22px outside the cover's frame, like sentries, so they are never over the
  // cover, the words or Spotify's logo. How fast they go round says what is happening: slowly while Sam's track
  // plays, quickly (and bobbing in and out) while the visitor's player plays, not at all while that player is
  // paused or hasn't started. When the visitor jumps to another point in the track they leap outwards for a moment.
  var phase = 0, phaseAt = 0;
  function idle(a, now) {
    if (!ring.has(a)) ring.set(a, ring.size);
    var i = ring.get(a), n = Math.max(ring.size, 8);
    var frame = content.querySelector(".n-frame");
    if (!frame || !state || state.status !== "playing") return null;                        // nothing playing: whatever these figures usually do
    var fast = !!embed.ctl && embed.playing, still = !!embed.ctl && !embed.playing, leap = now < scatterUntil;
    if (phaseAt) phase += (now - phaseAt) * (still ? 0 : fast ? .0013 : .00035);
    phaseAt = now;
    var r = frame.getBoundingClientRect(), cx = r.left + scrollX + r.width / 2, cy = r.top + scrollY + r.height / 2;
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
  function show(d) {
    if (d && d.status === "playing") d.seen = Date.now();
    var k = keyOf(d), first = !started, changed = k !== key;
    state = d && d.status === "playing" ? d : { status: "idle" }; key = k;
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
    targets: "h1,p", logo: "doog", idle: idle,
    onLaunch: function (i) { intro = i; var g = gen; if (content.querySelector(".n-brick.is-out")) assemble(g); else { showCover(); walker(g); } }
  };
  function start() {                                            // the swarm set-up, once there is a page for it to build
    if (!moves) { showCover(); }
    else scatter();
    var s = document.createElement("script"); s.src = "assets/swarm-page.js"; document.body.appendChild(s);
  }

  function again(ms) { clearTimeout(timer); if (!stopped) timer = setTimeout(ask, ms); }
  function ask() {
    clearTimeout(timer);
    if (document.hidden && started) return;
    last = Date.now();
    var got = window.LISTENING_MOCK ? Promise.resolve(window.LISTENING_MOCK()) : fetch("/api/listening", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; });
    var late = setTimeout(function () { if (!started) show(null); }, 2500);                 // a slow answer doesn't hold the page up
    got.then(function (d) {
      clearTimeout(late); show(d);
      if (d && d.status === "off") { stopped = true; return; }
      if (d && d.status === "playing") again(d.duration ? Math.max(5000, Math.min(30000, d.duration - d.progress + 2000)) : 30000);
      else again(d ? 60000 : 120000);
    }).catch(function () { clearTimeout(late); show(null); again(120000); });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) clearTimeout(timer);
    else if (!stopped) { again(Date.now() - last > 10000 ? 0 : 10000); if (state && state.status === "playing") progress(state); }
  });
  window.__now = { show: show, state: function () { return state; }, embed: embed, scatter: function () { scatterUntil = performance.now() + 900; } };   // test hook
  ask();
})();
