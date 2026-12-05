/* Импорт XML (owner 2026-12-05, «Импорт XML» in ＋): Alight Motion presets (.xml) -> an Eframe project with SLOTS.
 * The file is DATA: parsed with DOMParser as XML (no scripts, no external entities, nothing is run), only known tags and
 * attributes are read, every number is checked and clamped, names are kept as plain text (escaped where shown) and the
 * media URIs inside (content://...) are never opened: each media of the preset becomes a slot the user fills with his own.
 * v2 (owner sent ~200 presets, 2026-12-05): photo/video layers, coloured rectangles/circles/stars, text, groups
 * (embedScene, flattened), blending modes, Pulsate zoom trick, motion blur and ~45 AM effects mapped onto Eframe's own
 * effects (values and keys converted; AM keeps effect sizes in layer pixels, Eframe in parts of the layer).
 * Everything else is listed back as «не перенеслось». */
import { EFFECTS, newEfx } from "./effects.js";

const MAX = 2 * 1024 * 1024;
const num = (v, d = 0, lo = -1e6, hi = 1e6) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const vec = (s, n) => String(s || "").split(",").slice(0, n).map((x) => num(x));
const NUMRE = "(-?[\\d.]+(?:e-?\\d+)?)";
const BEZ = new RegExp(`^(?:local\\s+)?cubicBezier\\s+${NUMRE}\\s+${NUMRE}\\s+${NUMRE}\\s+${NUMRE}$`, "i");
const bez = (e) => {   // "[local] cubicBezier x1 y1 x2 y2" -> [x1,y1,x2,y2]; anything else (linear, elastic, random...) = linear
  const m = BEZ.exec(String(e || "").trim());
  return m ? [num(m[1], 0, 0, 1), num(m[2], 0, -2, 3), num(m[3], 1, 0, 1), num(m[4], 1, -2, 3)] : [0, 0, 1, 1];
};
const kids = (el, tag) => [...el.children].filter((c) => c.tagName === tag);
const prop = (el, name) => kids(el, "property").find((p) => p.getAttribute("name") === name);
const col = (s) => { const m = /^#([0-9a-f]{2})?([0-9a-f]{6})$/i.exec(String(s || "").trim()); return m ? { hex: `#${m[2].toLowerCase()}`, a: m[1] ? parseInt(m[1], 16) / 255 : 1 } : null; };
const hsl2hex = (h, s, l) => {   // AM keeps tint colours as (hue°, saturation, lightness offset)
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return `#${[f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("")}`;
};

/** a property/transform element -> { v } or { keys: [{ t (0..1 of the layer), v, e }] }; AM puts the curve on the key it arrives at */
function track(el, parse) {
  const kf = kids(el, "kf");
  if (!kf.length) return { v: parse(el.getAttribute("value")) };
  const raw = kf.slice(0, 400).map((k) => ({ t: num(k.getAttribute("t"), 0, 0, 1), v: parse(k.getAttribute("v")), ein: bez(k.getAttribute("e")) })).sort((a, b) => a.t - b.t);
  return { keys: raw.map((k, i) => ({ t: k.t, v: k.v, e: raw[i + 1] ? raw[i + 1].ein : [0, 0, 1, 1] })) };
}
const mapTr = (tr, f) => (tr.keys ? { keys: tr.keys.map((k) => ({ ...k, v: f(k.v) })) } : { v: f(tr.v) });
const first = (tr) => (tr.keys ? tr.keys[0].v : tr.v);
const at = (tr, p) => {   // value of a numeric track at part p of the layer (for multiplying stacked pulsates)
  if (!tr.keys) return tr.v;
  const K = tr.keys; if (p <= K[0].t) return K[0].v; if (p >= K[K.length - 1].t) return K[K.length - 1].v;
  for (let i = 0; i < K.length - 1; i++) if (p >= K[i].t && p <= K[i + 1].t) { const f = (p - K[i].t) / (K[i + 1].t - K[i].t || 1); return K[i].v + (K[i + 1].v - K[i].v) * f; }
  return K[K.length - 1].v;
};

/* ---------- AM effect -> Eframe effect ----------
 * Each entry gets G = reader of the AM effect's properties and the layer's size in pixels (lw, lh), and returns
 * [eframeId, { param: number | track }] or null (= nothing to draw, e.g. Lift with fill 0). Tracks keep their keys. */
const clampTo = (id, k, v) => { const d = EFFECTS[id]?.params.find((x) => x[0] === k); return d && typeof d[2] === "number" && d[3] > d[2] ? Math.max(d[2], Math.min(d[3], v)) : v; };
const ctr = (G, lw, lh) => { const c = G.v("centerPoint", (s) => vec(s, 2), [0, 0]); return { cx: mapTr(c, (v) => 50 + (v[0] / lw) * 100), cy: mapTr(c, (v) => 50 + (v[1] / lh) * 100) }; };
const blurAmt = (k) => (G) => ({ amt: G.n("strength", 0, (v) => v * k) });
const EFX_MAP = {
  exposure: (G) => ["expo", { ev: G.n("exposure", 0, (v) => v), gam: G.n("gamma", 1, (v) => v * 100), off: G.n("offset", 0, (v) => v * 100) }],
  lift: (G) => (first(G.n("fill", 0, (v) => v)) ? "skip" : null),
  tile: (G) => ["tile", { off: G.n("phase", 0, (v) => v * 100), mir: G.b("mirror") ? 1 : 0, offv: G.b("vertoffs") ? 1 : 0, rot: G.n("angle", 0, (v) => v) }],
  satvib: (G) => { const vib = first(G.n("vib", 1, (v) => v)); return ["huesh", { deg: 0, sat: G.n("saturation", 0, (v) => (1 + v) * 100 * (vib > 1 ? 1 + (vib - 1) * 0.25 : 1)) }]; },
  gaussianblur: (G) => ["gblur", blurAmt(50)(G)], fastboxblur: (G) => ["gblur", blurAmt(150)(G)], boxblur: (G) => ["gblur", blurAmt(150)(G)], boxblur3: (G) => ["gblur", blurAmt(150)(G)],
  dblur: (G) => ["dblur", { amt: G.n("strength", 0, (v) => v * 100), ang: G.n("angle", 0, (v) => v) }],
  zoomblur: (G, lw, lh) => ["rblur", { amt: G.n("strength", 0, (v) => v * 100), ...ctr(G, lw, lh) }],
  spinblur: (G, lw, lh) => ["sblur", { amt: G.n("angle", 0, (v) => Math.abs(v)), ...ctr(G, lw, lh) }],
  sharpen: (G) => ["sharpen", { amt: G.n("strength", 0, (v) => v * 100), rad: G.n("radius", 1, (v) => v) }],
  wavewarp: (G, lw) => ["wave", { amt: G.n("m2", 0, (v) => Math.abs(v) * 12), len: G.n("m1", 25, (v) => (v < 50 ? 25 : (v / lw) * 100)), ang: G.n("a1d", 0, (v) => v), ph: G.n("phase", 0, (v) => (((v * 360) % 360) + 360) % 360), spd: 0 }],
  rgbsep: (G) => ["chroma", { amt: G.n("strength", 0, (v) => Math.abs(v) * 8333), rad: 0, ang: G.n("angle", 0, (v) => v) }],
  oscillate: (G, lw) => { const a = (first(G.n("angle", 0, (v) => v)) * Math.PI) / 180;
    return ["osc", { ax: G.n("mag", 0, (v) => (Math.abs(Math.cos(a)) * v) / lw / 0.003), ay: G.n("mag", 0, (v) => (Math.abs(Math.sin(a)) * v) / lw / 0.003), freq: G.n("freq", 1, (v) => v), wav: first(G.n("type", 0, (v) => v)) ? 1 : 0, ph: G.n("phase", 0, (v) => v * 100), edge: 1 }]; },
  swing: (G) => ["swing", { ang: G.n("a1", 0, (v) => Math.abs(v)), freq: G.n("freq", 1, (v) => v), py: 50, edge: 1 }],
  circularripple: (G) => ["ripple", { amt: G.n("strength", 0, (v) => Math.abs(v) * 300), freq: G.n("frequency", 1, (v) => v * 6), rad: G.n("radius", 0.8, (v) => v * 100), fth: G.n("feather", 0.1, (v) => v * 100), ph: G.n("phase", 0, (v) => v * 360), spd: 0 }],
  brightcont: (G) => ["bc", { bri: G.n("brightness", 0, (v) => v * 200), con: G.n("contrast", 0, (v) => v * 100) }],
  shake: (G, lw) => ["shake", { amt: G.n("mag", 0, (v) => (v / lw) * 1000), freq: G.n("speed", 4, (v) => v * 2.5), rot: 0, seed: G.n("seed", 0, (v) => 1 + Math.abs(v) * 10) }],
  highlightshadow: (G) => ["hilo", { hi: G.n("highlights", 1, (v) => (v - 1) * 100), sh: G.n("shadows", 1, (v) => (v - 1) * 100) }],
  randomdisplace: (G, lw) => ["wiggle", { amt: G.n("mag", 0, (v) => (v / lw) * 100 / 0.12), rot: 0, zoom: 0, freq: 6 }],
  pinchbulge: (G, lw, lh) => ["bulge", { amt: G.n("strength", 0, (v) => v * 100), rad: G.n("radius", 1, (v) => v * 40), ...ctr(G, lw, lh) }],
  pinchbulgeinside: (G, lw, lh) => EFX_MAP.pinchbulge(G, lw, lh),
  swirl: (G, lw, lh) => ["twirl", { amt: G.n("strength", 0, (v) => v * 720), rad: G.n("radius", 0.5, (v) => v * 100), ...ctr(G, lw, lh) }],
  rays: (G, lw, lh) => ["lglow", { amt: G.n("strength", 0.5, (v) => v * 200), len: G.n("intensity", 0.5, (v) => v * 100), thr: G.n("threshold", 0, (v) => v * 100), ...ctr(G, lw, lh) }],
  hueshift: (G) => ["huesh", { deg: G.n("hue", 0, (v) => ((((v + 180) % 360) + 360) % 360) - 180), sat: 100 }],
  squeeze: (G) => ["squeeze", { amt: G.n("strength", 0, (v) => v * 100) }],
  findedges: (G) => ["fedges", { inv: G.b("invert") ? 1 : 0 }],
  vignette: (G) => ["vignette", { amt: G.n("strength", 1, (v) => v * 100), size: G.n("scale", 0.9, (v) => v * 55), soft: G.n("feather", 1, (v) => v * 100), col: G.c("overlaycolor", "#000000"), round: G.n("roundness", 1.5, (v) => v * 66) }],
  colorhot: (G) => ["tint", { amt: 60, col: G.hsl("tint") }], colortint: (G) => ["tint", { amt: 60, col: G.hsl("tint") }],
  invert: () => ["invert", { amt: 100 }],
  blink: (G) => ["strobe", { freq: G.n("freq", 6, (v) => v) }],
  threshold: (G) => ["thresh", { lvl: G.n("threshold", 0.5, (v) => v * 100), soft: G.n("feather", 0, (v) => v * 50) }],
  glow: (G) => ["glow", { amt: G.n("alpha", 1, (v) => v * 100), rad: G.n("radius", 30, (v) => v * 0.8), thr: 30, tint: 100, col: G.c("color", "#ffffff") }],
  solidcolor: (G) => (first(G.n("blendMode", 0, (v) => v)) ? ["tint", { amt: G.n("alpha", 1, (v) => v * 70), col: G.c("color", "#ffffff") }] : ["solid", { amt: G.n("alpha", 1, (v) => v * 100), col: G.c("color", "#ffffff") }]),
  chromakey: (G) => ["ckey", { col: G.c("keyColor", "#00ff00"), tol: G.n("threshold", 0.1, (v) => v * 100), soft: G.n("feather", 0.05, (v) => v * 100), inv: G.b("invert") ? 1 : 0 }],
  colortemperature: (G) => ["temp", { t: G.n("temperature", 0, (v) => v * 5), tint: 0 }],
  turbulentdisplace: (G) => ["turb", { amt: G.n("intensity", 0.2, (v) => Math.abs(v) * 200) }],
  fractalwarp: (G) => ["turb", { amt: G.n("intensity", 0.2, (v) => Math.abs(v) * 200) }],
  flicker: (G) => ["flicker", { amt: G.n("mag", 0.6, (v) => v * 100), spd: G.n("freq", 14, (v) => v) }],
  spectralmap: (G) => ["spectral", { amt: G.n("alpha", 1, (v) => v * 100) }],
  gradientoverlay: (G) => ["pgrad", { amt: G.n("alpha", 1, (v) => v * 45), ang: G.n("angle", 0, (v) => v), col: G.c("color1", "#ffffff"), col2: G.c("color2", "#000000") }],
};
/** "com.alightcreative.effects.zoomblur3" -> "zoomblur" (versions share one mapping) */
const amName = (id) => String(id || "").replace(/^com\.alightcreative\.(effects\.)?/, "").replace(/\d+$/, "").slice(0, 40);

function convertEffect(el, lw, lh, d, skip) {
  const name = amName(el.getAttribute("id"));
  const fn = EFX_MAP[name]; if (!fn) { skip(name); return null; }
  const G = {
    n: (k, def, f) => { const p = prop(el, k); return mapTr(p ? track(p, (s) => num(s, def)) : { v: def }, f); },
    v: (k, parse, def) => { const p = prop(el, k); return p ? track(p, parse) : { v: def }; },
    b: (k) => String(prop(el, k)?.getAttribute("value")) === "true",
    c: (k, def) => col(prop(el, k)?.getAttribute("value") || kids(prop(el, k) || el, "kf")[0]?.getAttribute("v"))?.hex || def,
    hsl: (k) => { const v = vec(prop(el, k)?.getAttribute("value"), 3); return hsl2hex(v[0] || 0, v[1] ?? 1, 0.5); },
  };
  const r = fn(G, Math.max(1, lw), Math.max(1, lh)); if (!r) return null; if (r === "skip") { skip(name); return null; }
  const [id, P] = r; if (!EFFECTS[id]) { skip(name); return null; }
  const e = newEfx(id), kf = {};
  for (const [k, val] of Object.entries(P)) {
    if (val == null) continue;
    if (typeof val === "string" || typeof val === "number") { e.p[k] = typeof val === "number" ? clampTo(id, k, val) : val; continue; }
    if (val.keys) { e.p[k] = clampTo(id, k, val.keys[0].v); kf[`e.${e.uid}.${k}`] = val.keys.map((x) => ({ t: +(x.t * d).toFixed(4), v: +clampTo(id, k, x.v).toFixed(4), e: x.e })); }
    else e.p[k] = clampTo(id, k, val.v);
  }
  return { e, kf };
}

/* ---------- blending ---------- */
const BLEND = { screen: "screen", "linear-dodge": "lighter", add: "lighter", overlay: "overlay", "soft-overlay": "soft-light", "soft-light": "soft-light", lighten: "lighten",
  "hard-light": "hard-light", diff: "difference", difference: "difference", multiply: "multiply", "color-dodge": "color-dodge", hue: "hue", exclude: "exclusion",
  exclusion: "exclusion", color: "color", luminance: "luminosity", "lighter-color": "lighten", darken: "darken", saturation: "saturation", "linear-burn": "multiply" };

const SHAPE = { ".rect": "square", ".roundrect": "rsquare", ".circle": "circle", ".star": "star5", ".plus": "plus" };
const PAD = 100 / 92;   // Eframe's square/circle paths leave a 4 % margin in their 100-box

/** text of the .xml -> { name, background, width, height, fps, duration, layers, slots, skipped } or throws Error(text for the user) */
export function parseAlight(text) {
  if (typeof text !== "string" || text.length > MAX) throw new Error("Файл слишком большой");
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("Этот XML не похож на пресет Alight Motion");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("Файл повреждён или это не XML");
  const sc = doc.documentElement;
  if (!sc || sc.tagName !== "scene") throw new Error("Это не пресет Alight Motion (нет <scene>)");
  const W = num(sc.getAttribute("width"), 1080, 16, 8192), H = num(sc.getAttribute("height"), 1920, 16, 8192);
  const fps = Math.round(num(sc.getAttribute("fps"), 30, 1, 120)), dur = num(sc.getAttribute("totalTime"), 5000, 100, 3.6e6) / 1000;
  const media = new Map();   // uri -> { key, name, kind, w, h }
  for (const m of [...sc.getElementsByTagName("media")].slice(0, 100)) {
    const uri = String(m.getAttribute("uri") || "").slice(0, 400); if (!uri || media.has(uri)) continue;
    const type = String(m.getAttribute("type") || "");
    media.set(uri, { key: `s${media.size + 1}`, name: String(m.getAttribute("filename") || m.getAttribute("title") || `Файл ${media.size + 1}`).slice(0, 60),
      kind: type.startsWith("video") ? "video" : type.startsWith("audio") ? "audio" : "image", w: num(m.getAttribute("width"), 1080, 1, 16384), h: num(m.getAttribute("height"), 1920, 1, 16384) });
  }
  const skipped = new Map(), skip = (n) => n && skipped.set(n, (skipped.get(n) || 0) + 1);
  const layers = [], used = new Set();
  let count = 0;

  /** one level of the scene. G = place of this (sub)scene in the root frame: { t0, t1, x, y, k, sw, sh, efx: [els], blend } */
  function walk(scene, G, depth) {
    for (const el of [...scene.children]) {
      if (++count > 800) return;
      const tag = el.tagName;
      if (tag === "media" || tag === "bookmark" || tag === "transform" || tag === "effect" || tag === "fillColor" || tag === "property" || tag === "shadow" || tag === "border" || tag === "gain") continue;
      if (el.getAttribute("hidden") === "true") continue;
      if (el.getAttribute("blending") === "mask") { skip("маска"); continue; }
      const s0 = num(el.getAttribute("startTime"), 0, 0, 3.6e6) / 1000, s1 = num(el.getAttribute("endTime"), s0 * 1000 + 1000, 0, 3.6e6) / 1000;
      const t0 = G.t0 + s0, t1 = Math.min(G.t1, G.t0 + s1); if (t1 - t0 < 0.02) continue;
      const trEl = kids(el, "transform")[0], T = {};
      if (trEl) for (const c of trEl.children) T[c.tagName] = track(c, c.tagName === "location" || c.tagName === "scale" || c.tagName === "pivot" ? (s) => vec(s, 2) : (s) => num(s));
      const loc0 = T.location ? first(T.location) : [G.sw / 2, G.sh / 2], sc0 = T.scale ? first(T.scale) : [1, 1];
      const pv = T.pivot ? first(T.pivot) : [0, 0], pvx = -(pv[0] || 0) * Math.abs(sc0[0] || 1) * G.k, pvy = -(pv[1] || 0) * Math.abs(sc0[1] || 1) * G.k;   // AM pivot: the content sits off its anchor
      const place = { x: G.x + (loc0[0] - G.sw / 2) * G.k + pvx, y: G.y + (loc0[1] - G.sh / 2) * G.k + pvy };   // centre in root pixels
      const blend = BLEND[el.getAttribute("blending")] || G.blend;
      if (el.getAttribute("blending") && !BLEND[el.getAttribute("blending")] && el.getAttribute("blending") !== "normal") skip("наложение " + String(el.getAttribute("blending")).slice(0, 16));
      if (tag === "embedScene") {   // group: its own scene inside; flattened, its effects go onto every layer inside
        const sub = kids(el, "scene")[0]; if (!sub || depth > 4) { skip("группа"); continue; }
        const sw = num(sub.getAttribute("width"), G.sw, 16, 8192), sh = num(sub.getAttribute("height"), G.sh, 16, 8192);
        walk(sub, { t0, t1, x: place.x, y: place.y, k: G.k * Math.abs(sc0[0] || 1), sw, sh, efx: [...kids(el, "effect"), ...G.efx], blend, gT: T.location?.keys ? { T, t0, d: t1 - t0, base: loc0 } : G.gT }, depth + 1);
        continue;
      }
      const d = Math.max(0.05, t1 - t0);
      const lift = kids(el, "effect").find((e) => amName(e.getAttribute("id")) === "lift");
      if (lift && num(prop(lift, "fill")?.getAttribute("value") ?? kids(prop(lift, "fill") || lift, "kf")[0]?.getAttribute("v"), 0) < 0.5) {
        /* AM «Lift» = the layer picks up everything under it and its own colour is not drawn: an ADJUSTMENT layer.
           Eframe's own adjustment bar (Эффект-полоска, fx.kind "efx") runs the converted stack over the whole frame. */
        const efx = [], kf = {};
        for (const e of [...kids(el, "effect"), ...G.efx].slice(0, 24)) { if (e === lift) continue; const r = convertEffect(e, W, H, d, skip); if (r) { efx.push(r.e); Object.assign(kf, r.kf); } }
        if (efx.length) layers.push({ type: "fx", fx: { kind: "efx" }, efx, ...(Object.keys(kf).length ? { kf } : {}), name: String(el.getAttribute("label") || "Эффект").slice(0, 40),
          start: +t0.toFixed(4), duration: +d.toFixed(4), x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 });
        continue;
      }
      let L, lw = W, lh = H;
      const fill = el.getAttribute("fillType");
      if (tag === "shape" && fill === "media") {
        const uri = String(el.getAttribute("fillImage") || el.getAttribute("fillVideo") || "").slice(0, 400); if (!uri) { skip("файл без медиа"); continue; }
        if (!media.has(uri) && media.size < 100) {   // the preset forgot its <media> line: still a slot (the uri is only a name here, never opened)
          const sz = prop(el, "size") ? vec(prop(el, "size").getAttribute("value"), 2) : [W, H];
          media.set(uri, { key: `s${media.size + 1}`, name: `Файл ${media.size + 1}`, kind: el.getAttribute("fillVideo") || /\/video\//.test(uri) ? "video" : "image", w: Math.abs(sz[0]) || W, h: Math.abs(sz[1]) || H });
        }
        const m = media.get(uri); if (!m || m.kind === "audio") { skip("файл без медиа"); continue; }
        used.add(m.key);
        const size = prop(el, "size") ? vec(prop(el, "size").getAttribute("value"), 2) : [m.w, m.h]; lw = Math.abs(size[0] || m.w); lh = Math.abs(size[1] || m.h);
        L = { type: "media", slot: m.key, name: m.name, scale: ((lw * G.k) / W) * Math.abs(sc0[0] || 1), volume: 1, in: num(el.getAttribute("inTime"), 0, 0, 3.6e6) / 1000 };
        const sp = num(el.getAttribute("speed"), 1, 0.05, 20); if (Math.abs(sp - 1) > 0.01) L.speed = sp;
      } else if (tag === "shape" && fill === "color" && SHAPE[el.getAttribute("s")]) {
        const c = col(kids(el, "fillColor")[0]?.getAttribute("value")) || { hex: "#ffffff", a: 1 };
        const size = prop(el, "size") ? vec(prop(el, "size").getAttribute("value"), 2) : [200, 200]; lw = Math.abs(size[0] || 200); lh = Math.abs(size[1] || 200);
        const w = lw * Math.abs(sc0[0] || 1), h = lh * Math.abs(sc0[1] || 1);
        L = { type: "shape", shape: SHAPE[el.getAttribute("s")], color: c.hex, outline: false, glow: false, name: String(el.getAttribute("label") || "Фигура").slice(0, 40),
          scale: ((w * G.k) / W) * PAD, sy: w ? h / w : 1, _a: c.a };
      } else if (tag === "text") {
        const c = col(kids(el, "fillColor")[0]?.getAttribute("value")) || { hex: "#ffffff", a: 1 };
        const str = String(kids(el, "content")[0]?.textContent || "").slice(0, 500).trim(); if (!str) continue;
        L = { type: "text", text: str, style: "classic", color: c.hex, scale: 1, size: Math.max(0.005, Math.min(1, (num(el.getAttribute("size"), 64, 1, 2000) * Math.abs(sc0[1] || 1) * G.k) / W)), _a: c.a };
        lw = num(el.getAttribute("wrapWidth"), 512, 16, 8192);
      } else { skip(tag === "audio" ? "звук" : tag === "shape" ? "фигура " + String(el.getAttribute("s") || fill || "").replace(".", "").slice(0, 12) : tag.slice(0, 20)); continue; }
      L.start = +t0.toFixed(4); L.duration = +d.toFixed(4);
      L.x = place.x / W; L.y = place.y / H; L.rotation = T.rotation ? first(T.rotation) : 0;
      const op = (v) => (v > 1 ? v / 100 : v);
      L.opacity = Math.max(0, Math.min(1, (T.opacity ? op(first(T.opacity)) : 1) * (L._a ?? 1))); delete L._a;
      if (blend) L.blend = blend;
      const kf = {}, rel = (p) => p * d;
      /* scale: transform scale x every Pulsate zoom (frequency ~0), at all their key times */
      const pulses = [], effEls = [...kids(el, "effect"), ...G.efx];
      const rest = effEls.filter((e) => {
        const n = amName(e.getAttribute("id"));
        if (n === "motionblur") return false;
        if (n === "pulsate") {
          const fq = num(prop(e, "freq")?.getAttribute("value"), 1), ph = num(prop(e, "phase")?.getAttribute("value"), 0);
          if (fq <= 0.2) { const pe = prop(e, Math.abs(ph - 1.5) < 0.01 ? "minsize" : "maxsize"); pulses.push(pe ? track(pe, (s) => num(s, 1, 0, 100)) : { v: 1 }); return false; }
        }
        return true;
      });
      const base = L.scale, sx0 = Math.abs(sc0[0] || 1);
      const sTr = T.scale?.keys ? { keys: T.scale.keys.map((k) => ({ ...k, v: Math.abs(k.v[0]) / sx0 })) } : null;
      const times = new Set(); for (const tr of [sTr, ...pulses]) tr?.keys?.forEach((k) => times.add(k.t));
      if (times.size) {
        const src = [sTr, ...pulses].find((tr) => tr?.keys);
        kf.scale = [...times].sort((a, b) => a - b).map((p) => {
          let v = base * (sTr ? at(sTr, p) : 1); for (const pu of pulses) v *= at(pu, p);
          const k0 = src.keys.find((k) => Math.abs(k.t - p) < 1e-6);
          return { t: +rel(p).toFixed(4), v: +v.toFixed(5), e: k0?.e || [0, 0, 1, 1] };
        });
        L.scale = kf.scale[0].v;
      } else if (pulses.length) L.scale *= pulses.reduce((a, pu) => a * pu.v, 1);
      if (L.type === "text" && kf.scale) { kf.size = kf.scale.map((k) => ({ ...k, v: +((k.v / base) * L.size).toFixed(5) })); delete kf.scale; L.scale = 1; }
      else if (L.type === "text") { L.size *= L.scale / (base || 1); L.scale = 1; }
      if (T.location?.keys) { kf.x = T.location.keys.map((k) => ({ t: rel(k.t), v: (G.x + (k.v[0] - G.sw / 2) * G.k + pvx) / W, e: k.e })); kf.y = T.location.keys.map((k) => ({ t: rel(k.t), v: (G.y + (k.v[1] - G.sh / 2) * G.k + pvy) / H, e: k.e })); }
      else if (G.gT) {   // a moving group: its location keys move this layer too (times re-based onto the layer)
        const g = G.gT, ofx = place.x - (G.x), ofy = place.y - (G.y);
        const ks = g.T.location.keys.map((k) => ({ t: g.t0 + k.t * g.d - t0, v: k.v, e: k.e })).filter((k) => k.t >= -0.001 && k.t <= d + 0.001);
        if (ks.length) { kf.x = ks.map((k) => ({ t: Math.max(0, k.t), v: (G.x + (k.v[0] - g.base[0]) + ofx) / W, e: k.e })); kf.y = ks.map((k) => ({ t: Math.max(0, k.t), v: (G.y + (k.v[1] - g.base[1]) + ofy) / H, e: k.e })); }
      }
      if (T.rotation?.keys) kf.rotation = T.rotation.keys.map((k) => ({ t: rel(k.t), v: k.v, e: k.e }));
      if (T.opacity?.keys) kf.opacity = T.opacity.keys.map((k) => ({ t: rel(k.t), v: Math.max(0, Math.min(1, op(k.v))), e: k.e }));
      /* effects */
      const efx = [];
      for (const e of rest.slice(0, 24)) { const r = convertEffect(e, lw, lh, d, skip); if (r) { efx.push(r.e); Object.assign(kf, r.kf); } }
      if (efx.length) L.efx = efx;
      if (effEls.some((e) => amName(e.getAttribute("id")) === "motionblur")) L.mblur = { on: true, keys: true, inner: L.type === "media" && media.get(String(el.getAttribute("fillVideo") || ""))?.kind === "video", amt: 100, shutter: 180, phase: "center", q: "auto", max: 12 };
      if (Object.keys(kf).length) L.kf = kf;
      layers.push(L);
    }
  }
  walk(sc, { t0: 0, t1: dur, x: W / 2, y: H / 2, k: 1, sw: W, sh: H, efx: [], blend: null, gT: null }, 0);
  if (!layers.length) throw new Error("В пресете нет слоёв, которые можно перенести");
  const slots = [...media.values()].filter((m) => used.has(m.key));
  const bg = col(sc.getAttribute("bgcolor"));
  return { name: String(sc.getAttribute("title") || "Пресет Alight").slice(0, 60), background: bg ? bg.hex : "#000000", width: W, height: H, fps, duration: dur, layers, slots,
    skipped: [...skipped].sort((a, b) => b[1] - a[1]).map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)) };
}
