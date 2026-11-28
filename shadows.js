/* Baked shadows (Kaye, 2026-11-27). The building, contact and vehicle shadows are ~150 blurred shapes; on a weak machine
   (no GPU, slow CPU) re-blurring them every frame cost ~25% of the frame rate. So once the town is drawn, they're
   painted once into one flat picture (made in the browser, nothing downloaded) and the live layers are hidden.
   The picture is re-made when the time of day changes (shadows lengthen at dusk, fade at night); the live layers show
   while it's being made, so the switch still fades. ?edit=1 keeps them live so they follow drags. If the browser won't
   let the picture be made, the live shadows simply stay. */
(() => {
  if (new URLSearchParams(location.search).has("edit")) return;
  const svg = document.getElementById("town"), scr = document.getElementById("screen");
  const layers = [".shadows", ".contact", ".vshadow"].map(s => svg.querySelector(":scope > " + s)).filter(Boolean);
  if (!layers.length) return;
  let bakeEl = null, url = null, job = 0;
  const live = on => layers.forEach(l => l.style.display = on ? "" : "none");
  async function bake() {
    const my = ++job; live(true);
    await new Promise(r => setTimeout(r, 650));                 // let the 0.5 s time-of-day fade settle first
    if (my !== job) return;
    try {
      const ops = layers.map(l => +getComputedStyle(l).opacity);
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const l of layers) { const b = l.getBBox(); if (!b.width) continue; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); }
      if (x1 <= x0) return;
      const pad = 12; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
      const w = x1 - x0, h = y1 - y0, ppu = svg.getScreenCTM().a * (devicePixelRatio || 1);
      const k = Math.min(4096 / w, 4096 / h, Math.max(1.5, ppu));   // pixels per town unit: screen sharpness, capped
      const body = layers.map((l, i) => `<g opacity="${ops[i]}">${l.innerHTML}</g>`).join("");
      const ids = [...new Set([...body.matchAll(/url\(#([\w-]+)\)/g)].map(m => m[1]))];
      const defs = ids.map(id => { const d = document.getElementById(id); return d ? d.outerHTML : ""; }).join("");
      const doc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="${Math.round(w * k)}" height="${Math.round(h * k)}"><defs>${defs}</defs>${body}</svg>`;
      const src = URL.createObjectURL(new Blob([doc], { type: "image/svg+xml" })), img = new Image();
      img.src = src; await img.decode(); URL.revokeObjectURL(src);
      const cv = document.createElement("canvas"); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise(r => cv.toBlob(r, "image/png"));
      if (!blob || my !== job) return;
      if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob);
      if (!bakeEl) { bakeEl = document.createElementNS("http://www.w3.org/2000/svg", "image"); bakeEl.setAttribute("class", "shadow-bake");
        bakeEl.setAttribute("preserveAspectRatio", "none"); svg.insertBefore(bakeEl, layers[0]); }
      Object.entries({ x: x0, y: y0, width: w, height: h, href: url }).forEach(([a, v]) => bakeEl.setAttribute(a, v));
      await bakeEl.decode?.().catch(() => {});
      if (my === job) { bakeEl.style.opacity = ""; live(false); }   // one update: the picture in, the live layers out
      window.__shadowBake = { w: cv.width, h: cv.height, k: +k.toFixed(2) };   // test hook
    } catch (e) { live(true); console.warn("shadow bake skipped:", e); }
  }
  /* the old picture hides while the live layers show; only the newest bake shows its picture again (a superseded one used
     to un-hide the stale picture on top of the live layers: doubled, darker shadows for ~0.5 s after quick switches) */
  const go = () => { if (bakeEl) bakeEl.style.opacity = 0; bake(); };
  new MutationObserver(go).observe(scr, { attributes: true, attributeFilter: ["data-time"] });
  (document.readyState === "complete" ? Promise.resolve() : new Promise(r => addEventListener("load", r))).then(go);
})();
