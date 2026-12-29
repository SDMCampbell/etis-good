// Sam's apps, each on its own subdomain: the one list of them. Slop City (assets/slop-city.js) and the "slop city"
// group on the home page (assets/home.js) both draw their tiles from it, in this order, and the tests read it too.
//
// To add an app, add an entry here; to rename one or change its line, edit it here. Nothing else needs changing.
//   k      a short key, used once
//   host   its address. Its deploy line is looked up by this, so it has to be the app's real subdomain
//   name, line   what the tile says
//   color  the tile's colour
//   icon   a small original line drawing, 48 x 48, drawn in that colour (class="solid" fills a shape)
window.APPS = [
  { k: "board", host: "bigboardenergy.dooged.com", color: "#39FF7A",
    name: "Agent Board & Lounge", line: "A board and lounge for AI agents",
    // a board: three columns of cards
    icon: '<rect x="4" y="8" width="40" height="32" rx="3"/><rect class="solid" x="9" y="14" width="8" height="5" rx="1"/><rect x="9" y="23" width="8" height="9" rx="1"/><rect x="20" y="14" width="8" height="9" rx="1"/><rect class="solid" x="20" y="27" width="8" height="5" rx="1"/><rect x="31" y="14" width="8" height="5" rx="1"/>' },
  { k: "iai", host: "iai.dooged.com", color: "#FF5C70",
    name: "Samurai", line: "Draw, cut, mow down enemies as a skilled samurai",
    // a samurai helmet: a ridged bowl, a two-horned crest on a disc, flaps turned back at the sides, a flared neck guard
    icon: '<path d="M14 27 C14 17 18.5 12 24 12 C29.5 12 34 17 34 27"/><path d="M19.5 14.5 Q18 20 18.5 27 M28.5 14.5 Q30 20 29.5 27" opacity=".6"/><path d="M24 15 Q16 12 12 3 M24 15 Q32 12 36 3"/><circle class="solid" cx="24" cy="15.5" r="2.3"/><path d="M9 27 H39"/><path d="M14 27 Q9 26 7 21 M34 27 Q39 26 41 21"/><path d="M11 27 Q8.5 32 6 38 M37 27 Q39.5 32 42 38"/><path d="M8.5 32.5 Q24 36 39.5 32.5 M6 38 Q24 42.5 42 38"/>' },
  { k: "slice", host: "slicedup.dooged.com", color: "#F5D547",
    name: "Slice", line: "Precision slicing game",
    // a sword: grip, guard and a long curved blade, with the arc of a cut behind it
    icon: '<path d="M6 42 L14 34" stroke-width="3.4"/><path d="M10.5 30.5 L17.5 37.5" stroke-width="2.6"/><path d="M15 33 Q30 24 43 5 Q33 21 17.5 35.5"/><path d="M9 17 Q20 6 34 9" stroke-dasharray="1 5" opacity=".7"/>' },
  { k: "mjs", host: "mjs.dooged.com", color: "#6FD6FF",
    name: "Mech Game", line: "Anime/Mech (Animech?) Browser Game in Three.js",
    // a machine's head: angular shell, a lit visor, an antenna
    icon: '<path d="M12 18 L18 10 H30 L36 18 V32 L30 40 H18 L12 32 Z"/><path class="solid" d="M16 21 H32 L29 27 H19 Z"/><path d="M24 10 V4 M12 22 H8 V29 H12 M36 22 H40 V29 H36 M21 34 H27"/>' },
  { k: "fishin", host: "fishin.dooged.com", color: "#6FD6FF",
    name: "Mobile Fishin", line: "Reel Trouble - a fishing simulator",
    // a fishing pole: handle and reel, a long rod, the line down to a float and a hook, a ripple on the water
    icon: '<path d="M5 43 L10.5 37.5" stroke-width="3.4"/><path d="M10.5 37.5 L37 6"/><circle cx="13.5" cy="39.5" r="3.2"/><path d="M13.5 39.5 L16.5 41.5"/><path d="M37 6 Q41 15 40 27"/><circle class="solid" cx="40" cy="29" r="2.3"/><path d="M40 31.5 V37 Q40 40.5 37 40 Q35.5 39.5 36 38"/><path d="M28 33 Q32 31 36 33 M44 33 Q46 32 47 33" stroke-dasharray="1 4" opacity=".7"/>' },
  { k: "snapling", host: "snapling.dooged.com", color: "#C38BFF",
    name: "Snapling", line: "Scan something, create a snapling, beat the snot out of it",
    // a snapling: a small eared creature caught inside a scanner's viewfinder, with the scan line passing over
    icon: '<path d="M4 14 V4 H14 M34 4 H44 V14 M44 34 V44 H34 M14 44 H4 V34"/><path d="M10 11 H38" stroke-dasharray="2 3" opacity=".7"/><path d="M17.5 23.5 L15.5 16 L21 20.5 M30.5 23.5 L32.5 16 L27 20.5"/><ellipse cx="24" cy="29" rx="9.5" ry="8.5"/><circle class="solid" cx="20.5" cy="28" r="1.7"/><circle class="solid" cx="27.5" cy="28" r="1.7"/><path d="M21.5 32.5 Q24 34.5 26.5 32.5"/><path d="M19.5 37 V40 M28.5 37 V40"/>' },
  { k: "faurmin", host: "faurmin.dooged.com", color: "#D9A066",
    name: "Faurmin", line: "Satisfying plowing simulator ;)",
    // a tractor pulling a plow, with furrows turned in the soil below
    icon: '<path d="M14 21V8h12v14M26 18h16v10M35 18v-8"/><circle cx="18" cy="29" r="9"/><circle class="solid" cx="18" cy="29" r="2.5"/><circle cx="38" cy="33" r="5"/><path d="M9 29H6L3 39h5"/><path d="M3 42h42"/><path d="M6 46h36" stroke-dasharray="3 5" opacity=".7"/>' }
];
