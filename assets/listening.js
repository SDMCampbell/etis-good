// "sam is listening to": a small chip in the bottom-left corner of the home page and the résumé showing the track
// playing on Sam's Spotify right now: cover, title, artist and a thin progress line. It links to the site's "now
// playing" page (/now); the Spotify icon on it links to the track on Spotify.
//
// Nothing waits on it. The page builds as usual; this asks the Worker (/api/listening, see worker/listening.js)
// on the side and shows the chip only if something is playing. Nothing playing, a pause, a podcast, Spotify not
// connected, or a first request that fails all look the same to a visitor: no chip. A later request that fails
// leaves the chip up until half a minute after its track is due to end.
//
// It asks again when the track is due to end, or every 30 seconds while one plays (every minute while nothing
// does), and not at all while the tab is hidden or if Spotify was never connected.
// A track Spotify marks explicit arrives with no name (veiled), and the chip says "something explicit".
// Everything from the Worker is written with textContent / setAttribute, never as HTML.
(function () {
  var chip = null, parts = null, timer = 0, last = 0, key = null, until = 0, stopped = false;
  var moves = window.MOTION !== false;

  function make() {
    chip = document.createElement("aside");
    chip.className = moves ? "np np-moves" : "np"; chip.hidden = true;
    chip.setAttribute("aria-label", "Now playing");
    document.body.appendChild(chip);
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // (re)build the chip's insides for a track. A link when the track has a Spotify address, plain otherwise.
  // (The Worker only passes on https addresses on Spotify's hosts; anything that isn't https is dropped here too.)
  function https(u) { return typeof u === "string" && /^https:\/\//i.test(u) ? u : null; }
  function draw(d) {
    d = Object.assign({}, d, { url: https(d.url), art: https(d.art), name: String(d.name == null ? "" : d.name), artists: Array.isArray(d.artists) ? d.artists.map(String) : [] });
    var by = d.artists.join(", ");
    // The chip is two links side by side: the cover and words go to the site's own "now playing" page (/now), and
    // Spotify's icon goes to the track on Spotify (its guidelines want its content to link back to it).
    var box = el("div", "np-in"), main = el("a", "np-main");
    main.href = "now.html";
    main.setAttribute("aria-label", "Sam is listening to " + (d.veiled ? "something explicit" : d.name + (by ? " by " + by : "")) + ". Opens the now playing page.");
    var art;
    if (d.art) {
      art = el("img", "np-art"); art.alt = ""; art.width = 40; art.height = 40; art.decoding = "async";
      art.referrerPolicy = "no-referrer";
      art.onerror = function () { var blank = el("span", "np-art np-none", "♪"); blank.setAttribute("aria-hidden", "true"); if (art.parentNode) art.parentNode.replaceChild(blank, art); };
      art.src = d.art;
    } else { art = el("span", "np-art np-none", "♪"); art.setAttribute("aria-hidden", "true"); }
    var text = el("span", "np-text"), label = el("span", "np-label");
    var eq = el("i", "np-eq"); eq.setAttribute("aria-hidden", "true"); eq.appendChild(el("b")); eq.appendChild(el("b")); eq.appendChild(el("b"));
    label.appendChild(eq); label.appendChild(el("span", "", "sam is listening to"));
    var name = el("span", "np-name", d.veiled ? "something explicit" : d.name), who = el("span", "np-by", d.veiled ? "(title kept off the site)" : by);
    if (!d.veiled) { name.title = d.name; if (by) who.title = by + (d.album ? " · " + d.album : ""); }
    text.appendChild(label); text.appendChild(name); text.appendChild(who);
    main.appendChild(art); main.appendChild(text); box.appendChild(main);
    // Spotify's icon (its own white file, unaltered, at the 21px its guidelines allow as the smallest), with clear
    // space round it. The full logo doesn't fit a chip this small. If the file can't be loaded, the words
    // "spotify ↗" stand in.
    if (d.url) {
      var out = el("a", "np-out"), mark = el("img", "np-sp");
      out.href = d.url; out.target = "_blank"; out.rel = "noopener noreferrer"; out.setAttribute("aria-label", "Open this track on Spotify");
      mark.alt = ""; mark.width = 22; mark.height = 21;
      mark.onerror = function () { mark.remove(); out.classList.add("np-go"); out.textContent = "spotify ↗"; };
      mark.src = "assets/spotify-icon-white.svg";
      out.appendChild(mark); box.appendChild(out); box.classList.add("has-sp");
    }
    var bar = el("span", "np-bar"), fill = el("i"); bar.setAttribute("aria-hidden", "true"); bar.appendChild(fill);
    box.appendChild(bar);
    chip.textContent = ""; chip.appendChild(box);
    parts = { fill: fill };
  }

  // the progress line: set to where the track is, then left to run to the end in one CSS transition
  function progress(d) {
    if (!parts || !d.duration) return;
    var f = parts.fill, at = Math.max(0, Math.min(1, d.progress / d.duration));
    f.style.transition = "none"; f.style.transform = "scaleX(" + at + ")";
    if (!moves) return;
    void f.offsetWidth;                                                     // (so the next change animates from here)
    f.style.transition = "transform " + Math.max(0, d.duration - d.progress) + "ms linear"; f.style.transform = "scaleX(1)";
  }

  function show(d) {
    if (!chip) make();
    if (!d || d.status !== "playing") {
      chip.classList.remove("is-on"); key = null;
      // (hidden once it has faded, so it's out of the way of the keyboard and screen readers)
      setTimeout(function () { if (!chip.classList.contains("is-on")) chip.hidden = true; }, moves ? 400 : 0);
      return;
    }
    until = Date.now() + (d.duration ? d.duration - d.progress : 300000) + 30000;
    var k = d.veiled ? "veiled" : [d.name, [].concat(d.artists || []).join("|"), d.url].join("\n");
    if (k !== key) { key = k; draw(d); }
    if (chip.hidden) { chip.hidden = false; void chip.offsetWidth; }
    chip.classList.add("is-on");
    progress(d);                                                            // (once it's on the page: a hidden line can't run)
  }

  function again(ms) { clearTimeout(timer); if (!stopped) timer = setTimeout(ask, ms); }
  function ask() {
    clearTimeout(timer);
    if (stopped || document.hidden) return;                                 // (asked again when the tab comes back)
    last = Date.now();
    // a preview with no Worker behind it can stand in for one by setting window.LISTENING_MOCK
    var got = window.LISTENING_MOCK ? Promise.resolve(window.LISTENING_MOCK()) : fetch("/api/listening", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; });
    got.then(function (d) {
      if (!d || !/^(playing|idle|off)$/.test(d.status)) return unsure(60000);
      show(d);
      if (d && d.status === "off") { stopped = true; return; }               // never connected: don't keep asking
      if (d && d.status === "playing") again(d.duration ? Math.max(5000, Math.min(30000, d.duration - d.progress + 2000)) : 30000);
      else again(60000);
    }).catch(function () { unsure(120000); });
  }
  // no answer, or Spotify didn't say: what was showing stays, unless its track must be over by now
  function unsure(ms) { if (key === null || Date.now() > until) show(null); again(ms); }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) clearTimeout(timer);
    else if (!stopped) again(Date.now() - last > 10000 ? 0 : 10000);
  });
  window.__listening = { ask: ask, show: show };                            // test hook
  ask();
})();
