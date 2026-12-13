// Checks an icon that the AI drew before it is stored or shown. The answer is treated as untrusted data:
// nothing is passed through as written. Every field is rebuilt here from a short list of allowed values, and
// anything outside it drops the shape (or the whole icon). Returns the clean icon, or null.
//
// An icon is drawn on a 32 x 32 canvas (y grows downward) from up to 24 shapes:
//   { t: "path",    d: "M4 20 C ..." }
//   { t: "circle",  n: [cx, cy, r] }
//   { t: "ellipse", n: [cx, cy, rx, ry] }
//   { t: "rect",    n: [x, y, width, height, cornerRadius] }
//   { t: "line",    n: [x1, y1, x2, y2] }
// each with fill and stroke (one of main | accent | light | dark | none) and w, the stroke width.
//
// traits() checks the behaviour the AI chose from the kit (worker/kit.js) the same way: a name that isn't in the
// kit is replaced by a plain default, never passed through.
import { ATTACKS, IDLES, PARTICLES } from "./kit.js";

export const MOVES = ["walk", "hop", "slither", "float", "fly", "swim", "roll", "bounce", "scuttle", "drift"];
const PAINTS = ["main", "accent", "light", "dark", "none"];
const COUNT = { circle: 3, ellipse: 4, rect: 5, line: 4 };
const PATH = /^[MLHVCSQTAZmlhvcsqtaz0-9\s,.\-]+$/;

const num = (v, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * 100) / 100 : null; };
const pick = (v, list, fallback) => { v = String(v || "").toLowerCase(); return list.includes(v) ? v : fallback; };

// a colour that shows on the near-black page: #rrggbb, lifted toward white if it's too dark to see
function colour(v, fallback) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(v || "").trim());
  if (!m) return fallback;
  let rgb = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  const lum = () => (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  for (let i = 0; i < 6 && lum() < 0.3; i++) rgb = rgb.map((c) => Math.round(c + (255 - c) * 0.25));
  return "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("");
}

function shape(s) {
  if (!s || typeof s !== "object") return null;
  const t = pick(s.t, ["path", "circle", "ellipse", "rect", "line"], null);
  if (!t) return null;
  const out = { t, fill: pick(s.fill, PAINTS, "none"), stroke: pick(s.stroke, PAINTS, "none"), w: num(s.w, 0, 4) ?? 0 };
  if (t === "line") out.fill = "none";
  if (out.stroke === "none") out.w = 0;
  if (out.stroke !== "none" && !out.w) out.w = 1.5;
  if (out.fill === "none" && out.stroke === "none") return null;        // nothing to see
  if (t === "path") {
    const d = String(s.d || "").trim().replace(/\s+/g, " ");
    if (!d || d.length > 700 || !PATH.test(d) || !/^[Mm]/.test(d)) return null;
    out.d = d;
  } else {
    if (!Array.isArray(s.n) || s.n.length < (t === "rect" ? 4 : COUNT[t])) return null;
    const n = s.n.slice(0, COUNT[t]).map((v) => num(v, -16, 48));
    if (t === "rect" && n.length < 5) n.push(0);
    if (n.some((v) => v === null)) return null;
    out.n = n;
  }
  return out;
}

// The kit choices: attack, idle, particle, glow (its colour), emote (a particle or "none") and from (the point on
// the drawing the attack leaves from). `icon` supplies the fallbacks for the colour and the point.
export function traits(answer, icon) {
  const a = answer && typeof answer === "object" ? answer : {};
  const from = Array.isArray(a.from) ? [num(a.from[0], 0, 32), num(a.from[1], 0, 32)] : [null, null];
  return {
    attack: pick(a.attack, Object.keys(ATTACKS), "pulse"),
    idle: pick(a.idle, Object.keys(IDLES), "wander"),
    particle: pick(a.particle, PARTICLES, "spark"),
    glow: colour(a.glow, (icon && icon.accent) || "#eaffe7"),
    emote: pick(a.emote, PARTICLES, "none"),
    from: from[0] === null || from[1] === null ? [icon && icon.faces !== "none" ? 27 : 16, 13] : from
  };
}

export function check(answer) {
  if (!answer || typeof answer !== "object" || !Array.isArray(answer.shapes)) return null;
  const shapes = answer.shapes.slice(0, 24).map(shape).filter(Boolean);
  if (!shapes.length) return null;
  const name = String(answer.name || "").toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
  const icon = {
    name,
    faces: pick(answer.faces, ["right", "left", "none"], "none"),
    move: pick(answer.move, MOVES, "walk"),
    color: colour(answer.color, "#39ff7a"),
    accent: colour(answer.accent, "#eaffe7"),
    shapes
  };
  return { ...icon, ...traits(answer, icon) };
}
