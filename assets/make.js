// "make": a swarm made of whatever one word the visitor types.
//
//   makeBox()        the big one-word box. Letters only, typed by hand (nothing pasted or dropped in), 2-24 of
//                    them; "make it" goes straight to /make/<word>, whose loader shows the link to the page. The word has to be a real noun: the Worker's AI
//                    declines anything else, and the loader says so.
//   makeFetch(word)  asks the site's Worker for that word's icon (it draws each word once, with an AI, and keeps it).
//   makeRemake(word) "remake" on the made page: notes, for this tab only, that the next visit to the word's page
//                    should ask for it to be drawn again. makeFetch picks the note up, once.
//   makeLoader(word) the small loader shown on /make/<word> while that happens, and what to say if it can't.
//   makeMode(icon)   swarm-intro still moves the cursors and builds the page; this turns each cursor into the icon
//                    and moves it the way the icon says it gets around: walk, hop, slither, float, fly, swim,
//                    roll, bounce, scuttle or drift.
//   makeKitLoad()    fetches the behaviour kit (assets/make-kit.js: attacks, idles, particles) the first time a made
//                    page needs it; no other page loads it. makeTry(icon) lets a link try other kit choices.
//   makeIcon(icon)   one icon on its own, for the "made already" page (made.html): its drawing, and a way to set it
//                    moving on the spot.
//
// The icon is data from the Worker ({color, accent, move, faces, shapes}); it is drawn here shape by shape with
// setAttribute, never as HTML, and anything that isn't a plain number, path or known paint is left out.
(function () {
  var SVGNS = "http://www.w3.org/2000/svg", WORD = /^[a-z]{2,24}$/;
  // On the site a made page is /make/WORD. A preview with no Worker behind it (one that sets window.MAKE_MOCK)
  // uses #make=WORD on the same page instead, and reloads.
  function preview() { return !!window.MAKE_MOCK; }
  function linkFor(word) { return preview() ? "#make=" + word : "/make/" + word; }
  function madeLink() { return preview() ? "made.html" : "/made"; }
  function home() { return preview() ? location.pathname : "/"; }
  function el(tag, attrs, text) { var e = document.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }

  /* ---------------- the icon ---------------- */
  var PATH = /^[MLHVCSQTAZmlhvcsqtaz0-9\s,.\-]+$/, HEX = /^#[0-9a-f]{6}$/i;
  var NAMES = { circle: ["cx", "cy", "r"], ellipse: ["cx", "cy", "rx", "ry"], rect: ["x", "y", "width", "height", "rx"], line: ["x1", "y1", "x2", "y2"] };
  function paint(v, icon) {
    return v === "main" ? icon.color : v === "accent" ? icon.accent : v === "light" ? "#EAFFE7" : v === "dark" ? "var(--bg)" : "none";
  }
  function drawIcon(icon) {
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "made"); svg.setAttribute("viewBox", "0 0 32 32"); svg.setAttribute("aria-hidden", "true");
    (icon.shapes || []).slice(0, 24).forEach(function (s) {
      var e;
      if (s.t === "path") { if (typeof s.d !== "string" || !PATH.test(s.d)) return; e = document.createElementNS(SVGNS, "path"); e.setAttribute("d", s.d); }
      else if (NAMES[s.t] && Array.isArray(s.n)) {
        e = document.createElementNS(SVGNS, s.t);
        var ok = NAMES[s.t].every(function (name, i) { var v = Number(s.n[i]); if (!isFinite(v)) return false; e.setAttribute(name, v); return true; });
        if (!ok) return;
      } else return;
      e.setAttribute("fill", paint(s.fill, icon)); e.setAttribute("stroke", paint(s.stroke, icon));
      var w = Number(s.w); if (isFinite(w) && w > 0) e.setAttribute("stroke-width", Math.min(4, w));
      svg.appendChild(e);
    });
    return svg;
  }
  function clean(icon) {
    return { color: HEX.test(icon.color) ? icon.color : "#39FF7A", accent: HEX.test(icon.accent) ? icon.accent : "#EAFFE7",
      move: String(icon.move || "walk"), faces: String(icon.faces || "none"), shapes: Array.isArray(icon.shapes) ? icon.shapes : [] };
  }

  /* ---------------- how each kind of thing moves ----------------
     Each returns what to add to the figure this frame: x, y (px), rot (degrees), sx, sy (stretch), skew (degrees).
     s.dist is how far the figure has travelled (px), s.seed a per-figure offset so they don't move in step. */
  function arc(u) { return 4 * u * (1 - u); }                                   // 0 → 1 → 0 over a hop
  var MOVES = {
    walk: function (s, now, moving) {
      var ph = s.dist / 9;
      return moving ? { rot: Math.sin(ph) * 7, y: -Math.abs(Math.sin(ph)) * 2.5 } : { sy: 1 + Math.sin(now / 520 + s.seed) * .03 };
    },
    hop: function (s, now, moving) {
      var u = moving ? (s.dist % 46) / 46 : ((now + s.seed * 900) % 2600) / 420, h = moving ? 15 : 6;
      if (u >= 1) return { sy: 1 + Math.sin(now / 520 + s.seed) * .03 };
      var land = u < .14 || u > .86;
      return { y: -arc(u) * h, sy: land ? .84 : 1.08, sx: land ? 1.12 : .95 };
    },
    slither: function (s, now, moving) {
      var ph = moving ? s.dist / 10 : now / 700 + s.seed;
      return { rot: Math.sin(ph) * (moving ? 9 : 4), y: Math.sin(ph * 2) * (moving ? 1.5 : 0), skew: Math.cos(ph) * (moving ? 12 : 4) };
    },
    float: function (s, now) { return { y: Math.sin(now / 520 + s.seed) * 3.5 - 3, rot: Math.max(-12, Math.min(12, s.vx * 45)) }; },
    fly: function (s, now, moving) {
      return { y: Math.sin(now / 260 + s.seed) * 2.5 - 5, sy: 1 + Math.sin(now / (moving ? 60 : 130) + s.seed) * .1,
        rot: Math.max(-16, Math.min(16, Math.abs(s.vx) * 50)) * s.face + Math.max(-14, Math.min(14, s.vy * 40)) * s.face };
    },
    swim: function (s, now, moving) {
      return { y: Math.sin(now / 600 + s.seed) * 2 - 2, rot: Math.sin(now / (moving ? 85 : 260) + s.seed) * (moving ? 9 : 4) + Math.max(-20, Math.min(20, s.vy * 60)) * s.face };
    },
    roll: function (s) { return { rot: s.turn, mid: true }; },
    bounce: function (s, now, moving) {
      var u = ((now + s.seed * 200) % 620) / 620, land = u < .12 || u > .88;
      return { y: -arc(u) * (moving ? 14 : 7), sy: land ? .82 : 1.06, sx: land ? 1.14 : .96 };
    },
    scuttle: function (s, now, moving) {
      return moving ? { x: Math.sin(now / 28 + s.seed) * 1.6, rot: Math.sin(now / 45 + s.seed) * 5 } : { sy: 1 + Math.sin(now / 520 + s.seed) * .03 };
    },
    drift: function (s, now) { return { x: Math.sin(now / 1100 + s.seed) * 3, y: Math.sin(now / 700 + s.seed) * 3 - 2, rot: Math.sin(now / 900 + s.seed) * 14 }; }
  };

  // Put a figure in its pose for this frame. s holds its motion (vx, vy, face, dist, turn, seed, work). `extra` is
  // what the behaviour kit adds for an attack or an idle ({x, y, rot, sx, sy}); with extra.hold it stands in for
  // the figure's own movement, and with a kit there is no plain shake of effort.
  function pose(icon, svg, s, now, moving, busy, extra, kit) {
    var move = MOVES[icon.move] || MOVES.walk;
    s.work += ((busy && !kit ? 1 : 0) - s.work) * .25;                            // at work, with no kit: swells and shakes with effort
    var m = extra && extra.hold ? {} : move(s, now, moving && !busy);
    var flip = icon.faces === "right" ? s.face : icon.faces === "left" ? -s.face : 1;
    if (icon.move === "roll" && !(extra && extra.hold)) flip = 1;
    var e = extra || {}, k = 1 + s.work * .14, rot = (m.rot || 0) + (e.rot || 0) + s.work * Math.sin(now / 38 + s.seed) * 7;
    svg.style.transformOrigin = m.mid || e.mid ? "50% 56%" : "50% 94%";
    svg.style.transform = "translate(" + ((m.x || 0) + (e.x || 0)).toFixed(2) + "px," + ((m.y || 0) + (e.y || 0)).toFixed(2) + "px) rotate(" + rot.toFixed(2) + "deg) skewX(" + (m.skew || 0).toFixed(2) +
      "deg) scale(" + ((m.sx || 1) * (e.sx || 1) * k * flip).toFixed(3) + "," + ((m.sy || 1) * (e.sy || 1) * k).toFixed(3) + ")";
  }

  // The behaviour kit is a second file, fetched only when a made page asks for it. Resolves true once it's there
  // (false if it couldn't be had: the swarm then builds without attacks or idles of its own).
  window.makeKitLoad = function () {
    return new Promise(function (done) {
      if (window.makeKit) return done(true);
      var s = document.createElement("script"); s.src = "assets/make-kit.js";
      s.onload = function () { done(!!window.makeKit); }; s.onerror = function () { done(false); };
      document.head.appendChild(s);
    });
  };
  // Trying the kit out: a link ending in #kit=ATTACK,IDLE,PARTICLE,EMOTE (any of them left empty keeps the word's
  // own) shows the swarm with those instead, for that visit only. /make/dragon#kit=zap,dance,star
  window.makeTry = function (icon) {
    var m = /[#&]kit=([a-z,]*)/.exec(location.hash); if (!m) return icon;
    var v = m[1].split(","), out = {}; for (var key in icon) out[key] = icon[key];
    if (v[0]) out.attack = v[0]; if (v[1]) out.idle = v[1]; if (v[2]) out.particle = v[2]; if (v[3]) out.emote = v[3];
    return out;
  };

  // One icon by itself: el is its drawing; go(now, px) moves it on the spot as if it had just travelled px pixels
  // to the right; still() puts it back at rest.
  window.makeIcon = function (raw) {
    var icon = clean(raw), svg = drawIcon(icon), s = { vx: 0, vy: 0, face: 1, dist: 0, turn: 0, seed: Math.random() * 6.28, work: 0 };
    return { el: svg, color: icon.color,
      go: function (now, px) { s.dist += px; s.turn += px * 4; s.vx = px > 0 ? .15 : 0; pose(icon, svg, s, now, px > 0, false, null, null); },
      still: function () { s.vx = 0; svg.style.transform = ""; } };
  };

  window.makeMode = function (raw, kit) {
    var icon = clean(raw);
    var root = document.documentElement; root.classList.add("make"); root.style.setProperty("--made", icon.color);
    var template = drawIcon(icon), sprites = new Map(), raf = 0, last = performance.now();
    function posOf(c) {
      var v = /matrix\(([^)]+)\)/.exec(getComputedStyle(c).transform);
      if (!v) return null; v = v[1].split(","); return [+v[4], +v[5]];
    }
    function tick(now) {
      raf = 0;
      var dt = Math.max(1, now - last); last = now;
      document.querySelectorAll(".swarm-intro-cursor").forEach(function (c) {
        var s = sprites.get(c);
        if (!s) { s = { svg: template.cloneNode(true), x: null, y: null, vx: 0, vy: 0, face: 1, dist: 0, turn: 0, seed: Math.random() * 6.28, work: 0 }; c.appendChild(s.svg); sprites.set(c, s); }
        var p = posOf(c); if (!p) return;
        if (s.x !== null) {
          var dx = p[0] - s.x, dy = p[1] - s.y;
          s.vx += (dx / dt - s.vx) * .35; s.vy += (dy / dt - s.vy) * .35;
          s.dist += Math.hypot(dx, dy); s.turn += dx * 4;                         // roll: a quarter turn every ~22px
        }
        s.x = p[0]; s.y = p[1];
        var moving = Math.hypot(s.vx, s.vy) > .04;
        if (Math.abs(s.vx) > .03) s.face = s.vx > 0 ? 1 : -1;
        var st = c.dataset.state, busy = st === "building" || st === "unbuilding" || st === "attacking" || st === "defending";
        pose(icon, s.svg, s, now, moving, busy, kit ? kit.sprite(c, s, now, dt) : null, kit);
      });
      sprites.forEach(function (s, c) { if (!c.isConnected) sprites.delete(c); });
      if (kit) kit.frame(now, dt);                                               // the kit's particles, after every figure has had its say
      if (document.querySelector(".swarm-intro-cursor")) raf = requestAnimationFrame(tick);
    }
    function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
    // each piece of the page lights up in the icon's colour as it is built
    function lit(e) {
      if (e.animate) e.animate([{ filter: "brightness(2.2) drop-shadow(0 0 6px " + icon.color + ")" }, { filter: "none" }], { duration: 380, easing: "ease-out" });
    }
    new MutationObserver(function (list) {
      list.forEach(function (m) {
        if (m.type === "childList") m.addedNodes.forEach(function (n) { if (n.nodeType === 1 && n.classList.contains("swarm-intro-cursor")) wake(); });
        else if (!m.target.hasAttribute("data-swarm-intro-pending")) lit(m.target);
      });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-swarm-intro-pending"] });
    wake();
  };

  /* ---------------- asking for a word's icon ---------------- */
  // A remake is asked for by a note in this tab's storage, never by the address: a link that remade a word every
  // time it was opened would be an expensive thing to share.
  var NOTE = "remake";
  window.makeRemake = function (word) { try { sessionStorage.setItem(NOTE, word); return sessionStorage.getItem(NOTE) === word; } catch (e) { return false; } };
  function takeRemake(word) { try { var w = sessionStorage.getItem(NOTE); if (w) sessionStorage.removeItem(NOTE); return w === word; } catch (e) { return false; } }

  window.makeFetch = function (word) {
    var again = takeRemake(word);
    if (window.MAKE_MOCK) return Promise.resolve(window.MAKE_MOCK(word));       // previews with no Worker behind them
    var url = "/api/make/" + word, tries = 0, posted = false;
    function read(r) { return r.json().catch(function () { return { status: "error" }; }); }
    function post() { posted = true; return fetch(url, { method: "POST" }).then(read).then(next); }
    function next(d) {
      if (d.status === "none") return posted ? { status: "error" } : post();
      if (d.status !== "pending") return d;
      if (++tries > 40) return { status: "error" };                              // someone else is making it: wait for them
      return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return fetch(url); }).then(read).then(next);
    }
    if (again) { posted = true; return fetch(url + "?remake=1", { method: "POST" }).then(read).then(next).catch(function () { return { status: "error", kept: true }; }); }
    return fetch(url).then(read).then(next).catch(function () { return { status: "error" }; });
  };

  /* ---------------- the loader on /make/<word> ---------------- */
  var SORRY = {
    offensive: "not that one.",
    brand: "that's somebody's brand or character, and everything here is an original design.",
    person: "no real people.",
    notword: "that isn't a word. it has to be a real thing, like snakes.",
    notnoun: "that isn't a thing. it has to be a noun, like snakes.",
    unclear: "couldn't picture that one."
  };
  window.makeLoader = function (word) {
    var box = el("div", { "class": "make-loader", role: "status" });
    var dots = el("div", { "class": "make-dots", "aria-hidden": "true" }); dots.appendChild(el("i")); dots.appendChild(el("i")); dots.appendChild(el("i"));
    // "cooking up your page at <link>": the link is this page's own address, there to be read, copied or shared
    var line = el("p", {}, "cooking up your page at "), here = el("a", { href: linkFor(word) }, location.host + "/make/" + word);
    if (preview()) here.onclick = function (e) { e.preventDefault(); location.reload(); };
    line.appendChild(here);
    box.appendChild(dots); box.appendChild(line); document.body.appendChild(box);
    return {
      done: function () { box.classList.add("is-done"); setTimeout(function () { box.remove(); }, 400); },
      fail: function (d) {
        dots.remove(); box.classList.add("is-stuck"); box.setAttribute("role", "alert");
        line.textContent = d.status === "refused" ? (SORRY[d.why] || SORRY.unclear) : String(d.message || "the maker is offline right now.").toLowerCase();
        var again = el("button", { type: "button" }, "try another word"); again.onclick = function () { window.makeBox(); };
        var plain = el("a", { href: home() }, "the plain résumé");
        if (d.kept) {                                                            // a remake that didn't happen: the old one is still there to see
          var before = el("button", { type: "button" }, "see the one from before"); before.onclick = function () { location.reload(); };
          var first = el("p", { "class": "make-next" }); first.appendChild(before); box.appendChild(first);
        }
        if (preview()) plain.onclick = function (e) { e.preventDefault(); location.hash = ""; location.reload(); };
        var more = el("p", { "class": "make-next" }); more.appendChild(again); more.appendChild(document.createTextNode(" · ")); more.appendChild(plain);
        box.appendChild(more);
      }
    };
  };

  /* ---------------- the one-word box ---------------- */
  var box = null;
  window.makeBox = function () {
    if (box) { box.hidden = false; box.querySelector("input").focus(); return; }
    box = el("div", { "class": "make-box", role: "dialog", "aria-modal": "true", "aria-label": "Make a swarm from one word" });
    var close = el("button", { type: "button", "class": "make-close", "aria-label": "Close" }, "×");
    var form = el("form", { novalidate: "" });
    var lead = el("label", { "for": "makeWord" }, "make the swarm out of");
    var input = el("input", { id: "makeWord", type: "text", maxlength: "24", autocomplete: "off", autocapitalize: "none", autocorrect: "off",
      spellcheck: "false", enterkeyhint: "go", placeholder: "word", "aria-describedby": "makeHint" });
    var hint = el("p", { id: "makeHint", "class": "make-hint" }, "one word for a real thing · letters only · typed, not pasted");
    var go = el("button", { type: "submit", "class": "make-go" }, "make it");
    // the two buttons sit side by side: "make it", and "made already" (every word made so far)
    var row = el("p", { "class": "make-row" }); row.appendChild(go); row.appendChild(el("a", { href: madeLink(), "class": "make-go make-alt" }, "made already"));
    var wait = el("p", { "class": "make-wait" }, "this may take a couple seconds while we let an API cook...");
    form.appendChild(lead); form.appendChild(input); form.appendChild(hint); form.appendChild(row); form.appendChild(wait);
    box.appendChild(close); box.appendChild(form); document.body.appendChild(box);

    var RULES = hint.textContent, back = 0;
    function nudge(text) {                                                       // the rule that was just broken, for a moment
      hint.textContent = text; hint.classList.remove("is-no"); void hint.offsetWidth; hint.classList.add("is-no");
      clearTimeout(back); back = setTimeout(function () { hint.textContent = RULES; hint.classList.remove("is-no"); }, 2200);
    }
    function fit() {                                                             // long words shrink to stay on one line
      var n = Math.max(4, input.value.length || 4);
      input.style.fontSize = Math.max(22, Math.min(132, innerWidth * .9 / (n * .62))) + "px";
    }
    function shut() { box.hidden = true; }
    // nothing but typing gets in: no paste, no drop, no spaces, digits or symbols
    input.addEventListener("paste", function (e) { e.preventDefault(); nudge("no pasting · type it"); });
    input.addEventListener("drop", function (e) { e.preventDefault(); nudge("no pasting · type it"); });
    input.addEventListener("dragover", function (e) { e.preventDefault(); });
    input.addEventListener("beforeinput", function (e) {
      if (/^insertFrom(Paste|Drop|Yank)/.test(e.inputType || "")) { e.preventDefault(); nudge("no pasting · type it"); }
    });
    input.addEventListener("input", function () {
      var raw = input.value, v = raw.toLowerCase().replace(/[^a-z]/g, "").slice(0, 24);
      if (v !== raw.toLowerCase()) nudge(/\s/.test(raw) ? "one word · no spaces" : "letters only · a to z");
      if (v !== raw) input.value = v;
      fit();
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var word = input.value;
      if (!WORD.test(word)) { nudge(word.length < 2 ? "at least two letters" : "letters only · a to z"); input.focus(); return; }
      // straight to the word's page; its loader says where that is while the icon is made
      if (preview()) { location.hash = "make=" + word; location.reload(); } else location.href = linkFor(word);
    });
    close.onclick = shut;
    box.addEventListener("click", function (e) { if (e.target === box) shut(); });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || box.hidden) return;
      shut(); e.stopImmediatePropagation(); e.preventDefault();                  // ...and doesn't also skip the swarm
      var b = document.getElementById("makeBtn"); if (b) b.focus();
    }, true);
    addEventListener("resize", fit);
    fit(); input.focus();
  };
})();
