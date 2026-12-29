/*! swarm-intro (https://github.com/swarnadeep31/swarm-intro), compiled from src/index.ts to a browser script.
   Local patch (marked "etis-good patch" below). A swarm and what it builds are two things. The swarm is its figures:
   it's there from swarmIntro() until destroy(), whether or not there is anything to build. The plan is what it has to
   build: the options' root and targets to begin with (targets: false for nothing at all). When everything in it has
   been built, or skip() is called, the plan is over and the figures idle. To change a living swarm:
     plan({ type })  : takes on whatever matches root and targets now, all of it gone, to be built again from nothing
     resize(n)       : figures fly in from the edges, or leave, until there are n
     sides(on)       : fight (below), on or off
   idle(agent, now) -> {x, y, ms, wait} | null (an option) : where an idle cursor should go instead of wandering at
   random. agent.rank() -> { i, n, all } says which of the figures it is, of how many, for a place in a line or a ring,
   a state on every cursor, as agent.state and data-state on its element: "intro" (swarming the logo at the start),
   "moving" (on its way to a job), "building", "unbuilding", or "idle" (or whatever more specific state the idle hook gives),
   fight: true, which splits the swarm into two teams (data-team on each cursor): "defend" (half, plus the odd one)
   builds the page and keeps it up; "attack" never builds, but tears visible elements down (the build in reverse).
   Defenders rush any attacker that's mid-teardown: catching it cancels the attack, restores the element and knocks
   the attacker back, stunned. Otherwise defenders rebuild what was torn down. Extra states: "attacking" (on its way to
   tear something down), "defending" (chasing an attacker) and "stunned",
   buildPause / revealPause (ms): a pause after the box opens, before the drag, and after the drag, before the element
   appears; swarmIntro.work(cursor element) says what a cursor is building or taking apart and which part of it it's in,
   for a mode to animate,
   war: true, for the Swarm Wars game page: no swarm, badge, typing or skip button at the start; units are added with add({x, y, team, kind, hp})
   (data-kind and data-side on the cursor and its boxes). Each one fights for the targets on its own: it rushes any
   enemy on its way to tear down one of its team's targets (catching it knocks it back and costs it a life; at 0 it's
   deleted, and onDeath(agent, x, y) is called), tears down the enemy's targets, and builds empty ones for its team
   (the target's owner, below). buildPause / revealPause may also be functions of the agent. For the end of a round:
   pause(true|false) stops units starting anything new, wipe(team) deletes a team's units one after another,
   each target (a "piece") has a record kept here: swarmIntro.piece(el) -> { built, owner, armor }. Change it with
   swarmIntro.setPiece(el, { built, owner, armor }); every change is announced with a "swarm:piece" event on the element.
   armor is how many teardowns the piece will stand up to before one brings it down (each one costs a point);
   sealed(el) (an option) says a target can't be taken at all right now, e.g. a keep while its towers stand;
   form(points, team) flies a team into formation at those page points (topping it up with extra cursors in the
   team's colour, so a few survivors can still spell a word), and clear() removes every unit quietly,
   puppet: true, for the bug hunt page (it starts empty too): units (added with add()) do nothing on their own. order(agent, el) sends a free
   one to build that target (or, with "unbuild", take it apart); act(agent, fn) gives it any job; remove(agent) deletes one; otherwise the idle hook places it,
   and type: false (never type text in; just fade it in) or "all" (type every text element in, however long), and returning rework(el) from swarmIntro(): one cursor takes a built element apart (the build in reverse, from
   its bottom-right corner back to the top-left), then after a short pause another cursor builds it again.
MIT License

Copyright (c) 2026 Swarnadeep Roy

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
(function () {
/*
  swarm-intro — the page starts blank, a swarm of multiplayer-style cursors
  gathers in the middle, then they rebuild every element: dragging out a
  selection box with a live size badge, then typing the text in (or fading
  the element in). Elements below the fold are built as they scroll into
  view. Esc or the "Skip" button reveals everything at once.

  Framework-agnostic: call swarmIntro() once the page's content is in the
  DOM. For a flicker-free start, inline `preloadScript` in <head>.
*/
const DEFAULT_TARGETS = "h1,h2,h3,h4,h5,h6,p,span,a,button,img,svg,video,canvas,li,label,input,textarea,select";
const TYPEABLE = new Set(["H1", "H2", "H3", "H4", "H5", "H6", "P", "SPAN", "LI", "LABEL", "A", "BUTTON"]);
const PENDING = "data-swarm-intro-pending";
const STYLE_ID = "swarm-intro-styles";
/**
 * Inline this in <head> (before the page paints) to keep the page blank until
 * swarmIntro() takes over. Unhides itself after 4s if the script never runs.
 */
const preloadScript = `(function(){try{if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;var d=document.documentElement;d.setAttribute("data-swarm-intro","");var s=document.createElement("style");s.id="swarm-intro-preload";s.textContent="html[data-swarm-intro] body>*{opacity:0;animation:swarm-intro-failsafe 0s 4s forwards}@keyframes swarm-intro-failsafe{to{opacity:1}}";document.head.appendChild(s);}catch(e){}})();`;
const CSS = `
[${PENDING}]{opacity:0!important}
.swarm-intro-rest{color:transparent!important}
.swarm-intro-caret{display:inline-block;width:2px;height:.9em;margin-right:-2px;vertical-align:-.1em;animation:swarm-intro-blink .9s steps(1) infinite}
@keyframes swarm-intro-blink{50%{opacity:0}}
.swarm-intro-layer{position:fixed;inset:0;z-index:2147483000;overflow:hidden;pointer-events:none;transition:opacity .5s}
.swarm-intro-layer.is-leaving{opacity:0}
.swarm-intro-world{position:absolute;inset:0}
.swarm-intro-cursor{position:absolute;top:0;left:0;margin:-2px 0 0 -2px;filter:drop-shadow(0 1px 2px rgb(0 0 0/.35));will-change:transform}
.swarm-intro-box{position:absolute;border:1px solid var(--swarm-intro-fg);border-radius:2px;transition:opacity .35s}
.swarm-intro-box.is-done,.swarm-intro-logo.is-done{opacity:0}
.swarm-intro-badge{position:absolute;top:100%;left:50%;margin-top:6px;transform:translateX(-50%);padding:1px 6px;border-radius:3px;background:var(--swarm-intro-fg);color:var(--swarm-intro-bg);font:500 10px/16px ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap}
.swarm-intro-logo{position:absolute;display:flex;width:48px;height:48px;margin:-24px 0 0 -24px;align-items:center;justify-content:center;border-radius:9999px;background:color-mix(in srgb,var(--swarm-intro-fg) 25%,transparent);color:var(--swarm-intro-fg);font:600 14px ui-monospace,SFMono-Regular,Menlo,monospace;transition:opacity .35s}
.swarm-intro-skip{position:fixed;right:16px;bottom:16px;padding:6px 12px;border:1px solid color-mix(in srgb,var(--swarm-intro-fg) 20%,transparent);border-radius:9999px;background:color-mix(in srgb,var(--swarm-intro-bg) 80%,transparent);backdrop-filter:blur(8px);color:var(--swarm-intro-fg);opacity:.7;font:500 11px ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase;white-space:pre;pointer-events:auto;cursor:pointer}
.swarm-intro-skip:hover{opacity:1}
.swarm-intro-clash{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;pointer-events:none;background:radial-gradient(circle,#fff 0 18%,var(--swarm-intro-fg) 22%,transparent 62%);animation:swarm-intro-clash .42s ease-out forwards}
@keyframes swarm-intro-clash{from{transform:scale(.3);opacity:1}to{transform:scale(2.2);opacity:0}}
`;
const CURSOR_SVG = `<svg width="18" height="20" viewBox="0 0 18 20" fill="none" aria-hidden="true"><path d="M1.5 1.5 L16 9.2 L9.4 10.9 L6.2 17.6 Z" fill="var(--swarm-intro-fg)" stroke="var(--swarm-intro-bg)" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isTransparent = (c) => c === "transparent" || /,\s*0\)$/.test(c);
function pageColors() {
    var _a;
    const body = getComputedStyle(document.body);
    const html = getComputedStyle(document.documentElement);
    const bg = (_a = [body.backgroundColor, html.backgroundColor].find((c) => !isTransparent(c))) !== null && _a !== void 0 ? _a : "#ffffff";
    return { fg: body.color || "#000000", bg };
}
function injectStyles() {
    if (document.getElementById(STYLE_ID))
        return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
}
/** Starts the intro. Call it once the page's content is in the DOM. */
// etis-good patch: where a cursor's element is this moment, mid-move or not: [x, y] in page coordinates, or null if it
// isn't on the page. The one place that reads it; the figure scripts, which only have the element, use it as swarmIntro.at.
function at(el) {
    const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(el).transform);
    if (!m)
        return null;
    const v = m[1].split(",");
    return [+v[4], +v[5]];
}
/* etis-good patch: a piece of the page, and what state it's in. This record is the truth; the attribute that hides an
   unbuilt piece, and data-owner / data-armor, are written from it, for the stylesheets. An element no swarm has taken
   on counts as built. setPiece() is the only thing that changes a record. It fires "swarm:piece" on the element
   (it bubbles) with { what, by, built, owner, armor }: what is "built" (it has just appeared), "gone" (it has just been
   taken away) or "changed" (its owner or armour did, e.g. it stood up to a teardown); by is the element of the
   cursor that did it, or null if a page did. */
const pieces = new WeakMap();
const PLAIN = { built: true, owner: null, armor: null };
const piece = (el) => pieces.get(el) || PLAIN;
const isBuilt = (el) => piece(el).built;
function setPiece(el, change, by) {
    const was = piece(el), now = Object.assign({}, was, change);
    if (!now.built)
        now.owner = null;                                // only a standing piece is anyone's
    if (now.built === was.built && now.owner === was.owner && now.armor === was.armor)
        return;
    pieces.set(el, now);
    const mark = (name, v) => v === null ? el.removeAttribute(name) : el.setAttribute(name, v);
    if (now.owner !== was.owner)
        mark("data-owner", now.owner);
    if (now.armor !== was.armor)
        mark("data-armor", now.armor);
    if (now.built !== was.built)
        mark(PENDING, now.built ? null : "");
    el.dispatchEvent(new CustomEvent("swarm:piece", { bubbles: true, detail: {
        what: now.built === was.built ? "changed" : now.built ? "built" : "gone",
        by: by || null, built: now.built, owner: now.owner, armor: now.armor,
    } }));
}
// is everything the swarm has taken on inside this element (or matching this selector) standing?
const allBuilt = (root) => !root.querySelector(`[${PENDING}]`);
// etis-good patch: the build or teardown a cursor has in hand, by the cursor's element: null until it's at the piece with
// its box open, and again once the box is closed. The record is described at doing(), below.
const inHand = new WeakMap();
const work = (cursor) => inHand.get(cursor) || null;
function swarmIntro(options = {}) {
    var _b, _c, _d, _e, _f, _g, _h, _j;
    // etis-good patch: in a war or a puppet show the page brings the units, so nothing of the intro is there to begin with
    if (options.war || options.puppet)
        options = Object.assign({ logo: false, cursors: 0, skipButton: false, type: false }, options);
    const html = document.documentElement;
    const unhidePage = () => {
        var _a;
        html.removeAttribute("data-swarm-intro");
        (_a = document.getElementById("swarm-intro-preload")) === null || _a === void 0 ? void 0 : _a.remove();
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (((_b = options.respectReducedMotion) !== null && _b !== void 0 ? _b : true) && reduced) {
        unhidePage();
        return { skip() { }, destroy() { } };
    }
    injectStyles();
    const narrow = window.innerWidth < 768;
    const pace = 1 / clamp((_c = options.speed) !== null && _c !== void 0 ? _c : 1, 0.25, 4);
    const maxCursors = (_d = options.maxCursors) !== null && _d !== void 0 ? _d : (narrow ? 14 : 24);
    const colors = pageColors();
    const fg = (_e = options.color) !== null && _e !== void 0 ? _e : colors.fg;
    const bg = (_f = options.background) !== null && _f !== void 0 ? _f : colors.bg;
    let stopped = false;                                 // destroy() has been called
    let fight = !!options.fight, type = options.type;    // etis-good patch: these can change (see sides() and plan())
    /* ---------------- collect targets ---------------- */
    const collect = () => {
        if (options.targets === false)
            return [];                                       // etis-good patch: a swarm with nothing to build
        const root = typeof options.root === "string"
            ? document.querySelector(options.root)
            : ((_g = options.root) !== null && _g !== void 0 ? _g : document.body);
        const candidates = root
            ? Array.from(root.querySelectorAll((_h = options.targets) !== null && _h !== void 0 ? _h : DEFAULT_TARGETS))
            : [];
        const visible = candidates.filter((el) => {
            if (el.closest(".swarm-intro-layer"))
                return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        });
        // Keep only the outermost target so nested ones are not built twice
        return visible.filter((el) => !visible.some((other) => other !== el && other.contains(el)));
    };
    // etis-good patch: the plan. targets is everything in it; unseen is what hasn't been built for the first time yet
    // (a piece torn down later isn't unseen again), and the plan is over once that's empty
    let targets = [], unseen = new Set();
    /* ---------------- overlay layer ---------------- */
    const layer = document.createElement("div");
    layer.className = "swarm-intro-layer";
    layer.setAttribute("aria-hidden", "true");
    layer.style.setProperty("--swarm-intro-fg", fg);
    layer.style.setProperty("--swarm-intro-bg", bg);
    const world = document.createElement("div");
    world.className = "swarm-intro-world";
    layer.appendChild(world);
    document.body.appendChild(layer);
    const syncScroll = () => (world.style.transform = `translate(${-window.scrollX}px, ${-window.scrollY}px)`);
    syncScroll();
    window.addEventListener("scroll", syncScroll, { passive: true });
    const skipLabel = (_j = options.skipButton) !== null && _j !== void 0 ? _j : true;
    let skipBtn = null;                                  // etis-good patch: there for as long as the plan has something unseen
    const showSkip = () => { if (skipBtn) skipBtn.style.display = unseen.size ? "" : "none"; };
    if (skipLabel) {
        const btn = skipBtn = document.createElement("button");
        btn.type = "button";
        btn.className = "swarm-intro-skip";
        btn.textContent = typeof skipLabel === "string" ? skipLabel : "Skip intro  Esc";
        btn.addEventListener("click", () => skip());
        layer.appendChild(btn);
    }
    /* ---------------- agents ---------------- */
    const agents = [];
    const spawn = (x, y) => {
        const el = document.createElement("div");
        el.className = "swarm-intro-cursor";
        el.innerHTML = CURSOR_SVG;
        el.style.transform = `translate(${x}px, ${y}px)`;
        world.appendChild(el);
        // etis-good patch: where a cursor is going and where it is are two things. goal is the spot it was last sent to
        // (a move only sets this; the stylesheet's transition does the travelling); at() is where it is this moment.
        // place(x, y) puts it somewhere at once, for a page that moves a unit itself, frame by frame.
        const agent = {
            el, goal: { x, y }, idleUntil: 0,
            job: null,      // whatever it has been given to do, from being given it until it's done: { run, piece, begun }
            work: null,     // the build or teardown it's on, if that's what it's doing (see doing(), below)
            free() { return !agent.dead && !agent.leaving && !agent.job; },
            rank() { return { i: Math.max(0, agents.indexOf(agent)), n: agents.length, all: agents }; },
            at() { return at(el) || [agent.goal.x, agent.goal.y]; },
            place(px, py) {
                agent.goal.x = px;
                agent.goal.y = py;
                el.style.transition = "none";
                el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
            },
        };
        setState(agent, "intro");
        // etis-good patch: in a fight, attackers are half the swarm rounded down, so the defence gets the odd one
        if (fight) {
            const attackers = agents.filter((b) => b.team === "attack").length;
            agent.team = attackers < Math.floor((agents.length + 1) / 2) ? "attack" : "defend";
            el.dataset.team = agent.team;
        }
        agents.push(agent);
        return agent;
    };
    // etis-good patch: what each cursor is doing right now, readable from the page as data-state
    function setState(a, st) {
        if (a.state === st)
            return;
        a.state = st;
        a.el.dataset.state = st;
    }
    // Speeds up when a fast scroll leaves a long backlog
    const queue = [];
    let rush = 0;   // etis-good patch: bumped by skip() and plan(): builds and teardowns started before it stop where they are
    const boost = () => options.war ? 1 : clamp(1 + queue.length / 12, 1, 3);   // etis-good patch: no rush in a war
    const moveTo = (a, x, y, ms) => {
        const dist = Math.hypot(x - a.goal.x, y - a.goal.y);
        const d = ms !== null && ms !== void 0 ? ms : (clamp(dist * 0.95, 240, 840) * pace) / boost() / (a.speed || 1);   // etis-good patch: per-unit speed
        a.goal.x = x;
        a.goal.y = y;
        a.el.style.transition = `transform ${d}ms cubic-bezier(.45,.05,.25,1)`;
        a.el.style.transform = `translate(${x}px, ${y}px)`;
        return wait(d);
    };
    /* ---------------- reveal helpers ---------------- */
    const docRect = (el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
    };
    // etis-good patch: the piece appears. In a war it belongs, from this moment, to the team of the unit that built it
    const reveal = (el, a) => {
        setPiece(el, options.war && a ? { built: true, owner: a.team } : { built: true }, a && a.el);
        if (unseen.delete(el))
            showSkip();
    };
    const fadeIn = (el, a) => {
        // (started before the piece is announced, so a mode's own flourish plays over it)
        el.animate([
            { opacity: 0, filter: "blur(6px)" },
            { opacity: 1, filter: "blur(0)" },
        ], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
        reveal(el, a);
    };
    const canType = (el) => {
        var _a;
        if (!TYPEABLE.has(el.tagName))
            return false;
        const len = ((_a = el.textContent) !== null && _a !== void 0 ? _a : "").trim().length;
        if (len === 0)
            return false;
        // etis-good patch: type: "all" types every text element, however long or however many lines
        if (type === "all")
            return !isTransparent(getComputedStyle(el).color);
        if (len > 400)
            return false;
        // etis-good patch: `type: false` turns typing off, and text that wraps onto more than one line is faded in
        // instead: typing it sends the cursor zigzagging back and forth through the middle of the block, chasing the caret
        if (type === false)
            return false;
        const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25;
        if (el.getBoundingClientRect().height > lh * 1.6)
            return false;
        // Gradient (background-clip) text would show through the hidden part
        return !isTransparent(getComputedStyle(el).color);
    };
    /* Types the element's text in place. Untyped characters stay laid out
       but transparent, so nothing around it shifts while it types. */
    const typeIn = async (a, el) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const nodes = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const node = n;
            if (!node.data.trim())
                continue;
            const rest = document.createElement("span");
            rest.className = "swarm-intro-rest";
            rest.textContent = node.data;
            nodes.push({ node, full: node.data, rest });
        }
        nodes.forEach(({ node, rest }) => {
            node.after(rest);
            node.data = "";
        });
        const g = rush;
        const caret = document.createElement("span");
        caret.className = "swarm-intro-caret";
        caret.style.background = fg;
        reveal(el, a);
        const total = nodes.reduce((s, n) => s + n.full.length, 0);
        const step = Math.max(1, Math.ceil(total / ((1100 * pace) / 16)));
        let tick = 0;
        for (const { node, full, rest } of nodes) {
            rest.before(caret);
            for (let i = 0; i < full.length && !stopped && g === rush; i += step) {
                node.data = full.slice(0, i + step);
                rest.textContent = full.slice(i + step);
                if (tick++ % 4 === 0) {
                    const c = caret.getBoundingClientRect();
                    moveTo(a, c.right + window.scrollX + 2, c.top + window.scrollY + c.height * 0.35, 90);
                }
                await wait(16 / boost());
            }
            node.data = full;
            rest.remove();
        }
        caret.remove();
    };
    /* etis-good patch: every build and teardown has a record, from the moment a cursor sets off until it's over:
         piece  the element, and rect { x, y, w, h }, where it is on the page
         by     the cursor's element
         how    "build" or "unbuild"
         attack true if it's one team tearing down what the other keeps up (so it can be stopped)
         phase  "going" (on its way), then for a build "aim", "drag", "reveal" and "appear" (typing or fading in), or for a
                teardown "undo"; "over" at the end
         w, h   how big the box is this moment
         abort  while a teardown can still be stopped: abort(from, power) stops it
       The cursor has it as agent.work; anyone else asks swarmIntro.work(cursor element). While it lasts the piece is
       claimed, so nobody else starts on it. */
    const claims = new Set();         // pieces somebody is working on, or has been sent to
    const claim = async (el, fn) => {
        const mine = !claims.has(el);   // (a job that's already claimed it keeps it until the whole job is done)
        claims.add(el);
        try {
            return await fn();
        }
        finally {
            if (mine)
                claims.delete(el);
        }
    };
    const underWay = new Set();
    let whenSettled = [];
    const doing = (a, el, how, attack, fn) => claim(el, async () => {
        const w = a.work = { piece: el, rect: docRect(el), by: a.el, how, attack, phase: "going", w: 0, h: 0, abort: null, box: null };
        underWay.add(w);
        try {
            return await fn(w, w.rect);
        }
        finally {
            over(a, w);
        }
    });
    const over = (a, w) => {
        if (!underWay.delete(w))
            return;
        w.phase = "over";
        w.abort = null;
        if (inHand.get(a.el) === w)
            inHand.delete(a.el);
        if (a.work === w)
            a.work = null;
        if (w.box) {
            w.box.classList.add("is-done");
            setTimeout(() => w.box.remove(), 400);
        }
        if (!underWay.size)
            whenSettled.splice(0).forEach((f) => f());
    };
    // The cursor is there: its box opens, w by h so far
    const openBox = (a, w, phase, cls, bw, bh) => {
        const box = w.box = document.createElement("div");
        box.className = "swarm-intro-box" + cls;
        box.style.cssText = `left:${w.rect.x}px;top:${w.rect.y}px`;
        if (a.kind) {
            box.dataset.kind = a.kind;
            box.dataset.side = a.team;
        }
        const badge = document.createElement("span");
        badge.className = "swarm-intro-badge";
        box.appendChild(badge);
        w.phase = phase;
        w.size = (bw, bh) => {
            w.w = bw;
            w.h = bh;
            box.style.width = `${bw}px`;
            box.style.height = `${bh}px`;
            badge.textContent = `${Math.round(bw)} × ${Math.round(bh)}`;
        };
        w.size(bw, bh);
        inHand.set(a.el, w);
        world.appendChild(box);
    };
    /* Drag out a selection box over the element, then build it */
    const build = (a, el) => doing(a, el, "build", false, async (w, r) => {
        const g = rush;
        // skipped (or built some other way) meanwhile; or the war's round has ended
        const off = () => stopped || g !== rush || isBuilt(el) || (options.war && warPaused);
        setState(a, "moving");
        await moveTo(a, r.x, r.y);
        if (off())
            return;
        setState(a, "building");
        openBox(a, w, "aim", "", 0, 0);
        const bp = typeof options.buildPause === "function" ? options.buildPause(a) : options.buildPause;
        if (bp)
            await wait(bp);
        w.phase = "drag";
        const dragMs = (clamp(Math.hypot(r.w, r.h) * 1.05, 260, 720) * pace) / boost() / (a.speed || 1);
        const start = performance.now();
        const grow = () => {
            const t = clamp((performance.now() - start) / dragMs, 0, 1);
            const e = 1 - Math.pow(1 - t, 3);
            w.size(r.w * e, r.h * e);
            if (t < 1 && !off())
                requestAnimationFrame(grow);
        };
        requestAnimationFrame(grow);
        await moveTo(a, r.x + r.w, r.y + r.h, dragMs);
        const rp = typeof options.revealPause === "function" ? options.revealPause(a) : options.revealPause;
        if (rp && !off()) {
            w.phase = "reveal";
            await wait(rp);
        }
        w.phase = "appear";
        if (off())
            return void w.box.remove();
        if (canType(el))
            await typeIn(a, el);
        else {
            fadeIn(el, a);
            await wait((320 * pace) / boost());
        }
    });
    /* etis-good patch: the build in reverse. The cursor goes to the element's bottom-right corner, a full-size
       selection box appears there, and the cursor drags it back to the top-left while the element goes with it:
       text is deleted from the end (still laid out, so nothing shifts), anything else is clipped to the box. */
    const unbuild = (a, el, label) => doing(a, el, "unbuild", label === "attacking", async (w, r) => {
        // etis-good patch (fight): a defender can call abort() to stop the teardown part-way
        let abortedBy = null, abortNow;
        const g = rush;
        const aborted = new Promise((res) => (abortNow = res));
        let abortPower = 1;
        w.abort = (from, power) => { abortedBy = from || a.at(); abortPower = power || 1; abortNow(); };
        setState(a, label || "moving");
        await Promise.race([moveTo(a, r.x + r.w, r.y + r.h), aborted]);
        if (stopped || g !== rush || abortedBy) {
            over(a, w);
            if (abortedBy) await knockedBack(a, abortedBy, abortPower);
            return abortedBy ? "aborted" : undefined;
        }
        setState(a, "unbuilding");
        openBox(a, w, "undo", " is-unbuild" + (w.attack && !options.war ? " is-attack" : ""), r.w, r.h);
        let nodes = [];
        let typed = canType(el);
        if (typed) {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                if (!n.data.trim())
                    continue;
                const rest = document.createElement("span");
                rest.className = "swarm-intro-rest";
                n.after(rest);
                nodes.push({ node: n, full: n.data, rest });
            }
            // a page that styles out the typing (shows built text whole) gets the clip instead
            if (!nodes.length || !isTransparent(getComputedStyle(nodes[0].rest).color)) {
                nodes.forEach(({ rest }) => rest.remove());
                nodes = [];
                typed = false;
            }
        }
        const total = nodes.reduce((t, n) => t + n.full.length, 0);
        const clip = el.style.clipPath;
        const dragMs = (clamp(Math.hypot(r.w, r.h) * 1.05, 260, 720) * pace) / boost() / (a.speed || 1);
        let live = true;
        const shrink = () => {
            if (!live)
                return;
            const p = a.at();
            w.size(clamp(p[0] - r.x, 0, r.w), clamp(p[1] - r.y, 0, r.h));
            const left = (w.w / (r.w || 1) + w.h / (r.h || 1)) / 2;   // how much of the element is still standing
            if (typed) {
                let keep = Math.round(total * left);
                nodes.forEach(({ node, full, rest }) => {
                    const k = clamp(keep, 0, full.length);
                    node.data = full.slice(0, k);
                    rest.textContent = full.slice(k);
                    keep -= k;
                });
            }
            else
                el.style.clipPath = `inset(0 ${r.w - w.w}px ${r.h - w.h}px 0)`;
            requestAnimationFrame(shrink);
        };
        requestAnimationFrame(shrink);
        await Promise.race([moveTo(a, r.x, r.y, dragMs).then(() => wait(60)), aborted]);
        live = false;
        w.abort = null;
        if (abortedBy) {
            // stopped part-way: the element is put back as it was
            nodes.forEach(({ node, full, rest }) => { node.data = full; rest.remove(); });
            el.style.clipPath = clip;
            over(a, w);
            await knockedBack(a, abortedBy, abortPower);
            return "aborted";
        }
        // armour takes the hit, and the piece stands, one crack worse; without any, it's gone (its text goes back underneath)
        const { built, armor } = piece(el), held = built && armor > 0;
        const off = stopped || g !== rush;               // skipped, or the page is to be built again: it isn't taken away
        if (!off && built)
            setPiece(el, held ? { armor: armor - 1 } : { built: false }, a.el);
        nodes.forEach(({ node, full, rest }) => {
            node.data = full;
            rest.remove();
        });
        el.style.clipPath = clip;
        return off ? undefined : held ? "held" : "done";
    });
    // what an attacker is tearing down, or on its way to, while it can still be stopped
    const raid = (b) => b.work && b.work.attack && b.work.abort ? b.work : null;
    /* etis-good patch: the fight. Helpers for both teams. */
    const fallen = [];                                   // elements the attackers have torn down, waiting to be rebuilt
    const inView = (el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > 40 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
    };
    async function knockedBack(a, from, power) {
        if (options.war && power !== 0 && hurt(a, power || 1))
            return;
        const p = a.at();
        let dx = p[0] - from[0], dy = p[1] - from[1], d = Math.hypot(dx, dy) || 1;
        if (d < 1) { dx = 1; dy = 0; d = 1; }
        setState(a, "stunned");
        a.restUntil = performance.now() + rand(2200, 3400);
        await moveTo(a, p[0] + dx / d * 70, p[1] + dy / d * 50, 260);
        await wait(500);
    }
    function clash(x, y) {
        const e = document.createElement("div");
        e.className = "swarm-intro-clash";
        e.style.left = `${x}px`;
        e.style.top = `${y}px`;
        world.appendChild(e);
        setTimeout(() => e.remove(), 450);
    }
    // An attacker: when rested, tear down a random element that's on screen and not already being worked on
    async function attack(a) {
        if (performance.now() < (a.restUntil || 0))
            return false;
        const choices = targets.filter((t) => isBuilt(t) && !claims.has(t) && inView(t));
        if (!choices.length)
            return false;
        const el = choices[Math.floor(Math.random() * choices.length)];
        const res = await unbuild(a, el, "attacking");
        if (res === "done") {
            if (fight)
                fallen.push(el);
            else
                io.observe(el);                          // peace broke out meanwhile: it's built again like anything else
            a.restUntil = performance.now() + rand(1500, 3500);
        }
        return true;
    }
    // A defender: first stop any attack in progress (the nearest attacker no one's chasing), then build anything
    // that's waiting (the first build, or new elements scrolled into view), then rebuild what was torn down
    async function defend(a) {
        const me = a.at();
        let foe = null, fd = Infinity;
        agents.forEach((b) => {
            // defenders only notice an attack once the teardown has visibly started
            if (b.team !== "attack" || !raid(b) || b.chasedBy || b.state !== "unbuilding")
                return;
            const p = b.at(), d = Math.hypot(p[0] - me[0], p[1] - me[1]);
            if (d < fd) { fd = d; foe = b; }
        });
        if (foe) {
            foe.chasedBy = a;
            await intercept(a, foe);
            foe.chasedBy = null;
            return true;
        }
        const el = take();
        if (el) {
            a.idleUntil = 0;
            await build(a, el);
            return true;
        }
        const i = fallen.findIndex((t) => inView(t) && !claims.has(t));
        if (i >= 0) {
            const t = fallen.splice(i, 1)[0];
            if (isBuilt(t))
                return true;
            await build(a, t);
            return true;
        }
        return false;
    }
    // Chase an attacker; reaching it while it's still tearing down stops the attack
    async function intercept(a, foe) {
        setState(a, "defending");
        for (let i = 0; i < 16 && !stopped; i++) {
            const w = raid(foe);
            if (!w)
                return;
            const p = foe.at(), q = a.at(), d = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (d < 34) {
                if (options.war && foe.state === "attacking" && Math.random() < (TR(foe).dodge || 0)) {
                    blink(foe);                           // gone in a puff of smoke: the chase goes on
                    await wait(120);
                    continue;
                }
                clash((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 10);
                strikeFx(a, p);
                w.abort(q, TR(a).power || 1);
                await wait(250);
                return;
            }
            const ms = clamp(d * 1.05, 120, 600);      // a defender is slower than the attack: far-off ones arrive too late
            moveTo(a, p[0], p[1], ms);
            await wait(Math.min(ms, 120));
        }
    }
    /* etis-good patch: war. Every unit does everything, for its own team. */
    function kill(a) {
        release(a);
        a.dead = true;
        if (a.job && a.job.piece && !a.job.begun)
            claims.delete(a.job.piece);                  // sent, but it never set off
        setState(a, "dead");
        const i = agents.indexOf(a);
        if (i >= 0)
            agents.splice(i, 1);
        const p = a.at();
        if (options.onDeath)
            options.onDeath(a, p[0], p[1]);
        a.el.style.transition = "opacity .25s";
        a.el.style.opacity = "0";
        setTimeout(() => a.el.remove(), 300);
    }
    function add(o) {
        if (stopped)
            return null;
        const a = spawn(o.x, o.y);
        a.team = o.team;
        a.kind = o.kind;
        a.hp = o.hp || TR(a).hp || 3;
        a.speed = TR(a).speed || 1;
        a.el.dataset.hp = a.hp;
        a.el.dataset.kind = o.kind;
        a.el.dataset.side = o.team;
        // etis-good patch: its first turn waits until the page's own code has finished with it, so whatever the page
        // adds to the unit after add() (its number, its timers) is there before anything asks for it
        Promise.resolve().then(() => run(a));
        return a;
    }
    // Unit traits, from options.traits[kind]: role ("claim" | "hunt" | "guard" | "ward" | "raid"), hp, power (damage per
    // hit), watch (how far it will go to stop a raid on its team's panels), speed, dodge (chance), ward (radius, px)
    const TR = (a) => (options.traits && options.traits[a.kind]) || {};
    const centre = (el) => {
        const r = el.getBoundingClientRect();
        return [r.left + window.scrollX + r.width / 2, r.top + window.scrollY + r.height / 2];
    };
    const owned = (el, team) => piece(el).owner === team;
    // takes damage; true if that was the end of it
    function hurt(a, dmg) {
        a.hp -= dmg;
        a.el.dataset.hp = Math.max(0, a.hp);
        if (a.hp > 0)
            return false;
        kill(a);
        return true;
    }
    // a hit that isn't an interrupted teardown: damage, and a shove away from the hitter
    function hit(b, dmg, from) {
        if (b.dead || hurt(b, dmg))
            return;
        const p = b.at(), dx = p[0] - from[0], dy = p[1] - from[1], d = Math.hypot(dx, dy) || 1;
        moveTo(b, p[0] + dx / d * 26, p[1] + dy / d * 18, 160);
    }
    // pushed out past the edge of a ward centred on c (radius R), and stunned; a teardown in progress is called off
    function repel(b, c, R) {
        if (Math.random() < (TR(b).dodge || 0))
            return blink(b);
        const now = performance.now(), p = b.at();
        let dx = p[0] - c[0], dy = p[1] - c[1], d = Math.hypot(dx, dy);
        if (d < 1) { dx = rand(-1, 1); dy = rand(-1, 1); d = Math.hypot(dx, dy) || 1; }
        b.repelledUntil = now + 1400;
        if (raid(b) && b.state === "unbuilding")
            return raid(b).abort(c, 0);              // knockedBack does the shove (no damage) and the stun
        b.restUntil = now + rand(900, 1400);
        setState(b, "stunned");
        moveTo(b, c[0] + dx / d * (R + 46), c[1] + dy / d * (R + 32), 240);
    }
    function blink(b) {
        const p = b.at();
        moveTo(b, p[0] + rand(-110, 110), p[1] + rand(-70, 70), 1);
    }
    // the samurai's hits are its iaijutsu: samurai.js draws the strike when data-iai changes
    function strikeFx(a, at) {
        if (a.kind !== "samurai")
            return;
        a.el.dataset.iai = performance.now();
        a.el.dataset.ix = at[0];
        a.el.dataset.iy = at[1] - 12;
    }
    // who's protecting a panel: a guard standing on it, or a warder whose ward covers it
    function shielder(el) {
        const own = piece(el).owner;
        if (!own)
            return null;
        const g = el._guard;
        if (g && !g.dead && g.post === el && g.state === "guarding")
            return g;
        const c = centre(el);
        for (const w of agents) {
            if (w.team !== own || w.state !== "warding" || !w.post)
                continue;
            const p = centre(w.post);
            if (Math.hypot(p[0] - c[0], p[1] - c[1]) <= (TR(w).ward || 0))
                return w;
        }
        return null;
    }
    if (options.war)
        setInterval(() => targets.forEach((el) => {
            const sh = shielder(el);
            if (options.sealed && options.sealed(el)) el.dataset.shield = "sealed";
            else if (sh) el.dataset.shield = sh.kind;
            else delete el.dataset.shield;
        }), 250);
    function release(a) {
        if (a.post && a.post._guard === a)
            a.post._guard = null;
        a.post = null;
        if (a.ring) { a.ring.remove(); a.ring = null; }
        delete a.el.dataset.zap;
    }
    // Hold a post: a guard on one of its team's panels (keep first, then towers, walls...), a warder somewhere its ward
    // doesn't overlap another's. A guard also lasers any enemy that comes close (robot.js draws data-zap as a beam).
    async function hold(a, role) {
        const t = TR(a);
        if (a.post && !owned(a.post, a.team))
            release(a);
        if (!a.post) {
            const me = a.at();
            const posts = targets.filter((el) => owned(el, a.team) && !claims.has(el) && (role !== "guard" || !el._guard || el._guard.dead)
                && (role !== "ward" || !agents.some((w) => w !== a && w.team === a.team && w.post && TR(w).ward
                    && Math.hypot(centre(w.post)[0] - centre(el)[0], centre(w.post)[1] - centre(el)[1]) < (t.ward || 0) * 1.4)))
                .map((el) => { const c = centre(el); return { el, s: (+el.dataset.prio || 0) * 1000 - Math.hypot(c[0] - me[0], c[1] - me[1]) }; })
                .sort((x, y) => y.s - x.s);
            if (!posts.length)
                return false;
            a.post = posts[0].el;
            if (role === "guard")
                a.post._guard = a;
        }
        const c = centre(a.post), me = a.at();
        if (Math.hypot(c[0] - me[0], c[1] - me[1]) > 6) {
            setState(a, "moving");
            if (a.ring) { a.ring.remove(); a.ring = null; }
            await moveTo(a, c[0], c[1] + 6);
            if (a.dead)
                return true;
        }
        setState(a, role === "guard" ? "guarding" : "warding");
        if (role === "ward" && !a.ring) {
            a.ring = document.createElement("div");
            a.ring.className = "war-ward";
            a.ring.dataset.side = a.team;
            a.ring.style.cssText = `left:${c[0]}px;top:${c[1]}px;width:${t.ward * 2}px;height:${t.ward * 2}px`;
            world.appendChild(a.ring);
        }
        if (role === "guard") {
            let foe = null, fd = 175;
            agents.forEach((b) => { if (b.team !== a.team && !b.dead) { const p = b.at(), d = Math.hypot(p[0] - c[0], p[1] - c[1]); if (d < fd) { fd = d; foe = b; } } });
            if (foe) {
                const p = foe.at(), now = performance.now();
                a.el.dataset.zap = now;
                a.el.dataset.zx = p[0];
                a.el.dataset.zy = p[1] - 12;
                if (now > (a.zapT || 0)) {
                    a.zapT = now + 1300;
                    setTimeout(() => !a.dead && !foe.dead && hit(foe, 1, c), 90);
                }
            }
            else
                delete a.el.dataset.zap;
        }
        // a warder repels: anyone coming into its ward is blasted back out and stunned for a moment (no damage). A unit
        // that's duelling the warder itself isn't pushed out: beating the warder is how a ward is broken.
        if (role === "ward") {
            const now = performance.now(), R = t.ward || 0;
            let foe = null, fd = R + 10;
            agents.forEach((b) => {
                if (b.team === a.team || b.dead || b.extra || b.state === "duelling" || now < (b.repelledUntil || 0))
                    return;
                const p = b.at(), d = Math.hypot(p[0] - c[0], p[1] - c[1]);
                if (d < fd) { fd = d; foe = b; }
            });
            if (foe && now > (a.zapT || 0)) {
                a.zapT = now + 900;
                const p = foe.at();
                a.el.dataset.zap = now;
                a.el.dataset.zx = p[0];
                a.el.dataset.zy = p[1] - 14;
                if (a.ring) {
                    a.ring.classList.remove("repel");
                    void a.ring.offsetWidth;
                    a.ring.classList.add("repel");
                }
                setTimeout(() => !a.dead && !foe.dead && repel(foe, c, R), 120);
            }
        }
        await wait(260);
        return true;
    }
    // A duel: close in and trade blows. The defender always strikes back.
    async function duel(a, b) {
        setState(a, "duelling");
        for (let i = 0; i < 16 && !stopped && !a.dead && !b.dead; i++) {
            const p = b.at(), q = a.at(), d = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (d < 30) {
                if (Math.random() < (TR(b).dodge || 0)) {
                    blink(b);
                    await wait(150);
                    return;
                }
                clash((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 10);
                strikeFx(a, p);
                hit(b, TR(a).power || 1, q);
                if (!b.dead) {
                    strikeFx(b, q);
                    if (hurt(a, TR(b).power || 1))
                        return;
                }
                setState(a, "stunned");
                await moveTo(a, q[0] - (p[0] - q[0]) / (d || 1) * 40, q[1] - (p[1] - q[1]) / (d || 1) * 24, 220);
                a.restUntil = performance.now() + 600;
                return;
            }
            const ms = clamp(d * .9, 120, 600);
            moveTo(a, p[0], p[1], ms);
            await wait(Math.min(ms, 120));
        }
    }
    let warPaused = false;
    function wipe(team) {
        agents.filter((a) => a.team === team && !a.dead).forEach((a, i) => setTimeout(() => !a.dead && kill(a), 60 + i * 110));
    }
    function clearAll() {
        agents.slice().forEach((a) => {
            release(a);
            a.dead = true;
            a.el.remove();
        });
        agents.length = 0;
    }
    function form(points, team) {
        warPaused = true;
        const squad = agents.filter((a) => a.team === team && !a.dead);
        while (squad.length < points.length) {         // reinforcements, in the team's colour, from its own edge
            const a = spawn(window.scrollX + (team === "g" ? -30 : window.innerWidth + 30), window.scrollY + rand(0, window.innerHeight));
            a.team = team;
            a.kind = "cursor";
            a.hp = 1;
            a.extra = true;
            a.el.dataset.kind = "cursor";
            a.el.dataset.side = team;
            squad.push(a);
        }
        // the real units take the first places (shuffled, so the sprites are spread through the letters)
        const order = points.map((p, i) => i).sort(() => Math.random() - .5);
        squad.slice(0, points.length).forEach((a, i) => {
            const p = points[order[i]];
            release(a);
            if (a.work)
                a.work.attack = false;                   // the round's over: nobody comes to stop it now
            setState(a, "victory");
            moveTo(a, p[0], p[1], rand(900, 1700) * pace);
        });
        squad.slice(points.length).forEach((a) => kill(a));
    }
    async function warTurn(a) {
        if (performance.now() < (a.restUntil || 0))
            return false;                                // still stunned
        const t = TR(a), me = a.at(), role = t.role;
        // 1. stop an enemy on its way to tear down, or tearing down, one of ours
        let foe = null, fd = t.watch !== undefined ? t.watch : 460;
        agents.forEach((b) => {
            if (b.team === a.team || b.dead || !raid(b) || b.chasedBy || !owned(raid(b).piece, a.team))
                return;
            const p = b.at(), d = Math.hypot(p[0] - me[0], p[1] - me[1]);
            if (d < fd) { fd = d; foe = b; }
        });
        if (foe) {
            release(a);
            foe.chasedBy = a;
            await intercept(a, foe);
            foe.chasedBy = null;
            return true;
        }
        // 2. the unit's own job
        if ((role === "guard" || role === "ward") && await hold(a, role))
            return true;
        if (role === "hunt") {
            let prey = null, pd = 650;
            agents.forEach((b) => {
                if (b.team === a.team || b.dead)
                    return;
                const p = b.at(), busy = b.state === "attacking" || b.state === "unbuilding" ? 220 : 0, d = Math.hypot(p[0] - me[0], p[1] - me[1]) - busy;
                if (d < pd) { pd = d; prey = b; }
            });
            if (prey) {
                await duel(a, prey);
                return true;
            }
        }
        // 3. a panel that isn't ours: swarmers prefer empty ones, raiders the enemy's most precious ones
        let open = targets.filter((el) => !owned(el, a.team) && !claims.has(el) && !(options.sealed && options.sealed(el)));
        if (role === "claim") {
            const empty = open.filter((el) => !isBuilt(el));
            if (empty.length) open = empty;
        }
        if (role === "raid") {
            const theirs = open.filter(isBuilt);
            if (theirs.length) open = theirs;
        }
        const scored = open.map((el) => {
            const c = centre(el), d = Math.hypot(c[0] - me[0], c[1] - me[1]);
            return { el, s: d - (role === "raid" ? (+el.dataset.prio || 0) * 350 : 0) };
        }).sort((x, y) => x.s - y.s);
        if (!scored.length)
            return false;
        const el = scored[Math.floor(Math.random() * Math.min(3, scored.length))].el;
        const sh = shielder(el);
        if (sh) {                                         // protected: beat its protector first
            await duel(a, sh);
            return true;
        }
        if (isBuilt(el))
            await unbuild(a, el, "attacking");            // the enemy's: tear it down
        else
            await build(a, el);                           // empty: build it for our team
        return true;
    }
    // Jobs handed to one particular cursor (the nearest free one), or queued for the next to come free
    const jobs = [];
    // (resolves, with the cursor that did it, once the job is done)
    const dispatch = (run, el, not, team) => new Promise((done) => {
        const job = { run: async (a) => { await run(a); done(a); } };
        const r = el.getBoundingClientRect(), cx = r.left + r.width / 2 + window.scrollX, cy = r.top + r.height / 2 + window.scrollY;
        const free = agents.filter((a) => a.free() && (!team || !fight || a.team === team));
        const pool = free.filter((a) => a !== not).length ? free.filter((a) => a !== not) : free;
        let best = null, bd = Infinity;
        pool.forEach((a) => {
            const p = a.at(), d = Math.hypot(p[0] - cx, p[1] - cy);
            if (d < bd) {
                bd = d;
                best = a;
            }
        });
        if (best)
            best.job = job;
        else
            jobs.push(job);
    });
    function rework(target) {
        const el = targets.find((t) => t === target || t.contains(target));
        if (!el || stopped || claims.has(el) || !isBuilt(el))
            return false;
        const g = rush, off = () => stopped || g !== rush;   // skipped, or the page is to be built again
        claim(el, async () => {
            const a = await dispatch((b) => off() ? null : unbuild(b, el), el, null);
            if (off())
                return;
            await wait(700);                             // a short, noticeable pause with the element gone...
            await dispatch((b) => off() ? null : build(b, el), el, a, "defend");   // ...then someone else builds it back (in a fight, only a defender)
        });
        return true;
    }
    // Work a page has going for whoever comes free, offered to each cursor between jobs (see hire(), below)
    const openings = [];
    const opening = (a) => {
        const o = openings.find((q) => !q.taken.has(a) && (!q.who || q.who(a, agents.indexOf(a))));
        if (!o)
            return null;
        o.taken.add(a);
        if (!o.all)
            openings.splice(openings.indexOf(o), 1);
        return { run: o.run };
    };
    // Does a job: from here until it's finished, the cursor isn't free
    const perform = async (a, job) => {
        a.job = job;
        job.begun = true;
        const res = await job.run(a);
        a.job = null;
        return res;
    };
    /* ---------------- scheduling ---------------- */
    const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            if (!e.isIntersecting)
                return;
            io.unobserve(e.target);
            if (!isBuilt(e.target))   // etis-good patch: not if skip() already showed it
                queue.push(e.target);
        });
        // Call in reinforcements for a long backlog, like a fast scroll
        while (!options.war && !options.puppet && queue.length > agents.length * 2 && agents.length < Math.max(maxCursors, crew)) {
            run(spawn(window.scrollX + rand(0, window.innerWidth), window.scrollY - 30));
        }
    }, { threshold: 0 });
    const take = () => {
        if (!queue.length)
            return null;
        // Nearest-to-top first, so the page builds top to bottom
        let best = -1;
        let bestTop = Infinity;
        queue.forEach((el, i) => {
            if (claims.has(el))
                return;                                  // etis-good patch: someone is still finishing with it
            const t = el.getBoundingClientRect().top;
            if (t < bestTop) {
                bestTop = t;
                best = i;
            }
        });
        return best < 0 ? null : queue.splice(best, 1)[0];
    };
    // Drift somewhere in view, but keep checking for work while drifting
    const wander = async (a) => {
        // etis-good patch: a custom idle behaviour, if given
        if (options.idle) {
            const t = options.idle(a, performance.now());
            setState(a, (t && t.state) || "idle");
            if (t) {
                a.idleUntil = 0;
                moveTo(a, t.x, t.y, t.ms);
                await wait(t.wait || 120);
                return;
            }
        }
        else
            setState(a, "idle");
        if (performance.now() >= a.idleUntil) {
            const d = rand(900, 1700);
            a.idleUntil = performance.now() + d;
            moveTo(a, window.scrollX + rand(40, window.innerWidth - 40), window.scrollY + rand(80, window.innerHeight - 40), d);
        }
        await wait(120);
    };
    async function run(a) {
        while (!stopped) {
            // etis-good patch: a puppet does what the page orders, and idles where the idle hook says
            if (options.puppet) {
                if (a.dead)
                    return;
                const job = a.job || opening(a);
                if (job)
                    await perform(a, job);
                else
                    await wander(a);
                continue;
            }
            // etis-good patch: in a war, each unit fights for its team until it's deleted
            if (options.war) {
                if (a.dead || a.extra)
                    return;
                if (warPaused) {
                    await wait(150);
                    continue;
                }
                const did = await perform(a, { run: warTurn });
                if (a.dead)
                    return;
                if (!did)
                    await wander(a);
                continue;
            }
            // etis-good patch: a rework job handed to this cursor (or waiting for anyone) comes first
            if (a.leaving && !a.job)
                return leave(a);
            const job = a.job || jobs.shift() || opening(a);
            if (job) {
                a.idleUntil = 0;
                await perform(a, job);
                continue;
            }
            // etis-good patch: in a fight, attackers attack (and never build); defenders defend before anything else
            if (fight && a.team === "attack" && !warPaused) {
                const did = await perform(a, { run: attack });
                if (!did)
                    await wander(a);
                continue;
            }
            if (fight && a.team === "defend" && !warPaused) {
                const did = await perform(a, { run: defend });
                if (did)
                    continue;
            }
            // etis-good patch: pause(true) also holds an ordinary swarm: nothing new is started (builds under way
            // finish, and jobs given with act() still run) until pause(false). The home page uses it while the
            // figures carry its pieces to a new layout.
            const el = warPaused ? null : take();
            if (el) {
                a.idleUntil = 0;
                await perform(a, { run: () => build(a, el) });
            }
            else
                await wander(a);
        }
    }
    /* ---------------- teardown ---------------- */
    // etis-good patch: Escape skips the intro, but not in a war or a puppet show (Esc means something else there)
    const onKey = (e) => e.key === "Escape" && !options.war && !options.puppet && skip();
    window.addEventListener("keydown", onKey);
    function destroy() {
        if (stopped)
            return;
        skip();
        stopped = true;
        window.removeEventListener("scroll", syncScroll);
        window.removeEventListener("keydown", onKey);
        layer.remove();
    }
    /* ---------------- the plan ---------------- */
    // etis-good patch: drops whatever is going on with the plan as it was: nothing waiting, and builds and teardowns
    // under way stop where they are
    function drop() {
        rush++;
        io.disconnect();
        queue.length = fallen.length = 0;
    }
    // Everything appears at once. The figures stay, and carry on with whatever they do when there's nothing to build.
    function skip() {
        drop();
        targets.forEach((el) => reveal(el));
        document.querySelectorAll(".swarm-intro-caret").forEach((c) => c.remove());
    }
    let running = false;                                 // the badge (if any) is done with, and the figures are at work
    function plan(how) {
        if (stopped)
            return;
        if (how && "type" in how)
            type = how.type;
        drop();
        targets = collect();
        unseen = new Set(targets);
        targets.forEach((el) => setPiece(el, { built: false }));
        showSkip();
        if (running)
            targets.forEach((el) => io.observe(el));
    }
    /* ---------------- the figures ---------------- */
    let crew = (_b = options.cursors) !== null && _b !== void 0 ? _b : (narrow ? 8 : 14);   // how many were asked for (a long backlog can bring more)
    // Cursors fly in from the edges
    function enter(i) {
        const edge = i % 4;
        const x = window.scrollX + (edge === 1 ? window.innerWidth + 20 : edge === 3 ? -20 : rand(0, window.innerWidth));
        const y = window.scrollY + (edge === 0 ? -20 : edge === 2 ? window.innerHeight + 20 : rand(0, window.innerHeight));
        return spawn(x, y);
    }
    // etis-good patch: ...and leave by the nearer side. One that's told to go in the middle of a job finishes it first.
    async function leave(a) {
        if (a.dead)
            return;
        a.dead = true;
        setState(a, "leaving");
        const x = a.at()[0] - window.scrollX;
        await moveTo(a, window.scrollX + (x < window.innerWidth / 2 ? -40 : window.innerWidth + 40), a.at()[1]);
        a.el.remove();
    }
    function resize(n) {
        crew = n;
        while (agents.length < n) {
            const a = enter(agents.length);
            if (running)
                run(a);
        }
        while (agents.length > n) {
            // in a fight the teams stay even (the defence gets the odd one); whoever is free goes before whoever is busy
            const attackers = agents.filter((a) => a.team === "attack").length;
            const team = attackers > Math.floor((agents.length - 1) / 2) ? "attack" : "defend";
            const pool = fight ? agents.filter((a) => a.team === team) : agents;
            const a = pool.slice().reverse().find((b) => b.free()) || pool[pool.length - 1];
            agents.splice(agents.indexOf(a), 1);
            const idle = a.free();
            a.leaving = true;
            if (idle)
                leave(a);
        }
    }
    // etis-good patch: half the swarm turns on the page, or everyone makes peace and what had fallen is built again
    function sides(on) {
        fight = !!on;
        agents.forEach((a, i) => {
            if (fight)
                a.el.dataset.team = a.team = i % 2 ? "attack" : "defend";
            else {
                delete a.team;
                delete a.el.dataset.team;
            }
        });
        if (!fight)
            fallen.splice(0).forEach((el) => io.observe(el));
    }
    /* ---------------- intro ---------------- */
    plan();
    unhidePage();
    (async () => {
        var _b;
        for (let i = 0; i < crew; i++)
            enter(i);
        const cx = window.scrollX + window.innerWidth / 2;
        const cy = window.scrollY + window.innerHeight / 2;
        // ...and swarm around a logo badge in the middle of the blank page
        if (options.logo !== false) {
            const logo = document.createElement("div");
            logo.className = "swarm-intro-logo";
            logo.textContent = (_b = options.logo) !== null && _b !== void 0 ? _b : "";
            logo.style.cssText = `left:${cx}px;top:${cy}px`;
            world.appendChild(logo);
            for (let round = 0; round < 3 && !stopped; round++) {
                agents.forEach((a, i) => {
                    const angle = (i / agents.length) * Math.PI * 2 + round * 1.3 + rand(-0.4, 0.4);
                    const rad = rand(48, 110);
                    moveTo(a, cx + Math.cos(angle) * rad, cy + Math.sin(angle) * rad, rand(540, 780) * pace);
                });
                await wait(720 * pace);
            }
            logo.classList.add("is-done");
            setTimeout(() => logo.remove(), 400);
        }
        if (stopped)
            return;
        running = true;
        targets.forEach((el) => io.observe(el));
        agents.forEach(run);
    })();
    return {
        skip,
        plan,
        resize,
        sides,
        rework,
        add,
        units: () => agents.filter((a) => !a.extra),
        order: (a, el, how) => {
            if (!a.free() || claims.has(el))
                return false;
            claims.add(el);
            a.job = { piece: el, run: (b) => (how === "unbuild" ? unbuild : build)(b, el).finally(() => claims.delete(el)) };
            return true;
        },
        busy: (el) => claims.has(el),                    // is a cursor working on this piece, or on its way to it?
        remove: (a) => { if (!a.dead) kill(a); },
        // a custom job for a free puppet: fn(agent, moveTo, wait) runs as its next job (e.g. a dash out and back).
        // etis-good patch: it works in an ordinary swarm too, where the job comes before any building.
        act: (a, fn) => {
            if (!a.free())
                return false;
            a.job = { run: (b) => fn(b, moveTo, wait) };
            return true;
        },
        // etis-good patch: a job for whoever is free, now or as soon as they are: fn(agent, moveTo, wait), as for act().
        // One cursor takes it, or with all: true every cursor does, once each; who(agent, i) can say which may.
        // withdraw() on what this returns ends the offer, and is true if nobody had taken it up.
        hire: (fn, how) => {
            const o = { run: (b) => fn(b, moveTo, wait), who: how && how.who, all: !!(how && how.all), taken: new Set() };
            openings.push(o);
            return { withdraw: () => {
                const i = openings.indexOf(o);
                if (i >= 0)
                    openings.splice(i, 1);
                return !o.taken.size;
            } };
        },
        // etis-good patch: a promise for when no build or teardown is under way (at once, if none is)
        settled: () => new Promise((r) => underWay.size ? whenSettled.push(r) : r()),
        pause: (v) => { warPaused = !!v; },
        wipe,
        form,
        clear: clearAll,
        destroy,
    };
}


window.swarmIntro = swarmIntro;
window.swarmIntro.at = at;
Object.assign(window.swarmIntro, { piece, isBuilt, setPiece, allBuilt, work });
window.swarmIntroPreload = preloadScript;
})();
