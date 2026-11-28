/* The town: real painted sprites placed on the mock-v7 layout (scoping brief §2b).
   Each building sprite carries its slab tips (from tools/prep_sprites.py): it is scaled so tip-to-tip width matches
   its lot's (w + d) * TW/2 and its bottom tip sits on the lot's front corner. Everything stands on shared ground
   tiles drawn here. Day/dusk/night: an SVG colour-matrix on the painting + a separate lights image. */
(function () {
const M = window.MANIFEST, B = M.buildings, PC = Object.assign(M.pieces, window.VILLAGER_PC || {}), G = M.ground;   // + Moonpetal's villagers (tools/villagers.py)
const NS = "http://www.w3.org/2000/svg", XL = "http://www.w3.org/1999/xlink";
const TW = 58, TH = 29, OX = 430, OY = 150;
const P = (x, y, z = 0) => [OX + (x - y) * TW / 2, OY + (x + y) * TH / 2 - z];
const pts = a => a.map(p => p.join(",")).join(" ");
const el = (t, a = {}, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
const rnd = i => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let PAUSED = false;   // true while the town is off screen or the tab is hidden: every loop skips its work (see "pause when unseen")
let townReady; const READY = new Promise(r => townReady = r);   // resolves when the loading cover lifts: extras load after that
const svg = document.getElementById("town");
{ const v = new URLSearchParams(location.search).get("view"); if (v) svg.setAttribute("viewBox", v.split(",").join(" ")); }   // ?view=x,y,w,h zooms (previews)

/* ---------- defs: relight filters, glow, outline, ground patterns ---------- */
const defs = el("defs", {}, svg);
const mtx = (id, v) => { const f = el("filter", { id, "color-interpolation-filters": "sRGB" }, defs); el("feColorMatrix", { type: "matrix", values: v }, f); };
mtx("dusk", ".92 .04 0 0 .02  .02 .74 .04 0 0  .02 .04 .74 0 .03  0 0 0 1 0");
mtx("night", ".36 .04 .02 0 .01  .03 .38 .05 0 .02  .05 .08 .55 0 .07  0 0 0 1 0");
mtx("sepia", ".62 .32 .08 0 .03  .52 .38 .07 0 .02  .40 .32 .16 0 .01  0 0 0 1 0");
mtx("sepia-dusk", ".58 .3 .07 0 .03  .4 .3 .06 0 .01  .3 .24 .14 0 .02  0 0 0 1 0");
mtx("sepia-night", ".24 .12 .03 0 .01  .2 .14 .04 0 .02  .18 .15 .12 0 .06  0 0 0 1 0");
// the live relight: ONE filter for the town and one for the old town, whose matrix slides between times (no filter swaps)
const TOD = {
  day: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
  dusk: ".92 .04 0 0 .02  .02 .74 .04 0 0  .02 .04 .74 0 .03  0 0 0 1 0",
  night: ".36 .04 .02 0 .01  .03 .38 .05 0 .02  .05 .08 .55 0 .07  0 0 0 1 0",
};
const TOD_OLD = { day: ".62 .32 .08 0 .03  .52 .38 .07 0 .02  .40 .32 .16 0 .01  0 0 0 1 0",
  dusk: ".58 .3 .07 0 .03  .4 .3 .06 0 .01  .3 .24 .14 0 .02  0 0 0 1 0", night: ".24 .12 .03 0 .01  .2 .14 .04 0 .02  .18 .15 .12 0 .06  0 0 0 1 0" };
for (const T of [TOD, TOD_OLD]) for (const k in T) if (typeof T[k] === "string") T[k] = T[k].trim().split(/\s+/).map(Number);

for (const [id, a, b] of [["glow", 2.2, 7], ["glow-soft", 1.5, 4]]) {
  const f = el("filter", { id, x: "-30%", y: "-30%", width: "160%", height: "160%" }, defs);
  el("feGaussianBlur", { in: "SourceGraphic", stdDeviation: b, result: "b2" }, f);
  el("feGaussianBlur", { in: "SourceGraphic", stdDeviation: a, result: "b1" }, f);
  const m = el("feMerge", {}, f); for (const n of ["b2", "b1", "SourceGraphic"]) el("feMergeNode", { in: n }, m);
}
{ const f = el("filter", { id: "outline", x: "-10%", y: "-10%", width: "120%", height: "120%" }, defs);
  el("feMorphology", { in: "SourceAlpha", operator: "dilate", radius: 2.2, result: "d" }, f);
  el("feFlood", { "flood-color": "#fffdf6", result: "c" }, f);
  el("feComposite", { in: "c", in2: "d", operator: "in", result: "o" }, f);
  const m = el("feMerge", {}, f); el("feMergeNode", { in: "o" }, m); el("feMergeNode", { in: "SourceGraphic" }, m); }
{ const f = el("filter", { id: "neon", x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs);
  el("feGaussianBlur", { stdDeviation: 1.6, result: "b" }, f);
  const m = el("feMerge", {}, f); el("feMergeNode", { in: "b" }, m); el("feMergeNode", { in: "SourceGraphic" }, m); }
const TILE = { sidewalk: [1.6, 1.6], road: [3, 3], cobble: [1.6, 1.6], lawn: [2, 2], plaza: [1.3, 0.81], water: [4, 4] };   // plaza keeps its brick proportions
for (const [k, href] of Object.entries(G)) {
  const [tw, th] = TILE[k] || [2, 2];
  const p = el("pattern", { id: "g-" + k, patternUnits: "userSpaceOnUse", width: tw, height: th,
    patternTransform: `matrix(${TW / 2} ${TH / 2} ${-TW / 2} ${TH / 2} ${OX} ${OY})` }, defs);
  el("image", { href, width: tw, height: th, preserveAspectRatio: "none" }, p);
}

/* ---------- ground style options (?ground=painted|slab|tactile|flat), drawn in tile units ---------- */
const GSTYLE = new URLSearchParams(location.search).get("ground") || "slab";
function pat(id, w, h, draw) {
  const old = defs.querySelector("#" + id); if (old) old.remove();
  const p = el("pattern", { id, patternUnits: "userSpaceOnUse", width: w, height: h,
    patternTransform: `matrix(${TW / 2} ${TH / 2} ${-TW / 2} ${TH / 2} ${OX} ${OY})` }, defs);
  draw((x, y, rw, rh, fill, o = 1) => el("rect", { x, y, width: rw, height: rh, fill, opacity: o }, p));
}
function grid(id, cell, n, tones, joint, jw) {          // n x n cells of `cell` size, shuffled tones, thin joints
  pat(id, cell * n, cell * n, r => {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) r(i * cell, j * cell, cell, cell, tones[(i * 7 + j * 3 + i * j) % tones.length]);
    for (let i = 0; i < n; i++) { r(i * cell, 0, jw, cell * n, joint); r(0, i * cell, cell * n, jw, joint); }
  });
}
function bond(id, bw, bh, rows, cols, tones, joint, jw) {   // running bond (offset rows)
  pat(id, bw * cols, bh * rows, r => {
    for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
      const x = i * bw + (j % 2 ? bw / 2 : 0);
      r(x, j * bh, bw, bh, tones[((i * 5 + j * 3 + 11) % tones.length + tones.length) % tones.length]);
      r(x, j * bh, jw, bh, joint);
    }
    for (let j = 0; j < rows; j++) r(0, j * bh, bw * cols, jw, joint);
  });
}
if (GSTYLE === "slab") {          // modern Tokyo concrete: big pale slabs, small grey sidewalk squares
  grid("g-plaza", 1.0, 4, ["#dcd8d0", "#d6d2c9", "#e1ddd5", "#d9d4cb"], "#c3beb4", .03);
  grid("g-sidewalk", .4, 5, ["#c9c6c0", "#c4c1bb", "#cecbc5"], "#aeaaa3", .025);
} else if (GSTYLE === "tactile") { // warm stone plaza, grey sidewalks with the yellow tactile strip (very Japanese)
  bond("g-plaza", 1.0, .5, 4, 4, ["#e6d6bf", "#e0cfb6", "#ebdcc6", "#dccab0"], "#cbb79b", .03);
  grid("g-sidewalk", .33, 6, ["#cbc8c2", "#c6c3bd", "#d0cdc7"], "#b0aca5", .02);
} else if (GSTYLE === "flat") {    // illustrative: near-flat colour, faint joints, lets the buildings carry the detail
  grid("g-plaza", 2.0, 2, ["#e7e1d6", "#e4ded3"], "#d9d2c6", .025);
  grid("g-sidewalk", .5, 4, ["#d3cec5"], "#c4beb4", .02);
  pat("g-road", 1, 1, r => r(0, 0, 1, 1, "#7f8794"));
}

/* ---------- the plan (tile units; 1 floor ≈ 38 px, so 1 tile ≈ 4 m) ----------
   Main street: road y 6.0–8.6, sidewalks y 5.0–6.0 and 8.6–9.6. Cross street: road x 8.0–10.2, sidewalks x 7.4–8.0
   and 10.2–10.8. Shops stand shoulder to shoulder on the sidewalks' back edges; everything else is plaza. */
const LOTS = {
  "language-tutor": [0, 2, 2.5, 3], "sweet-stack": [2.5, 2, 2.4, 3], moonpetal: [4.9, 2, 2.5, 3],
  templated: [10.8, 2, 2.8, 3], murmur: [13.6, 2, 2.0, 3], emberling: [15.6, 2, 2.3, 3], "lofi-night": [17.9, 2, 2.2, 3],
  "cozy-coven": [0, 9.6, 2.4, 2.8], "moonlit-botica": [2.4, 9.6, 2.4, 2.8],
  career: [10.8, 9.6, 2.4, 2.8], "desktop-pet": [13.2, 9.6, 2.2, 2.8],
  "personal-agent": [10.9, -1.6, 2.2, 2.2],
};
const BOX = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });

/* ---------- ground ---------- */
const ground = el("g", { class: "groundL" }, svg);
const quad = (x0, y0, x1, y1, fill, o = 1) => el("polygon", { points: pts([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)]), fill, opacity: o }, ground);
/* ---------- the bay: caustic water (Kaye's pick, 2026-11-25: the white-network reference, animated) ---------- */
const QS = new URLSearchParams(location.search);
const EDGE = QS.get("edge") || "wall";
const SHORE = -6, inBay = i => [-6 + rnd(i * 7 + 1) * 26, SHORE - .7 - rnd(i * 11 + 2) * 12];   // spots on the visible water
const WATER_PLANTS = [["props-water-0", 4.3, -9.9, 34], ["props-water-1", 10.6, -8.6, 20], ["props-water-2", 2.4, -9.8, 36],
  ["props-water-3", 9.3, -10.5, 38], ["props-water-4", 7.0, -10.4, 30], ["props-water-5", 6.1, -12.7, 38], ["props-water-6", 5.4, -7.6, 46]];
const bay = el("g", { class: "bay" }, ground);
const fx = el("g", { class: "bayfx" });                                  // white reflections ride above the water, under everything else
/* ---------- dusk effects (?dusk= any of stagger, golden, sunpath; default all; ?dusk=none for none) ---------- */
/* dusk effects (Kaye's pick, 2026-11-25): the sun's path on the water and a golden wash; the one-by-one light stagger was
   dropped 2026-11-27 (its staggered fades caused the time-switch flashing) */
{                                               // the low sun's path: a soft warm column + bright glints in it
  const sp = el("g", { class: "sunpath" }, fx), [cx, top] = P(1.5, -13.5), [, bot] = P(1.5, SHORE - .4);
  const gr = el("linearGradient", { id: "sunpathG", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  for (const [o, a] of [[0, 0], [.25, .4], [1, .18]]) el("stop", { offset: o, "stop-color": "#ffcf8a", "stop-opacity": a }, gr);
  const slant = .15, half = y => 5 + (y - top) * .2;
  el("polygon", { points: [[cx - half(top), top], [cx + half(top), top], [cx + slant * (bot - top) + half(bot), bot], [cx + slant * (bot - top) - half(bot), bot]].map(p => p.join(",")).join(" "),
    fill: "url(#sunpathG)", filter: "url(#soft)" }, sp);
  let n = 0;
  for (let i = 0; i < 4000 && n < 110; i++) {
    const sy = top + rnd(i * 5 + 502) * (bot - top), w = half(sy), sx = cx + slant * (sy - top) + (rnd(i * 3 + 501) * 2 - 1) * w;
    const k = 1 - Math.abs(sx - cx - slant * (sy - top)) / w;            // brighter and longer in the middle of the path
    if (rnd(i * 17 + 5) > .25 + .75 * k) continue;
    const e = el("ellipse", { cx: sx.toFixed(1), cy: sy.toFixed(1), rx: (1.5 + k * 5 * (.5 + rnd(i * 7))).toFixed(1), ry: .8, fill: k > .55 ? "#fff3dc" : "#ffcf8a" }, sp);
    e.style.animationDelay = (-rnd(i * 13) * 2.6).toFixed(2) + "s"; n++;
  }
}
{
  const far = pts([P(-60, -60), P(80, -60), P(80, 80), P(-60, 80)]);
  el("polygon", { points: far, fill: "#6db6b6" }, bay);
  {                                                                      // 24 looping frames from tools/water_frames.py, crossfaded
    const N = 24, STEP = 300, T = 6, src = i => `art/water/water-${String(i % N).padStart(2, "0")}.webp`;
    const mk = id => { const p = el("pattern", { id, patternUnits: "userSpaceOnUse", width: T, height: T,
      patternTransform: `matrix(${TW / 2} ${TH / 2} ${-TW / 2} ${TH / 2} ${OX} ${OY})` }, defs);
      return el("image", { href: src(0), width: T, height: T, preserveAspectRatio: "none" }, p); };
    const ia = mk("w-a"), ib = mk("w-b");
    const cg = el("g", { opacity: .62 }, bay);                          // see-through over the plain bay colour
    el("polygon", { points: far, fill: "url(#w-a)" }, cg);
    const top = el("polygon", { points: far, fill: "url(#w-b)", opacity: 0 }, cg);
    if (!reduce) READY.then(() => Promise.all(Array.from({ length: N }, (_, i) => preload(src(i))))).then(() => {   // after the cover lifts: decode all 24 frames, then start, so a swap never shows a missing frame
      let cur = -1;
      let lastW = 0;
      const tick = now => {
        requestAnimationFrame(tick);
        if (PAUSED || now - lastW < 66) return; lastW = now;             // ~15 fps: each update re-draws the whole bay, and slow water looks the same
        const t = now / STEP, i = Math.floor(t) % N;
        if (i !== cur) { cur = i; ia.setAttribute("href", src(i)); ib.setAttribute("href", src(i + 1)); }
        top.setAttribute("opacity", (t % 1).toFixed(2));
      };
      requestAnimationFrame(tick);
    });
  }
  ground.appendChild(fx);
}
quad(-16, -6, 26, 24, "url(#g-plaza)");
if (GSTYLE === "painted") quad(-16, -6, 26, 24, "#e9e2d8", .42);
quad(-0.6, 5.0, 26, 9.6, "url(#g-sidewalk)");                    // main-street sidewalks
quad(7.4, -0.4, 10.8, 24, "url(#g-sidewalk)");                   // cross-street sidewalks
quad(-0.6, 6.0, 26, 8.6, "url(#g-road)");                        // roads
quad(8.0, -0.4, 10.2, 24, "url(#g-road)");
quad(-16, 5.9, -0.6, 8.7, "url(#g-cobble)");                     // the old town lane: road-width, houses right on it
// (the park lawn is the fountain art's own lawn, mapped onto the lot below)

/* soft shadows: one blurred layer on the ground, under every sprite; light from the left, so shadows fall right/back */
{ const f = el("filter", { id: "soft", x: "-40%", y: "-40%", width: "180%", height: "180%" }, defs); el("feGaussianBlur", { stdDeviation: 2.2 }, f); }
{ const f = el("filter", { id: "soft-s", x: "-60%", y: "-60%", width: "220%", height: "220%" }, defs); el("feGaussianBlur", { stdDeviation: 1.3 }, f); }   // per shape: on the whole group Chrome dropped it
/* ---------- shadows (Kaye approved the plan, 2026-11-25) ----------
   One sun for everything. Cast shadows are drawn SOLID into one layer and faded as a whole, so every shadow is the
   same darkness and overlaps never double. Props and trees cast their own silhouette (the sprite, blackened and
   projected onto the ground); buildings cast their box. A second layer holds thin contact shadows where things touch
   the ground. The sun moves with the time of day: short at midday, long and soft at dusk, gone at night (lamp pools). */
const SUN = { day: { a: .55, b: .1 }, dusk: { a: 1.35, b: .16 }, night: { a: .55, b: .1 } };   // shadows fall to the right, beside things (light from the left, as painted)
let sun = SUN.day;
el("rect", { class: "gtint", x: -3000, y: -3000, width: 7000, height: 7000 }, svg);   // the ground's time-of-day tint (one sheet, no filter)
const poolG = el("g", { class: "pools" }, svg);
const shadowG = el("g", { class: "shadows" }, svg);
const aoG = el("g", { class: "contact" }, svg);
const vehG = el("g", { class: "vshadow" }, svg);   // vehicles: dark footprints under the body
{ const rg = el("radialGradient", { id: "pool" }, defs);
  for (const [o, c, a] of [[0, "#ffd79a", .7], [.55, "#ffc57a", .28], [1, "#ffc57a", 0]]) el("stop", { offset: o, "stop-color": c, "stop-opacity": a }, rg); }
{ const f = el("filter", { id: "sil", x: "-20%", y: "-20%", width: "140%", height: "140%", "color-interpolation-filters": "sRGB" }, defs);
  el("feColorMatrix", { type: "matrix", values: "0 0 0 0 .14  0 0 0 0 .11  0 0 0 0 .19  0 0 0 1 0" }, f);
  el("feGaussianBlur", { stdDeviation: 5 }, f); }
const CAST_SIL = false;     // Kaye 2026-11-27: no projected silhouettes (too harsh); box, contact and cloud shadows stay
const projShadows = [];      // { node, img, ax, ay, m }   m = the movable it belongs to (or null)
const boxShadows = [];       // { node, gx, gy, w, d, h }
function projMatrix(ps) {    // project the silhouette about its (moved) base point onto the ground, away from the sun
  const o = ps.m ? (moves[ps.m.key] || {}) : {}, k = o.k || 1, kx = o.f ? -k : k;
  const [tx, ty] = ps.m ? P(ps.m.gx + (o.dx || 0), ps.m.gy + (o.dy || 0)) : [ps.ax, ps.ay];
  const { a, b } = sun;
  return [kx, 0, -a * k, b * k, tx - kx * ps.ax + a * k * ps.ay, ty - b * k * ps.ay].map(n => +n.toFixed(4)).join(" ");
}
function castSilhouette(href, W, H, spriteTf, ax, ay) {
  const node = el("g", { class: "sil" }, shadowG), img = el("g", { transform: spriteTf }, node);
  el("image", { href: href.replace(/\.webp$/, "@sil.webp"), width: W, height: H, preserveAspectRatio: "none" }, img);
  const ps = { node, img, ax, ay, m: null }; node._ps = ps; projShadows.push(ps);
  node.setAttribute("transform", `matrix(${projMatrix(ps)})`);
  return node;
}
/* vehicles sit on a dark footprint (the ground under the body) plus darker wheel blobs, measured on the art
   in sprite pixels and mapped like the sprite, so they follow its mirror and scale. Ground corners are
   [far-front, near-front, near-rear, far-rear], then the wheel contacts. */
const VFOOT = {
  "props-vehicles-0": { poly: [[6, 124], [82, 164], [200, 104], [124, 65]], wheels: [[100, 155], [176, 112]] },
  "props-vehicles-1": { poly: [[6, 126], [84, 162], [184, 110], [110, 72]], wheels: [[86, 154], [166, 110]] },
  "props-vehicles-4": { poly: [[4, 170], [90, 207], [186, 158], [102, 119]], wheels: [[86, 200], [160, 156]] },
  "props-vehicles-2": { poly: [[2, 140], [86, 184], [194, 128], [110, 86]], wheels: [[98, 172], [170, 128]] },   // not placed; for the editor
  "props-vehicles-3": { poly: [[4, 143], [14, 153], [118, 102], [106, 93]], wheels: [[19, 148], [104, 104]], wr: 10 },
};
function vehShadow(f, toWorld, s) {   // toWorld maps sprite px to the ground; s = sprite scale
  const node = el("g", {}, vehG), wr = (f.wr || 17) * s;
  el("polygon", { points: pts(f.poly.map(toWorld)), fill: "#1e1828", "fill-opacity": .85, filter: "url(#soft-s)" }, node);
  for (const w of f.wheels) { const [cx, cy] = toWorld(w); el("ellipse", { cx, cy, rx: wr, ry: wr * .5, fill: "#140f1c", filter: "url(#soft-s)" }, node); }
  return node;
}
function contact(cx, cy, rx) { return el("ellipse", { cx, cy, rx, ry: rx * .32, fill: "#1e1828", filter: "url(#soft-s)" }, aoG); }
function boxPoints(sh) {
  const { a, b } = sun, h = sh.h, Lx = (a * h / (TW / 2) - b * h / (TH / 2)) / 2, Ly = (-b * h / (TH / 2) - a * h / (TW / 2)) / 2;
  const c = [[sh.gx, sh.gy], [sh.gx + sh.w, sh.gy], [sh.gx + sh.w, sh.gy + sh.d], [sh.gx, sh.gy + sh.d]];
  return pts(hull(c.concat(c.map(([x, y]) => [x + Lx, y + Ly])).map(([x, y]) => P(x, y))));
}
function setSun(t) {
  sun = SUN[t] || SUN.day;
  for (const sh of boxShadows) sh.node.setAttribute("points", boxPoints(sh));
  for (const ps of projShadows) ps.node.setAttribute("transform", `matrix(${projMatrix(ps)})`);
}
function hull(ps) {
  ps = ps.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of ps) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of ps.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function castShadow(gx, gy, w, d, hpx) {             // a building's box shadow, re-aimed by setSun
  const sh = { gx, gy, w, d, h: hpx * .9 };
  sh.node = el("polygon", { points: boxPoints(sh), fill: "#241c30", filter: "url(#soft)" }, shadowG); boxShadows.push(sh);
  const e = .07, band = [[gx - e, gy + d], [gx + w, gy + d], [gx + w, gy - e], [gx + w + e, gy - e], [gx + w + e, gy + d + e], [gx - e, gy + d + e]];
  el("polygon", { points: pts(band.map(([x, y]) => P(x, y))), fill: "#1e1828", filter: "url(#soft-s)" }, aoG);   // contact along the front walls
  return sh.node;
}
function castShadowOld(gx, gy, w, d, hpx, o = .3) {   // starts at the building's base: back and right edges only
  const L = Math.min(1.1, hpx * .0045), dx = L * .45, dy = -L * .9;   // short: it starts at the base and stays close   // light from the front-left, a little high
  const c = [[gx, gy], [gx + w, gy], [gx + w, gy + d]];                 // back-left, back-right, front-right corners
  const ps = c.concat(c.map(([x, y]) => [x + dx, y + dy])).map(([x, y]) => P(x, y));
  return el("polygon", { points: pts(hull(ps)), fill: "#241c30", opacity: o, filter: "url(#soft)" }, shadowG);

}
const curb = "#8a847b";
quad(-0.6, 5.96, 8.0, 6.04, curb, .7); quad(10.2, 5.96, 26, 6.04, curb, .7);
quad(-0.6, 8.56, 8.0, 8.64, curb, .7); quad(10.2, 8.56, 26, 8.64, curb, .7);
quad(7.96, -0.4, 8.04, 6.0, curb, .7); quad(10.16, -0.4, 10.24, 6.0, curb, .7);
quad(7.96, 8.6, 8.04, 24, curb, .7); quad(10.16, 8.6, 10.24, 24, curb, .7);
for (const [y0, y1] of [[5.0, 5.04], [9.56, 9.6]]) { quad(-0.6, y0, 7.4, y1, "#a79f94", .5); quad(10.8, y0, 26, y1, "#a79f94", .5); }
if (GSTYLE === "tactile") for (const [y0, y1] of [[5.62, 5.78], [8.82, 8.98]]) { quad(-0.6, y0, 7.4, y1, "#f2c94c", .9); quad(10.8, y0, 26, y1, "#f2c94c", .9); }
for (let x = -0.2; x < 25; x += 1.1) if (x < 7.2 || x > 10.4) quad(x, 7.27, x + .55, 7.33, "#f2efe6", .8);   // lane dashes
for (let k = 0; k < 7; k++) { const x = 8.12 + k * .3; quad(x, 8.68, x + .14, 9.48, "#f4f1ea", .9); quad(x, 5.12, x + .14, 5.92, "#f4f1ea", .9); }   // crosswalks
for (let k = 0; k < 9; k++) { const y = 6.12 + k * .3; quad(6.95, y, 7.85, y + .14, "#f4f1ea", .9); }   // across the main street, so the agents can reach the park and market (Kaye, 2026-11-27)
for (let k = 0; k < 7; k++) { const y = 6.12 + k * .34; quad(7.48, y, 7.92, y + .16, "#f4f1ea", .9); quad(10.28, y, 10.72, y + .16, "#f4f1ea", .9); }

/* ---------- sprite placement: each item keeps its footprint for depth sorting ---------- */
const items = [];   // {box, node}
// the divide between city and water
if (EDGE === "rim") {                                                    // the first version: a flat stone rim
  quad(-16, SHORE - .16, 26, SHORE, "#b9b2a6"); quad(-16, SHORE - .3, 26, SHORE - .16, "#e9f5f2", .55);
} else {                                                                  // a stone seawall standing on the city side (+ a railing on the low one)
  const H = EDGE === "lowwall" ? 7 : 15, y0 = SHORE - .3, y1 = SHORE;
  for (let x = -16; x < 26; x++) {
    const g = el("g", { class: "dim" });
    el("polygon", { points: pts([P(x, y1, 0), P(x + 1, y1, 0), P(x + 1, y1, H), P(x, y1, H)]), fill: "#b3a793" }, g);            // face, toward the city
    for (const z of H > 10 ? [5, 10] : [3.5]) { const [a, b] = P(x, y1, z), [c, d] = P(x + 1, y1, z); el("line", { x1: a, y1: b, x2: c, y2: d, stroke: "#968a77", "stroke-width": .5 }, g); }
    for (const t of [0, .5]) { const k = (x % 2 ? .25 : 0) + t, [a, b] = P(x + k, y1, 0), [, d] = P(x + k, y1, H > 10 ? 5 : 3.5); el("line", { x1: a, y1: b, x2: a, y2: d, stroke: "#968a77", "stroke-width": .5 }, g); }
    el("polygon", { points: pts([P(x, y0, H), P(x + 1, y0, H), P(x + 1, y1, H), P(x, y1, H)]), fill: "#ddd4c4", stroke: "#a89c88", "stroke-width": .4 }, g);   // coping
    if (EDGE === "lowwall") {
      for (const px of [x, x + .5]) { const [a, b] = P(px, y1 - .12, H), [, d] = P(px, y1 - .12, H + 9); el("line", { x1: a, y1: b, x2: a, y2: d, stroke: "#6d7781", "stroke-width": .9 }, g); }
      const [a, b] = P(x, y1 - .12, H + 9), [c, d] = P(x + 1, y1 - .12, H + 9); el("line", { x1: a, y1: b, x2: c, y2: d, stroke: "#6d7781", "stroke-width": 1.1 }, g);
    }
    items.push({ box: BOX(x, y0, x + 1, y1), node: g });
  }
  quad(-16, SHORE, 26, SHORE + .12, "#8f877b", .35);                       // a soft line where the wall meets the paving
}
el("polygon", { points: pts([P(26, SHORE), P(26, 24), P(26, 24, -9), P(26, SHORE, -9)]), fill: "#a2998c" }, ground);
/* time of day is baked into images (tools/bake_tod.py): a switch swaps hrefs, never re-runs a filter */
const OLD_RE = /\/(old-(tea|sweets|inn|arch)|props-street-5)[._]/, todImgs = [];
const todFrames = [];   // every walk frame of the agents + villagers (bases): preloadTime decodes them all, not just the one on show
let TIME_NOW = "day";
const todHref = (base, t) => OLD_RE.test(base) ? base.replace(/\.webp$/, `@old-${t}.webp`) : t === "day" ? base : base.replace(/\.webp$/, `@${t}.webp`);
const DUSK_LIT = new Set(Object.values(MANIFEST.buildings).map(b => b.lightsDusk).filter(Boolean));
const litHref = (l, t) => { const d = l.replace(/_lights\.webp$/, "_lights_dusk.webp");   // dusk lights only some floors (a subset of night)
  return (t === "dusk" && DUSK_LIT.has(d) ? d : l).replace(/\.webp$/, "@glow.webp"); };
const decoded = new Map();
function preload(href, hi) {   // hi: a click is waiting on it (jumps the background preloads on a slow link)
  let i = decoded.get(href);
  if (!i) { i = new Image(); if (hi) i.fetchPriority = "high"; i.src = href; decoded.set(href, i); }   // kept alive
  /* decode() again on every call, not a cached promise: Chrome may drop decoded images it hasn't drawn lately, so a
     switch back to a look decoded long ago re-warms it first. A still-decoded image resolves at once. */
  return i.decode().catch(() => {});
}
function sprite(src, lights, cls) {
  const g = el("g", { class: "sp" + (cls ? " " + cls : "") });
  const im = el("image", { href: src, class: "dim", width: "100%", height: "100%" }, g); im.dataset.base = src; todImgs.push(im);
  if (TIME_NOW !== "day" || OLD_RE.test(src)) im.setAttribute("href", todHref(src, TIME_NOW));
  if (lights) {
    const li = el("image", { href: litHref(lights, TIME_NOW), class: "lit", width: "100%", height: "100%" }, g);
    li.dataset.lit = lights; todImgs.push(li);
  }
  return g;
}
function setSize(g, W, H) { for (const im of g.querySelectorAll("image")) { im.setAttribute("width", W); im.setAttribute("height", H); } }
/* ---------- movable extras (scenes, trees, lamps, vehicles, street furniture; never the buildings) ----------
   MOVES: key -> { dx, dy } grid offset in tiles + k scale. Set live with ?edit=1, then paste the values here. */
const MOVES = {   // Kaye's edits, latest 2026-11-27
  "scene-flowers": { dx: -18.75, dy: -14.75 },
  "tree@16.6,13.4": { dx: -4.5, dy: 1.5 },
  "scene-playground": { dx: -2.25, dy: 0.25 },
  "tree@7.6,17.2": { dx: 4.5, dy: -0.5 },
  "tree@7.7,19.8": { dx: -8.25, dy: -7.75 },
  "scene-station": { dx: 0, dy: 15.5, f: true },
  "scene-alley": { dx: -1.5, dy: 0.5 },
  "scene-market": { dx: 0.5, dy: 1 },
  "tree@-0.4,13.6": { dx: 0.25, dy: 0.5 },
  "tree@6.4,18.6": { dx: 0.5, dy: 1.25, del: true },
  "tree@5.6,16.6": { dx: 1.25, dy: 1.75 },
  "props-vehicles-4@4.4,8.25": { dx: -1.75, dy: -1.25, f: true },
  "props-vehicles-0@12.4,6.35": { dx: -2.5, dy: -2.25 },
  "add-mwvrixzv-0": { dx: 1.25, dy: 12.5 },
  "props-transit-7@7.55,9.35": { dx: 0, dy: -0.5 },
  "props-transit-7@7.55,9.75": { dx: 0, dy: -0.25 },
  "add-mwvrlsxm-1": { dx: -11.5, dy: -6, k: 0.7 },
  "add-mwvrm6vp-2": { dx: -11, dy: -6.5, k: 0.55 },
  "add-mwvrnsoh-4": { dx: -8.25, dy: -5.5, k: 0.75, f: false },
  "add-mwvrogpa-4": { dx: -9.5, dy: -5.75, f: true },
  "add-mwvrp0fp-6": { dx: -8, dy: -4.75 },
  "add-mwvrpj08-6": { dx: 12.75, dy: -8.5, k: 0.75, f: true },
  "props-vehicles-1@9.85,11.6": { dx: 0.25, dy: 5.75, f: true },
  "props-vehicles-3@15.2,5.4": { dx: -3.5, dy: -0.5, f: true },
  "props-street-0@16.75,5.4": { dx: -10, dy: 8.25, f: true },
  "villager-hedgehog-walkA@3.95,12.95": { dx: -0.25, dy: 0 },
  "villager-mouse-sit@3.39,14.93": { dx: 0.25, dy: 0.25 },
  "villager-bear-sit@6.1,12": { dx: 1, dy: 0 },
  "villager-fox-sit@4.95,11.05": { dx: 1.25, dy: -1.25, f: true },
  "villager-kitten-sleep@2.7,5.2": { dx: -0.5, dy: -0.5 },
  "villager-teaTortoise-sit@12.8,12.6": { dx: 0.25, dy: 0.25 },
};   // Kaye's final layout, 2026-11-24
const EDIT = new URLSearchParams(location.search).has("edit");
if (EDIT) document.documentElement.classList.add("editing");
let editSaved = null; if (EDIT) try { editSaved = JSON.parse(localStorage.getItem("town-edit")); } catch (e) { editSaved = null; }
const moves = Object.assign({}, MOVES, editSaved?.moves || {});
const NAMES = { "props-street": "street prop", "props-transit": "street furniture", "props-vehicles": "vehicle", "trees-autumn": "tree" };
const movables = {};
function placeMove(m) {
  const o = moves[m.key] || { dx: 0, dy: 0, k: 1 }, k = o.k || 1, dx = o.dx || 0, dy = o.dy || 0;
  const [ax, ay] = P(m.gx, m.gy), [tx, ty] = P(m.gx + dx, m.gy + dy);
  const tf = (dx || dy || k !== 1 || o.f) ? `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${o.f ? -k : k} ${k}) translate(${(-ax).toFixed(2)} ${(-ay).toFixed(2)})` : null;
  for (const n of [m.r.outer, ...m.r.shadows]) {
    if (n._ps) { n._ps.m = m; n.setAttribute("transform", `matrix(${projMatrix(n._ps)})`); }
    else tf ? n.setAttribute("transform", tf) : n.removeAttribute("transform");
    n.style.display = o.del ? "none" : "";
  }
  const b = m.box0; m.r.item.box = { x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy };
  if (m.r.label) m.r.label.setAttribute("transform", `translate(${(tx - ax).toFixed(2)} ${(ty - ay).toFixed(2)})`);
}
function movable(key, name, r, gx, gy) {
  const m = { key, name, r, gx, gy, box0: { ...r.item.box } };
  movables[key] = m; r.outer.dataset.mv = key; placeMove(m);
}
/* daytime window gleam: a soft diagonal band of light sweeps across a building's glass now and then (3 staggered timings) */
let gleamN = 0;
for (let k = 0; k < 3; k++) {
  const gr = el("linearGradient", { id: `gleamG${k}`, x1: 0, y1: 0, x2: 1, y2: .6 }, defs);
  for (const [o, c] of [[0, "#000"], [.34, "#000"], [.47, "#fff"], [.53, "#fff"], [.66, "#000"], [1, "#000"]]) el("stop", { offset: o, "stop-color": c }, gr);
  if (!reduce) el("animateTransform", { attributeName: "gradientTransform", type: "translate", values: "-1.2 0;1.2 0;1.2 0", keyTimes: "0;.11;1",
    dur: "28s", begin: `${-k * 9.3}s`, repeatCount: "indefinite" }, gr);
  const m = el("mask", { id: `gleam${k}`, maskContentUnits: "objectBoundingBox" }, defs);
  el("rect", { x: 0, y: 0, width: 1, height: 1, fill: `url(#gleamG${k})` }, m);
}
function building(id, [gx, gy, w, d], o = {}) {
  const b = B[id]; if (!b) { console.warn("missing", id); return null; }
  const [W, H] = b.size; let t = b.tips;
  if (o.mirror) t = { left: [W - t.right[0], t.right[1]], right: [W - t.left[0], t.left[1]], bottom: [W - t.bottom[0], t.bottom[1]] };
  const s = ((w + d) * TW / 2) / (t.right[0] - t.left[0]) * (o.k || 1);
  const [fx, fy] = P(gx + w, gy + d);
  const x = fx - t.bottom[0] * s, y = fy - t.bottom[1] * s;
  const outer = el("g", { class: o.cls || "" });
  const g = sprite(b.base, b.lights);
  if (b.glass) el("image", { href: b.glass, class: "gleam", mask: `url(#gleam${gleamN++ % 3})` }, g);   // daytime glint on the windows
  setSize(g, W, H);
  g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(4)})` + (o.mirror ? ` translate(${W} 0) scale(-1 1)` : ""));
  outer.appendChild(g);
  const item = { box: BOX(gx, gy, gx + w, gy + d), node: outer }; items.push(item);
  const shadows = o.noShadow ? [] : [castShadow(gx, gy, w, d, t.bottom[1] * s * .85 * (o.shadowK || 1))];
  const r = { outer, x, y, w: W * s, h: H * s, s, item, shadows };
  if (o.move) movable(o.move, o.moveName || id, r, gx + w / 2, gy + d / 2);
  return r;
}
function piece(id, gx, gy, o = {}) {
  const p = PC[id]; if (!p) { console.warn("missing", id); return null; }
  const [W, H] = p.size;
  const s = o.h ? o.h / H : (o.w || 40) / W;
  const [px, py] = P(gx, gy, o.z || 0);
  const sx = o.sx || 1, x = px - W * s * sx / 2, y = py - H * s * (o.anchorY || 1);
  const outer = el("g", { class: o.cls || "" });
  const g = sprite(p.base, p.lights);
  setSize(g, W, H);
  g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(s * sx).toFixed(4)} ${s.toFixed(4)})` + (o.mirror ? ` translate(${W} 0) scale(-1 1)` : ""));
  outer.appendChild(g);
  const r = o.r ?? .2;
  const shadows = [];
  if (!o.into && !o.z && !o.noCast && !id.startsWith("props-water")) {
    if (CAST_SIL) shadows.push(castSilhouette(p.base, W, H, g.getAttribute("transform"), px, py));
    if (VFOOT[id]) shadows.push(vehShadow(VFOOT[id], ([u, v]) => [x + (o.mirror ? W - u : u) * s * sx, y + v * s], s));
    else shadows.push(contact(px, py - 1, Math.max(2.5, W * s * sx * (o.footK || .34))));
  }
  let item = null;
  if (o.into) o.into.appendChild(outer);
  else { item = { box: o.box || BOX(gx - r, gy - r, gx + r, gy + r), node: outer }; items.push(item); }
  const res = { outer, g, x, y, w: W * s * sx, h: H * s, s, sx, W, H, item, shadows };
  if (item && !o.fixed) movable(o.move || `${id}@${gx},${gy}`, o.moveName || NAMES[id.replace(/-\d+$/, "")] || id, res, gx, gy);
  return res;
}

/* ---------- the clickable shops ---------- */
const shops = {};
for (const s of window.SHOPS) {
  const lot = LOTS[s.slug]; if (!lot) continue;
  const r = building(s.slug, lot, { cls: "shop" });
  if (!r) continue;
  r.outer.setAttribute("tabindex", 0); r.outer.setAttribute("role", "button"); r.outer.setAttribute("aria-label", `${s.name}: ${s.kind}`);
  r.outer.dataset.slug = s.slug;
  shops[s.slug] = { ...r, name: s.name };
}

/* ---------- scenery: the tower, one skyline row, the blocks at the ends ---------- */
building("tower", [7.9, -2.6, 2.4, 2.2]);
const MIX = ["fill-billboard", "fill-alley", "fill-konbini", "fill-karaoke", "fill-apartments", "fill-backblock", "fill-billboard", "fill-alley"];
let sd = 1;
for (let x = -4.5; x < 22; x += 2.5) if (x < 5.5 || x > 10.4) building(MIX[(sd++) % MIX.length], [x, -5.6, 2.3, 2.0], { mirror: rnd(sd * 3) > .5, cls: "far" });
building("fill-apartments", [20.1, 2, 2.3, 3], { mirror: true });
building("fill-parking", [15.4, 9.6, 2.0, 2.8]);
building("fill-alley", [17.4, 9.6, 2.4, 2.8], { mirror: true });
building("fill-konbini", [19.8, 9.6, 2.4, 2.8]);
building("fill-backblock", [-1, -1.6, 2.4, 2.2], { mirror: true });
building("fill-karaoke", [3.2, -1.6, 2.4, 2.2]);
building("fill-backblock", [14.2, -1.6, 2.4, 2.2]);

/* ---------- the old town (2013-2020): a sepia lane past the arch ---------- */
const OLDH = ["old-tea", "old-sweets", "old-inn"];
for (let i = 0; i < 6; i++) building(OLDH[i % 3], [-11.9 + i * 1.85, 3.3, 1.75, 2.6], { cls: "oldpart" });
for (let i = 0; i < 6; i++) building(OLDH[(i + 1) % 3], [-11.9 + i * 1.85, 8.7, 1.75, 2.4], { mirror: true, cls: "oldpart" });
// the arch straddles the lane: placed by its two post feet (measured on the art), one at each edge of the lane
const arch = (function () {
  const b = B["old-arch"], [W, H] = b.size, xa = -0.75;
  const f1 = [W - 75, 335], f2 = [W - 270, 405];                    // mirrored post feet (back, front)
  const t1 = P(xa, 5.95), t2 = P(xa, 8.65);
  const s = Math.hypot(t2[0] - t1[0], t2[1] - t1[1]) / Math.hypot(f2[0] - f1[0], f2[1] - f1[1]);
  const x = (t1[0] + t2[0]) / 2 - s * (f1[0] + f2[0]) / 2, y = (t1[1] + t2[1]) / 2 - s * (f1[1] + f2[1]) / 2;
  const outer = el("g", { class: "oldpart" }), g = sprite(b.base, b.lights);
  setSize(g, W, H);
  g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(4)}) translate(${W} 0) scale(-1 1)`);
  outer.appendChild(g); items.push({ box: BOX(xa - .3, 5.9, xa + .3, 8.7), node: outer });
  return { outer, x, y, w: W * s, h: H * s };
})();
for (const x of [-8.6, -5.0, -1.9]) for (const y of [6.05, 8.55]) piece("props-street-5", x, y, { h: 62, cls: "oldpart", fixed: true });
// the old town is one place: hovering any part of it highlights all of it; one keyboard stop (the arch)
const oldParts = items.filter(it => it.node.classList.contains("oldpart")).map(it => it.node);
for (const n of oldParts) {
  n.classList.add("oldtown", "shop"); n.dataset.slug = "archive";
  n.addEventListener("mouseenter", () => setOld(true));
  n.addEventListener("mouseleave", () => setOld(false));
}
function setOld(on) { oldParts.forEach(o => o.classList.toggle("hover", on)); if (typeof archSign !== "undefined" && archSign) archSign.classList.toggle("hot", on); const h = svg.querySelector(".oldhalo"); if (h) h.classList.toggle("on", on); }
arch.outer.setAttribute("tabindex", 0); arch.outer.setAttribute("role", "button"); arch.outer.setAttribute("aria-label", "The old town, 2013 to 2020: the original website");
arch.outer.addEventListener("focus", () => setOld(true));
arch.outer.addEventListener("blur", () => setOld(false));

/* ---------- park, trees, lamps, street furniture (sized to the ~38 px floor) ---------- */
let FOUNTAIN_IM = null;   // winter swaps its painted lawn for frost (setSeason)
// the fountain's painted lawn is drawn at ~1.4:1, not the town's 2:1: map its top/right/left corners onto the park lot
(function () {
  const f = PC["props-fountain-0"], [W, H] = f.size, D = f.diamond, x0 = 4.8, y0 = 9.6, x1 = 7.4, y1 = 12.4;
  const T = P(x0, y0), R = P(x1, y0), Lf = P(x0, y1);
  const u = [D.right[0] - D.top[0], D.right[1] - D.top[1]], v = [D.left[0] - D.top[0], D.left[1] - D.top[1]];
  const U = [R[0] - T[0], R[1] - T[1]], V = [Lf[0] - T[0], Lf[1] - T[1]], det = u[0] * v[1] - u[1] * v[0];
  const iu = [v[1] / det, -u[1] / det], iv = [-v[0] / det, u[0] / det];   // columns of inverse([u v])
  const a = U[0] * iu[0] + V[0] * iu[1], c = U[0] * iv[0] + V[0] * iv[1], b = U[1] * iu[0] + V[1] * iu[1], d = U[1] * iv[0] + V[1] * iv[1];
  const e = T[0] - (a * D.top[0] + c * D.top[1]), ff = T[1] - (b * D.top[0] + d * D.top[1]);
  const outer = el("g"), g = sprite(f.base); setSize(g, W, H); FOUNTAIN_IM = g.querySelector("image");
  g.setAttribute("transform", `matrix(${[a, b, c, d, e, ff].map(n => n.toFixed(4)).join(" ")})`);
  outer.appendChild(g); items.push({ box: BOX(x0, y0, x1, y1), node: outer, flat: true });
})();

const TREE_H = [104, 122, 82];   // big round, slim, small round
const TREE_SPOTS = [
  [16.6, 13.4, 1], [19.6, 13.3, 0], [-0.4, 13.6, 2],   // front plaza
  [-0.2, 0.6, 1], [2.6, 0.4, 0], [13.2, 0.6, 1], [17.6, 0.6, 0], [20.4, 0.8, 2],         // behind the back row
  [10.5, 3.6, 2],  // cross-street sidewalk
  [7.6, 17.2, 0], [6.4, 18.6, 2], [7.7, 19.8, 1], [5.6, 16.6, 2], [4.2, 17.6, 2],   // the bottom-left plaza (blank before), kept low so the market stays clear
];
const trees = TREE_SPOTS.map(([x, y, kind], i) => {
  const hgt = TREE_H[kind] * (.9 + rnd(i) * .2), mirror = rnd(i * 3) > .5;
  const r = piece(`trees-autumn-${kind}`, x, y, { h: hgt, r: .35, mirror, move: `tree@${x},${y}`, moveName: "tree" }); Object.assign(r, { kind, hgt, mirror, at: P(x, y) });
  return r;
});
for (const [x, y] of [[6.7, 5.85], [11.3, 5.85], [19.4, 5.85], [1.6, 8.75], [11.8, 8.75], [18.6, 8.75]]) {
  const r = piece("props-street-1", x, y, { h: 68, r: .1, mirror: y > 7 }), [cx, cy] = P(x, y);
  r.shadows.push(el("ellipse", { cx, cy, rx: 30, ry: 13, fill: "url(#pool)" }, poolG));   // the lamp's pool of light (dusk/night)
  if (movables[`props-street-1@${x},${y}`]) placeMove(movables[`props-street-1@${x},${y}`]);
}
const vend = piece("props-street-0", 16.75, 5.4, { w: 46, r: .3, mirror: true, shadow: 22, moveName: "résumé machine" });
vend.outer.classList.add("shop"); vend.outer.dataset.slug = "resume"; vend.outer.setAttribute("tabindex", 0); vend.outer.setAttribute("role", "button"); vend.outer.setAttribute("aria-label", "Résumé vending machine");
shops.resume = { ...vend, name: "Résumé" };
piece("props-street-0", 11.3, 9.9, { w: 38, mirror: true, r: .3 });
piece("props-street-7", 3.5, 5.3, { w: 20, r: .15 });
piece("props-street-7", 14.2, 9.9, { w: 20, mirror: true, r: .15 });
piece("props-street-8", 1.8, 9.85, { h: 20, r: .1 });
piece("props-street-2", 16.0, 13.0, { w: 26, r: .15 });

// y of the billboard screen's bottom edge at x (null if x is outside it)
function underBillboard(x) {
  const { BL, dx } = billboard.screen, t = (x - BL[0]) / dx[0];
  return t < 0 || t > 1 ? null : BL[1] + t * dx[1];
}

/* ---------- the empty spots: one painted scene per spot (Kaye: cohesive scenes, not scattered props) ---------- */
const SCENES = {
  "scene-market": [1.0, 12.9, 3.4, 2.4],      // front-left plaza: a night-market corner
  "scene-corner": [10.9, 12.9, 2.6, 2.2],     // front corner by the cross street: kōban + bus stop + bikes
  "scene-alley": [-6.6, -0.4, 2.8, 2.4],      // behind the old town: a back alley
  "scene-station": [5.7, -0.9, 1.7, 1.7],     // head of the cross street: station-front plaza
  "scene-flowers": [13.6, 12.9, 2.4, 2.2],    // bottom-right: a flower-shop corner
  "scene-playground": [16.4, 12.9, 2.8, 2.2], // bottom-right: a pocket playground
};
// in the bay: plants and a jetty (movable extras); they bob gently
for (const [id, x, y, h] of WATER_PLANTS) {
  const r = piece(id, x, y, { h, r: .3, moveName: "water " + ["lotus", "lilies", "reeds", "cattails", "rock", "stone lantern", "jetty"][+id.slice(-1)] });
  if (r && !reduce && id !== "props-water-6") el("animateTransform", { attributeName: "transform", type: "translate", values: "0 0;0 -3;0 0",
    dur: (3.6 + rnd(x) * 1.6).toFixed(2) + "s", begin: (-rnd(y) * 3).toFixed(2) + "s", repeatCount: "indefinite", additive: "sum" }, r.g);
}
const scenes = {};
for (const [id, lot] of Object.entries(SCENES)) scenes[id] = building(id, lot, { noShadow: true, move: id, moveName: B[id].name.replace("Scene · ", "") });

/* ---------- the intro billboard: the station plaza's billboard, a little bigger, carries the welcome message ----------
   The standalone billboard art (props-landmarks-0) stands over the one painted into the scene; the message is drawn in
   code onto its screen (corners measured on the art), so the words stay crisp and editable. Plain sentences only. */
const INTRO = [
  // Kaye picked B, 2026-11-27. Lines are stacked short so the shared fit can scale them up (Kaye: "still hard to read").
  { big: ["Agentic", "product leader"], sub: ["making the internet", "more delightful."] },   // "one app at a time" dropped so the text can grow (Kaye, 2026-11-27)
  { big: ["Come on in."], sub: ["Every shop on the street", "is a product I built."] },
];
/* Placement on the town grid: gx/gy in tiles (the spot its legs stand on), h = height in px. Adjust it live with ?edit=1. */
const BILLBOARD = { gx: 7.75, gy: 1, h: 155 };   // Kaye, 2026-11-24
const bbAt = Object.assign({}, BILLBOARD, editSaved?.billboard || {});
let billboard = null, bbSlides = [], bbK = 0;
function drawBillboard() {
  if (billboard) { billboard.outer.remove(); items.splice(items.indexOf(billboard.item), 1); }
  const { gx, gy, h } = bbAt;
  const r = piece("props-landmarks-0", gx, gy, { h, fixed: true, box: BOX(gx - .35, gy - .8, gx + .35, gy + .35) });
  r.item = items[items.length - 1]; r.item.after = scenes["scene-station"].outer;   // in front of the billboard painted into the plaza
  const S = ([u, v]) => [r.x + u * r.s, r.y + v * r.s];
  const TL = S([51, 108]), TR = S([206, 18]), BL = S([51, 216]);
  const BW = 340, BH = 200;
  const m = [(TR[0] - TL[0]) / BW, (TR[1] - TL[1]) / BW, (BL[0] - TL[0]) / BH, (BL[1] - TL[1]) / BH, TL[0], TL[1]];
  const scr = el("g", { class: "bbscreen", transform: `matrix(${m.map(n => n.toFixed(4)).join(" ")})` }, r.outer);
  el("rect", { x: 0, y: 0, width: BW, height: BH, fill: "#011b56" }, scr);
  /* screen colour (Kaye, 2026-11-27): a watercolor wash by day that cross-fades to twilight (navy → violet → rose) at dusk and night */
  const tw = el("linearGradient", { id: "bbTwi", x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
  for (const [o, c] of [[0, "#0b1a5c"], [.55, "#4a2a8a"], [1, "#d4567a"]]) el("stop", { offset: o, "stop-color": c }, tw);
  el("rect", { class: "bbtwi", x: 0, y: 0, width: BW, height: BH, fill: "url(#bbTwi)" }, scr);
  const wash = el("g", { class: "bbwash" }, scr);
  el("rect", { x: 0, y: 0, width: BW, height: BH, fill: "#fbf6ee" }, wash);
  for (const [id, cx, cy, r, c] of [["bbW1", .15, .2, .7, "#bfe3ff"], ["bbW2", .85, .3, .6, "#f7c6d9"], ["bbW3", .55, 1, .7, "#d9ccff"]]) {
    const rg = el("radialGradient", { id, cx, cy, r }, defs);
    el("stop", { offset: 0, "stop-color": c }, rg); el("stop", { offset: 1, "stop-color": c, "stop-opacity": 0 }, rg);
    el("rect", { x: 0, y: 0, width: BW, height: BH, fill: `url(#${id})` }, wash);
  }
  const gf = el("filter", { id: "bbGrain" }, defs);
  el("feTurbulence", { type: "fractalNoise", baseFrequency: .9, numOctaves: 2 }, gf);
  el("feColorMatrix", { values: "0 0 0 0 .3  0 0 0 0 .25  0 0 0 0 .35  0 0 0 .08 0" }, gf);
  el("rect", { x: 0, y: 0, width: BW, height: BH, filter: "url(#bbGrain)" }, wash);
  bbSlides = INTRO.map((t, i) => {
    const g = el("g", { class: "bbslide", opacity: i === bbK ? 1 : 0 }, scr);
    t.big.forEach((line, j) => { el("text", { x: 22, y: 60 + j * 48, class: "bbbig" }, g).textContent = line; });
    const sy = 60 + (t.big.length - 1) * 48 + 44;
    t.sub.forEach((line, j) => { el("text", { x: 24, y: sy + j * 31, class: "bbsub" }, g).textContent = line; });
    return g;
  });
  /* one shared fit for every slide (measured after the fonts load): the scale is the smallest any slide needs, so the
     headline and the sub lines are the same size on each slide, and the block sits at the same spot, centred top to
     bottom (Kaye, 2026-11-27: the second slide had come out bigger, running into the rose corner of the twilight) */
  const fitSlides = () => {
    bbSlides.forEach(g => g.removeAttribute("transform"));
    const bs = bbSlides.map(g => g.getBBox());
    const top = Math.min(...bs.map(b => b.y)), bot = Math.max(...bs.map(b => b.y + b.height));
    const right = Math.max(...bs.map(b => b.x + b.width));
    const k = Math.min(1.25, (BW - 40) / (right - 22), (BH - 20) / (bot - top));   // the left edge stays at x 22
    const ty = (BH - (bot - top) * k) / 2 - top * k;
    bbSlides.forEach(g => g.setAttribute("transform", `translate(${(22 * (1 - k)).toFixed(1)} ${ty.toFixed(1)}) scale(${k.toFixed(3)})`));
  };
  fitSlides(); document.fonts?.ready.then(fitSlides);
  r.outer.classList.add("bb");
  if (!EDIT) {
    r.outer.classList.add("shop"); r.outer.dataset.slug = "about";
    r.outer.setAttribute("tabindex", 0); r.outer.setAttribute("role", "button");
    r.outer.setAttribute("aria-label", INTRO.map(t => t.big.join(" ") + " " + t.sub.join(" ")).join(" ") + " Open About.");
  }
  r.screen = { BL, dx: [TR[0] - TL[0], TR[1] - TL[1]] };
  billboard = r;
}
drawBillboard();
/* Phone (Kaye, 2026-11-27): the town fills the screen, an intro card in the middle carries slide 1's words, and a
   bouncing arrow takes the place of slide 2 (tap: scroll to the list). The drawn billboard stays on slide 1 there. */
const PHONE = matchMedia("(max-width:979px)");   // phone layout below 980 px (Kaye, 2026-11-27)
{ const t = INTRO[0], box = document.createElement("div"); box.className = "m-intro";
  box.innerHTML = `<div class="m-card"><p class="m-big">${t.big.join("<br>")}</p><p class="m-sub">${t.sub.join(" ")}</p></div>
   <button class="m-down" aria-label="See every shop on the street"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></button>`;
  document.getElementById("screen").appendChild(box);
  box.querySelector(".m-down").onclick = () => document.getElementById("list").scrollIntoView({ behavior: reduce ? "auto" : "smooth" }); }
if (!reduce) setInterval(() => { if (PAUSED || PHONE.matches) return; bbSlides[bbK].setAttribute("opacity", 0); bbK = (bbK + 1) % bbSlides.length; bbSlides[bbK].setAttribute("opacity", 1); }, 5000);

const put = (id, x, y, o) => piece(id, x, y, Object.assign({ r: .25 }, o));
// the crossing: traffic lights, pedestrian signals, bollards (street furniture belongs at the corners)
put("props-transit-4", 7.65, 5.75, { h: 74, r: .1, shadow: 6 }); put("props-transit-4", 10.55, 8.85, { h: 74, r: .1, shadow: 6, mirror: true });
put("props-transit-6", 10.55, 5.75, { h: 50, r: .1, shadow: 5 }); put("props-transit-6", 7.65, 8.85, { h: 50, r: .1, shadow: 5, mirror: true });
for (const [x, y] of [[7.55, 9.35], [7.55, 9.75], [10.65, 9.35], [10.65, 9.75]]) put("props-transit-7", x, y, { h: 13, r: .06 });
// parked vehicles: the art faces lower-right (+x, along the main street); flipped they face the cross street
put("props-vehicles-0", 12.4, 6.35, { w: 56, shadow: 22, r: .4 }); put("props-vehicles-4", 4.4, 8.25, { w: 56, shadow: 22, r: .4 });
put("props-vehicles-1", 9.85, 11.6, { w: 48, shadow: 20, r: .4, mirror: true }); put("props-vehicles-3", 15.2, 5.4, { w: 22, shadow: 8 });

/* utility poles: the painted pole flipped so its cross-arm runs across the street, thinned, with wires strung in code
   between matching insulators (and off the ends of the street) */
const INS = [[13, 8], [59, 28], [75, 37]];                            // insulator tops on the pole art (unflipped, site px)
function poleRow(yy, xs, hgt) {
  const tips = xs.map(x => {
    const r = piece("props-street-4", x, yy, { h: hgt, r: .08, mirror: true, sx: .62, shadow: 7, fixed: true });
    return INS.map(([ix, iy]) => [r.x + (r.W - ix) * r.s * r.sx, r.y + iy * r.s]);
  });
  const g = el("g", { class: "dim" });
  const span = (A, Bp, sag) => el("path", { class: "wire", d: `M${A[0].toFixed(1)},${A[1].toFixed(1)} Q${((A[0] + Bp[0]) / 2).toFixed(1)},${((A[1] + Bp[1]) / 2 + sag).toFixed(1)} ${Bp[0].toFixed(1)},${Bp[1].toFixed(1)}` }, g);
  for (let i = 0; i < xs.length - 1; i++) for (let k = 0; k < INS.length; k++) span(tips[i][k], tips[i + 1][k], 10 + (xs[i + 1] - xs[i]) * 2.2);
  const run = P(6, 0)[0] - P(0, 0)[0], rise = P(6, 0)[1] - P(0, 0)[1];  // carry on off both ends of the street
  for (let k = 0; k < INS.length; k++) {
    const A = tips[0][k], Z = tips[tips.length - 1][k];
    span(Z, [Z[0] + run, Z[1] + rise], 22);              // (not off the left end: that would cross the old town)
  }
  items.push({ box: BOX(xs[0] - 6, yy - .04, xs[xs.length - 1] + 6, yy + .04), node: g });
}
poleRow(5.9, [0.1, 7.25, 15.6], 104);   // one side of the street, at party walls

/* ---------- the elevated train line + a four-car train ---------- */
const RZ = 140, RY = -3.3;   // behind Personal Agent and the tower; the columns get a real asset last
// concrete piers (iso boxes with a cap), placed in the gaps between buildings; deck with a side face and a parapet
const face = (a, f, parent) => el("polygon", { points: pts(a), fill: f, stroke: "#6f747b", "stroke-width": .5, "stroke-linejoin": "round" }, parent);
const pface = (a, f, parent, st = "#7d776d") => el("polygon", { points: pts(a), fill: f, stroke: st, "stroke-width": .45, "stroke-linejoin": "round" }, parent);
for (const x of [-3.2, 3.1, 9.15, 15.4, 21.6]) {                       // warm concrete: footing, column with seams, tapered hammerhead cap
  const g = el("g", { class: "dim" }), y0 = RY + .14, y1 = RY + .46, top = RZ - 8;
  const box = (xa, xb, ya, yb, za, zb, front, side, topc) => {
    pface([P(xa, yb, za), P(xb, yb, za), P(xb, yb, zb), P(xa, yb, zb)], front, g);
    pface([P(xb, ya, za), P(xb, yb, za), P(xb, yb, zb), P(xb, ya, zb)], side, g);
    if (topc) pface([P(xa, ya, zb), P(xb, ya, zb), P(xb, yb, zb), P(xa, yb, zb)], topc, g);
  };
  box(x - .27, x + .27, y0 - .1, y1 + .1, 0, 5, "#b9b2a6", "#958e83", "#cfc8bc");                 // footing
  box(x - .15, x + .15, y0, y1, 5, top - 10, "#d6d0c6", "#aba497");                               // column
  for (const f of [.33, .66]) { const xs = x - .15 + .3 * f, [a1, b1] = P(xs, y1, 7), [, b2] = P(xs, y1, top - 12); el("line", { x1: a1, y1: b1, x2: a1, y2: b2, stroke: "#bdb6aa", "stroke-width": .6 }, g); }
  const [s0, s1] = [P(x - .15, y1, 5), P(x + .15, y1, 13)];
  el("polygon", { points: pts([s0, P(x + .15, y1, 5), s1, P(x - .15, y1, 13)]), fill: "#9b9488", opacity: .25 }, g);   // a little weathering at the base
  const cb = top - 10, ct = top;                                                                   // hammerhead: narrow at the column, wide under the deck
  pface([P(x - .15, y1, cb), P(x + .15, y1, cb), P(x + .5, y1, ct - 3), P(x + .5, y1, ct), P(x - .5, y1, ct), P(x - .5, y1, ct - 3)], "#d0c9bd", g);
  pface([P(x + .15, y0, cb), P(x + .15, y1, cb), P(x + .5, y1, ct - 3), P(x + .5, y1, ct), P(x + .5, y0, ct), P(x + .5, y0, ct - 3)], "#a39c90", g);
  items.push({ box: BOX(x - .27, y0 - .1, x + .27, y1 + .1), node: g });
}
// a grass strip under the line with a low fence on both sides: nobody crosses here
quad(-16, RY - .25, 26, RY + .85, "url(#g-lawn)");
{ // a raised stone curb on both edges: a solid line between the grass and the paving
  const CH = 2.6;
  for (const [ya, yb] of [[RY - .33, RY - .2], [RY + .8, RY + .93]]) {
    el("polygon", { points: pts([P(-16, ya, CH), P(26, ya, CH), P(26, yb, CH), P(-16, yb, CH)]), fill: "#d3cdc2" }, ground);
    el("polygon", { points: pts([P(-16, yb, 0), P(26, yb, 0), P(26, yb, CH), P(-16, yb, CH)]), fill: "#a59e92" }, ground);
  }
}
const blocked = (x0, x1, y) => items.some(it => !it.flat && it.box.y0 < y && it.box.y1 > y && it.box.x0 < x1 && it.box.x1 > x0);
for (const fy of [RY - .27, RY + .87]) for (let x = -14; x < 25; x++) {      // the fence in 1-tile pieces so it layers right; none through buildings
  if (blocked(x, x + 1, fy)) continue;
  const g = el("g", { class: "dim" });
  for (const px of [x, x + .5]) { const [a, b] = P(px, fy, 2.6), [, d] = P(px, fy, 11); el("line", { x1: a, y1: b, x2: a, y2: d, stroke: "#8b9096", "stroke-width": .9 }, g); }
  for (const z of [7, 11]) { const [a, b] = P(x, fy, z), [c, d] = P(x + 1, fy, z); el("line", { x1: a, y1: b, x2: c, y2: d, stroke: "#9ba0a6", "stroke-width": .9 }, g); }
  items.push({ box: BOX(x, fy - .02, x + 1, fy + .02), node: g });
}
const rail = el("g", { class: "dim" });
face([P(-8, RY + .05, RZ), P(26, RY + .05, RZ), P(26, RY + .55, RZ), P(-8, RY + .55, RZ)], "#ddd7cd", rail);     // deck top
face([P(-8, RY + .55, RZ), P(26, RY + .55, RZ), P(26, RY + .55, RZ - 8), P(-8, RY + .55, RZ - 8)], "#aea79b", rail);  // deck side
face([P(-8, RY + .55, RZ), P(26, RY + .55, RZ), P(26, RY + .55, RZ + 5), P(-8, RY + .55, RZ + 5)], "#e8e3da", rail);  // parapet
const train = el("g", { id: "train" });
const CAR = 1.5;
["props-train-mid-0", "props-train-mid-0", "props-train-mid-0", "props-train-0"].forEach((id, i) => {
  piece(id, i * CAR + CAR / 2 + .25, RY + .5, { z: RZ + 2, w: (CAR + .55) * TW / 2, anchorY: .93, mirror: true, into: train });
});
items.push({ box: BOX(-8, RY, 26, RY + .6), node: rail });
items.push({ box: BOX(-8, RY + .01, 26, RY + .61), node: train, after: rail });

/* ---------- extras Kaye added in the editor: { key, id, gx, gy, h } (scenes take a lot instead of h) ---------- */
const ADDS = [   // Kaye's additions, 2026-11-24
  { key: "add-mwvrixzv-0", id: "trees-autumn-0", gx: 5.5, gy: 7.25, h: 104 },
  { key: "add-mwvrlsxm-1", id: "props-alley-5", gx: 5.5, gy: 7.25, h: 41 },
  { key: "add-mwvrm6vp-2", id: "props-alley-1", gx: 5.5, gy: 7.25, h: 53 },
  { key: "add-mwvrnsoh-4", id: "props-plaza-2", gx: 5.5, gy: 7.25, h: 48 },
  { key: "add-mwvrogpa-4", id: "props-plaza-5", gx: 5.5, gy: 7.25, h: 36 },
  { key: "add-mwvrp0fp-6", id: "props-plaza-5", gx: 5.5, gy: 7.25, h: 36 },
  { key: "add-mwvrpj08-6", id: "trees-autumn-1", gx: 5.5, gy: 7.25, h: 122 },
];
const adds = (editSaved?.adds || ADDS).map(a => ({ ...a }));
const TREE_NAMES = ["big round tree", "slim tree", "small round tree"];
const pieceName = id => /^trees-autumn-\d$/.test(id) ? TREE_NAMES[+id.slice(-1)] : (PC[id]?.name || B[id]?.name || id).replace(/^(Props|Trees|Scene) · /, "").replace(/ #(\d+)$/, (m, n) => " " + (+n + 1));
function addThing(a) {
  let r;
  if (B[a.id]) r = building(a.id, [a.gx, a.gy, 2.4, 2.2], { noShadow: true, move: a.key, moveName: "added " + pieceName(a.id) });
  else {
    r = piece(a.id, a.gx, a.gy, { h: a.h, r: .3, move: a.key, moveName: "added " + pieceName(a.id) });
    const tk = a.id.match(/^trees-autumn-(\d)$/);
    if (r && tk) {
      Object.assign(r, { kind: +tk[1], hgt: a.h, mirror: false, at: P(a.gx, a.gy) }); trees.push(r);
    }
  }
  return r;
}
adds.forEach(addThing);
const AGENT_H = 25.2;   // animal height in town units (~41 px in the full view at 1600 wide; Kaye: +20%)
const VILLAGERS = [   // [piece id, gx, gy, the painting whose bench/stool/rim it's on]; agents' scale (Kaye: same size)
  ["villager-fox-sit", 4.95, 11.05, "fountain"], ["villager-bear-sit", 6.1, 12.0, "fountain"],
  ["villager-mouse-sit", 3.39, 14.93, "scene-market"],              // on a stool at the food carts' picnic table
  ["villager-teaTortoise-sit", 12.8, 12.6, "scene-corner"],          // waiting at the bus stop
  ["villager-kitten-sleep", 2.7, 5.2], ["villager-hedgehog-walkA", 3.95, 12.95],
];
const FOUNTAIN = items.find(it => it.flat && it.box.x0 === 4.8 && it.box.y0 === 9.6);
const hostItem = on => on === "fountain" ? FOUNTAIN : on ? scenes[on]?.item : null;
const VIL_H = id => AGENT_H * PC[id].size[1] / 160;               // tools/villagers.py: an animal's tallest pose is 160 px
/* every villager is an ordinary piece Kaye can drag in ?edit=1. One sitting on furniture painted into a bigger picture
   (fountain benches, the food carts' stools) is pinned: while it overlaps that picture it's drawn right after it */
VILLAGERS.forEach(([id, gx, gy, on]) => {
  const r = piece(id, gx, gy, { h: VIL_H(id), r: .12, footK: .28, noCast: !!on, move: `${id}@${gx},${gy}`, moveName: pieceName(id) });
  if (r && on) r.item.pin = hostItem(on);
});

/* ---------- draw back to front: B goes after A when B's footprint is fully in front (x or y) of A's ---------- */
const scene = el("g", {}, svg);
function sortScene() {
  const n = items.length, depth = it => (it.box.x0 + it.box.x1 + it.box.y0 + it.box.y1) / 2;
  const ahead = (a, b) => b.x0 >= a.x1 - 1e-6 || b.y0 >= a.y1 - 1e-6;    // b is in front of a
  const succ = items.map(() => []), indeg = new Array(n).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i === j) continue;
    const A = items[i].box, Bx = items[j].box, f = ahead(A, Bx), r = ahead(Bx, A);
    if (items[j].after === items[i].node || (items[i].after !== items[j].node &&
        ((f && !r) || (f === r && (depth(items[i]) < depth(items[j]) || (depth(items[i]) === depth(items[j]) && i < j))))))
      { succ[i].push(j); indeg[j]++; }
  }
  const done = new Array(n).fill(false), order = [];
  for (let k = 0; k < n; k++) {
    let pick = -1;
    for (let i = 0; i < n; i++) if (!done[i] && indeg[i] === 0 && (pick < 0 || depth(items[i]) < depth(items[pick]))) pick = i;
    if (pick < 0) for (let i = 0; i < n; i++) if (!done[i] && (pick < 0 || indeg[i] < indeg[pick])) pick = i;   // break a cycle
    done[pick] = true; order.push(items[pick]);
    for (const j of succ[pick]) indeg[j]--;
  }
  const over = (a, b, m = .6) => a.x0 < b.x1 + m && b.x0 - m < a.x1 && a.y0 < b.y1 + m && b.y0 - m < a.y1;   // paintings spill past their lots
  for (const it of order.filter(it => it.pin && over(it.box, it.pin.box))) {   // pinned villagers: right on top of their picture
    order.splice(order.indexOf(it), 1); order.splice(order.indexOf(it.pin) + 1, 0, it);
  }
  for (const it of order) scene.appendChild(it.node);
}
sortScene();
{
  // the old town's hover outline: one silhouette of the whole area, drawn under the town so only its outer edge shows
  { const f = el("filter", { id: "halo", x: "-10%", y: "-10%", width: "120%", height: "120%" }, defs);
    el("feMorphology", { in: "SourceAlpha", operator: "dilate", radius: .9, result: "d" }, f);
    el("feFlood", { "flood-color": "#fffdf6" }, f); el("feComposite", { in2: "d", operator: "in", result: "o" }, f);
    el("feComposite", { in: "o", in2: "SourceAlpha", operator: "out" }, f); }   // only the ring outside the shape
  const halo = el("g", { class: "oldhalo", filter: "url(#halo)" });
  for (const n of oldParts) { const c = n.cloneNode(true); c.removeAttribute("tabindex"); c.removeAttribute("class"); halo.appendChild(c); }
  el("polygon", { points: pts([P(-16, 5.6), P(-0.4, 5.6), P(-0.4, 9.0), P(-16, 9.0)]), fill: "#000" }, halo);   // the lane too: one closed area
  svg.insertBefore(halo, scene);
}

/* ---------- career: each floor is clickable ----------
   Bands measured on career_base.webp (344×560 px): front corner x 166, wall edges x 22 / 301, both faces slope ±.55.
   One job per real floor (Kaye, 2026-11-27): the lobby (BrightStores) plus five window rows (glass at the corner:
   194–217, 285–305, 346–366, 406–426, 466–486). CUT = corner height of each floor line, bottom up.
   Hover anywhere on (or just around) the building: the floor is picked from where the pointer sits against the sloped
   floor lines (its height measured back to the corner), so the thin lower bands are easy to hit. */
if (shops.career) {
  const c = shops.career, FL = ["brightstores", "returnpath", "sitecore", "sailthru", "marigold", "rebrandly"];
  const XC = 166, XL = 22, XR = 301, K = .55, GND = 505, FLOOR = 556, CUT = [FLOOR, 499, 440, 380, 320, 259, 172], PAD = 8;
  const line = y => [[XL, y - K * (XC - XL)], [XC, y], [XR, y - K * (XR - XC)]];
  const pts = a => a.map(([u, v]) => `${(c.x + u * c.s).toFixed(1)},${(c.y + v * c.s).toFixed(1)}`).join(" ");
  const bands = FL.map((id, i) => {
    const f = (window.CAREER || []).find(x => x.id === id); if (!f) return null;
    const foot = i ? line(CUT[i]).reverse() : [[XR, GND], [XR - (FLOOR - GND) / K, FLOOR], [XL + (FLOOR - GND) / K, FLOOR], [XL, GND]];
    const g = el("g", { class: "floorhit", "data-floor": id }, c.outer);
    el("polygon", { points: pts([...line(CUT[i + 1]), ...foot]) }, g);
    return { id, f, g };
  });
  // one hit area over the whole building (a little padded), on top so decorative glows can't swallow the pointer.
  // Desktop Pet stands in front of Career's base: its painted silhouette (hull traced from desktop-pet_base.webp,
  // 432×429) is clipped out, so the pet shop still wins where it really covers the building.
  const top = line(CUT[CUT.length - 1] - PAD), hitPts = [[XL - PAD, top[0][1]], [XC, top[1][1]], [XR + PAD, top[2][1]], [XR + PAD, GND], [XC, FLOOR], [XL - PAD, GND]];
  const hit = el("polygon", { class: "careerhit", points: pts(hitPts) }, svg), pet = shops["desktop-pet"];
  if (pet) {
    const HULL = [[4, 328], [66, 86], [128, 16], [144, 8], [216, 0], [284, 8], [310, 24], [364, 86], [402, 146], [402, 318], [368, 346], [304, 386], [260, 408], [216, 424], [174, 428], [74, 374]];
    const P = a => "M" + a.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L") + "Z";
    const cp = el("clipPath", { id: "careerClip" }, defs);
    el("path", { "clip-rule": "evenodd", d: P(hitPts.map(([u, v]) => [c.x + u * c.s, c.y + v * c.s])) + P(HULL.map(([u, v]) => [pet.x + u * pet.s, pet.y + v * pet.s])) }, cp);
    hit.setAttribute("clip-path", "url(#careerClip)");
  }
  const tip = el("g", { class: "floortip" }, svg), tipR = el("rect", { rx: 7, height: 20 }, tip), tipT = el("text", { y: 14 }, tip);
  const pick = e => {
    const P = svg.createSVGPoint(); P.x = e.clientX; P.y = e.clientY;
    const q = P.matrixTransform(svg.getScreenCTM().inverse()), u = (q.x - c.x) / c.s, v = (q.y - c.y) / c.s;
    const y = v + K * Math.abs(u - XC);                          // the pointer's height carried back to the corner
    let k = CUT.findIndex((t, i) => i && y > t) - 1; if (k < 0) k = y > CUT[1] ? 0 : FL.length - 1;
    return { b: bands[Math.max(0, Math.min(FL.length - 1, k))], q };
  };
  const show = e => {
    const { b, q } = pick(e); if (!b) return;
    bands.forEach(x => x && x.g.classList.toggle("hov", x === b));
    tipT.textContent = `${b.f.floor}  ${b.f.short}`; const w = tipT.getComputedTextLength() + 16;
    tipR.setAttribute("width", w.toFixed(1)); tipT.setAttribute("x", 8);
    tip.setAttribute("transform", `translate(${(q.x + 12).toFixed(1)} ${(q.y - 28).toFixed(1)})`); tip.classList.add("on");
    hit.setAttribute("aria-label", `${b.f.floor}, ${b.f.company}`);
  };
  const hide = () => { bands.forEach(x => x && x.g.classList.remove("hov")); tip.classList.remove("on"); c.outer.classList.remove("hover"); c.sign?.classList.remove("hot"); };
  hit.addEventListener("pointerenter", () => { c.outer.classList.add("hover"); c.sign?.classList.add("hot"); });
  hit.addEventListener("pointermove", show); hit.addEventListener("pointerleave", hide);
  hit.addEventListener("click", e => { e.stopPropagation(); const { b } = pick(e); if (b) openCareer(b.id); });
  el("title", {}, hit).textContent = "Career: pick a floor";
}

/* ---------- signs on their own top layer ---------- */
/* dusk: warm golden-hour light from the low sun (left, where the shadows point away from) */
{                                                                        // dusk: a warm golden wash from the top left
  const gr = el("linearGradient", { id: "golden", x1: 0, y1: 0, x2: 1, y2: .55 }, defs);
  for (const [o, c, a] of [[0, "#ffb866", .3], [.3, "#ffc27e", .12], [.6, "#ffc27e", 0], [1, "#ffc27e", 0]]) el("stop", { offset: o, "stop-color": c, "stop-opacity": a }, gr);
  el("rect", { class: "golden", x: 40, y: -10, width: 980, height: 610, fill: "url(#golden)" }, svg);
}
/* daytime cloud shadows drifting over the town (soft shapes from tools/cloud_shadows.py) */
{
  const clouds = el("g", { class: "clouds" }, svg);
  [[0, -260, 40, 95], [1, 120, 260, 120], [2, -80, 470, 105], [0, 420, -60, 110]].forEach(([i, x, y, dur], n) => {
    const im = el("image", { href: `art/fx/cloud-${i}.webp`, x, y, width: 560, height: 280, opacity: .3 }, clouds);
    if (!reduce) el("animateTransform", { attributeName: "transform", type: "translate", values: "-700 -175;1100 275",
      dur: dur + "s", begin: `${-(n * .29 + .1) * dur}s`, repeatCount: "indefinite" }, im);
  });
}
/* ---------- the agents: eight animals acting out the agentic workflow by department (Kaye, 2026-11-25) ----------
   ?agents=mock walks a stand-in token per animal along its route (tile coords on the sidewalks), pausing at each stop.
   Real sprites replace the tokens once Kaye approves routes + cast. */
const AGENTS = [   // routes keep to fronts that face the viewer: the north row, the cross street and the station plaza
  { id: "samoyed", frames: true, dept: "Strategy", col: "#f2efe6", ink: "#3a4a8c", route: [[8.2, 2.0, 6], [7.7, 3], [7.7, 5.5], [11, 5.55], [12.2, 5.3, 4]] },   // roadmap at the billboard, hands it to Templated
  { id: "bunny", frames: true, dept: "Design", col: "#f4b6c8", ink: "#6a2440", route: [[12.6, 5.3, 5], [11, 5.45], [7.4, 5.45], [7.4, 9.1], [7.75, 9.4], [7.75, 10.9, 6]] },   // print shop, then sketching by the park (Kaye, 2026-11-27: bring movement down south)                      // print shop to pastry café
  { id: "red panda", frames: true, dept: "Engineering", col: "#d8643a", ink: "#fff", route: [[14.6, 5.3, 4], [16.0, 5.82, 3], [17.3, 5.82], [19, 5.3, 4]] },                       // Murmur, Emberling, Lofi Night
  { id: "black kitten", frames: true, dept: "Marketing", col: "#2a2530", ink: "#ffd76a", route: [[7.6, 2.7, 5], [7.6, 5.6], [6.1, 5.4, 4], [1.2, 5.4, 4]] },   // flyers along the shops; starts in front of the billboard (Kaye, 2026-11-27: never behind it)
  { id: "capybara", frames: true, dept: "Finance", col: "#b88a5a", ink: "#e6ffd8", route: [[12, 0.8, 5], [10.5, 1.2], [8.4, 1.5], [7.75, 1.6], [7.75, 5.5], [11.6, 5.55], [16.2, 5.82], [16.75, 5.85, 5]] },              // Personal Agent to the résumé machines
  { id: "toad", frames: true, dept: "Operations", col: "#7fae5a", ink: "#fff", route: [[19.6, 5.4, 4], [17.3, 5.82], [16.2, 5.82], [11.6, 5.55], [7.75, 5.5], [7.75, 1.6], [8.4, 1.5], [8.3, 0.9, 6]] },                   // ships the work: down the street to the train
  // Sales + Support (Kaye, 2026-11-27)
  { id: "axolotl", frames: true, dept: "Sales", col: "#f4a6b8", ink: "#5a1f30", route: [[12.6, 5.3, 4], [11, 5.45], [7.4, 5.45], [7.4, 9.1], [7.75, 9.4], [7.75, 12.65], [4.6, 12.65], [4.1, 12.75, 6]] },   // samples from Templated down to the night market
  { id: "highland-cow", frames: true, dept: "Support", col: "#c8742e", ink: "#fff", route: [[16.75, 5.85, 5], [16.2, 5.82], [11.6, 5.55], [7.4, 5.5], [7.4, 9.1], [6.2, 9.15], [5.3, 9.2, 6]] },   // tea from Emberling over to the park
];
/* agents move in script: position each frame, and every quarter tile they re-insert into the depth order so they pass
   behind buildings and props in front of them (the scene's own `ahead` rule, against the sorted items) */
const sceneBox = new Map();                                             // each scene item's on-screen box, in scene units
function boxOf(k) {
  let r = sceneBox.get(k);
  if (!r) {
    const bb = k.getBBox(), m = scene.getCTM().inverse().multiply(k.getCTM());
    const xs = [], ys = [];
    for (const [px, py] of [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]]) {
      xs.push(m.a * px + m.c * py + m.e); ys.push(m.b * px + m.d * py + m.f);
    }
    r = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; if (bb.width) sceneBox.set(k, r);
  }
  return r;
}
let depthConflicts = 0;
/* the lowest screen point of an item's ground footprint in the screen column X: nothing of it is drawn below that
   (it rises from the ground), so if that's above the animal's head the two can't touch, however big its box is */
function footBottom(b, X) {
  const L = P(b.x0, b.y1), B = P(b.x1, b.y1), R = P(b.x1, b.y0);
  X = Math.min(Math.max(X, L[0]), R[0]);
  return X <= B[0] ? L[1] + (B[1] - L[1]) * (X - L[0]) / Math.max(1e-6, B[0] - L[0])
                   : B[1] + (R[1] - B[1]) * (X - B[0]) / Math.max(1e-6, R[0] - B[0]);
}
/* Only items that overlap the animal on screen can cover it or be covered by it. Those behind it (the scene's `ahead`
   rule on ground footprints) must come before it, those in front after it. It goes straight after the last one behind. */
const agentPos = new Map();                                             // animal token -> its current [x, y]
function agentDepth(node, x, y) {
  const A = { x0: x - .08, y0: y - .08, x1: x + .08, y1: y + .08 };
  const ahead = (a, b) => b.x0 >= a.x1 - 1e-6 || b.y0 >= a.y1 - 1e-6;
  const [sx, sy] = P(x, y), w = AGENT_H * .35, S = [sx - w, sy - AGENT_H, sx + w, sy + 2];
  let lastBehind = null, firstFront = null;
  for (const k of scene.children) {
    if (k === node) continue;
    const o = agentPos.get(k);
    if (o) {                                                              // another animal: the one nearer the viewer goes on top
      const [ox, oy] = P(o[0], o[1]);
      if (Math.abs(ox - sx) > 2 * w || Math.abs(oy - sy) > AGENT_H + 2) continue;
      if (o[0] + o[1] < x + y) lastBehind = k; else if (!firstFront) firstFront = k;
      continue;
    }
    const it = itemOf.get(k); if (!it) continue;
    const r = boxOf(k); if (r[2] < S[0] || r[0] > S[2] || r[3] < S[1] || r[1] > S[3]) continue;
    if (Math.max(footBottom(it.box, S[0]), footBottom(it.box, sx), footBottom(it.box, S[2])) < S[1]) continue;
    /* standing on its footprint: which side of the object's middle is it on, measured in half-widths, so a long thin
       strip (the kerb) is judged across its short side, not against the middle of the street */
    const b = it.box, overl = !ahead(b, A) && !ahead(A, b);
    const behind = overl ? (x - (b.x0 + b.x1) / 2) / Math.max((b.x1 - b.x0) / 2, .15) + (y - (b.y0 + b.y1) / 2) / Math.max((b.y1 - b.y0) / 2, .15) > 0
                         : ahead(b, A);
    if (behind) lastBehind = k; else if (!firstFront) firstFront = k;
  }
  if (lastBehind && firstFront && (lastBehind.compareDocumentPosition(firstFront) & Node.DOCUMENT_POSITION_PRECEDING)) {
    depthConflicts++;
    if (window.__confLog) { const nm = k => { const it = itemOf.get(k), i = k.querySelector("image"); return (i ? (i.dataset.base || "").split("/").pop() : k.getAttribute("class")) + JSON.stringify(it && it.box); };
      window.__confLog[`at ${x.toFixed(1)},${y.toFixed(1)}: behind ${nm(lastBehind)} sorted after front ${nm(firstFront)}`] = 1; }
  }
  let ref = lastBehind ? lastBehind.nextSibling : (firstFront || scene.firstChild);
  const pin = node._pin;                                                  // walking on a painted corner: stay on top of it
  if (pin && x > pin.box.x0 && x < pin.box.x1 && y > pin.box.y0 && y < pin.box.y1 &&
      (!lastBehind || (lastBehind.compareDocumentPosition(pin.node) & Node.DOCUMENT_POSITION_FOLLOWING))) ref = pin.node.nextSibling;
  if (ref !== node) scene.insertBefore(node, ref);
}
window.__agentInside = () => {                                          // test hook: route spots inside an object's footprint
  const out = {};
  for (const a of AGENTS) { const tl = timeline(a.route, .55);
    for (let t = 0; t < tl.total; t += .2) { const [x, y] = posAt(tl, t);
      for (const it of items) { const b = it.box; if (x > b.x0 + .05 && x < b.x1 - .05 && y > b.y0 + .05 && y < b.y1 - .05) {
        const im = it.node.querySelector && it.node.querySelector("image");
        const nm = im ? (im.dataset.base || "").split("/").pop() : it.node.getAttribute("class");
        (out[a.id + " in " + nm + " " + JSON.stringify(b)] ||= []).push(x.toFixed(2) + "," + y.toFixed(2)); } } } }
  return Object.entries(out).map(([k, v]) => k + "  e.g. " + v.slice(0, 3).join(" ")).join("\n");
};
window.__agentProbe = (x, y) => {                                       // test hook: what overlaps an animal standing at x,y
  const A = { x0: x - .08, y0: y - .08, x1: x + .08, y1: y + .08 }, ahead = (a, b) => b.x0 >= a.x1 - 1e-6 || b.y0 >= a.y1 - 1e-6;
  const [sx, sy] = P(x, y), w = AGENT_H * .35, S = [sx - w, sy - AGENT_H, sx + w, sy + 2], out = [];
  [...scene.children].forEach((k, i) => { const it = itemOf.get(k); if (!it) return; const r = boxOf(k);
    if (r[2] < S[0] || r[0] > S[2] || r[3] < S[1] || r[1] > S[3]) return;
    if (Math.max(footBottom(it.box, S[0]), footBottom(it.box, sx), footBottom(it.box, S[2])) < S[1]) return;
    const im = k.querySelector("image"); out.push(i + " " + (im ? (im.dataset.base || "").split("/").pop() : k.getAttribute("class")) + " " + JSON.stringify(it.box) + (ahead(it.box, A) ? " behind" : ahead(A, it.box) ? " front" : " OVERLAP")); });
  return out.join("\n");
};
window.__agentDepth = () => depthConflicts;
const itemOf = new Map(items.map(it => [it.node, it]));
function timeline(route, speed) {                                       // there and back, walking legs + holds at stops
  const pts2 = route.concat(route.slice(0, -1).reverse()), keys = []; let t = 0;
  pts2.forEach((p, i) => {
    if (i) t += Math.hypot(p[0] - pts2[i - 1][0], p[1] - pts2[i - 1][1]) / speed;
    keys.push([t, p[0], p[1]]); if (p[2]) { t += p[2]; keys.push([t, p[0], p[1]]); }
  });
  return { keys, total: t };
}
function posAt(tl, time) {
  const t = ((time % tl.total) + tl.total) % tl.total, k = tl.keys;
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const f = (t - k[i - 1][0]) / Math.max(1e-6, k[i][0] - k[i - 1][0]);
    const gx = k[i][1] - k[i - 1][1], gy = k[i][2] - k[i - 1][2];
    return [k[i - 1][1] + gx * f, k[i - 1][2] + gy * f, gx, gy, !gx && !gy, t];   // x, y, leg dx, leg dy, holding, time
  }
  return [k[0][1], k[0][2], 0, 0, true, 0];
}
/* ---------- villagers: Moonpetal's customers living in town (Kaye, 2026-11-26). Sitters and standers are ordinary
   pieces (she can drag them in ?edit=1); strollers walk short there-and-back routes like the agents, no name tags ---------- */
const STROLLERS = [   // [animal, route, painting it walks on]; stops kept where the ground is in view (scanned 2026-11-26)
  ["fawn", [[17.7, 5.5, 3], [19.8, 5.5, 4]]],
  ["owl", [[2.7, 5.8, 3], [6.6, 5.8, 2]]],
  ["duck", [[-4.45, -0.12, 3], [-3.25, -0.12, 3]], "scene-flowers"],   // up and down in front of the flower stall
];

{
  const tagsG = el("g", { class: "agents-tags" }, svg);
  const live = AGENTS.map((a, n) => {
    const tok = el("g", { class: "agent" }, scene);
    el("ellipse", { cx: 0, cy: 0, rx: a.frames ? 6 : 7, ry: 2.2, fill: "#1e1828", opacity: .3, class: "contact-ag" }, tok);
    let sp = null;
    if (a.frames) {                                                        // the real animal: 5 frames, see tools/agent_art.py
      const key = a.id.replace(/ /g, "-");
      sp = el("g", {}, tok);
      const im = el("image", { width: AGENT_H * 1.2, height: AGENT_H, x: -AGENT_H * .6, y: -AGENT_H + .5, preserveAspectRatio: "xMidYMax meet" }, sp);
      im.dataset.base = `art/agents/${key}-5.webp`; im.setAttribute("href", todHref(im.dataset.base, TIME_NOW)); todImgs.push(im);
      sp.im = im; sp.key = key;
      for (const f of [1, 3, 5]) todFrames.push(`art/agents/${key}-${f}.webp`);   // the poses step() uses; decoded per time by preloadTime
    } else {
      el("circle", { cx: 0, cy: -8, r: 7.5, fill: a.col, stroke: a.ink, "stroke-width": 1.4 }, tok);
      el("text", { x: 0, y: -5.2, "text-anchor": "middle", "font-size": 8, "font-weight": 700, fill: a.ink, "font-family": "Open Sans, sans-serif" }, tok).textContent = a.dept[0];
    }
    const tag = el("g", { class: "agent-tag" }, tagsG), label = `AI Agent — ${a.dept}`   /* "AI Agent — role", no animal names (Kaye, 2026-11-27) */, w = label.length * 3.9 + 8;
    el("rect", { x: -w / 2, y: -6.5, width: w, height: 10, rx: 5 }, tag);           // neon, like the shop labels (style.css)
    el("text", { x: 0, y: 1, "text-anchor": "middle", "font-size": 7, "font-family": "Open Sans, sans-serif" }, tag).textContent = label;
    el("rect", { x: -AGENT_H * .4, y: -AGENT_H - 2, width: AGENT_H * .8, height: AGENT_H + 5, fill: "transparent" }, tok);   // hover target
    const show = on => tag.classList.toggle("on", on);
    tok.addEventListener("pointerenter", () => show(true)); tok.addEventListener("pointerleave", () => show(false));
    tok.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") { show(true); setTimeout(() => show(false), 2500); } });
    const tl = timeline(a.route, .55);
    return { tok, tag, tl, sp, off: rnd(n * 9 + 4) * tl.total, cell: "", last: null, frame: "" };
  });
  STROLLERS.forEach(([an, route, on], n) => {
    const h = AGENT_H * PC[`villager-${an}-walkA`].size[1] / 160, tok = el("g", { class: "villager" }, scene);
    if (on) tok._pin = hostItem(on);
    el("ellipse", { cx: 0, cy: 0, rx: h * .26, ry: 2, fill: "#1e1828", opacity: .28, class: "contact-ag" }, tok);
    const vg = el("g", {}, tok), im = el("image", { width: h * 1.6, height: h, x: -h * .8, y: -h + .5, preserveAspectRatio: "xMidYMax meet" }, vg);
    im.dataset.base = `art/pieces/villager-${an}-walkA.webp`; im.setAttribute("href", todHref(im.dataset.base, TIME_NOW)); todImgs.push(im);
    todFrames.push(`art/pieces/villager-${an}-walkA.webp`, `art/pieces/villager-${an}-walkB.webp`);
    const tl = timeline(route, .32);
    live.push({ tok, vil: { vg, im, an }, tl, off: rnd(n * 13 + 7) * tl.total, cell: "", frame: "" });
  });
  window.__agentSweep = () => {                                         // test hook: walk every route, count depth conflicts
    depthConflicts = 0; let n = 0; const keep = new Map(agentPos); agentPos.clear();   // objects only; animals checked live
    for (const L of live) for (let t = 0; t < L.tl.total; t += .25) { const [x, y] = posAt(L.tl, t); agentDepth(L.tok, x, y); n++; }
    keep.forEach((v, k) => agentPos.set(k, v));
    return { samples: n, conflicts: depthConflicts };
  };
  const step = now => {
    if (PAUSED && !reduce) return void requestAnimationFrame(step);       // nobody can see the town: skip the work
    if (window.__t != null) now = window.__t;                             // test hook: freeze the walk at a time
    for (const L of live) {
      const [x, y] = reduce ? L.tl.keys[0].slice(1) : posAt(L.tl, now / 1000 + L.off), [sx, sy] = P(x, y);
      L.tok.setAttribute("transform", `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
      if (L.tag) L.tag.setAttribute("transform", `translate(${sx.toFixed(1)} ${(sy - (L.sp ? AGENT_H + 6 : 22)).toFixed(1)})`);
      if (L.vil) {                                                         // a stroller: side-view steps, facing its way
        const [, , gx, gy, hold, tt] = reduce ? [0, 0, 0, 0, true, 0] : posAt(L.tl, now / 1000 + L.off);
        const f = hold ? "walkA" : (Math.floor(tt * 3.2) % 2 ? "walkB" : "walkA");
        if (!hold) L.flip = (gx - gy) < 0;                                 // the art walks right; mirror going left
        const fk = f + L.flip;
        if (fk !== L.frame) {
          L.frame = fk; L.vil.im.dataset.base = `art/pieces/villager-${L.vil.an}-${f}.webp`;
          L.vil.im.setAttribute("href", todHref(L.vil.im.dataset.base, TIME_NOW));
          L.vil.vg.setAttribute("transform", L.flip ? "scale(-1 1)" : "");
        }
      }
      if (L.sp) {
        /* the pose comes from the route leg, never from frame-to-frame movement (that jittered): toward the viewer
           = pose 1, away = pose 3, mirrored for the other two directions, the work pose at stops. One pose per
           direction with a soft hop: the drawn second steps put tails and props on the other side, which read as flipping */
        const [, , gx, gy, hold, tt] = reduce ? [0, 0, 0, 0, true, 0] : posAt(L.tl, now / 1000 + L.off);
        let f = 5, flip = false;
        if (!hold) {
          const dx = (gx - gy) * 29, dy = (gx + gy) * 14.5;
          if (dy >= 0) { f = 1; flip = dx < 0; } else { f = 3; flip = dx > 0; }
        }
        const fk = `${f}:${flip}`;
        if (fk !== L.frame) {
          L.frame = fk; const im = L.sp.im;
          im.dataset.base = `art/agents/${L.sp.key}-${f}.webp`; im.setAttribute("href", todHref(im.dataset.base, TIME_NOW));
        }
        const hop = hold ? 0 : Math.abs(Math.sin(tt * Math.PI * 2.6));            // ~2.6 little hops a second, feet stay on the shadow
        L.sp.setAttribute("transform", `translate(0 ${(-hop * 1.6).toFixed(2)}) scale(${flip ? -1 : 1} ${(1 + hop * .04).toFixed(3)})`);
      }
      agentPos.set(L.tok, [x, y]); L.x = x; L.y = y;
      const cell = `${Math.round(x * 4)},${Math.round(y * 4)}`;
      if (cell !== L.cell) { L.cell = cell; agentDepth(L.tok, x, y); }
    }
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {   // two animals crossing
      let A = live[i], B = live[j];
      if (A.x + A.y > B.x + B.y) [A, B] = [B, A];                          // B is nearer the viewer
      const [ax, ay] = P(A.x, A.y), [bx, by] = P(B.x, B.y);
      if (Math.abs(ax - bx) > AGENT_H * .7 || Math.abs(ay - by) > AGENT_H + 2) continue;
      if (B.tok.compareDocumentPosition(A.tok) & Node.DOCUMENT_POSITION_FOLLOWING) { agentDepth(A.tok, A.x, A.y); agentDepth(B.tok, B.x, B.y); }
    }
    if (!reduce) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const labels = el("g", {}, svg);
function sign(text, cx, cy, owner) {
  const g = el("g", { class: "sign" }, labels), w = text.length * 4.6 + 12;
  el("rect", { x: cx - w / 2, y: cy - 8, width: w, height: 13, rx: 6.5 }, g);   // neon tube pill (Kaye picked option B, 2026-11-27)
  el("text", { x: cx, y: cy + 1.6, "text-anchor": "middle" }, g).textContent = text;
  g.style.cursor = "pointer";
  g.addEventListener("click", () => owner());
  return g;
}
for (const [slug, r] of Object.entries(shops)) {
  const lx = r.x + r.w / 2; let ly = r.y + Math.min(26, r.h * .12);
  const edge = Math.max(...[lx - 45, lx, lx + 45].map(underBillboard).filter(v => v != null), -1e9);   // a label the screen covers drops below it
  if (ly > edge - 260 && ly < edge + 14) ly = edge + 14;
  const s = sign(r.name, lx, ly, () => openWin(slug));
  s.addEventListener("mouseenter", () => r.outer.classList.add("hover")); s.addEventListener("mouseleave", () => r.outer.classList.remove("hover"));
  r.sign = s;   // hovering the building turns its label pink too (Kaye, 2026-11-27)
  r.outer.addEventListener("mouseenter", () => s.classList.add("hot")); r.outer.addEventListener("mouseleave", () => s.classList.remove("hot"));
  const mv = movables[r.outer.dataset.mv];                                // a movable shop (the résumé machine): its label rides along
  if (mv) { mv.r.label = s; placeMove(mv); }
}
const archSign = arch ? sign("Old Town · 2013–2020", arch.x + arch.w / 2, arch.y + 8, () => openWin("archive")) : null;

/* clicks + keyboard on the town itself */
svg.addEventListener("click", e => { if (EDIT) return; const g = e.target.closest("[data-slug]"); if (g) openWin(g.dataset.slug); });
svg.addEventListener("keydown", e => { const g = e.target.closest("[data-slug]"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openWin(g.dataset.slug); } });

/* ---------- spring petals (unchanged, on twos) ---------- */
const petals = el("g", { class: "pt" }, svg); const PET = [];
for (let i = 0; i < 55; i++) { const p = el("ellipse", { rx: 2.2, ry: 1.3, style: `fill:var(--p${i % 4 + 1})`, opacity: .9 }, petals);
  PET.push({ p, x: 30 + rnd(i * 3.7) * 1000, y: -20 + rnd(i * 8.1) * 640, v: .8 + rnd(i * 1.9) * 1.2, ph: rnd(i * 5.5) * 6 }); }
let pt = 0;
function stepParticles() {
  pt++; if (document.body.dataset.season !== "spring") return;
  for (const q of PET) {
    q.y += q.v * 2.4; q.x += Math.sin(pt * .35 + q.ph) * 1.6 - .6;
    if (q.y > 620) { q.y = -20; q.x = 30 + Math.random() * 1000; } if (q.x < 30) q.x = 1030; if (q.x > 1030) q.x = 30;
    q.p.setAttribute("transform", `translate(${q.x.toFixed(1)},${q.y.toFixed(1)}) rotate(${(pt * 40 + q.ph * 60) % 360})`);
  }
}

/* ---------- season effects (approved memory/design/season_fx.html, Kaye 2026-11-27): summer fireflies at dusk and night,
   fall wind gusts (white swirls that draw on, then erase into the curl) pushing the leaves, winter snowflakes
   (art/fx/snow/flake-1..6.svg are the sources; their 64 px .webp copies move far cheaper than live vectors). They live on their own overlay <svg> so their 60 fps movement repaints only that layer,
   never the ~500 town images. CSS shows each group in its season; reduced motion leaves them still. ---------- */
const SFX = document.createElementNS(NS, "svg");
SFX.setAttribute("class", "sfx"); SFX.setAttribute("aria-hidden", "true"); SFX.setAttribute("preserveAspectRatio", "xMidYMid slice");
SFX.setAttribute("viewBox", svg.getAttribute("viewBox")); svg.after(SFX);
SFX.appendChild(petals);   // spring petals ride the overlay too, so they never repaint the town
const VB = svg.viewBox.baseVal, U = 980 / 1440, Rr = (a, b) => a + Math.random() * (b - a);   // the mock was drawn in 1440 px; U = town units per px
{ const g = el("radialGradient", { id: "ffglow" }, el("defs", {}, SFX));
  for (const [o, c, a] of [[0, "#fffbd0", 1], [.18, "#fff27a", .95], [.45, "#e8f56a", .35], [1, "#d8f060", 0]]) el("stop", { offset: o, "stop-color": c, "stop-opacity": a }, g); }
const flyG = el("g", { class: "sfx-fly" }, SFX), FLY = [];
for (let i = 0; i < 40; i++) { const g = el("g", {}, flyG); el("circle", { r: 17 * U, fill: "url(#ffglow)" }, g); el("circle", { r: 2.6 * U, fill: "#fffef0" }, g);
  FLY.push({ g, x: Rr(VB.x, VB.x + VB.width), y: Rr(250, 575), a: Rr(0, 6.28), sp: Rr(.15, .35) * U, ph: Rr(0, 6.28), per: Rr(2.2, 4.2), s: Rr(.7, 1.15) }); }
const leafG = el("g", { class: "sfx-leaf" }, SFX), LEAF = [];
for (let i = 0; i < 40; i++) LEAF.push({ e: el("ellipse", { rx: 4.2 * U, ry: 2.4 * U, style: `fill:var(--p${i % 4 + 1})` }, leafG),
  x: Rr(VB.x, VB.x + VB.width), y: Rr(VB.y, VB.y + VB.height), v: Rr(1.2, 2.4) * U, ph: Rr(0, 6.28), push: 0 });
const windG = el("g", { class: "sfx-wind" }, SFX), GUSTS = [];
function swirlPath(len, r, turns, dir) {   // a wavy tail ending in a spiral curl (up for dir 1, down for -1)
  const p = []; for (let i = 0; i <= 40; i++) { const t = i / 40; p.push([t * len, Math.sin(t * Math.PI * 1.2) * -len * .07 * dir]); }
  const [ex, ey] = p[p.length - 1], cy = ey - r * dir;
  for (let i = 1; i <= 60; i++) { const t = i / 60, a = dir * (Math.PI / 2 - t * turns * Math.PI * 2), rr = r * (1 - t * .72); p.push([ex + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  return "M" + p.map(q => q[0].toFixed(1) + " " + q[1].toFixed(1)).join(" L");
}
function gust(s) {
  const G = { x: Rr(VB.x + 20, VB.x + VB.width - 120), y: Rr(70, 505), rot: Rr(-14, -4).toFixed(1), t0: s, dur: Rr(2.6, 3.4), paths: [] };
  G.g = el("g", {}, windG);
  for (let i = 0, n = Math.random() < .5 ? 3 : 2; i < n; i++) {
    const p = el("path", { d: swirlPath(Rr(80, 140) * U, Rr(9, 14) * U, .95, i % 2 ? -1 : 1), fill: "none", stroke: "#fff", "stroke-opacity": [.95, .6, .78][i],
      "stroke-width": (i === 1 ? 1.8 : 1.4) * U, "stroke-linecap": "round", "stroke-linejoin": "round",
      transform: `translate(${((i === 1 ? 20 : Rr(-15, 0)) * U).toFixed(1)} ${((i * 24 - 20) * U).toFixed(1)})` }, G.g);
    const L = p.getTotalLength(); p.style.strokeDasharray = `${L} ${L}`; p.style.strokeDashoffset = L; G.paths.push({ p, L, d: Rr(0, .35) });
  }
  GUSTS.push(G);
}
const snowG = el("g", { class: "sfx-snow" }, SFX), SNOW = [];
for (let i = 0; i < 70; i++) { const d = i % 3, sz = [10, 16, 24][d] * Rr(.85, 1.15) * U;
  SNOW.push({ im: el("image", { href: `art/fx/snow/flake-${i % 6 + 1}.webp`, width: sz, height: sz, x: -sz / 2, y: -sz / 2, opacity: [.75, .9, 1][d] }, snowG),
    x: Rr(VB.x, VB.x + VB.width), y: Rr(VB.y, VB.y + VB.height), v: [.35, .6, .95][d] * U, ph: Rr(0, 6.28), rot: Rr(0, 360), rs: Rr(-.4, .4) }); }
let fxLast = performance.now(), nextGust = 0;
function stepFx(now) {
  const dt = Math.min(50, now - fxLast) / 16.7, s = now / 1000, se = document.body.dataset.season, x0 = VB.x, x1 = VB.x + VB.width, y1 = VB.y + VB.height; fxLast = now;
  if (se === "summer" && screen.dataset.time !== "day") for (const f of FLY) {
    f.a += Rr(-.08, .08) * dt; f.x += Math.cos(f.a) * f.sp * dt; f.y += Math.sin(f.a) * f.sp * .7 * dt;
    if (f.y < 250 || f.y > 575) f.a = -f.a; if (f.x < x0) f.x = x1; if (f.x > x1) f.x = x0;
    const glow = Math.max(0, Math.sin(s * 6.28 / f.per + f.ph));
    f.g.setAttribute("transform", `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) scale(${(f.s * (.75 + .25 * glow)).toFixed(2)})`); f.g.setAttribute("opacity", (.1 + .9 * Math.pow(glow, 1.6)).toFixed(2));
  }
  if (se === "autumn") {
    if (s > nextGust && !reduce) { gust(s); nextGust = s + Rr(.5, 1.2); }   // short gaps: several winds at once
    for (let i = GUSTS.length - 1; i >= 0; i--) { const G = GUSTS[i], t = (s - G.t0) / G.dur;
      for (const q of G.paths) { const k = Math.min(1, Math.max(0, (t - q.d * .3) / .7)), e = k * k * (3 - 2 * k); q.p.style.strokeDashoffset = (q.L * (1 - 2 * e)).toFixed(1); }   // draw on, then erase into the curl
      G.g.setAttribute("transform", `translate(${(G.x + t * 40 * U).toFixed(1)} ${G.y.toFixed(1)}) rotate(${G.rot})`);
      if (t < .8) for (const l of LEAF) if (Math.abs(l.y - G.y) < 47 && l.x > G.x - 20 && l.x < G.x + 122) l.push = Math.min(4 * U, l.push + .25 * U * dt);
      if (t > 1.05) { G.g.remove(); GUSTS.splice(i, 1); } }
    for (const l of LEAF) { if (!reduce) { l.y += l.v * dt; l.x += ((Math.sin(s * 1.6 + l.ph) * .9 + .3) * U + l.push) * dt; l.push *= Math.pow(.97, dt); }
      if (l.y > y1 + 10) { l.y = VB.y - 10; l.x = Rr(x0 - 70, x1); } if (l.x > x1 + 14) l.x = x0 - 14;
      l.e.setAttribute("transform", `translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${((s * 90 + l.ph * 60) % 360).toFixed(0)})`); }
  } else if (GUSTS.length) { for (const G of GUSTS) G.g.remove(); GUSTS.length = 0; }
  if (se === "winter") for (const f of SNOW) {
    if (!reduce) { f.y += f.v * dt; f.x += Math.sin(s * .8 + f.ph) * .35 * U * dt; f.rot += f.rs * dt; }
    if (f.y > y1 + 12) { f.y = VB.y - 12; f.x = Rr(x0, x1); }
    f.im.setAttribute("transform", `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) rotate(${f.rot.toFixed(0)})`);
  }
}
if (reduce) { const still = () => stepFx(performance.now()); still(); setInterval(still, 1000); }   // placed once, kept still
else { const loop = now => { if (!PAUSED) stepFx(now); else fxLast = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

/* ---------- pause when unseen (efficiency pass, 2026-11-27): when the town is scrolled out of view (phones read the list
   below it) or the tab is hidden, every loop skips its work, SMIL stops and CSS animations hold, so a parked tab costs
   nothing and laptops stay cool. ---------- */
{ let onScreen = true; const scr = document.getElementById("screen");
  const apply = () => { const p = !onScreen || document.hidden; if (p === PAUSED) return; PAUSED = p;
    scr.classList.toggle("paused", p); for (const s of [svg, SFX]) p ? s.pauseAnimations() : s.unpauseAnimations(); };
  new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; apply(); }, { threshold: 0 }).observe(scr);
  document.addEventListener("visibilitychange", apply); }
let tx = -10;
function stepTrain() { tx += 0.3; if (tx > 26) tx = -12; const [a, b] = P(tx, 0), [c, d] = P(0, 0); train.setAttribute("transform", `translate(${(a - c).toFixed(1)},${(b - d).toFixed(1)})`); }
stepParticles(); stepTrain();
if (!reduce) setInterval(() => { if (PAUSED) return; stepParticles(); stepTrain(); }, 1000 / 12);

/* ---------- seasons swap the painted trees ---------- */
/* Like a time switch: the new trees, lawn and fountain are decoded first, then flipped in one update under the view
   transition's crossfade (they used to pop in one by one as each image arrived). At load it applies at once. */
let seaReq = 0;
function setSeason(v) {
  const req = ++seaReq, t0 = TIME_NOW;
  document.querySelectorAll("[data-se]").forEach(b => b.setAttribute("aria-pressed", b.dataset.se === v));
  if (booting) return applySeason(v);
  const fb = PC["props-fountain-0"]?.base, want = [v === "winter" ? "art/ground/ground-frost.webp" : G.lawn];
  if (FOUNTAIN_IM && fb) want.push(todHref(v === "winter" ? fb.replace(/\.webp$/, "-winter.webp") : fb, t0));
  for (const t of trees) { const p = PC[`trees-${v}-${t.kind}`]; if (p) want.push(todHref(p.base, t0)); }
  Promise.all([...new Set(want)].map(h => preload(h, true))).then(() => {
    if (req !== seaReq) return;
    if (TIME_NOW !== t0) return setSeason(v);                            // the time changed meanwhile: decode that look instead
    if (reduce) applySeason(v); else crossfade(() => applySeason(v), () => req !== seaReq);
  });
}
function applySeason(v) {
  document.body.dataset.season = v;
  for (const t of trees) {
    const p = PC[`trees-${v}-${t.kind}`]; if (!p) continue;
    const [W, H] = p.size, k = t.hgt / H, [px, py] = t.at;
    const im = t.g.querySelector("image"); im.dataset.base = p.base; im.setAttribute("href", todHref(p.base, TIME_NOW)); setSize(t.g, W, H);
    t.g.setAttribute("transform", `translate(${(px - W * k / 2).toFixed(1)} ${(py - H * k).toFixed(1)}) scale(${k.toFixed(4)})` + (t.mirror ? ` translate(${W} 0) scale(-1 1)` : ""));
    const sh = t.shadows.find(n => n._ps);
    if (sh) { sh._ps.img.setAttribute("transform", t.g.getAttribute("transform")); const si = sh._ps.img.querySelector("image"); si.setAttribute("href", p.base.replace(/\.webp$/, "@sil.webp")); si.setAttribute("width", W); si.setAttribute("height", H); }
  }
  /* winter ground (Kaye, 2026-11-27): the lawn becomes Cozy Coven's frost ground (tools/winter_ground.py) */
  const lawnIm = defs.querySelector("#g-lawn image"); if (lawnIm) lawnIm.setAttribute("href", v === "winter" ? "art/ground/ground-frost.webp" : G.lawn);
  if (FOUNTAIN_IM) { const fb = PC["props-fountain-0"].base, b = v === "winter" ? fb.replace(/\.webp$/, "-winter.webp") : fb;
    FOUNTAIN_IM.dataset.base = b; FOUNTAIN_IM.setAttribute("href", todHref(b, TIME_NOW)); }
}

/* ---------- windows (case studies) ---------- */
const win = document.getElementById("win"), screen = document.getElementById("screen"), urlEl = document.getElementById("url");
const data = slug => window.SHOPS.find(s => s.slug === slug) || window.EXTRA[slug];
function openCareer(id) {
  const C = window.CAREER, f = C.find(c => c.id === id) || C[0];
  stopClips(); win.classList.remove("app", "about", "resume", "old"); win.classList.add("wide"); win.style.setProperty("--c", "#011b56");
  document.getElementById("wtitle").textContent = "Career · floor directory";
  const span = [2014.5, 2026.5], pct = v => ((v - span[0]) / (span[1] - span[0]) * 100).toFixed(1);
  const dir = C.map(c => `<button class="fl${c.id === f.id ? " on" : ""}" data-id="${c.id}" style="--fc:${c.c}"><b>${c.floor}</b><span>${c.short}</span></button>`).join("");
  const tl = C.map(c => `<i title="${c.company}" style="left:${pct(c.years[0])}%;width:${pct(c.years[1]) - pct(c.years[0])}%;background:${c.c};${c.id === f.id ? "outline:2px solid #fff;z-index:2" : "opacity:.55"}"></i>`).join("");
  document.getElementById("wbody").innerHTML = `<div class="career">
   <nav class="dir" aria-label="Floors"><div class="ind">▲ <b>${f.floor}</b></div>${dir}
    <div class="tl" aria-hidden="true">${tl}<span style="left:0">2014</span><span style="right:0">2026</span></div></nav>
   <article class="det" style="--fc:${f.c}"><p class="kind">${f.floor} · ${f.about}</p><h4>${f.company}</h4>
    ${f.roles.map(r => `<div class="role"><b>${r[0]}</b><span>${r[1]}</span></div>`).join("")}
    <div class="mets">${f.metrics.map(m => `<div class="met"><b>${m[0]}</b><span>${m[1]}</span></div>`).join("")}</div>
    <h5>What I did</h5><ul>${f.did.map(d => `<li>${d}</li>`).join("")}</ul>
    ${f.agents ? `<h5>How agents helped</h5><p>${f.agents}</p>` : ""}
    ${f.needs ? `<p class="needs"><b>Needs you:</b> ${f.needs}</p>` : ""}
    ${f.link ? `<p><a href="#" data-go-shop="${f.link[0]}" style="color:#8a6a4a;font-weight:700">${f.link[1]}</a></p>` : ""}
   </article></div>`;
  document.querySelectorAll(".career .fl").forEach(b => b.onclick = () => openCareer(b.dataset.id));
  document.querySelectorAll("[data-go-shop]").forEach(a => a.onclick = e => { e.preventDefault(); openWin(a.dataset.goShop); });
  if (!win.classList.contains("open")) { win.style.left = "4%"; win.style.top = "7%"; win.classList.add("open"); }
  fitSoon();
  urlEl.textContent = "karlissaablay.com/work/career/" + f.id;
  svg.querySelectorAll(".floorhit").forEach(h => h.classList.toggle("sel", h.dataset.floor === f.id));
}
/* App windows (approved mocks memory/design/app_windows.html and app_windows_2.html): pitch, store or teal badge, a fan of three (phones, or Mac windows
   for desk apps) with a looping clip in the middle, facts, Impact, What I learned, Built with. All media is in
   art/apps/ and only enters the page when the window opens (the HTML is written then); closing pauses the clip and
   drops its src so the download stops. Reduced motion: the clip's poster still instead of the video. A shop with
   `soon` (Moonlit Botica) gets three plain coming-soon Mac frames and no media; `credit` is the fan-art line. */
// Store marks: Font Awesome Free 6.5.2 (brands), CC BY 4.0, fontawesome.com
const PLAY = '<svg viewBox="0 0 512 512" aria-hidden="true"><path d="M325.3 234.3L104.6 13l280.8 161.2-60.1 60.1zM47 0C34 6.8 25.3 19.2 25.3 35.3v441.3c0 16.1 8.7 28.5 21.7 35.3l256.6-256L47 0zm425.2 225.6l-58.9-34.1-65.7 64.5 65.7 64.5 60.1-34.1c18-14.3 18-46.5-1.2-60.8zM104.6 499l280.8-161.2-60.1-60.1L104.6 499z"/></svg>';
const APPLE = '<svg viewBox="0 0 384 512" aria-hidden="true"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>';
const APP_ART = "art/apps/";
function appWin(s) {
  const A = APP_ART, sh = s.shots, still = f => `<img src="${A}${f}.webp" alt="" decoding="async">`;
  const clip = !sh ? "" : reduce ? `<img class="poster" src="${A}${sh.clip}-poster.webp" alt="">`
    : `<video src="${A}${sh.clip}.mp4" poster="${A}${sh.clip}-poster.webp" autoplay muted loop playsinline preload="metadata" aria-label="${s.name}, a short silent clip"></video>`;
  const soon = (k, i) => `<div class="mac ${k}"><i></i><div class="soon">${k === "m" ? `<div><b>${s.soon[i][0]}</b><span>${s.soon[i][1]}</span></div>` : ""}</div></div>`;
  const fan = s.soon ? soon("l", 0) + soon("m", 1) + soon("r", 2)
    : s.desk
    ? `<div class="mac l"><i></i>${still(sh.l)}</div><div class="mac m"><i></i>${clip}</div><div class="mac r"><i></i>${still(sh.r)}</div>`
    : `<div class="ph l">${still(sh.l)}</div><div class="ph m">${clip}</div><div class="ph r">${still(sh.r)}</div>`;
  return `<p class="pitch">${s.pitch}</p>
   ${s.store ? `<div class="store">${PLAY}${APPLE}<b>Coming soon</b><span>to Google Play and the App Store</span></div>` : s.badge ? `<div class="badgerow"><div class="store dev"><b>${s.badge[0]}</b><span>${s.badge[1]}</span></div>${s.visit ? `<a class="visit" href="${s.visit[1]}" target="_blank" rel="noopener">${s.visit[0]} <span aria-hidden="true">↗</span></a>` : ""}</div>` : ""}
   <div class="fan${s.desk ? " desk" : ""}"><div class="aglow"></div>${fan}</div>
   <div class="facts">${s.facts.map(([k, v]) => `<span><b>${k}</b>${v}</span>`).join("")}</div>
   <div class="abody"><h4>Impact</h4><div class="nums">${s.impact.map(([n, t]) => `<div${n.includes("{") ? ' class="todo"' : ""}><b>${n}</b><span>${t}</span></div>`).join("")}</div>
    <h4>What I learned</h4><ul class="learn">${s.learned.map(d => `<li>${d}</li>`).join("")}</ul>
    <h4>Built with</h4><div class="chips">${s.stack.map(t => `<i>${t}</i>`).join("")}</div>${s.credit ? `<p class="credit">${s.credit}</p>` : ""}</div>`;
}
/* About window (approved mock memory/design/about_mock.html, 2026-11-27): headline, intro, How I lead, What that's led
   to, How I work with AI (step chips), Right now, links. Wording lives in EXTRA.about; classes are ab- prefixed. */
function aboutWin(s) {
  const P = t => `<p>${t}</p>`;
  return `<div class="ab-in"><h2 class="ab-h">${s.headline}</h2>${s.intro.map(P).join("")}
   <h4>How I lead</h4><div class="ab-lead">${s.lead.map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join("")}</div>
   <h4>What that's led to</h4><div class="ab-nums">${s.nums.map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join("")}</div>
   <h4>How I work with AI</h4>${P(s.ai.intro)}
   <div class="ab-flow">${s.ai.steps.map(t => `<i>${t}</i>`).join('<em aria-hidden="true">→</em>')}</div>${P(s.ai.outro)}
   <h4>Right now</h4>${s.now.map(P).join("")}
   <div class="ab-links"><a href="mailto:${s.links.email}">${s.links.email}</a><a href="${s.links.linkedin}" target="_blank" rel="noopener">LinkedIn</a><a href="#" data-ab-resume>Résumé</a></div></div>`;
}
/* Résumé window (the vending machine): the quick grab, not the story. Three actions (PDF, LinkedIn, email), one line,
   an at-a-glance role list, and a door into the Career building for the full story. Wording in EXTRA.resume.resume. */
function resumeWin(r) {
  return `<div class="rs"><h2 class="rs-h">${r.title}</h2><p class="rs-sub">${r.sub}</p><p class="rs-line">${r.line}</p>
   <div class="rs-acts"><a class="rs-pdf" href="${r.pdf}" download>Download PDF<span>${r.pages} pages · updated ${r.updated}</span></a>
    <a href="${r.links.linkedin}" target="_blank" rel="noopener">LinkedIn<span>the full history</span></a>
    <a href="mailto:${r.links.email}">Email me<span>${r.links.email}</span></a></div>
   <h4>At a glance</h4><ol class="rs-gl">${r.glance.map(([c, t, y]) => `<li><b>${c}</b><span>${t}</span><i>${y}</i></li>`).join("")}</ol>
   <p class="rs-open">${r.open}</p>
   <p class="rs-more"><a href="#" data-rs-career>The stories behind each job are in the Career building →</a></p></div>`;
}
/* the old town: a sepia paper time capsule, not neon (approved memory/design/oldtown_mock.html, 2026-11-27) */
function oldWin(o) {
  const A = "art/old/";
  return `<div class="ot"><h2>${o.head}</h2>${o.intro.map(p => `<p>${p}</p>`).join("")}
   <h4>From the shelf</h4><div class="shelf">${o.shelf.map(([k, t, m, d]) => `<button class="print" data-big="${A}${k}-big.webp"><img src="${A}${k}-tile.webp" alt="" loading="lazy"><b>${t}</b><i>${m}</i><span>${d}</span></button>`).join("")}</div>
   <h4>The 2017 site</h4><a class="post" href="${o.site.href}" target="_blank" rel="noopener"><img src="${A}site2017.webp" alt="The 2017 karlissaablay.com homepage" loading="lazy"><div><b>${o.site.title}</b><span>${o.site.text}</span><em>${o.site.go}</em></div></a>
   <p class="more">Where this led: <a href="#" data-ot-career>Career</a> · <a href="#" data-ot-about>About</a></p></div>`;
}
let lightbox = null;
function showBig(src, alt) {
  if (!lightbox) { lightbox = document.createElement("div"); lightbox.className = "lightbox"; lightbox.setAttribute("role", "dialog"); lightbox.setAttribute("aria-label", "Enlarged piece");
    lightbox.innerHTML = `<img alt=""><button aria-label="Close">×</button>`; lightbox.onclick = closeBig; document.body.appendChild(lightbox); }
  const im = lightbox.querySelector("img"); im.src = src; im.alt = alt; lightbox.classList.add("on"); lightbox.querySelector("button").focus();
}
function closeBig() { if (!lightbox || !lightbox.classList.contains("on")) return false; lightbox.classList.remove("on"); return true; }
function stopClips() {   // pause and unload any clip, so a closed window stops downloading
  for (const v of win.querySelectorAll("video")) { v.pause(); v.removeAttribute("src"); v.load(); }
}
function openWin(slug) {
  if (slug === "career") return openCareer("marigold");
  const s = data(slug); if (!s) return;
  const big = !!(s.pitch || s.headline || s.old);   // app and About windows share the wide, self-scrolling .win.app frame
  stopClips(); win.classList.remove("wide"); win.classList.toggle("app", big); win.classList.toggle("about", !!s.headline); win.classList.toggle("resume", !!s.resume); win.classList.toggle("old", !!s.old);
  win.style.setProperty("--c", s.c); document.getElementById("wtitle").textContent = s.name;
  document.getElementById("wbody").innerHTML = s.pitch ? appWin(s) : s.headline ? aboutWin(s) : s.resume ? resumeWin(s.resume) : s.old ? oldWin(s.old) : "";   // every window now has its own layout (the generic one was retired 2026-11-27)
  const rl = win.querySelector("[data-ab-resume]"); if (rl) rl.onclick = e => { e.preventDefault(); openWin("resume"); };
  const rc = win.querySelector("[data-rs-career]"); if (rc) rc.onclick = e => { e.preventDefault(); openCareer("rebrandly"); };
  win.querySelectorAll(".print").forEach(b => b.onclick = () => showBig(b.dataset.big, b.querySelector("b").textContent));
  const oc = win.querySelector("[data-ot-career]"); if (oc) oc.onclick = e => { e.preventDefault(); openCareer("rebrandly"); };
  const oa = win.querySelector("[data-ot-about]"); if (oa) oa.onclick = e => { e.preventDefault(); openWin("about"); };
  if (big) {   // wider: centred with a little jitter, kept inside the town
    const W = screen.clientWidth, w = Math.min(760, W * .94), j = (Math.random() - .5) * Math.min(80, W - w);
    win.style.left = Math.max(0, (W - w) / 2 + j) + "px"; win.style.top = (52 + Math.random() * 14) + "px";   // under the menu bar; fitWin keeps the bottom on screen
  } else { win.style.left = (18 + Math.random() * 30) + "%"; win.style.top = (14 + Math.random() * 12) + "%"; }
  win.classList.remove("open"); void win.offsetWidth; win.classList.add("open"); win.scrollTop = 0;   // a new window starts at its top
  win.style.maxHeight = ""; fitWin();
  const v = win.querySelector("video"); if (v) v.play().catch(() => {});
  const path = slug === "resume" ? "/resume" : slug === "about" ? "/about" : slug === "archive" ? "/old-town" : "/work/" + slug;
  urlEl.textContent = "karlissaablay.com" + path; document.getElementById("wclose").focus();
}
/* Rule (Kaye, 2026-11-27): a window never runs past the bottom of what you can see. Its height is capped to the visible
   part of the town (under the menu bar, above the viewport's bottom edge) and it is nudged up when it would overhang.
   Runs on open, whenever its content changes size (images loading, career floors), on resize, and while dragging. */
const FIT_GAP = 12;
function fitWin() {
  if (!win.classList.contains("open")) return;
  const fixed = getComputedStyle(win).position === "fixed", sr = screen.getBoundingClientRect();
  const mb = document.querySelector(".menubar"), mbB = mb ? mb.getBoundingClientRect().bottom : 0;
  const vh = window.visualViewport ? visualViewport.height : innerHeight;
  const top = Math.max(fixed ? 0 : sr.top, 0, mbB) + 8, bot = Math.min(fixed ? vh : sr.bottom, vh) - FIT_GAP;
  // layout numbers, not getBoundingClientRect: the pop-in animation scales the window while it opens
  const winTop = fixed ? parseFloat(getComputedStyle(win).top) : sr.top + win.offsetTop;
  win.style.maxHeight = Math.max(160, fixed ? bot - winTop : bot - top) + "px";   // phones pin the top in CSS, so only the height can give
  if (fixed) return;
  const t = sr.top + win.offsetTop, b = t + win.offsetHeight;
  let dy = 0; if (b > bot) dy = bot - b; if (t + dy < top) dy = top - t;
  if (dy) win.style.top = (win.offsetTop + dy) + "px";
  const W = screen.clientWidth; if (win.offsetLeft + win.offsetWidth > W) win.style.left = Math.max(0, W - win.offsetWidth) + "px";
}
const fitSoon = (() => { let q = 0; return () => { if (!q) q = requestAnimationFrame(() => { q = 0; fitWin(); }); }; })();
new ResizeObserver(fitSoon).observe(win);
addEventListener("resize", fitSoon); if (window.visualViewport) visualViewport.addEventListener("resize", fitSoon);
function closeWin() { stopClips(); win.classList.remove("open"); svg.querySelectorAll(".floorhit").forEach(h => h.classList.remove("sel")); urlEl.textContent = "karlissaablay.com/"; }
window.openWin = openWin; window.openCareer = openCareer;
document.getElementById("wclose").onclick = closeWin;
document.addEventListener("keydown", e => { if (e.key === "Escape") { if (closeBig()) return; closeWin(); } });   // Esc closes an enlarged piece first
document.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openWin(b.dataset.open));
document.querySelector("[data-go=town]").onclick = closeWin;
document.querySelector("[data-go=work]").onclick = () => { closeWin(); document.getElementById("list").scrollIntoView({ behavior: reduce ? "auto" : "smooth" }); };   // phones: "work" jumps to the shop list
(function () { const bar = document.getElementById("wbar"); let sx, sy, ox, oy, drag = false;
  bar.addEventListener("pointerdown", e => { if (e.target.tagName === "BUTTON") return; drag = true; bar.setPointerCapture(e.pointerId); sx = e.clientX; sy = e.clientY; ox = win.offsetLeft; oy = win.offsetTop; });
  bar.addEventListener("pointermove", e => { if (!drag) return; win.style.left = (ox + e.clientX - sx) + "px"; win.style.top = (oy + e.clientY - sy) + "px"; fitWin(); });   // a drag can't push it past the bottom either
  bar.addEventListener("pointerup", () => drag = false); })();

/* view switch: phones can ask for the desktop layout (buildings tappable, full town), and come back */
for (const [id, v] of [["to-desktop", "desktop"], ["to-phone", "phone"]]) { const b = document.getElementById(id);
  if (b) b.onclick = () => { try { v === "desktop" ? localStorage.setItem("view", "desktop") : localStorage.removeItem("view"); } catch (e) {} location.reload(); }; }
/* phone list: each shop's short `tag` (what it is), not its building type */
/* phone list: pop-out building cards (Kaye's pick B, memory/design/tiles_mock.html, 2026-11-27): a wash of the shop's
   colour, its building as first painted (own ground tile and windows, tools/tile_art.py) popping out of the card's top, a small label, the name and its short `tag`. Light or
   dark follows the phone's own setting. The pictures load lazily, only as the list scrolls near. */
const list = document.getElementById("list");
list.insertAdjacentHTML("beforeend", '<div class="list-head"><h2>The shops</h2><p>Tap one to step inside</p></div>');
for (const s of [...window.SHOPS,
  { slug: "archive", name: "Old Town", label: "2013–2020", tag: "My work before product, and the 2017 site", c: "#8a6a4a", pic: "art/tiles/old-arch.webp" },
  { slug: "resume", name: "Résumé", label: "Résumé", tag: "PDF, LinkedIn and email", c: "#ff5e97", pic: "art/pieces/props-street-0.webp" }]) {
  const b = document.createElement("button"); b.className = "tile"; b.style.setProperty("--c", s.c);
  b.innerHTML = `<img src="${s.pic || `art/tiles/${s.slug}.webp`}" alt="" loading="lazy" decoding="async"><i>${s.label || ""}</i><b>${s.name}</b><span>${s.tag || s.kind}</span>`;
  b.onclick = () => openWin(s.slug); list.appendChild(b);
}

/* ---------- time of day (real Denver time by default) + season ---------- */
/* Switching time swaps every sprite to its baked look in one frame, once all of that look's images are decoded (so
   nothing can show half-drawn), while the sky, ground tint, lights and shadow layers fade over 0.5 s. Code-drawn parts
   (rail, piers, fence, seawall) get their colours recomputed with the same matrices. Reduced motion: instant. */
const VEC = [];
for (const n of svg.querySelectorAll(".dim:not(image), .dim:not(image) *")) for (const a of ["fill", "stroke"]) {
  const v = n.getAttribute(a); if (v && /^#[0-9a-f]{6}$/i.test(v)) VEC.push([n, a, v.slice(1).match(/../g).map(h => parseInt(h, 16) / 255)]);
}
const vecColour = (c, m) => "#" + [0, 1, 2].map(r => Math.round(255 * Math.max(0, Math.min(1, m[r * 5] * c[0] + m[r * 5 + 1] * c[1] + m[r * 5 + 2] * c[2] + m[r * 5 + 4])))).map(n => n.toString(16).padStart(2, "0")).join("");
let todReq = 0;
function swapTime(t) {
  TIME_NOW = t;
  for (const im of todImgs) im.setAttribute("href", im.dataset.lit ? litHref(im.dataset.lit, t) : todHref(im.dataset.base, t));
  for (const [n, a, c] of VEC) n.setAttribute(a, t === "day" ? "#" + c.map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join("") : vecColour(c, TOD[t]));
}
function preloadTime(t, hi) { return Promise.all([...todImgs.map(im => preload(im.dataset.lit ? litHref(im.dataset.lit, t) : todHref(im.dataset.base, t), hi)), ...todFrames.map(b => preload(todHref(b, t), hi))]); }
/* The day gleam's sweeping masks are invisible at dusk/night but kept re-running every dusk/night filter each frame
   (60 -> 20 fps), so they rest then. (display:none on the gleam is not an
   option: it changes how Chrome renders the relit sprites.) */
const gleamAnims = [...defs.querySelectorAll('linearGradient[id^="gleamG"] > animateTransform')].map(a => [a, a.parentNode]);
function restGleam(rest) {   // taken out at dusk/night, put back at day (their begin offsets keep the document-timeline phase)
  for (const [a, p] of gleamAnims) if (rest) a.remove(); else if (!a.parentNode) p.appendChild(a);
}
/* Flashing, for good (2026-11-27): CSS transitions on SVG children (lights, shadows, tint, sky, billboard fills) made Chrome
   re-raster the whole town every frame for up to 2 s while ~700 new sprites uploaded, and while anything animates Chrome
   draws frames with not-yet-decoded images left out: on a Retina Mac, buildings blinked out mid-switch. So the town never
   animates a switch: it flips in one update with transitions off (`.instant`), and the browser's view transition crossfades
   a captured picture of the old frame into the new one on the GPU. No view transitions (older browsers): an instant flip. */
let vtNow = null;   // the running crossfade: a new one waits for it (starting one skips the old, a hard cut mid-fade)
function crossfade(swap, stale) {
  const flip = () => { if (stale()) return; screen.classList.add("instant"); swap(); getComputedStyle(svg).opacity; };
  if (!document.startViewTransition) { flip(); screen.classList.remove("instant"); return; }
  if (vtNow) { vtNow.finished.finally(() => { if (!stale()) crossfade(swap, stale); }); return; }
  const vt = vtNow = document.startViewTransition(flip);
  vt.finished.finally(() => { if (vtNow === vt) vtNow = null; screen.classList.remove("instant"); });
}
function setTime(t) {
  const first = booting || !screen.dataset.relit; screen.dataset.relit = 1;
  const req = ++todReq, go = () => {
    if (req !== todReq) return;
    const swap = () => { restGleam(t !== "day"); swapTime(t); screen.dataset.time = t; setSun(t); };
    if (first || reduce) { screen.classList.add("instant"); swap(); getComputedStyle(svg).opacity; screen.classList.remove("instant"); }
    else crossfade(swap, () => req !== todReq);
  };
  if (first) { go(); preloadTime(t); }                    // at load: flip at once, then decode the walk frames for this time
  else preloadTime(t, true).then(() => preloadTime(t, true)).then(go);   // the 2nd pass catches sprites a season switch swapped meanwhile
  document.querySelectorAll("[data-t]").forEach(b => b.setAttribute("aria-pressed", b.dataset.t === t));
}
// decode the other times' images in the background so a switch is instant
READY.then(() => setTimeout(() => ["day", "dusk", "night"].reduce((p, t) => p.then(() => preloadTime(t)), Promise.resolve()), 300));   // after the loading cover, so slow wifi spends itself on the town first
document.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { autoTime = false; setTime(b.dataset.t); });   // a visitor's pick sticks: the clock stops steering
document.querySelectorAll("[data-se]").forEach(b => b.onclick = () => setSeason(b.dataset.se));
function clock() { const d = new Date(); const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit" });
  document.getElementById("clock").textContent = "Denver " + f.format(d);
  return +new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", hourCycle: "h23" }).format(d); }
const timeFor = h => h >= 7 && h < 16 ? "day" : h >= 16 && h < 18 ? "dusk" : "night";   // same rule as the loading cover's head script
let autoTime = true;   // follow the Denver clock until the visitor picks a time (or the URL sets one)
/* the clock keeps steering (2026-11-28): every 30 s, and on coming back to the tab, a page left open across 7am, 4pm or
   6pm switches with the usual crossfade. Not while hidden: the view transition needs a visible page. */
const followClock = () => { const t = timeFor(clock()); if (autoTime && !document.hidden && !booting && t !== screen.dataset.time) setTime(t); };
const hr = clock(); setInterval(followClock, 30000); document.addEventListener("visibilitychange", followClock);
let booting = true;                                     // the clock's time and any ?time= apply instantly at load
setTime(timeFor(hr));
{ const m = +new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "numeric" }).format(new Date());
  setSeason(m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter"); }
{ const q = new URLSearchParams(location.search);
  if (q.get("season")) setSeason(q.get("season")); if (q.get("time")) { autoTime = false; setTime(q.get("time")); }
  if (q.get("career")) { win.style.animation = "none"; openCareer(q.get("career")); }
  if (q.get("open")) { win.style.animation = "none"; openWin(q.get("open")); } }
booting = false;
/* ---------- loading cover (Kaye's pick, memory/design/loading_c.html option 3, 2026-11-27): waits until every image the
   town is showing right now, plus every walking frame for this time of day, is decoded; the agents on the card arrive
   with the progress and the blurred town sharpens. Lifts after 10 s at most; the rest keeps loading underneath. ---------- */
(() => {
  const cover = document.getElementById("loader"); if (!cover) return townReady();
  const T = TIME_NOW, hrefs = new Set();
  for (const im of document.querySelectorAll("svg.town image")) { const h = im.getAttribute("href"); if (h && !h.startsWith("blob:")) hrefs.add(h); }
  for (const a of AGENTS) if (a.frames) for (let f = 1; f <= 5; f++) hrefs.add(todHref(`art/agents/${a.id.replace(/ /g, "-")}-${f}.webp`, T));
  for (const im of document.querySelectorAll(".villager image")) { const b = im.dataset.base; if (b) hrefs.add(todHref(b.replace("walkA", "walkB"), T)); }
  const team = [...cover.querySelectorAll(".lc-team img")], n = cover.querySelector(".lc-n"), N = hrefs.size;
  let done = 0, over = false;
  const show = () => { const k = over ? team.length : Math.floor(team.length * done / N);
    team.forEach((m, i) => m.classList.toggle("in", i < k)); n.textContent = `${k} of ${team.length} agents here`;
    cover.style.setProperty("--b", (2.5 + 11.5 * (1 - (over ? 1 : done / N))).toFixed(1) + "px"); };   // stays a touch soft: the preview is small
  const finish = () => { if (over) return; over = true; show();
    setTimeout(() => { cover.classList.add("gone"); townReady(); setTimeout(() => cover.remove(), 800); }, reduce ? 0 : 450); };
  show(); for (const h of hrefs) preload(h).then(() => { done++; if (!over) show(); if (done === N) finish(); });
  setTimeout(finish, 10000);
})();
/* ---------- ?edit=1: click an extra (or the sign) to select it, drag it on the grid, resize it ---------- */
if (EDIT) {
  const grid = el("g", { class: "editgrid" }); svg.insertBefore(grid, scene);
  for (let x = -16; x <= 26; x++) { const [a, b] = P(x, -8), [c, d] = P(x, 18); el("line", { x1: a, y1: b, x2: c, y2: d, class: x % 2 ? "" : "major" }, grid); }
  for (let y = -8; y <= 18; y++) { const [a, b] = P(-16, y), [c, d] = P(26, y); el("line", { x1: a, y1: b, x2: c, y2: d, class: y % 2 ? "" : "major" }, grid); }
  for (let x = -16; x <= 26; x += 2) for (let y = -8; y <= 18; y += 2) { const [a, b] = P(x, y); el("text", { x: a, y: b - 1.5 }, grid).textContent = `${x},${y}`; }
  const foot = el("polygon", { class: "editfoot" }, svg);
  const panel = document.createElement("div"); panel.className = "editpanel";
  panel.innerHTML = `<button id="efold" title="Fold the panel">–</button><b id="ename">Click something to move it</b>
    <small>Signs, scenes, trees, lamps, vehicles and street furniture move. Buildings stay put.</small>
    <div class="row"><select id="epick"><option value="">pick from the list…</option></select><button id="ebehind">the one behind</button></div>
    <div class="row"><span>along the main street</span><button data-d="x,-1">↖</button><button data-d="x,1">↘</button></div>
    <div class="row"><span>along the cross street</span><button data-d="y,-1">↗</button><button data-d="y,1">↙</button></div>
    <div class="row"><span>size</span><button data-d="k,-1">smaller</button><button data-d="k,1">bigger</button></div>
    <div class="row"><span>grid step</span><select id="estep"><option value="1">1 tile</option><option value="0.5">½ tile</option><option value="0.25" selected>¼ tile</option></select></div>
    <div class="row"><button id="eflip">Flip</button><button id="edel">Delete</button><button id="eundo">Reset this</button></div>
    <div class="row"><select id="eadd"><option value="">add something…</option></select><button id="eaddgo">Add</button></div>
    <div class="row"><button id="ereset">Reset all</button></div>
    <button id="ecopy">Copy all values</button><span id="ecopied"></span>`;
  document.getElementById("screen").appendChild(panel);
  document.getElementById("efold").onclick = () => { panel.classList.toggle("folded"); document.getElementById("efold").textContent = panel.classList.contains("folded") ? "+" : "–"; };
  let sel = null, stack = [];   // sel: "billboard" or a movable key; stack: everything under the last click, top first
  const pick = document.getElementById("epick"), label = k => k === "billboard" ? "Intro sign" : movables[k].name[0].toUpperCase() + movables[k].name.slice(1);
  const fillPick = () => {
    pick.length = 1; const count = {};
    for (const k of ["billboard", ...Object.keys(movables).sort((a, b) => label(a).localeCompare(label(b)))]) {
      const n = label(k), i = count[n] = (count[n] || 0) + 1, o = document.createElement("option");
      o.value = k; o.textContent = (k === "billboard" || k.startsWith("scene-") ? n : `${n} ${i}`) + (moves[k]?.del ? " (deleted)" : ""); pick.appendChild(o);
    }
  };
  fillPick();
  const addSel = document.getElementById("eadd");
  const CATALOG = [...Object.keys(PC).filter(id => /^(trees-autumn|villager|props-(water|street|transit|vehicles|yatai|alley|plaza|landmarks))-/.test(id)),
    ...Object.keys(B).filter(id => id.startsWith("scene-"))];
  for (const id of CATALOG.sort((a, b) => pieceName(a).localeCompare(pieceName(b)))) {
    const o = document.createElement("option"); o.value = id; o.textContent = pieceName(id); addSel.appendChild(o);
  }
  document.getElementById("eaddgo").onclick = () => {
    const id = addSel.value; if (!id) return;
    const cx = 5.5, cy = 7.3;                                        // new things appear on the open stretch of main street, then get dragged
    const tk = id.match(/^trees-autumn-(\d)$/), h = tk ? TREE_H[+tk[1]] : B[id] ? 0 : Math.round(PC[id].size[1] * .35);
    const a = { key: "add-" + Date.now().toString(36) + "-" + adds.length, id, gx: snap(cx), gy: snap(cy), h };
    adds.push(a); addThing(a);
    if (document.body.dataset.season) setSeason(document.body.dataset.season);
    sortScene(); fillPick(); sel = a.key; show();
  };
  document.getElementById("eflip").onclick = () => {
    if (!sel || sel === "billboard") return;
    const o = moves[sel] = Object.assign({ dx: 0, dy: 0, k: 1 }, moves[sel]); o.f = !o.f; apply();
  };
  document.getElementById("edel").onclick = () => {
    if (!sel || sel === "billboard") return;
    const ai = adds.findIndex(a => a.key === sel);
    if (ai >= 0) {                                                   // an added thing goes away completely
      const m = movables[sel]; m.r.outer.remove(); m.r.shadows.forEach(n => n.remove());
      items.splice(items.indexOf(m.r.item), 1); const ti = trees.indexOf(m.r); if (ti >= 0) trees.splice(ti, 1);
      adds.splice(ai, 1); delete movables[sel]; delete moves[sel]; sel = null; fillPick(); sortScene(); show(); return;
    }
    const o = moves[sel] = Object.assign({ dx: 0, dy: 0, k: 1 }, moves[sel]); o.del = true; apply(); fillPick();
  };
  pick.onchange = () => { if (pick.value) { sel = pick.value; show(); } };
  document.getElementById("ebehind").onclick = () => { if (stack.length > 1) { sel = stack[(stack.indexOf(sel) + 1) % stack.length]; show(); } };
  const step = () => +document.getElementById("estep").value, snap = v => +(Math.round(v / step()) * step()).toFixed(3);
  const values = () => {
    const mv = {}; for (const [k, o] of Object.entries(moves)) if (o.dx || o.dy || (o.k && o.k !== 1) || o.f || o.del) mv[k] = o;
    return { billboard: { gx: bbAt.gx, gy: bbAt.gy, h: bbAt.h }, moves: mv, adds };
  };
  const save = () => { try { localStorage.setItem("town-edit", JSON.stringify(values())); } catch (e) { /* preview only */ } };
  const show = () => {
    document.querySelectorAll(".picked").forEach(n => n.classList.remove("picked"));
    let box = null;
    if (sel === "billboard") { billboard.outer.classList.add("picked"); box = billboard.item.box; document.getElementById("ename").textContent = "Intro sign"; }
    else if (sel) { const m = movables[sel]; m.r.outer.classList.add("picked"); box = m.r.item.box; document.getElementById("ename").textContent = m.name[0].toUpperCase() + m.name.slice(1); }
    pick.value = sel || "";
    foot.setAttribute("points", box ? pts([[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]].map(([x, y]) => P(x, y))) : "");
    save();
  };
  const apply = () => { if (sel === "billboard") drawBillboard(); else placeMove(movables[sel]); sortScene(); show(); };
  const nudge = (k, d) => {
    if (!sel) return;
    if (sel === "billboard") { if (k === "k") bbAt.h = Math.max(100, Math.min(420, bbAt.h + 10 * d)); else bbAt["g" + k] = snap(bbAt["g" + k] + step() * d); }
    else {
      const o = moves[sel] = Object.assign({ dx: 0, dy: 0, k: 1 }, moves[sel]);
      if (k === "k") o.k = +Math.max(.4, Math.min(2.5, o.k + .05 * d)).toFixed(2); else o["d" + k] = snap(o["d" + k] + step() * d);
    }
    apply();
  };
  panel.addEventListener("click", e => { const b = e.target.closest("[data-d]"); if (b) { const [k, d] = b.dataset.d.split(","); nudge(k, +d); } });
  document.getElementById("eundo").onclick = () => { if (sel === "billboard") Object.assign(bbAt, BILLBOARD); else if (sel) moves[sel] = Object.assign({ dx: 0, dy: 0, k: 1 }, MOVES[sel]); if (sel) { apply(); fillPick(); } };
  document.getElementById("ereset").onclick = () => {
    if (!confirm("Undo every change in the editor (moves, flips, deletes and added things)?")) return;
    try { localStorage.removeItem("town-edit"); } catch (e) { /* preview only */ }
    location.reload();
  };
  document.getElementById("ecopy").onclick = () => {
    navigator.clipboard?.writeText(JSON.stringify(values()));
    document.getElementById("ecopied").textContent = "Copied. Paste it to me.";
  };
  function toGrid(e) {
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const u = (q.x - OX) / (TW / 2), v = (q.y - OY) / (TH / 2); return [(u + v) / 2, (v - u) / 2];
  }
  let drag = null;
  svg.addEventListener("pointerdown", e => {
    const under = [];
    for (const n of document.elementsFromPoint(e.clientX, e.clientY)) {
      const k = n.closest(".bb") ? "billboard" : n.closest("[data-mv]")?.dataset.mv;
      if (k && !under.includes(k)) under.push(k);
    }
    if (!under.length) return;
    stack = under; if (!under.includes(sel)) sel = under[0]; show();   // a click on the selected thing keeps it, even behind others
    const o = sel === "billboard" ? { dx: bbAt.gx, dy: bbAt.gy } : Object.assign({ dx: 0, dy: 0, k: 1 }, moves[sel]);
    e.preventDefault(); svg.setPointerCapture(e.pointerId); drag = { g: toGrid(e), x: o.dx, y: o.dy };
  });
  svg.addEventListener("pointermove", e => {
    if (!drag) return;
    const [x, y] = toGrid(e), nx = snap(drag.x + x - drag.g[0]), ny = snap(drag.y + y - drag.g[1]);
    if (sel === "billboard") { if (nx === bbAt.gx && ny === bbAt.gy) return; bbAt.gx = nx; bbAt.gy = ny; }
    else { const o = moves[sel] = Object.assign({ dx: 0, dy: 0, k: 1 }, moves[sel]); if (nx === o.dx && ny === o.dy) return; o.dx = nx; o.dy = ny; }
    apply();
  });
  svg.addEventListener("pointerup", () => { drag = null; });
  show();
}
})();


/* ---------- film grain (Lofi Night's): 4 frames of white/black specks, |v|/2 alpha, in one 256x1024 strip ---------- */
(() => {
  const g = document.getElementById("grain"); if (!g) return;
  const c = document.createElement("canvas"); c.width = 256; c.height = 1024;
  const x = c.getContext("2d"), im = x.createImageData(256, 1024), d = im.data;
  for (let i = 0; i < 256 * 1024; i++) {
    const v = Math.floor(Math.random() * 511) - 255, a = Math.abs(v) >> 1, w = v > 0 ? 255 : 0;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = w; d[i * 4 + 3] = a;
  }
  x.putImageData(im, 0, 0);
  c.toBlob(b => { if (b) g.style.setProperty("--grain", `url(${URL.createObjectURL(b)})`); });
})();

