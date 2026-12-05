/* Импорт XML (owner 2026-12-05, «Импорт XML» in ＋): Alight Motion presets (.xml) -> an Eframe project with SLOTS.
 * The file is DATA: parsed with DOMParser as XML (no scripts, no external entities, nothing is run), only known tags and
 * attributes are read, every number is checked and clamped, names are kept as plain text (escaped where shown) and the
 * media URIs inside (content://...) are never opened: each media of the preset becomes a slot the user fills with his own.
 * Supported now: scene size/fps/length, media shapes (time, place, size, rotation, opacity incl. keys), Pulsate with
 * frequency 0 (= the AM zoom trick: maxsize keys multiply the scale; stacked copies multiply), motion blur.
 * Everything else is listed back as «не перенеслось». */
const MAX = 2 * 1024 * 1024;
const num = (v, d = 0, lo = -1e6, hi = 1e6) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const vec = (s, n) => String(s || "").split(",").slice(0, n).map((x) => num(x));
const bez = (e) => {   // "cubicBezier x1 y1 x2 y2" -> [x1,y1,x2,y2]; anything else = linear
  const m = /^cubicBezier\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)$/.exec(String(e || "").trim());
  return m ? [num(m[1], 0, 0, 1), num(m[2], 0, -2, 3), num(m[3], 1, 0, 1), num(m[4], 1, -2, 3)] : [0, 0, 1, 1];
};
const kids = (el, tag) => [...el.children].filter((c) => c.tagName === tag);
/** a property/transform element -> { v } or { keys: [{ t (0..1 of the layer), v, e }] }; AM puts the curve on the key it arrives at */
function track(el, parse) {
  const kf = kids(el, "kf");
  if (!kf.length) return { v: parse(el.getAttribute("value")) };
  const raw = kf.slice(0, 400).map((k) => ({ t: num(k.getAttribute("t"), 0, 0, 1), v: parse(k.getAttribute("v")), ein: bez(k.getAttribute("e")) })).sort((a, b) => a.t - b.t);
  return { keys: raw.map((k, i) => ({ t: k.t, v: k.v, e: raw[i + 1] ? raw[i + 1].ein : [0, 0, 1, 1] })) };
}
const at = (tr, p) => {   // value of a track at part p of the layer (for multiplying stacked pulsates)
  if (!tr.keys) return tr.v;
  const K = tr.keys; if (p <= K[0].t) return K[0].v; if (p >= K[K.length - 1].t) return K[K.length - 1].v;
  for (let i = 0; i < K.length - 1; i++) if (p >= K[i].t && p <= K[i + 1].t) { const f = (p - K[i].t) / (K[i + 1].t - K[i].t || 1); return K[i].v + (K[i + 1].v - K[i].v) * f; }
  return K[K.length - 1].v;
};

/** text of the .xml -> { name, width, height, fps, duration, layers, slots, skipped } or throws Error(text for the user) */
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
  for (const m of kids(sc, "media").slice(0, 100)) {
    const uri = String(m.getAttribute("uri") || "").slice(0, 400); if (!uri || media.has(uri)) continue;
    const type = String(m.getAttribute("type") || "");
    media.set(uri, { key: `s${media.size + 1}`, name: String(m.getAttribute("filename") || m.getAttribute("title") || `Файл ${media.size + 1}`).slice(0, 60),
      kind: type.startsWith("video") ? "video" : type.startsWith("audio") ? "audio" : "image", w: num(m.getAttribute("width"), 1080, 1, 16384), h: num(m.getAttribute("height"), 1920, 1, 16384) });
  }
  const skipped = new Map(), skip = (n) => skipped.set(n, (skipped.get(n) || 0) + 1);
  const layers = [], used = new Set();
  for (const el of [...sc.children].slice(0, 500)) {
    const tag = el.tagName;
    if (tag === "media" || tag === "bookmark") continue;
    if (tag !== "shape" || el.getAttribute("fillType") !== "media") { skip(tag === "text" ? "текст" : tag === "audio" ? "звук" : tag === "shape" ? "фигура" : tag); continue; }
    const m = media.get(String(el.getAttribute("fillImage") || "")); if (!m || m.kind === "audio") { skip("файл без медиа"); continue; }
    used.add(m.key);
    const t0 = num(el.getAttribute("startTime"), 0, 0, 3.6e6) / 1000, t1 = num(el.getAttribute("endTime"), t0 * 1000 + 1000, 0, 3.6e6) / 1000, d = Math.max(0.05, t1 - t0);
    const sizeEl = kids(el, "property").find((p) => p.getAttribute("name") === "size"), size = sizeEl ? vec(sizeEl.getAttribute("value"), 2) : [m.w, m.h];
    const trEl = kids(el, "transform")[0], T = {};
    if (trEl) for (const c of trEl.children) T[c.tagName] = track(c, c.tagName === "location" ? (s) => vec(s, 2) : c.tagName === "scale" ? (s) => vec(s, 2) : (s) => num(s));
    const pulses = kids(el, "effect").filter((e) => {
      const id = String(e.getAttribute("id") || "");
      if (/motionblur/i.test(id)) return false;
      if (/pulsate/i.test(id)) { const f = kids(e, "property").find((p) => p.getAttribute("name") === "freq"); if (num(f?.getAttribute("value"), 1) === 0) return true; }
      skip(id.replace(/^com\.alightcreative\.effects\./, "").slice(0, 40)); return false;
    }).map((e) => track(kids(e, "property").find((p) => p.getAttribute("name") === "maxsize") || e, (s) => num(s, 1, 0, 100)));
    const blur = kids(el, "effect").some((e) => /motionblur/i.test(e.getAttribute("id") || ""));
    const baseW = Math.abs(size[0] || m.w) / W;   // Eframe: width of the picture = scale x frame width
    const sc0 = T.scale ? (T.scale.keys ? T.scale.keys[0].v[0] : T.scale.v[0]) : 1;
    const loc = T.location?.v || T.location?.keys?.[0]?.v || [W / 2, H / 2];
    const L = { type: "media", slot: m.key, name: m.name, start: t0, duration: d, in: 0, x: loc[0] / W, y: loc[1] / H, scale: baseW * sc0,
      rotation: T.rotation?.v ?? 0, opacity: Math.max(0, Math.min(1, (T.opacity?.v ?? 100) > 1 ? (T.opacity?.v ?? 100) / 100 : T.opacity?.v ?? 1)), volume: 1 };
    const kf = {};
    const times = new Set();   // scale keys: transform scale x every zoom pulsate, at all their key times
    for (const tr of [T.scale, ...pulses]) tr?.keys?.forEach((k) => times.add(k.t));
    if (times.size) {
      const first = [T.scale, ...pulses].find((tr) => tr?.keys);
      kf.scale = [...times].sort((a, b) => a - b).map((p) => {
        let v = baseW * (T.scale ? (T.scale.keys ? at({ keys: T.scale.keys.map((k) => ({ ...k, v: k.v[0] })) }, p) : T.scale.v[0]) : 1);
        for (const pu of pulses) v *= at(pu, p);
        const src = first.keys.find((k) => Math.abs(k.t - p) < 1e-6);
        return { t: +(p * d).toFixed(4), v: +v.toFixed(5), e: src?.e || [0, 0, 1, 1] };
      });
    } else if (pulses.length) L.scale *= pulses.reduce((a, pu) => a * pu.v, 1);
    if (T.location?.keys) { kf.x = T.location.keys.map((k) => ({ t: k.t * d, v: k.v[0] / W, e: k.e })); kf.y = T.location.keys.map((k) => ({ t: k.t * d, v: k.v[1] / H, e: k.e })); }
    if (T.rotation?.keys) kf.rotation = T.rotation.keys.map((k) => ({ t: k.t * d, v: k.v, e: k.e }));
    if (T.opacity?.keys) kf.opacity = T.opacity.keys.map((k) => ({ t: k.t * d, v: k.v > 1 ? k.v / 100 : k.v, e: k.e }));
    if (Object.keys(kf).length) L.kf = kf;
    if (blur) L.mblur = { on: true, keys: true, inner: m.kind === "video", amt: 100, shutter: 180, phase: "center", q: "auto", max: 12 };
    layers.push(L);
  }
  if (!layers.length) throw new Error("В пресете нет фото или видео, которые можно перенести");
  const slots = [...media.values()].filter((m) => used.has(m.key));
  const bg = /^#(?:[0-9a-f]{2})?([0-9a-f]{6})$/i.exec(String(sc.getAttribute("bgcolor") || ""));   // AM writes #AARRGGBB
  return { name: String(sc.getAttribute("title") || "Пресет Alight").slice(0, 60), background: bg ? `#${bg[1].toLowerCase()}` : "#000000", width: W, height: H, fps, duration: dur, layers, slots,
    skipped: [...skipped].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)) };
}
