import { quadAt, fitSim, simApply, squareTo, homApply } from "./track.js";
/* Transform properties and keyframes for clips and layers.
   Clips keep their transform in clip.tf; layers keep x/y/scale|size/rotation/opacity/skew/3D on themselves.
   item.kf = { prop: [{ t, v, e? }] } — t in seconds from the item's start, e = cubic Bézier [x1, y1, x2, y2]
   for the way from this key to the next (default: smooth in-out). */

export const isClipItem = (item) => !!item && item.mediaId && !("start" in item) && item.type === undefined;

/** Which field holds the size: text layers use `size`, everything else `scale`. */
export const scaleKey = (item) => (item.type === "text" ? "size" : "scale");
/** Props the transport ◆ keys at once. */
export const PROPS = (item) => ["x", "y", scaleKey(item), "rotation", "opacity"];
export const EXTRA = ["z", "skewX", "skewY", "rotX", "rotY", "sx", "sy"];
export const ALL_PROPS = (item) => [...PROPS(item), ...EXTRA];

const holder = (item) => {
  if (isClipItem(item)) {
    item.tf ??= { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 };
    return item.tf;
  }
  return item;
};

const DEFAULTS = { x: 0.5, y: 0.5, scale: 1, size: 0.1, rotation: 0, opacity: 1, z: 0, skewX: 0, skewY: 0, rotX: 0, rotY: 0, sx: 1, sy: 1, speed: 1 };
export const SMOOTH = [0.65, 0, 0.35, 1];

export const CURVE_PRESETS = [
  { id: "linear", name: "Линейно", e: [0, 0, 1, 1] },
  { id: "smooth", name: "Плавно", e: SMOOTH },
  { id: "out", name: "Резкий старт", e: [0.1, 0.9, 0.2, 1] },
  { id: "in", name: "Резкий стоп", e: [0.8, 0, 0.9, 0.1] },
  { id: "spring", name: "Пружина", e: [0.3, 1.6, 0.55, 1] },
  { id: "velocity", name: "Velocity", e: [0.95, 0, 0.05, 1] },
];

/** y of a cubic Bézier easing at progress x (Newton's method with a bisection fallback). */
export function bezier(e, x) {
  const [x1, y1, x2, y2] = e;
  const bx = (t) => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
  const by = (t) => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  const dx = (t) => 3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);
  let t = x;
  for (let i = 0; i < 8; i++) {
    const err = bx(t) - x, d = dx(t);
    if (Math.abs(err) < 1e-5) return by(t);
    if (Math.abs(d) < 1e-6) break;
    t = Math.min(1, Math.max(0, t - err / d));
  }
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { t = (lo + hi) / 2; if (bx(t) < x) lo = t; else hi = t; }
  return by(t);
}

/** Curve types for the way from a key to the next (key.c): Bézier (default, key.e), bounce, elastic, steps (key.n). */
export const CURVE_TYPES = [
  { id: "bezier", name: "Безье" }, { id: "bounce", name: "Отскок" }, { id: "elastic", name: "Упругость" }, { id: "steps", name: "Ступени" },
  { id: "esteps", name: "Упр. ступени" }, { id: "random", name: "Случайно" },
];
const elasticOut = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * (2 * Math.PI / 3)) + 1);
/** Repeatable pseudo-random number 0..1 for step i of a key (same every frame and in export). */
const rnd = (seed, i) => { const x = Math.sin((seed + 1) * 12.9898 + (i + 1) * 78.233) * 43758.5453; return x - Math.floor(x); };
function bounceOut(p) {
  const n = 7.5625, d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
}
/** Eased progress 0..1 (may overshoot) of the segment that starts at key `k`, at linear progress p. */
export function easeOf(k, p) {
  if (k.c === "steps") { const n = Math.max(2, k.n || 4); return p >= 1 ? 1 : Math.floor(p * n) / n; }
  if (k.c === "bounce") return bounceOut(p);
  if (k.c === "elastic") return elasticOut(p);
  if (k.c === "esteps") {   // steps with an elastic bounce at each step (Alight Motion's "Elastic Steps")
    const n = Math.max(2, k.n || 4);
    if (p >= 1) return 1;
    const i = Math.floor(p * n), f = p * n - i;
    return (i + elasticOut(Math.min(1, f * 3))) / n;
  }
  if (k.c === "random") {   // jumps to random values in n steps, lands on the next key
    const n = Math.max(2, k.n || 8);
    if (p >= 1) return 1;
    return rnd(Math.round(k.t * 1000), Math.floor(p * n));
  }
  return bezier(k.e || SMOOTH, p);
}

function interp(keys, t) {
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t >= a.t && t <= b.t) return lerpV(a.v, b.v, easeOf(a, (t - a.t) / (b.t - a.t || 1)));
  }
  return last.v;
}
/* pen points ride keys too (owner 2026-12-01): a key value may be a nested array of numbers; shapes of the same
   length glide point by point, a different point count jumps at the next key */
function lerpV(a, b, e) {
  if (typeof a === "number") return typeof b === "number" ? a + (b - a) * e : a;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((x, i) => lerpV(x, b[i], e));
  return a;
}
const cloneV = (v) => (Array.isArray(v) ? structuredClone(v) : v);

/** Value of `prop` at `local` seconds into the item, with keyframes applied. */
export function getProp(item, prop, local) {
  const keys = item.kf?.[prop]?.length ? item.kf[prop] : item.bk?.[prop];   // section keys win over the quick (base) key
  if (keys?.length) return interp(keys, local);
  if (prop.startsWith("adj.")) return item.adjust?.[prop.slice(4)] ?? (prop === "adj.lookAmt" || prop === "adj.cubeAmt" ? 100 : 0);
  if (prop === "volume") return item.volume ?? 1;
  if (prop === "mb.amt") return item.mblur?.amt ?? 100;   // Моушн-блюр: strength 0-100, keyable
  if (prop === "bfx.amt") return item.bfx?.amt ?? 60;     // Блюр-эффект: strength 0-100, keyable (templates = keys)
  if (prop.startsWith("fx.")) return item.fx?.[prop.slice(3)] ?? 0;   // Эффект-слой (fxlayers.js)
  if (prop.startsWith("e.")) { const [, u, k] = prop.split("."); return item.efx?.find((e) => e.uid === u)?.p?.[k] ?? 0; }   // Эффекты (effects.js)
  const gp = magicProp(prop);
  if (gp) return magicOf(item, gp[0])?.[gp[1]] ?? MG_DEF[gp[1]] ?? 0;
  if (prop.startsWith("ts.")) return item.ts?.[prop.slice(3)] ?? TS_NUM[prop.slice(3)] ?? 0;
  if (prop === "cut.soft") return item.cut?.soft ?? 0;
  const mp = maskProp(prop);
  if (mp) return cloneV(maskOf(item, mp[0])?.[mp[1]] ?? MASK_DEF[mp[1]] ?? 0);
  if (prop.startsWith("bone.")) return item.rig?.ang?.[prop.slice(5)] ?? 0;   // Кости: joint angle in degrees
  const v = holder(item)[prop];
  return v ?? DEFAULTS[prop];
}
const writePlain = (item, prop, value) => {
  if (prop.startsWith("adj.")) { item.adjust ??= {}; item.adjust[prop.slice(4)] = value; }
  else if (prop === "volume") item.volume = value;
  else if (prop === "mb.amt") { item.mblur ??= {}; item.mblur.amt = value; }
  else if (prop === "bfx.amt") { item.bfx ??= {}; item.bfx.amt = value; }
  else if (prop.startsWith("fx.")) { item.fx ??= {}; item.fx[prop.slice(3)] = value; }
  else if (prop.startsWith("e.")) { const [, u, k] = prop.split("."); const e = item.efx?.find((x) => x.uid === u); if (e) (e.p ??= {})[k] = value; }
  else if (magicProp(prop)) { const [i, k] = magicProp(prop), m = magicOf(item, i); if (m) m[k] = value; }
  else if (prop.startsWith("ts.")) { item.ts ??= {}; item.ts[prop.slice(3)] = value; }
  else if (prop === "cut.soft") { if (item.cut) item.cut.soft = value; }
  else if (maskProp(prop)) { const [i, k] = maskProp(prop), m = maskOf(item, i); if (m) m[k] = cloneV(value); }
  else if (prop.startsWith("bone.")) { if (item.rig) (item.rig.ang ??= {})[prop.slice(5)] = value; }
  else holder(item)[prop] = value;
};
/** Settings the quick key (◆ in the panel) remembers besides the transform: colour settings and volume (owner: like CapCut). */
export const ADJ_KEYS = ["brightness", "contrast", "saturation", "hue", "blur", "bw", "sepia", "vibrance", "sharpen", "clarity",
  "highlights", "shadows", "whites", "blacks", "temp", "tint", "fade", "vignette", "grain", "lookAmt", "cubeAmt"];
/* Маска (owner 2026-12-01): its numbers ride the star key too, so a mask can move between two stars like CapCut. */
export const MASK_KEYS = ["x", "y", "w", "h", "rot", "feather", "round", "op", "exp"];
export const MASK_DEF = { x: 0, y: 0, w: 0.6, h: 0.6, rot: 0, feather: 0, round: 0, op: 100, exp: 0, pts: [] };
/* several masks per object (owner 2026-12-01): item.mask = the first, item.masks = the rest; props "mask.x", "mask1.x", ... */
export const maskList = (item) => (item?.mask ? [item.mask, ...(item.masks || [])] : []);
export const maskOf = (item, i) => (i === 0 ? item?.mask : item?.masks?.[i - 1]);
export const maskPre = (i) => (i ? `mask${i}.` : "mask.");
/* Колдовать: several glows per object (owner 2026-12-05): item.magic = the first, item.magics = the rest; props "mg.amt", "mg1.amt" */
export const magicList = (item) => (item?.magic ? [item.magic, ...(item.magics || [])] : []);
export const magicOf = (item, i) => (i === 0 ? item?.magic : item?.magics?.[i - 1]);
export const magicPre = (i) => (i ? `mg${i}.` : "mg.");
export const MG_KEYS = ["amt", "size", "fill", "tlen", "tgap", "bolt", "rlen", "rang", "rn", "rpow", "rw"];
const MG_DEF = { amt: 90, size: 14, fill: 60, tlen: 6, tgap: 3, rlen: 80, rang: -90, rn: 8, rpow: 0, rw: 24 };   // rlen/rang/rn = straight rays (Столб/Веер/Крест)   // tlen/tgap = Шлейф: copies and frames between them (owner 2026-12-05, runner reel)
export function magicProp(prop) { const r = /^mg(\d*)\.(\w+)$/.exec(prop); return r ? [r[1] ? Number(r[1]) : 0, r[2]] : null; }
/* Свой стиль текста: its numbers ride keys too */
export const TS_KEYS = ["sw", "sh", "gl", "ed"];
const TS_NUM = { sw: 10, sh: 0, gl: 0, ed: 0 };
export function maskProp(prop) { const r = /^mask(\d*)\.(\w+)$/.exec(prop); return r ? [r[1] ? Number(r[1]) : 0, r[2]] : null; }
const maskKeyNames = (m) => (m.type === "pen" ? ["x", "y", "rot", "feather", "op", "exp", "pts"] : m.type === "layer" ? [] : MASK_KEYS);
const efxKeyProps = (item) => (item.efx || []).flatMap((e) => Object.keys(e.p || {}).filter((k) => typeof e.p[k] === "number").map((k) => `e.${e.uid}.${k}`));
const baseKeyProps = (item) => item.type === "fx" ? [...Object.keys(item.fx || {}).filter((k) => typeof item.fx[k] === "number").map((k) => "fx." + k), ...efxKeyProps(item)] : [...ALL_PROPS(item), ...(item.type !== "audio" ? ADJ_KEYS.map((k) => "adj." + k) : []),
  ...maskList(item).flatMap((m, i) => maskKeyNames(m).map((k) => maskPre(i) + k)),   // the star = every section (owner 2026-12-01)
  ...((item.type === "media" && item.kind === "video") || item.type === "audio" ? ["volume"] : []),
  ...(item.mblur?.on ? ["mb.amt"] : []),
  ...magicList(item).flatMap((m, i) => MG_KEYS.map((k) => magicPre(i) + k)),   // Колдовать
  ...(item.type === "text" && item.style === "custom" ? TS_KEYS.map((k) => "ts." + k) : []),
  ...(item.cut?.n ? ["cut.soft"] : []),
  ...(item.bfx?.on ? ["bfx.amt"] : []),
  ...efxKeyProps(item),   // Эффекты stack
  ...(item.rig ? item.rig.j.filter((j) => j.name).map((j) => "bone." + j.id) : []),
  ...(item.type === "model3d" ? [...new Set([...Object.keys(item), ...Object.keys(item.kf || {})].filter((k) => /^(b3|cam)\./.test(k)))] : [])];   // the star keeps the pose too

/** All transform values at `local` seconds. */
export function transformAt(item, local) {
  const out = {};
  for (const p of ALL_PROPS(item)) out[p] = getProp(item, p, local);
  return out;
}

/** A layer copy with keyframed values baked in (and Захват объекта applied), for drawing and hit-testing. */
export function layerAt(l, local) {
  const out = keyedAt(l, local);
  return TRK.layers && (l.pin || l.trk?.stab || maskList(l).some((m) => m.trk)) ? applyTrack(out === l ? { ...l } : out, l, local) : out;
}
function keyedAt(l, local) {
  if (!l.kf && !l.bk) return l;
  const out = { ...l, ...transformAt(l, local) };
  const has = (p) => l.kf?.[p]?.length || l.bk?.[p]?.length;
  if (ADJ_KEYS.some((k) => has("adj." + k))) out.adjust = { ...l.adjust, ...Object.fromEntries(ADJ_KEYS.map((k) => [k, getProp(l, "adj." + k, local)])) };   // keeps Кривые
  if (has("volume")) out.volume = getProp(l, "volume", local);
  if (l.magic) { const bake = (m, i) => { const ks = MG_KEYS.filter((k) => has(magicPre(i) + k)); return ks.length ? { ...m, ...Object.fromEntries(ks.map((k) => [k, getProp(l, magicPre(i) + k, local)])) } : m; };
    out.magic = bake(l.magic, 0); if (l.magics?.length) out.magics = l.magics.map((m, i) => bake(m, i + 1)); }
  if (TS_KEYS.some((k) => has("ts." + k))) out.ts = { ...l.ts, ...Object.fromEntries(TS_KEYS.map((k) => [k, getProp(l, "ts." + k, local)])) };
  if (l.cut && has("cut.soft")) out.cut = { ...l.cut, soft: getProp(l, "cut.soft", local) };
  if (l.mask) {
    const bake = (m, i) => { const ks = [...MASK_KEYS, "pts"].filter((k) => has(maskPre(i) + k)); return ks.length ? { ...m, ...Object.fromEntries(ks.map((k) => [k, getProp(l, maskPre(i) + k, local)])) } : m; };
    out.mask = bake(l.mask, 0);
    if (l.masks?.length) out.masks = l.masks.map((m, i) => bake(m, i + 1));
  }
  return out;
}

const near = (a, b, fps) => Math.abs(a - b) < 0.5 / fps;
/* key zone (owner): when the line is within a few pixels of a key, it holds that key - edits go into it, the key
   button shows it - without pulling the line (no magnet). The editor sets the zone in seconds from the zoom. */
let ZONE = 0;
export const setKeyZone = (sec) => { ZONE = Math.max(0, sec || 0); };
const nearEdit = (a, b, fps) => Math.abs(a - b) < Math.max(0.5 / fps, ZONE);
export const keyNear = nearEdit;

/**
 * Sets `prop` at `local`. If the property is keyframed (or `forceKey`), the key at this time is created
 * or updated; otherwise the plain value changes.
 */
export function setProp(item, prop, value, local, fps, forceKey = false) {
  const keys = item.kf?.[prop];
  // star keys like CapCut / Alight (owner 2026-12-01): once the object has a star, a change anywhere else makes a new FULL
  // star there (every setting remembered as it is now), and only that star takes the change
  if (!keys?.length && !forceKey && prop !== "speed" && item.bk && Object.keys(item.bk).length) {
    const stars = baseTimes(item, fps);
    if (!stars.some((x) => nearEdit(x, local, fps))) {
      const now = baseKeyProps(item).filter((p) => p !== prop && !item.kf?.[p]?.length).map((p) => [p, getProp(item, p, local)]);
      for (const [p, v] of now) starSet(item, p, v, local, fps, stars);
    }
    return starSet(item, prop, value, local, fps, stars);
  }
  // the line stands on a key and this setting has no keys yet: the change belongs to that key only (owner, like
  // CapCut): the setting gets keys at every key time with its old value, then this key takes the new value, so the
  // picture changes towards this key and comes back after it. Off a key, an unkeyed setting changes the whole video.
  if (!keys?.length && !forceKey && prop !== "speed") {
    const all = keyTimes(item, fps), here = all.find((x) => nearEdit(x, local, fps));
    if (here !== undefined) {
      const old = getProp(item, prop, local);
      const baseHere = baseTimes(item, fps).some((x) => nearEdit(x, here, fps)) && !keyTimes({ kf: item.kf }, fps).some((x) => nearEdit(x, here, fps));
      const times = baseHere ? baseTimes(item, fps) : all;
      const store = baseHere ? (item.bk ??= {}) : (item.kf ??= {});
      store[prop] = times.map((x) => ({ t: x, v: cloneV(near(x, here, fps) ? value : old) }));
      return;
    }
  }
  if (keys?.length || forceKey) {
    item.kf ??= {};
    const list = (item.kf[prop] ??= []);
    const k = list.find((x) => nearEdit(x.t, local, fps));
    if (k) k.v = cloneV(value);
    else { list.push({ t: local, v: cloneV(value) }); list.sort((a, b) => a.t - b.t); }
  } else writePlain(item, prop, value);
}

/** The quick key (star in the panel, like CapCut) lives apart from the section keys: item.bk[prop] (owner: every
    section has its own keys; Сдвиг keys never show in Поворот, the quick key never shows in any section). */
/** One setting into the star key at `local`; a setting the stars never had gets keys at every star time with its old value. */
function starSet(item, prop, value, local, fps, stars) {
  item.bk ??= {};
  if (!item.bk[prop]?.length) { const old = getProp(item, prop, local); item.bk[prop] = stars.map((t) => ({ t, v: cloneV(old) })); }
  setBase(item, prop, value, local, fps);
}
function setBase(item, prop, value, local, fps) {
  item.bk ??= {};
  const list = (item.bk[prop] ??= []);
  const k = list.find((x) => nearEdit(x.t, local, fps));
  if (k) k.v = cloneV(value);
  else { list.push({ t: local, v: cloneV(value) }); list.sort((a, b) => a.t - b.t); }
}
const baseTimes = (item, fps) => keyTimes({ kf: item.bk }, fps);
export const hasBaseKeyAt = (item, local, fps) => baseTimes(item, fps).some((t) => nearEdit(t, local, fps));

/** Times (local) of all keyframes of an item (or of one prop), merged; without `prop` the quick keys count too. */
export function keyTimes(item, fps, prop) {
  const out = [];
  const lists = prop ? [item.kf?.[prop] || []] : [...Object.values(item.kf || {}), ...Object.values(item.bk || {})];
  for (const list of lists) for (const k of list) if (!out.some((t) => near(t, k.t, fps))) out.push(k.t);
  return out.sort((a, b) => a - b);
}

export const hasKeyAt = (item, local, fps, prop) => keyTimes(item, fps, prop).some((t) => nearEdit(t, local, fps));

function removeKeysAt(item, local, fps, props) {
  for (const p of props) {
    if (!item.kf?.[p]) continue;
    const v = getProp(item, p, local);
    item.kf[p] = item.kf[p].filter((k) => !nearEdit(k.t, local, fps));
    if (!item.kf[p].length) { delete item.kf[p]; writePlain(item, p, v); }
  }
  if (item.kf && !Object.keys(item.kf).length) delete item.kf;
}

/** ◆ in the control bar: keys for the main props at `local`, or removes all keys there. */
export function toggleKey(item, local, fps) {
  if (hasBaseKeyAt(item, local, fps)) {
    for (const p of Object.keys(item.bk)) {
      const v = getProp(item, p, local);
      item.bk[p] = item.bk[p].filter((k) => !nearEdit(k.t, local, fps));
      if (!item.bk[p].length) { delete item.bk[p]; writePlain(item, p, v); }
    }
    if (!Object.keys(item.bk).length) delete item.bk;
    return false;
  }
  const vals = baseKeyProps(item).map((p) => [p, getProp(item, p, local)]);
  for (const [p, v] of vals) setBase(item, p, v, local, fps);
  return true;
}

/** Old projects kept the quick key inside the section lists: a key time present on every base prop is moved to item.bk. */
export function splitBaseKeys(item, fps) {
  if (!item?.kf || item.bk) return;
  const props = [...PROPS(item), ...(item.type === "media" || item.mediaId ? ADJ_KEYS.map((k) => "adj." + k) : [])];   // the old quick-key list
  if (!props.every((p) => item.kf[p]?.length)) return;
  const times = item.kf[props[0]].map((k) => k.t).filter((t) => props.every((p) => item.kf[p].some((k) => near(k.t, t, fps))));
  if (!times.length) return;
  for (const p of props) {
    const mine = item.kf[p].filter((k) => times.some((t) => near(t, k.t, fps)));
    item.kf[p] = item.kf[p].filter((k) => !mine.includes(k));
    if (mine.length) { (item.bk ??= {})[p] = mine; }
    if (!item.kf[p].length) delete item.kf[p];
  }
  if (!Object.keys(item.kf).length) delete item.kf;
}

/** ♦ next to one parameter: key or un-key just that parameter. */
export function toggleKeyProp(item, prop, local, fps) {
  if (hasKeyAt(item, local, fps, prop)) { removeKeysAt(item, local, fps, [prop]); return false; }
  setProp(item, prop, getProp(item, prop, local), local, fps, true);
  return true;
}

/** The key that starts the segment around `local` for `prop` (the one whose curve is edited), or null. */
export function segmentAt(item, prop, local) {
  const keys = item.kf?.[prop];
  if (!keys || keys.length < 2) return null;
  let i = keys.findIndex((k, j) => j < keys.length - 1 && local >= k.t && local < keys[j + 1].t);
  if (i < 0) i = local < keys[0].t ? 0 : keys.length - 2;
  return { from: keys[i], to: keys[i + 1], index: i };
}

/** Props of an item that have at least two keys (so a curve exists). */
export const curvedProps = (item) => Object.keys(item.kf || {}).filter((p) => item.kf[p].length >= 2);

/** Resets transform (and removes keyframes) to defaults. */
export function resetTransform(item) {
  delete item.kf;
  if (isClipItem(item)) item.tf = { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 };
  else { item.x = 0.5; item.y = 0.5; item.rotation = 0; item.opacity = 1; for (const p of EXTRA) delete item[p]; }
}

/* ---------- time remap: speed with keys (owner: like Alight Motion's "Ремаппинг времени") ---------- */
const remapCache = new WeakMap();
const STEP = 1 / 120;
/** Seconds into the source file at `local` seconds into the item: in + the integral of speed over time. */
export function srcTime(l, local) {
  const keys = l.kf?.speed;
  if (!keys || keys.length < 1) return (l.in || 0) + local * (l.speed || 1);
  const sig = JSON.stringify(keys) + "|" + l.duration;
  let c = remapCache.get(l);
  if (!c || c.sig !== sig) {
    const n = Math.ceil(((l.duration || 0) + 1) / STEP) + 1, acc = new Float64Array(n);
    for (let i = 1; i < n; i++) acc[i] = acc[i - 1] + STEP * Math.max(0.01, getProp(l, "speed", (i - 0.5) * STEP));
    c = { sig, acc };
    remapCache.set(l, c);
  }
  const x = Math.max(0, local) / STEP, i = Math.min(c.acc.length - 2, Math.floor(x)), f = x - i;
  return (l.in || 0) + c.acc[i] + (c.acc[i + 1] - c.acc[i]) * f;
}
/** Speed at `local` (with keys). */
export const speedAt = (l, local) => getProp(l, "speed", local) || 1;

/** A pen point added or removed while the pen shape has keys: every key gets the same change, so the point count
    stays equal across keys and the shape keeps gliding (new point = midpoint of its neighbours in that key). */
export function penPointsEdit(item, i, fn) {
  const p = maskPre(i) + "pts";
  for (const store of [item.kf, item.bk]) for (const k of store?.[p] || []) k.v = fn(structuredClone(k.v));
}
/** Removes mask i; keys of the masks after it move down one number. */
export function removeMask(item, i) {
  const n = maskList(item).length;
  if (i >= n) return;
  for (const store of [item.kf, item.bk]) {
    if (!store) continue;
    for (const k of Object.keys(store)) { const mp = maskProp(k); if (mp && mp[0] === i) delete store[k]; }
    for (let j = i + 1; j < n; j++) for (const k of Object.keys(store)) { const mp = maskProp(k); if (mp && mp[0] === j) { store[maskPre(j - 1) + mp[1]] = store[k]; delete store[k]; } }
  }
  const all = maskList(item); all.splice(i, 1);
  item.mask = all[0]; item.masks = all.slice(1);
  if (!item.masks.length) delete item.masks;
  if (!item.mask) delete item.mask;
  if (item.kf && !Object.keys(item.kf).length) delete item.kf;
  if (item.bk && !Object.keys(item.bk).length) delete item.bk;
}

/* ---------- Захват объекта (owner 2026-12-04): what follows a tracked video ----------
   V.trk = { mode: "point"|"plane", shape, follow: { scale, rot }, s: samples (track.js), stab, t0 }
   L.pin = { id: V.id, mode, t0: project seconds when pinned, follow }   — a layer rides the tracked object
   mask.trk = { mode, t0: V-local seconds, shape }                       — the video's own mask rides it
   The editor tells which layers exist and the frame shape (setTrackCtx); sizes here are in a 1000-wide frame. */
const TRK = { layers: null, W: 1000, H: 1000 };
export function setTrackCtx(layers, w, h) { TRK.layers = layers; TRK.W = 1000; TRK.H = (1000 * (h || 1)) / (w || 1); }
export function mediaBox(l, W = TRK.W, H = TRK.H) {
  if (l.fit && l.w && l.h) { const k = (l.fit === "cover" ? Math.max(W / l.w, H / l.h) : Math.min(W / l.w, H / l.h)) * (l.scale ?? 1); return { w: l.w * k, h: l.h * k }; }
  const w = (l.scale ?? 1) * W; return { w, h: (w * (l.h || 1)) / (l.w || 1) };
}
/** Tracked quad of video V at V-local seconds, in box px around the box centre (unturned). */
function boxQuad(V, vl, box) {
  const q = quadAt(V.trk, srcTime(V, vl));
  return q && q.map((v, i) => (v - 0.5) * (i % 2 ? box.h : box.w));
}
/** The same quad in frame px (1000-wide), with V's position, turn and size at that moment. */
export function frameQuad(V, vl, withStab = true) {
  const VL = withStab ? layerAt(V, vl) : keyedAt(V, vl), box = mediaBox(VL), q = boxQuad(V, vl, box);
  if (!q) return null;
  const r = ((VL.rotation || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), sx = VL.sx ?? 1, sy = VL.sy ?? 1;
  const cx = (VL.x ?? 0.5) * TRK.W, cy = (VL.y ?? 0.5) * TRK.H;
  return q.map((v, i) => i % 2 ? cy + q[i - 1] * sx * s + v * sy * c : cx + v * sx * c - q[i + 1] * sy * s);
}
function simFlags(A, B, f = {}) {   // similarity A -> B; Сдвиг is always on, Размер / Поворот can be off
  const S = fitSim(A, B), s = f.scale === false ? 1 : S.s, ang = f.rot === false ? 0 : S.ang;
  const n = A.length / 2; let ax = 0, ay = 0, bx = 0, by = 0;
  for (let i = 0; i < n; i++) { ax += A[2 * i]; ay += A[2 * i + 1]; bx += B[2 * i]; by += B[2 * i + 1]; }
  ax /= n; ay /= n; bx /= n; by /= n;
  const a = s * Math.cos(ang), b = s * Math.sin(ang);
  return { a, b, s, ang, tx: bx - a * ax + b * ay, ty: by - b * ax - a * ay };
}
const ellipsePts = (q, n = 16) => { const H = squareTo(q); return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return homApply(H, 0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)); }); };
function applyTrack(out, l, local) {
  const sk = scaleKey(l);
  if (l.trk?.stab && l.trk.s?.length) {   // Стабилизация: the video moves against the object so it stays where it was at t0
    const box = mediaBox(out), qt = boxQuad(l, local, box), q0 = boxQuad(l, l.trk.t0 ?? 0, box);
    if (qt && q0) {
      const S = simFlags(qt, q0, l.trk.follow), r = ((out.rotation || 0) * Math.PI) / 180;
      out.x = (out.x ?? 0.5) + (S.tx * Math.cos(r) - S.ty * Math.sin(r)) * (out.sx ?? 1) / TRK.W;
      out.y = (out.y ?? 0.5) + (S.tx * Math.sin(r) + S.ty * Math.cos(r)) * (out.sy ?? 1) / TRK.H;
      out.rotation = (out.rotation || 0) + (S.ang * 180) / Math.PI;
      out[sk] = (out[sk] ?? 1) * S.s * (l.trk.zoom || 1);
    }
  }
  if (l.pin) {   // a layer riding another video's tracked object
    const V = TRK.layers.find((x) => x.id === l.pin.id && x !== l);
    if (V?.trk?.s?.length) {
      const T = (l.start || 0) + local, qt = frameQuad(V, T - V.start), q0 = frameQuad(V, l.pin.t0 - V.start);
      if (qt && q0) {
        if (l.pin.mode === "plane") out._quad = (V.trk.shape === "circle" || V.trk.shape === "face" ? qt : qt).map((v, i) => v / (i % 2 ? TRK.H : TRK.W));
        else {
          const S = simFlags(q0, qt, l.pin.follow || V.trk.follow), p = simApply(S, (out.x ?? 0.5) * TRK.W, (out.y ?? 0.5) * TRK.H);
          out.x = p[0] / TRK.W; out.y = p[1] / TRK.H;
          out.rotation = (out.rotation || 0) + (S.ang * 180) / Math.PI;
          out[sk] = (out[sk] ?? 1) * S.s;
        }
      }
    }
  }
  const ms = maskList(out);
  if (ms.some((m) => m.trk) && l.trk?.s?.length) {   // the video's own mask rides its tracked object
    const box = mediaBox(keyedAt(l, local)), qt = boxQuad(l, local, box);
    const moved = ms.map((m) => {
      if (!m.trk || !qt) return m;
      if (m.trk.mode === "plane") {
        const P = m.trk.shape === "circle" || m.trk.shape === "face" ? ellipsePts(qt) : [[qt[0], qt[1]], [qt[2], qt[3]], [qt[4], qt[5]], [qt[6], qt[7]]];
        return { ...m, type: "pen", bz: 1, x: 0, y: 0, rot: 0, exp: 0, pts: P.map(([x, y]) => [x / box.w, y / box.h, 0, 0]) };
      }
      const q0 = boxQuad(l, m.trk.t0 ?? 0, box);
      if (!q0) return m;
      const S = simFlags(q0, qt, l.trk.follow), p = simApply(S, (m.x || 0) * box.w, (m.y || 0) * box.h);
      return { ...m, x: p[0] / box.w, y: p[1] / box.h, rot: (m.rot || 0) + (S.ang * 180) / Math.PI, w: (m.w ?? 0.6) * S.s, h: (m.h ?? 0.6) * S.s,
        ...(m.type === "pen" ? { pts: (m.pts || []).map((p) => p.map((v) => v * S.s)) } : {}) };
    });
    out.mask = moved[0]; out.masks = moved.slice(1);
  }
  return out;
}
/** The layer's own frame for effects like Плитка: [centre x, centre y, width, height] in parts of the picture + turn (rad). */
export function fxBox(l, local, W, H) {
  if (!l || l.type !== "media") return null;
  const L = layerAt(l, local), b = mediaBox(L, W, H);
  return [L.x ?? 0.5, L.y ?? 0.5, (b.w * (L.sx ?? 1)) / W, (b.h * (L.sy ?? 1)) / H, -((L.rotation || 0) * Math.PI) / 180];
}
