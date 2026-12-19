// The site's page menu: a "more" dropdown in the top right of every page. Put <span class="site-menu-slot"
// data-here="..."></span> where it goes; data-here marks the current page (home, resume, game, now, music, band, amen, signs, tower, other = Slop City).
// Pages are grouped: a group is a submenu, which opens to the side on a wide screen (on hover, or a click/tap) and
// in place on a narrow one. The group holding the current page is marked.
(function () {
  var MENU = [
    ["home", "./", "home"],
    ["resume", "resume.html", "résumé"],
    ["games", [["game", "fight_game.html", "wars"], ["tower", "tower.html", "tower"]]],
    ["music", [["now", "now.html", "now playing"], ["music", "music.html", "visualizer"], ["amen", "amen.html", "amen"], ["band", "band.html", "band"]]],
    ["misc", [["signs", "signs.html", "signs"]]],
    ["other", "slop-city.html", "slop city"]
  ];
  var hover = matchMedia("(hover: hover) and (min-width: 600px)");
  function link(p, here) { return '<a href="' + p[1] + '"' + (p[0] === here ? ' aria-current="page"' : "") + ">" + p[2] + "</a>"; }
  document.querySelectorAll(".site-menu-slot").forEach(function (slot) {
    var here = slot.dataset.here, menu = document.createElement("details");
    menu.className = "site-menu";
    menu.innerHTML = '<summary aria-label="More pages">more</summary><ul>' + MENU.map(function (it) {
      if (typeof it[1] === "string") return "<li>" + link(it, here) + "</li>";
      var mine = it[1].some(function (p) { return p[0] === here; });
      return '<li><details class="site-sub' + (mine ? " here" : "") + '"><summary>' + it[0] + "</summary><ul>" +
        it[1].map(function (p) { return "<li>" + link(p, here) + "</li>"; }).join("") + "</ul></details></li>";
    }).join("") + "</ul>";
    slot.replaceWith(menu);
    var subs = [].slice.call(menu.querySelectorAll(".site-sub"));
    function only(d) { subs.forEach(function (s) { if (s !== d) s.open = false; }); }
    subs.forEach(function (d) {
      d.addEventListener("toggle", function () { if (d.open) only(d); });
      // with a mouse, a submenu opens as the pointer reaches it and closes when it moves to another item
      d.parentNode.addEventListener("mouseenter", function () { if (hover.matches) d.open = true; });
    });
    menu.querySelectorAll(":scope > ul > li").forEach(function (li) {
      if (!li.querySelector(".site-sub")) li.addEventListener("mouseenter", function () { if (hover.matches) only(null); });
    });
    // opening the menu on a narrow screen shows the current page's group already open
    menu.addEventListener("toggle", function () {
      if (!menu.open) return only(null);
      if (!hover.matches) { var h = menu.querySelector(".site-sub.here"); if (h) h.open = true; }
    });
    // close on a click elsewhere, or Esc (which then doesn't also reach the page, e.g. dismissing the swarm):
    // Esc closes an open submenu first, then the menu
    document.addEventListener("click", function (e) { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !menu.open) return;
      var sub = subs.filter(function (s) { return s.open; })[0];
      if (sub) { sub.open = false; sub.querySelector("summary").focus(); }
      else { menu.open = false; menu.querySelector("summary").focus(); }
      e.stopImmediatePropagation(); e.preventDefault();
    }, true);
  });
})();
