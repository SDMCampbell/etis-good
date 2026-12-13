// Hand-drawn icons in the format the AI is asked for (see check.js). They do two jobs: one is shown to the AI
// as an example, and with MAKER = "mock" (local testing, no AI and no cost) they stand in for its answers.
import { singulars } from "./plural.js";
import { ATTACKS, IDLES, PARTICLES } from "./kit.js";

export const SAMPLES = {
  snake: { ok: true, why: "", name: "snake", singular: "snake", faces: "right", move: "slither", color: "#5dff8f", accent: "#ff5c70",
    attack: "bite", idle: "hide", particle: "spark", glow: "#b6ff5a", emote: "none", from: [30.5, 12.6], shapes: [
    { t: "path", d: "M3 27 C3 22 9 22 9 26 C9 30 15 30 15 25 C15 19 21 20 21 15 C21 10 27 9 28 13", n: [], fill: "none", stroke: "main", w: 3.2 },
    { t: "ellipse", d: "", n: [27.5, 12, 3.4, 2.6], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [28.4, 11.3, 0.7], fill: "dark", stroke: "none", w: 0 },
    { t: "path", d: "M30.6 12.6 L32.5 12 M30.6 12.6 L32.5 13.6", n: [], fill: "none", stroke: "accent", w: 0.8 }
  ] },
  cat: { ok: true, why: "", name: "cat", singular: "cat", faces: "right", move: "walk", color: "#ffb347", accent: "#ff7eb6",
    attack: "slash", idle: "perch", particle: "spark", glow: "#ffe9a8", emote: "heart", from: [28.6, 17], shapes: [
    { t: "path", d: "M7.5 20 C3 18 3 12 6 9", n: [], fill: "none", stroke: "main", w: 2 },
    { t: "line", d: "", n: [11, 25, 11, 30], fill: "none", stroke: "main", w: 2 },
    { t: "line", d: "", n: [19, 25, 19, 30], fill: "none", stroke: "main", w: 2 },
    { t: "ellipse", d: "", n: [15, 21, 8, 5.5], fill: "main", stroke: "none", w: 0 },
    { t: "path", d: "M20.5 12 L21.5 7.5 L24 11 Z M25 10.5 L27.8 7.5 L28 12.5 Z", n: [], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [24, 15, 5], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [25.6, 14.4, 0.8], fill: "dark", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [28.6, 16, 0.6], fill: "accent", stroke: "none", w: 0 }
  ] },
  ghost: { ok: true, why: "", name: "ghost", singular: "ghost", faces: "none", move: "float", color: "#cfd8ff", accent: "#8ca0ff",
    attack: "pulse", idle: "hover", particle: "star", glow: "#cfd8ff", emote: "none", from: [16, 20], shapes: [
    { t: "path", d: "M8 28 L8 14 C8 6 24 6 24 14 L24 28 L21.3 25.5 L18.7 28 L16 25.5 L13.3 28 L10.7 25.5 Z", n: [], fill: "main", stroke: "none", w: 0 },
    { t: "ellipse", d: "", n: [13, 15, 1.4, 2], fill: "dark", stroke: "none", w: 0 },
    { t: "ellipse", d: "", n: [19, 15, 1.4, 2], fill: "dark", stroke: "none", w: 0 },
    { t: "ellipse", d: "", n: [16, 20, 1.5, 1], fill: "dark", stroke: "none", w: 0 }
  ] },
  frog: { ok: true, why: "", name: "frog", singular: "frog", faces: "none", move: "hop", color: "#7dff5a", accent: "#ffe14d",
    attack: "stomp", idle: "huddle", particle: "drop", glow: "#9dff7a", emote: "bubble", from: [16, 25], shapes: [
    { t: "path", d: "M7 28 L4 30 L10 30 Z M25 28 L22 30 L28 30 Z", n: [], fill: "main", stroke: "none", w: 0 },
    { t: "ellipse", d: "", n: [16, 23, 9, 6], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [11, 16, 3], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [21, 16, 3], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [11.6, 15.6, 1.2], fill: "dark", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [21.6, 15.6, 1.2], fill: "dark", stroke: "none", w: 0 },
    { t: "path", d: "M10 24 Q16 27 23 23.5", n: [], fill: "none", stroke: "dark", w: 1 }
  ] },
  fish: { ok: true, why: "", name: "fish", singular: "fish", faces: "right", move: "swim", color: "#4dd2ff", accent: "#ffb347",
    attack: "breath", idle: "cruise", particle: "bubble", glow: "#bdeeff", emote: "bubble", from: [27, 16], shapes: [
    { t: "path", d: "M8 16 L2 10 L2 22 Z", n: [], fill: "accent", stroke: "none", w: 0 },
    { t: "path", d: "M14 11 L18 6 L20 11 Z", n: [], fill: "accent", stroke: "none", w: 0 },
    { t: "path", d: "M6 16 C10 8 22 8 27 16 C22 24 10 24 6 16 Z", n: [], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [22, 14, 2], fill: "light", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [22.4, 14, 1], fill: "dark", stroke: "none", w: 0 }
  ] },
  bird: { ok: true, why: "", name: "bird", singular: "bird", faces: "right", move: "fly", color: "#ffe14d", accent: "#ff8a3d",
    attack: "sing", idle: "perch", particle: "note", glow: "#ffe14d", emote: "note", from: [31, 13.5], shapes: [
    { t: "path", d: "M8 18 L2 15 L3 21 Z", n: [], fill: "main", stroke: "none", w: 0 },
    { t: "ellipse", d: "", n: [15, 18, 8, 5.5], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [23, 13, 4], fill: "main", stroke: "none", w: 0 },
    { t: "path", d: "M26.5 12 L31 13.5 L26.5 15 Z", n: [], fill: "accent", stroke: "none", w: 0 },
    { t: "path", d: "M10 17 C12 9 18 9 19 17 Z", n: [], fill: "accent", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [24, 12.3, 0.8], fill: "dark", stroke: "none", w: 0 }
  ] },
  crab: { ok: true, why: "", name: "crab", singular: "crab", faces: "none", move: "scuttle", color: "#ff6b5a", accent: "#ffd0c9",
    attack: "slash", idle: "patrol", particle: "spark", glow: "#ffb3a8", emote: "bubble", from: [26, 13], shapes: [
    { t: "path", d: "M9 25 L5 29 M12 26.5 L10 30 M20 26.5 L22 30 M23 25 L27 29", n: [], fill: "none", stroke: "main", w: 1.6 },
    { t: "path", d: "M9 18 L6.5 15 M23 18 L25.5 15", n: [], fill: "none", stroke: "main", w: 2 },
    { t: "circle", d: "", n: [6, 13, 3], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [26, 13, 3], fill: "main", stroke: "none", w: 0 },
    { t: "line", d: "", n: [13, 16, 13, 12], fill: "none", stroke: "main", w: 1.2 },
    { t: "line", d: "", n: [19, 16, 19, 12], fill: "none", stroke: "main", w: 1.2 },
    { t: "ellipse", d: "", n: [16, 21, 9, 5.5], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [13, 11.5, 1.3], fill: "light", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [19, 11.5, 1.3], fill: "light", stroke: "none", w: 0 }
  ] },
  dragon: { ok: true, why: "", name: "dragon", singular: "dragon", faces: "right", move: "walk", color: "#5ddc7a", accent: "#ff8a3d",
    attack: "breath", idle: "sleep", particle: "flame", glow: "#ff9a3d", emote: "smoke", from: [31, 12.5], shapes: [
    { t: "path", d: "M8 24 C3 24 2 19 5 17", n: [], fill: "none", stroke: "main", w: 2.4 },
    { t: "line", d: "", n: [11, 26, 11, 30], fill: "none", stroke: "main", w: 2.2 },
    { t: "line", d: "", n: [17, 26, 17, 30], fill: "none", stroke: "main", w: 2.2 },
    { t: "path", d: "M12 19 L9 8 L15 12 L18 7 L20 18 Z", n: [], fill: "accent", stroke: "none", w: 0 },
    { t: "ellipse", d: "", n: [14, 22, 7.5, 5], fill: "main", stroke: "none", w: 0 },
    { t: "path", d: "M18 20 C21 18 21 14 22 12", n: [], fill: "none", stroke: "main", w: 4 },
    { t: "path", d: "M23 9 L21 5 L24.5 8.5 Z", n: [], fill: "accent", stroke: "none", w: 0 },
    { t: "ellipse", d: "", n: [25, 11, 4.5, 3], fill: "main", stroke: "none", w: 0 },
    { t: "ellipse", d: "", n: [28.5, 12, 2.4, 1.8], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [25.5, 10.3, 0.7], fill: "dark", stroke: "none", w: 0 }
  ] },
  ball: { ok: true, why: "", name: "ball", singular: "ball", faces: "none", move: "bounce", color: "#ff8a3d", accent: "#ffe14d",
    attack: "charge", idle: "bounce", particle: "dust", glow: "#ffd08a", emote: "none", from: [16, 19], shapes: [
    { t: "circle", d: "", n: [16, 19, 10], fill: "main", stroke: "none", w: 0 },
    { t: "path", d: "M7.5 15 Q16 21 24.5 15 M7.5 23 Q16 17 24.5 23", n: [], fill: "none", stroke: "dark", w: 1.2 }
  ] }
};

// Mock answers (each with kit choices, like the AI's): a sample if the word (or its singular) is one, four test words that are refused (badword, brandname,
// notaword, quickly), and for anything else a small blob whose colour and movement come from the word itself. (The
// mock can't tell a real noun from a made-up word; the AI can, and declines those.)
export function mock(word) {
  if (word === "badword") return { ok: false, why: "offensive" };
  if (word === "brandname") return { ok: false, why: "brand" };
  if (word === "notaword") return { ok: false, why: "notword" };
  if (word === "quickly") return { ok: false, why: "notnoun" };
  const hit = SAMPLES[word] || SAMPLES[word.replace(/s$/, "")] || SAMPLES[word.replace(/es$/, "")];
  if (hit) return hit;
  let h = 0; for (const c of word) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hue = h % 360, moves = ["walk", "hop", "float", "roll", "bounce", "drift", "scuttle"];
  const one = singulars(word).pop() || word;                            // (the AI gives the real singular; this is a stand-in)
  const attacks = Object.keys(ATTACKS), idles = Object.keys(IDLES);       // a different mix of the kit for every word
  return { ok: true, why: "", name: one, singular: one, faces: "none", move: moves[h % moves.length], color: hsl(hue, 90, 65), accent: hsl((hue + 150) % 360, 90, 70),
    attack: attacks[(h >>> 3) % attacks.length], idle: idles[(h >>> 7) % idles.length], particle: PARTICLES[(h >>> 11) % PARTICLES.length],
    glow: hsl((hue + 150) % 360, 95, 72), emote: (h >>> 5) % 3 ? "none" : PARTICLES[(h >>> 13) % PARTICLES.length], from: [16, 20], shapes: [
    { t: "path", d: "M6 22 C6 10 26 10 26 22 C26 31 6 31 6 22 Z", n: [], fill: "main", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [12.5, 20, 2.2], fill: "light", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [19.5, 20, 2.2], fill: "light", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [13, 20.3, 1], fill: "dark", stroke: "none", w: 0 },
    { t: "circle", d: "", n: [20, 20.3, 1], fill: "dark", stroke: "none", w: 0 },
    { t: "path", d: "M16 11 L16 6", n: [], fill: "none", stroke: "accent", w: 1.4 },
    { t: "circle", d: "", n: [16, 5, 1.6], fill: "accent", stroke: "none", w: 0 }
  ] };
}
function hsl(h, s, l) {
  s /= 100; l /= 100;
  const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return "#" + f(0) + f(8) + f(4);
}
