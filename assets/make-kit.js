// The behaviour kit for made swarms (/make/WORD). Loaded only on a made page, while its icon is being fetched,
// so no other page pays for it.
//
// The AI that draws a word's icon also picks, from the lists below, how the thing builds the page (its ATTACK:
// a dragon breathes, an archer shoots, a frog stomps), what it does with nothing to build (its IDLE: sleep,
// perch, circle the pointer), what the attack is made of (a PARTICLE: flame, bubble, note), a colour for it, a
// particle it gives off now and then (its emote: smoke from a dragon, steam from a coffee cup), and the point on
// its drawing the attack comes out of (its mouth, hand or barrel). worker/kit.js holds the same names with a line
// on each for the AI; a name missing here falls back to "pulse", "wander" or "spark".
//
//   makeKit(icon) -> {
//     idle(agent, now)        swarm-intro's idle hook: where an idle figure goes next
//     aim(agent), finish()    pauses (ms) before and after dragging a selection box, for the attack to play
//     frame(now, dt)          once a frame: moves and draws the particles
//     sprite(c, s, now, dt)   once a frame for each figure: fires its attack while it builds, gives off its emote,
//                             and returns anything to add to its pose ({x, y, rot, sx, sy})
//   }
// Everything is drawn on one canvas over the page; positions are page coordinates, like the cursors'.
(function () {
  var TAU = Math.PI * 2;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lighten(hex, t) {
    var n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { return Math.round(v + (255 - v) * t); });
    return "rgb(" + c.join(",") + ")";
  }

  /* ---------------- particle shapes: each draws itself about one unit across, around 0,0 ---------------- */
  function poly(x, pts) { x.beginPath(); x.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath(); x.fill(); }
  function disc(x, cx, cy, r) { x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); }
  function line(x, w, pts) { x.lineWidth = w; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath(); x.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.stroke(); }
  function tear(x) { x.beginPath(); x.moveTo(0, -1.5); x.bezierCurveTo(.95, -.3, .85, 1, 0, 1); x.bezierCurveTo(-.85, 1, -.95, -.3, 0, -1.5); x.fill(); }
  var SHAPES = {
    flame: function (x, p) { tear(x); x.fillStyle = p.light; x.save(); x.scale(.5, .55); x.translate(0, .6); tear(x); x.restore(); },
    ember: function (x, p) { disc(x, 0, 0, .6); x.fillStyle = p.light; disc(x, 0, 0, .28); },
    spark: function (x) { poly(x, [0, -1.2, .22, -.22, 1.2, 0, .22, .22, 0, 1.2, -.22, .22, -1.2, 0, -.22, -.22]); },
    star: function (x) { var pts = []; for (var i = 0; i < 10; i++) { var r = i % 2 ? .45 : 1.1, a = i * Math.PI / 5 - Math.PI / 2; pts.push(Math.cos(a) * r, Math.sin(a) * r); } poly(x, pts); },
    bubble: function (x, p) { x.lineWidth = .2; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.stroke(); x.strokeStyle = p.light; x.beginPath(); x.arc(0, 0, .6, 3.6, 4.6); x.stroke(); },
    smoke: function (x) { x.globalAlpha *= .4; disc(x, 0, 0, 1); },
    puff: function (x) { x.globalAlpha *= .6; disc(x, -.6, .15, .65); disc(x, .1, -.2, .8); disc(x, .7, .2, .55); },
    drop: function (x, p) { tear(x); x.fillStyle = p.light; disc(x, -.25, .35, .2); },
    note: function (x) { x.save(); x.rotate(-.3); x.beginPath(); x.ellipse(-.35, .75, .5, .36, 0, 0, TAU); x.fill(); x.restore(); line(x, .2, [.1, .6, .1, -1, .75, -.7]); },
    heart: function (x) { x.beginPath(); x.moveTo(0, 1); x.bezierCurveTo(-1.6, -.1, -.8, -1.3, 0, -.45); x.bezierCurveTo(.8, -1.3, 1.6, -.1, 0, 1); x.fill(); },
    leaf: function (x, p) { x.beginPath(); x.moveTo(0, -1.2); x.quadraticCurveTo(.95, 0, 0, 1.2); x.quadraticCurveTo(-.95, 0, 0, -1.2); x.fill(); x.strokeStyle = p.light; line(x, .1, [0, -.9, 0, .9]); },
    petal: function (x) { x.beginPath(); x.ellipse(0, 0, .5, 1, 0, 0, TAU); x.fill(); },
    feather: function (x, p) { x.beginPath(); x.moveTo(0, -1.3); x.quadraticCurveTo(.6, 0, .15, 1); x.lineTo(-.15, 1); x.quadraticCurveTo(-.6, 0, 0, -1.3); x.fill(); x.strokeStyle = p.light; line(x, .1, [0, -1, 0, 1.4]); },
    snow: function (x) { for (var i = 0; i < 3; i++) { var a = i * Math.PI / 3; line(x, .2, [Math.cos(a), Math.sin(a), -Math.cos(a), -Math.sin(a)]); } },
    bolt: function (x) { poly(x, [.25, -1.3, -.6, .15, -.05, .15, -.3, 1.3, .65, -.25, .1, -.25]); },
    ring: function (x, p) { x.lineWidth = 1.5 / p.size; x.beginPath(); x.arc(0, 0, 1, 0, TAU); x.stroke(); },      // a thin line however big it gets
    dust: function (x) { x.globalAlpha *= .7; disc(x, 0, 0, .7); },
    shard: function (x, p) { poly(x, [0, -1.2, .7, .5, -.2, 1, -.7, .1]); x.fillStyle = p.light; poly(x, [0, -1.2, .1, .3, -.7, .1]); },
    zed: function (x) { line(x, .26, [-.7, -.8, .7, -.8, -.7, .8, .7, .8]); },
    coin: function (x, p) { disc(x, 0, 0, 1); x.strokeStyle = p.light; x.lineWidth = .16; x.beginPath(); x.arc(0, 0, .62, 0, TAU); x.stroke(); },
    bone: function (x) { disc(x, -.9, -.3, .34); disc(x, -.9, .3, .34); disc(x, .9, -.3, .34); disc(x, .9, .3, .34); x.fillRect(-.9, -.22, 1.8, .44); },
    slime: function (x, p) { x.beginPath(); x.moveTo(-1, 0); x.bezierCurveTo(-1, -1.2, 1, -1.2, 1, 0); x.bezierCurveTo(1, .7, .5, .5, .4, 1.1); x.bezierCurveTo(.3, .5, -1, .9, -1, 0); x.fill(); x.fillStyle = p.light; disc(x, -.35, -.35, .2); },
    pixel: function (x) { x.fillRect(-.8, -.8, 1.6, 1.6); },
    confetti: function (x) { x.fillRect(-.9, -.4, 1.8, .8); },
    streak: function (x) { line(x, .3, [0, -1.6, 0, 1.6]); },
    swipe: function (x) { x.beginPath(); x.arc(0, 0, 1.6, -1.1, 1.1); x.arc(-.55, 0, 1.75, .95, -.95, true); x.closePath(); x.fill(); }      // a claw or blade arc (slash and bite only)
  };
  // particles that point the way they travel, and ones that rise instead of falling
  var POINTS = { flame: 1, drop: 1, streak: 1, feather: 1, bolt: 1, shard: 1, leaf: 1 }, RISES = { flame: 1, ember: 1, smoke: 1, puff: 1, bubble: 1, note: 1, heart: 1, zed: 1 };

  window.makeKit = function (icon) {
    var ATTACK = ATTACKS[icon.attack] ? icon.attack : "pulse", IDLE = IDLES[icon.idle] ? icon.idle : "wander";
    var PART = SHAPES[icon.particle] && icon.particle !== "swipe" ? icon.particle : "spark";
    var EMOTE = SHAPES[icon.emote] && icon.emote !== "swipe" ? icon.emote : null;
    var GLOW = /^#[0-9a-f]{6}$/i.test(icon.glow || "") ? icon.glow : icon.accent || "#EAFFE7", LIGHT = lighten(GLOW, .6);
    var FROM = Array.isArray(icon.from) && isFinite(+icon.from[0]) && isFinite(+icon.from[1]) ? [clamp(+icon.from[0], 0, 32), clamp(+icon.from[1], 0, 32)] : [icon.faces === "none" ? 16 : 27, 13];

    /* ---------------- the canvas and its particles ---------------- */
    var cv = document.createElement("canvas"), x = cv.getContext("2d"), dpr = 1, parts = [], beams = [], MAX = 700;
    cv.className = "make-fx"; cv.setAttribute("aria-hidden", "true"); document.body.appendChild(cv);
    function size() { dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; }
    size(); addEventListener("resize", size);
    // o: x, y, vx, vy (px/s), g (gravity), drag, life (s), size, grow (px/s), rot, spin, shape, pop (burst when it ends), still (keeps its angle)
    function emit(o) {
      if (parts.length >= MAX) parts.shift();
      o.age = 0; o.shape = o.shape || PART; o.color = o.color || GLOW; o.light = LIGHT;
      o.vx = o.vx || 0; o.vy = o.vy || 0; o.g = o.g || 0; o.drag = o.drag || 0; o.grow = o.grow || 0; o.rot = o.rot || 0; o.spin = o.spin || 0;
      parts.push(o); return o;
    }
    function burst(px, py, n, speed, shape, life, sz) {
      for (var i = 0; i < n; i++) { var a = rnd(0, TAU), v = rnd(.4, 1) * speed; emit({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.5, life: life || rnd(.25, .45), size: sz || rnd(2, 3.5), shape: shape, spin: rnd(-6, 6) }); }
    }
    function frame(now, dt) {
      var s = dt / 1000, ox = scrollX, oy = scrollY, W = innerWidth, H = innerHeight;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
      for (var b = 0; b < beams.length; b++) {                                    // beams and bolts: drawn fresh each frame
        var m = beams[b]; x.setTransform(dpr, 0, 0, dpr, -ox * dpr, -oy * dpr);
        x.lineCap = "round"; x.lineJoin = "round"; x.beginPath(); x.moveTo(m.pts[0], m.pts[1]); for (var k = 2; k < m.pts.length; k += 2) x.lineTo(m.pts[k], m.pts[k + 1]);
        x.globalAlpha = .35; x.strokeStyle = GLOW; x.lineWidth = m.w * 3; x.stroke(); x.globalAlpha = 1; x.strokeStyle = LIGHT; x.lineWidth = m.w; x.stroke();
      }
      beams.length = 0;
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i]; p.age += s;
        if (p.age >= p.life) { parts.splice(i, 1); if (p.pop) burst(p.x, p.y, 4, 90, p.pop === true ? "spark" : p.pop, .25, 2); continue; }
        p.vy += p.g * s; if (p.drag) { var d = Math.max(0, 1 - p.drag * s); p.vx *= d; p.vy *= d; }
        p.x += p.vx * s; p.y += p.vy * s; p.size = Math.max(.2, p.size + p.grow * s); p.rot += p.spin * s;
        var vx = p.x - ox, vy = p.y - oy; if (vx < -40 || vx > W + 40 || vy < -40 || vy > H + 40) continue;
        var u = p.age / p.life, a = u < .12 ? u / .12 : u > .55 ? (1 - u) / .45 : 1;
        x.setTransform(dpr, 0, 0, dpr, vx * dpr, vy * dpr);
        x.rotate(POINTS[p.shape] && !p.still ? Math.atan2(p.vy, p.vx) + Math.PI / 2 : p.rot); x.scale(p.size, p.size);
        x.globalAlpha = a; x.fillStyle = x.strokeStyle = p.color;
        SHAPES[p.shape](x, p);
      }
      x.globalAlpha = 1;
    }

    /* ---------------- the pointer, and each figure's place in the swarm ---------------- */
    var mouse = null, slots = new Map(), memo = new Map();
    addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") mouse = { x: e.clientX, y: e.clientY }; }, { passive: true });
    document.addEventListener("mouseout", function (e) { if (!e.relatedTarget) mouse = null; });
    function slot(a) { if (!slots.has(a)) slots.set(a, slots.size); return slots.get(a); }
    function mem(a) { var m = memo.get(a); if (!m) memo.set(a, m = {}); return m; }
    function where(a) { var v = /matrix\(([^)]+)\)/.exec(getComputedStyle(a.el).transform); if (!v) return [a.x, a.y]; v = v[1].split(","); return [+v[4], +v[5]]; }
    function nearMouse(vx, vy, r) { return mouse && Math.hypot(vx - mouse.x, vy - mouse.y) < r; }
    // Head for a spot in the window (vx, vy) at px-per-second, and hold `pose` once there. Asked again before it
    // arrives, it gives the same answer, so the glide isn't restarted.
    function go(a, vx, vy, speed, pose, hold) {
      var m = mem(a), tx = Math.round(scrollX + vx), ty = Math.round(scrollY + vy), p = where(a), d = Math.hypot(tx - p[0], ty - p[1]);
      if (m.tx !== tx || m.ty !== ty) { m.tx = tx; m.ty = ty; m.ms = Math.max(220, d / (speed || 160) * 1000); }
      var there = d < 5;
      a.el.dataset.kit = there ? pose || "" : "";
      return { x: tx, y: ty, ms: there ? 200 : m.ms, wait: there ? hold || 260 : 200 };
    }

    /* ---------------- idles: what a figure does with nothing to build ---------------- */
    var flockAt = null, flockT = 0;
    var IDLE_FN = {
      wander: function () { return null; },                                   // the library's own drifting about
      sleep: function (a, now, m) {                                            // settles along the bottom and dozes; the pointer wakes it and it moves off
        if (!m.home || nearMouse(m.home.x, m.home.y, 70)) m.home = { x: rnd(30, innerWidth - 30), y: innerHeight - rnd(8, 60) };
        return go(a, m.home.x, m.home.y, 150, "sleep", 400);
      },
      follow: function (a, now) {                                              // trots after the pointer, each a little way off
        if (!mouse) return null;
        var i = slot(a), ang = i * 2.4, r = 38 + (i % 4) * 16;
        return go(a, mouse.x + Math.cos(ang) * r, mouse.y + Math.sin(ang) * r * .7 + 20, 300, "", 120);
      },
      flee: function (a, now, m) {                                             // keeps well away from the pointer
        var p = where(a), vx = p[0] - scrollX, vy = p[1] - scrollY;
        if (!nearMouse(vx, vy, 170)) return m.safe && now < m.safeT ? go(a, m.safe.x, m.safe.y, 420, "", 200) : null;
        var ang = Math.atan2(vy - mouse.y, vx - mouse.x) + rnd(-.5, .5);
        m.safe = { x: clamp(vx + Math.cos(ang) * 240, 30, innerWidth - 30), y: clamp(vy + Math.sin(ang) * 240, 90, innerHeight - 20) }; m.safeT = now + 900;
        return go(a, m.safe.x, m.safe.y, 420, "", 120);
      },
      circle: function (a, now) {                                              // wheels around the pointer (or the middle of the window)
        var i = slot(a), n = Math.max(1, slots.size), c = mouse || { x: innerWidth / 2, y: innerHeight / 2 }, r = 96 + (i % 3) * 30;
        var ang = i / n * TAU + now * .0011 * (i % 2 ? 1 : -1);
        a.el.dataset.kit = ""; mem(a).tx = null;
        return { x: scrollX + c.x + Math.cos(ang) * r, y: scrollY + c.y + Math.sin(ang) * r * .7, ms: 260, wait: 130 };
      },
      perch: function (a, now, m) {                                            // sits on top of a piece of the page, and moves to another now and then
        if (!m.perch || now > m.perchT || nearMouse(m.perch.x, m.perch.y, 50)) {
          var els = [].filter.call(document.querySelectorAll("#content h1, #content h2, #content h3, #content li, #content p"), function (e) { var r = e.getBoundingClientRect(); return r.width > 40 && r.top > 80 && r.top < innerHeight - 20; });
          if (!els.length) return null;
          var r = els[Math.floor(Math.random() * els.length)].getBoundingClientRect();
          m.perch = { x: r.left + rnd(8, Math.min(r.width, 420) - 8), y: r.top + 2 }; m.perchT = now + rnd(5000, 11000);
        }
        return go(a, m.perch.x, m.perch.y, 260, "sit", 300);
      },
      patrol: function (a, now, m) {                                           // marches the bottom of the window from one side to the other and back
        var i = slot(a), y = innerHeight - 10 - (i % 3) * 16, p = where(a), vx = p[0] - scrollX;
        if (m.dir === undefined) m.dir = i % 2 ? 1 : -1;
        if (m.dir > 0 && vx > innerWidth - 50) m.dir = -1; else if (m.dir < 0 && vx < 50) m.dir = 1;
        return go(a, m.dir > 0 ? innerWidth - 30 : 30, y, 90, "", 200);
      },
      hover: function (a, now, m) {                                            // hangs in the air in a spot of its own
        if (!m.spot || now > m.spotT) { m.spot = { x: rnd(40, innerWidth - 40), y: rnd(100, innerHeight - 60) }; m.spotT = now + rnd(7000, 14000); }
        return go(a, m.spot.x, m.spot.y, 110, "hover", 300);
      },
      flock: function (a, now) {                                               // moves about together as one loose group
        if (!flockAt || now > flockT) { flockAt = { x: rnd(120, innerWidth - 120), y: rnd(140, innerHeight - 100) }; flockT = now + rnd(2600, 4200); }
        var i = slot(a);
        return go(a, flockAt.x + Math.cos(i * 2.4) * (26 + i * 5), flockAt.y + Math.sin(i * 2.4) * (18 + i * 3), 200, "", 150);
      },
      dance: function (a, now) {                                               // lines up low in the window and dances on the spot
        var i = slot(a), n = Math.max(1, slots.size), per = Math.min(n, Math.max(3, Math.floor((innerWidth - 80) / 56))), row = Math.floor(i / per), col = i % per;
        return go(a, innerWidth / 2 + (col - (per - 1) / 2) * 56, innerHeight - 30 - row * 54, 220, "dance", 300);
      },
      graze: function (a, now, m) {                                            // ambles along the ground, stopping to nibble
        if (!m.graze || now > m.grazeT) { var p = where(a); m.graze = { x: clamp(p[0] - scrollX + rnd(-150, 150), 30, innerWidth - 30), y: innerHeight - rnd(8, 46) }; m.grazeT = now + rnd(4500, 8000); }
        return go(a, m.graze.x, m.graze.y, 45, "graze", 400);
      },
      hide: function (a, now, m) {                                             // tucks itself at the nearest side of the window and peeks in; ducks out when the pointer is close
        if (!m.hide) m.hide = { left: slot(a) % 2 === 0, y: rnd(120, innerHeight - 40) };
        var edge = m.hide.left ? 0 : innerWidth, close = nearMouse(edge, m.hide.y, 220), out = close ? 22 : -9;
        a.el.dataset.face = m.hide.left ? 1 : -1;
        return go(a, m.hide.left ? -out : innerWidth + out, m.hide.y, 260, "still", 200);
      },
      guard: function (a) {                                                    // stands to attention in two files, one down each side
        var i = slot(a), per = Math.max(3, Math.floor((innerHeight - 150) / 52)), left = i % 2 === 0, k = Math.floor(i / 2), col = Math.floor(k / per), row = k % per;
        a.el.dataset.face = left ? 1 : -1;
        return go(a, left ? 26 + col * 40 : innerWidth - 26 - col * 40, 120 + row * 52, 200, "still", 400);
      },
      bounce: function (a, now, m) {                                           // crosses the window in straight lines, bouncing off its edges
        var p = where(a), vx = p[0] - scrollX, vy = p[1] - scrollY;
        if (!m.b || Math.hypot(vx - m.b.x, vy - m.b.y) < 8) {
          var ang = m.b ? m.b.a : rnd(0, TAU), dx = Math.cos(ang), dy = Math.sin(ang), L = 20, R = innerWidth - 20, T = 90, B = innerHeight - 10;
          if (m.b) { if (m.b.x <= L + 1 || m.b.x >= R - 1) dx = -dx; if (m.b.y <= T + 1 || m.b.y >= B - 1) dy = -dy; }
          vx = clamp(vx, L, R); vy = clamp(vy, T, B);
          var tx = dx > 0 ? (R - vx) / dx : dx < 0 ? (L - vx) / dx : 1e9, ty = dy > 0 ? (B - vy) / dy : dy < 0 ? (T - vy) / dy : 1e9, t = Math.max(1, Math.min(tx, ty));
          m.b = { x: clamp(vx + dx * t, L, R), y: clamp(vy + dy * t, T, B), a: Math.atan2(dy, dx) };
        }
        return go(a, m.b.x, m.b.y, 210, "", 120);
      },
      fall: function (a, now, m) {                                             // drifts down the window from the top, over and over
        var p = where(a), vy = p[1] - scrollY;
        if (!m.fall) m.fall = { x: p[0] - scrollX };                           // the first fall starts from wherever it is
        if (vy > innerHeight + 10) { m.fall = { x: rnd(20, innerWidth - 20) }; m.tx = null; a.el.dataset.kit = ""; return { x: scrollX + m.fall.x, y: scrollY - 30, ms: 1, wait: 60 }; }
        return go(a, m.fall.x + Math.sin(slot(a)) * 40, innerHeight + 40, 55 + (slot(a) % 4) * 14, "", 200);
      },
      cruise: function (a, now, m) {                                           // glides across the window at its own height, and comes round again
        var i = slot(a), p = where(a), vx = p[0] - scrollX;
        if (!m.lane) m.lane = { y: 110 + (i * 97) % Math.max(60, innerHeight - 170), dir: i % 2 ? 1 : -1, v: 70 + (i % 5) * 18 };
        if ((m.lane.dir > 0 && vx > innerWidth + 30) || (m.lane.dir < 0 && vx < -30)) { m.tx = null; a.el.dataset.kit = ""; return { x: scrollX + (m.lane.dir > 0 ? -40 : innerWidth + 40), y: scrollY + m.lane.y, ms: 1, wait: 60 }; }
        return go(a, m.lane.dir > 0 ? innerWidth + 50 : -50, m.lane.y, m.lane.v, "", 200);
      },
      huddle: function (a) {                                                   // gathers into a heap at the bottom of the window
        var i = slot(a), row = 0, left = i, w = 6; while (left >= w && w > 1) { left -= w; w--; row++; }
        return go(a, innerWidth / 2 + (left - (w - 1) / 2) * 30, innerHeight - 10 - row * 24, 200, "sit", 400);
      },
      stare: function (a, now, m) {                                            // stays where it is and turns to watch the pointer
        if (!m.post) m.post = { x: rnd(40, innerWidth - 40), y: rnd(110, innerHeight - 30) };
        if (mouse) a.el.dataset.face = mouse.x >= m.post.x ? 1 : -1;
        return go(a, m.post.x, m.post.y, 180, "still", 200);
      },
      chase: function (a, now, m) {                                            // follows the one in front, nose to tail; the leader goes where it likes
        var i = slot(a), ahead = null; slots.forEach(function (k, b) { if (k === i - 1) ahead = b; });
        if (!ahead || !ahead.el.isConnected) {
          if (!m.lead || now > m.leadT) { m.lead = { x: rnd(60, innerWidth - 60), y: rnd(120, innerHeight - 40) }; m.leadT = now + rnd(1800, 3200); }
          return go(a, m.lead.x, m.lead.y, 170, "", 150);
        }
        var p = where(ahead), q = where(a), d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, gap = 30;
        a.el.dataset.kit = ""; m.tx = null;
        return { x: p[0] - (p[0] - q[0]) / d * gap, y: p[1] - (p[1] - q[1]) / d * gap, ms: 320, wait: 150 };
      }
    };

    /* ---------------- attacks: what a figure does to build (or take apart) a piece of the page ----------------
       Each is called every frame while its figure is at work, with f = { ox, oy: where the attack leaves the figure;
       dx, dy: the way it's aimed; tx, ty: what it's aimed at; cx, cy: the figure's feet; face; now; dt (s); k: this
       figure's own scratch space }. It emits particles and may return a pose to add ({x, y, rot, sx, sy, mid}). */
    function every(f, ms) { var due = !f.k.t || f.now - f.k.t >= ms; if (due) f.k.t = f.now; return due; }
    function spray(f, rate, speed, spread, o) {                                  // a stream of particles, `rate` a second
      f.k.acc = (f.k.acc || 0) + rate * f.dt;
      while (f.k.acc >= 1) {
        f.k.acc--; var a = Math.atan2(f.dy, f.dx) + rnd(-spread, spread), v = speed * rnd(.7, 1.15), p = { x: f.ox, y: f.oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v };
        for (var key in o) p[key] = typeof o[key] === "function" ? o[key]() : o[key];
        emit(p);
      }
    }
    function saw(now, ms) { var u = (now % ms) / ms; return u < .35 ? u / .35 : 1 - (u - .35) / .65; }      // out fast, back slow
    var ATTACK_FN = {
      breath: function (f) {                                                   // a cone of fire, frost, bubbles or smoke from its mouth
        spray(f, 70, 230, .26, { life: function () { return rnd(.3, .55); }, size: 4, grow: 10, g: RISES[PART] ? -70 : 0, drag: 1.2, spin: function () { return rnd(-3, 3); } });
        return { rot: 7 * f.face, x: -2 * f.face };
      },
      shoot: function (f) {                                                    // fires straight shots, one after another
        if (every(f, 150)) { var d = Math.hypot(f.tx - f.ox, f.ty - f.oy); emit({ x: f.ox, y: f.oy, vx: f.dx * 520, vy: f.dy * 520, life: clamp(d / 520, .12, .5), size: 5, pop: true, rot: Math.atan2(f.dy, f.dx) + Math.PI / 2, still: true }); f.k.kick = f.now; }
        return { x: -4 * f.face * Math.max(0, 1 - (f.now - (f.k.kick || 0)) / 120) };
      },
      lob: function (f) {                                                      // throws things in a high arc
        if (every(f, 230)) { var t = .5, g = 900; emit({ x: f.ox, y: f.oy, vx: (f.tx - f.ox) / t, vy: (f.ty - f.oy) / t - g * t / 2, g: g, life: t, size: 5, spin: 9 * f.face, pop: PART }); f.k.kick = f.now; }
        return { rot: -14 * f.face * Math.max(0, 1 - (f.now - (f.k.kick || 0)) / 160) };
      },
      beam: function (f) {                                                     // a steady beam of light
        beams.push({ pts: [f.ox, f.oy, f.tx, f.ty], w: 2.2 + Math.sin(f.now / 40) * .6 });
        if (every(f, 45)) burst(f.tx, f.ty, 1, 110, PART, .3, 2.4);
        return null;
      },
      zap: function (f) {                                                      // crackling lightning
        if (!f.k.jag || f.now - f.k.jt > 55) { f.k.jt = f.now; f.k.jag = []; for (var i = 1; i < 6; i++) f.k.jag.push(rnd(-9, 9), rnd(-9, 9)); }
        var pts = [f.ox, f.oy]; for (var j = 1; j < 6; j++) pts.push(f.ox + (f.tx - f.ox) * j / 6 + f.k.jag[j * 2 - 2], f.oy + (f.ty - f.oy) * j / 6 + f.k.jag[j * 2 - 1]);
        pts.push(f.tx, f.ty); if (Math.random() < .8) beams.push({ pts: pts, w: 1.6 });
        if (every(f, 60)) burst(f.tx, f.ty, 1, 140, PART, .22, 2.2);
        return { x: rnd(-.6, .6), y: rnd(-.6, .6) };
      },
      bite: function (f) {                                                     // lunges and snaps
        var u = saw(f.now + f.k.seed, 270);
        if (u > .92 && every(f, 200)) { emit({ x: f.ox + f.dx * 14, y: f.oy + f.dy * 14, shape: "swipe", color: LIGHT, life: .16, size: 6, rot: Math.atan2(f.dy, f.dx), still: true }); burst(f.ox + f.dx * 14, f.oy + f.dy * 14, 3, 120, PART, .3, 2.4); }
        return { x: f.dx * 9 * u, y: f.dy * 9 * u, sx: 1 + .08 * u };
      },
      slash: function (f) {                                                    // sweeping cuts with claw, blade or tail
        if (every(f, 190)) { f.k.flip = !f.k.flip; var a = Math.atan2(f.dy, f.dx) + (f.k.flip ? .5 : -.5);
          emit({ x: f.ox + f.dx * 16, y: f.oy + f.dy * 16, shape: "swipe", color: LIGHT, life: .2, size: 9, grow: 14, rot: a, still: true, vx: f.dx * 60, vy: f.dy * 60 }); burst(f.ox + f.dx * 20, f.oy + f.dy * 20, 2, 150, PART, .3, 2.4); f.k.kick = f.now; }
        return { rot: (f.k.flip ? 16 : -16) * Math.max(0, 1 - (f.now - (f.k.kick || 0)) / 170) };
      },
      stomp: function (f) {                                                    // jumps and lands hard, sending out a shockwave
        var ms = 430, u = ((f.now + f.k.seed) % ms) / ms, was = f.k.u || 0; f.k.u = u;
        if (u < was) { emit({ x: f.cx, y: f.cy, shape: "ring", life: .4, size: 5, grow: 90 }); for (var i = 0; i < 5; i++) emit({ x: f.cx + rnd(-6, 6), y: f.cy, vx: rnd(-130, 130), vy: rnd(-90, -20), g: 400, drag: 2, life: rnd(.3, .5), size: rnd(2, 3.4), spin: rnd(-5, 5) }); }
        var land = u < .14 || u > .9;
        return { y: -4 * u * (1 - u) * 15, sy: land ? .8 : 1.08, sx: land ? 1.15 : .95 };
      },
      charge: function (f) {                                                   // rams it, head down
        var ms = 380, u = saw(f.now + f.k.seed, ms), was = f.k.u || 0; f.k.u = u;
        if (was > .9 && u <= was && every(f, 250)) burst(f.ox + f.dx * 12, f.oy + f.dy * 12, 5, 170, PART, .32, 2.8);
        if (Math.random() < .4) emit({ x: f.cx - f.dx * 8, y: f.cy, shape: "dust", color: LIGHT, vx: -f.dx * 40, vy: rnd(-30, 0), life: .3, size: 2, grow: 5 });
        return { x: f.dx * 14 * u, y: f.dy * 14 * u, rot: 10 * f.face * u };
      },
      peck: function (f) {                                                     // quick pecks, taps or hammer blows that send chips flying
        var ms = 160, u = ((f.now + f.k.seed) % ms) / ms, was = f.k.u || 0; f.k.u = u;
        if (u < was) for (var i = 0; i < 2; i++) emit({ x: f.ox + f.dx * 8, y: f.oy + f.dy * 8, vx: -f.dx * rnd(40, 140) + rnd(-50, 50), vy: rnd(-190, -70), g: 620, life: rnd(.35, .55), size: rnd(2.4, 3.8), spin: rnd(-8, 8) });
        return { rot: 20 * f.face * (u < .5 ? u * 2 : 2 - u * 2) };
      },
      splash: function (f) {                                                   // squirts or slings liquid in an arc
        var up = { ox: f.ox, oy: f.oy, dx: f.dx * .85, dy: f.dy * .85 - .5, k: f.k, dt: f.dt };          // aimed a little high, so it arcs
        spray(up, 46, 250, .3, { g: 720, life: function () { return rnd(.45, .75); }, size: function () { return rnd(2.2, 3.6); } });
        return { rot: -5 * f.face };
      },
      sing: function (f) {                                                     // sings, roars or plays: sound you can see
        if (every(f, 230)) { emit({ x: f.ox, y: f.oy, vx: f.dx * 70 + rnd(-20, 20), vy: f.dy * 40 - 60, life: 1, size: 4.2, rot: rnd(-.3, .3), spin: rnd(-1, 1) }); emit({ x: f.ox, y: f.oy, shape: "ring", color: LIGHT, life: .45, size: 3, grow: 44, vx: f.dx * 50, vy: f.dy * 50 }); }
        return { sy: 1 + Math.sin(f.now / 60) * .06, rot: Math.sin(f.now / 120) * 5 };
      },
      sprinkle: function (f) {                                                 // showers it from above: snow, seeds, glitter, rain
        f.k.acc = (f.k.acc || 0) + 46 * f.dt;
        while (f.k.acc >= 1) { f.k.acc--; emit({ x: f.tx + rnd(-46, 46), y: f.ty - rnd(34, 60), vx: rnd(-14, 14), vy: rnd(90, 170), g: 180, life: rnd(.4, .65), size: rnd(2.6, 4.2), spin: rnd(-4, 4) }); }
        return { y: -4 + Math.sin(f.now / 70) * 1.5, rot: Math.sin(f.now / 90) * 6 };
      },
      spin: function (f) {                                                     // whirls on the spot, flinging things off
        f.k.ang = (f.k.ang || 0) + 900 * f.dt;
        f.k.acc = (f.k.acc || 0) + 40 * f.dt;
        while (f.k.acc >= 1) { f.k.acc--; var a = rnd(0, TAU); emit({ x: f.cx + Math.cos(a) * 14, y: f.cy - 16 + Math.sin(a) * 14, vx: -Math.sin(a) * 210, vy: Math.cos(a) * 210, drag: 2, life: rnd(.3, .45), size: rnd(2, 3.2), spin: 8 }); }
        return { rot: f.k.ang, mid: true };
      },
      pulse: function (f) {                                                    // sends out rings of force, magic, heat or sound
        if (every(f, 300)) { emit({ x: f.cx, y: f.cy - 16, shape: "ring", life: .5, size: 6, grow: 100 }); burst(f.cx, f.cy - 16, 3, 150, PART, .45, 3.4); }
        var s = 1 + Math.sin(f.now / 48) * .1; return { sx: s, sy: s };
      },
      trail: function (f) {                                                    // draws it in: leaves a glowing line wherever it goes
        f.k.acc = (f.k.acc || 0) + 70 * f.dt;
        while (f.k.acc >= 1) { f.k.acc--; emit({ x: f.cx + rnd(-2, 2), y: f.cy + rnd(-2, 2), life: rnd(.7, 1.1), size: rnd(2.6, 4), vy: RISES[PART] ? -14 : 0, spin: rnd(-2, 2) }); }
        return null;
      },
      grow: function (f) {                                                     // makes things sprout up around it
        f.k.acc = (f.k.acc || 0) + 34 * f.dt;
        while (f.k.acc >= 1) { f.k.acc--; emit({ x: f.cx + rnd(-30, 30), y: f.cy + rnd(-6, 6), vy: -rnd(20, 60), drag: 1.5, life: rnd(.8, 1.2), size: 2, grow: rnd(6, 11), rot: rnd(-.5, .5), still: true }); }
        return { sy: 1 + Math.sin(f.now / 110) * .07 };
      },
      shine: function (f) {                                                    // glows, throwing out rays
        if (every(f, 40)) { f.k.ang = (f.k.ang || 0) + 2.4; emit({ x: f.cx + Math.cos(f.k.ang) * 16, y: f.cy - 16 + Math.sin(f.k.ang) * 16, vx: Math.cos(f.k.ang) * 250, vy: Math.sin(f.k.ang) * 250, shape: "streak", color: LIGHT, life: .32, size: 6 }); }
        if (every({ k: f.k.b || (f.k.b = {}), now: f.now }, 160)) burst(f.cx, f.cy - 16, 1, 120, PART, .5, 3.6);
        var s = 1 + Math.sin(f.now / 70) * .08; return { sx: s, sy: s };
      }
    };
    // pauses for the attack to be seen: before a figure starts dragging its box, and after
    var AIM = { trail: 0, grow: 120, bite: 200, slash: 200, peck: 220, charge: 220 }, FINISH = { trail: 0 };

    /* ---------------- each figure, each frame ---------------- */
    var boxes = new Map(), state = new Map();
    new MutationObserver(function (list) {
      list.forEach(function (m) {
        if (m.type === "attributes") {                                           // a piece of the page has just appeared: a last flourish over it
          var e = m.target; if (e.hasAttribute("data-swarm-intro-pending") || !e._by) return;
          var r = e.getBoundingClientRect(), n = clamp(Math.round(r.width / 40), 3, 9);
          for (var i = 0; i < n; i++) emit({ x: scrollX + r.left + rnd(0, Math.min(r.width, 460)), y: scrollY + r.top + rnd(0, r.height), vy: RISES[PART] ? -rnd(30, 70) : rnd(-20, 20), vx: rnd(-20, 20), life: rnd(.4, .7), size: rnd(2, 3.4), spin: rnd(-3, 3) });
          return;
        }
        m.addedNodes.forEach(function (n) { if (n.nodeType === 1 && n.classList.contains("swarm-intro-box") && n._cursor) boxes.set(n._cursor, n); });
      });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-swarm-intro-pending"] });

    function sprite(c, s, now, dt) {
      var k = state.get(c); if (!k) state.set(c, k = { seed: Math.random() * 1000 });
      var st = c.dataset.state, step = c.dataset.step, atWork = step === "aim" || step === "drag" || step === "reveal" || st === "unbuilding" || st === "attacking" || st === "defending";
      var flip = icon.faces === "left" ? -s.face : icon.faces === "right" ? s.face : 1;
      var out = null;
      if (atWork) {
        var box = boxes.get(c), tx, ty;
        if (box && box.isConnected) {                                            // aim into the piece being built: its middle at first, then just ahead along the drag
          var bx = parseFloat(box.style.left), by = parseFloat(box.style.top), bw = +box.dataset.w || parseFloat(box.style.width) || 0, bh = +box.dataset.h || parseFloat(box.style.height) || 0;
          if (step === "aim" || !step) { tx = bx + Math.min(bw / 2, 150); ty = by + bh / 2; }
          else { var ex = st === "unbuilding" ? bx : bx + bw, ey = st === "unbuilding" ? by : by + bh, d = Math.hypot(ex - s.x, ey - s.y) || 1, reach = Math.min(d, 90); tx = s.x + (ex - s.x) / d * reach; ty = s.y + (ey - s.y) / d * reach - 8; }
          if (st !== "unbuilding" && step) s.face = 1;                           // building runs left to right: face into it
        } else { tx = s.x + s.face * 90; ty = s.y - 14; }
        flip = icon.faces === "left" ? -s.face : icon.faces === "right" ? s.face : 1;
        var ox = s.x + (FROM[0] / 32 * 36 - 18) * flip, oy = s.y + FROM[1] / 32 * 36 - 34, dd = Math.hypot(tx - ox, ty - oy) || 1;
        if (dd < 24) { tx = ox + s.face * 60; ty = oy + 10; dd = Math.hypot(tx - ox, ty - oy); }
        out = ATTACK_FN[ATTACK]({ ox: ox, oy: oy, tx: tx, ty: ty, dx: (tx - ox) / dd, dy: (ty - oy) / dd, cx: s.x, cy: s.y, face: s.face, now: now, dt: dt / 1000, k: k });
      } else {
        k.t = 0;
        var pose = c.dataset.kit || "", idle = st === "idle" || pose;
        if (c.dataset.face && pose) s.face = +c.dataset.face;
        // how it holds itself once it has arrived wherever its idle sent it
        if (pose === "sleep") { out = { sy: .8 + Math.sin(now / 900 + k.seed) * .04, sx: 1.1, rot: -6 * s.face, hold: true }; if (every({ k: k.z || (k.z = {}), now: now }, 1500)) emit({ x: s.x + 8 * s.face, y: s.y - 30, shape: "zed", color: LIGHT, vx: 8 * s.face, vy: -20, life: 1.6, size: 2.4, grow: 2 }); }
        else if (pose === "sit") out = { sy: .9, sx: 1.05, hold: true };
        else if (pose === "still") out = { sy: 1 + Math.sin(now / 700 + k.seed) * .02, hold: true };
        else if (pose === "hover") out = { y: Math.sin(now / 480 + k.seed) * 4 - 3 };
        else if (pose === "dance") { var b = now / 250; out = { y: -Math.abs(Math.sin(b * Math.PI / 2)) * 7, rot: Math.sin(b * Math.PI / 2) * 12, hold: true }; }
        else if (pose === "graze") out = { rot: 16 * s.face, y: 1, hold: true };
        // ...and the little something it gives off now and then
        if (EMOTE && idle && every({ k: k.e || (k.e = { t: now - Math.random() * 2400 }), now: now }, 2400 + (k.seed % 1400))) {
          var ex2 = s.x + (FROM[0] / 32 * 36 - 18) * flip, ey2 = s.y + FROM[1] / 32 * 36 - 34;
          emit({ x: ex2, y: ey2, shape: EMOTE, vx: rnd(-10, 10) + 14 * flip, vy: RISES[EMOTE] ? -rnd(24, 44) : rnd(10, 30), g: RISES[EMOTE] ? 0 : 120, life: rnd(.9, 1.4), size: 2.6, grow: RISES[EMOTE] ? 2.5 : 0, spin: rnd(-1.5, 1.5) });
        }
      }
      return out;
    }

    return {
      idle: function (a, now) { slot(a); var m = mem(a), t = IDLE_FN[IDLE](a, now, m); if (!t) { a.el.dataset.kit = ""; m.tx = null; } return t; },
      aim: function () { return AIM[ATTACK] === undefined ? 260 : AIM[ATTACK]; },
      finish: function () { return FINISH[ATTACK] === undefined ? 120 : FINISH[ATTACK]; },
      frame: frame, sprite: sprite, attack: ATTACK, idleName: IDLE, particle: PART, emote: EMOTE,
      count: function () { return parts.length; }                                // (for tests)
    };
  };
  var ATTACKS = { breath: 1, shoot: 1, lob: 1, beam: 1, zap: 1, bite: 1, slash: 1, stomp: 1, charge: 1, peck: 1, splash: 1, sing: 1, sprinkle: 1, spin: 1, pulse: 1, trail: 1, grow: 1, shine: 1 };
  var IDLES = { wander: 1, sleep: 1, follow: 1, flee: 1, circle: 1, perch: 1, patrol: 1, hover: 1, flock: 1, dance: 1, graze: 1, hide: 1, guard: 1, bounce: 1, fall: 1, cruise: 1, huddle: 1, stare: 1, chase: 1 };
  // the names, for tests and for the "#kit=" try-out (see make.js)
  window.makeKit.attacks = Object.keys(ATTACKS); window.makeKit.idles = Object.keys(IDLES);
  window.makeKit.particles = Object.keys(SHAPES).filter(function (n) { return n !== "swipe"; });
})();
