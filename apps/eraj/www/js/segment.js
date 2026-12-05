/* «Вырезать героя» (owner 2026-12-04, «теперь ИИ»): anime-seg ISNet (skytnt, Apache-2.0) finds the character in every
   frame. On the phone it runs natively (SegmentPlugin, ONNX Runtime); in a desktop browser (tests only) through
   onnxruntime-web from www/dev/ (git-ignored, never in the APK). Masks are kept as small PNGs in IndexedDB, one per frame,
   and cut the layer's picture when it is drawn (layers.js) and exported (export.js waits for each one). */
import { getMedia } from "./media.js";
import { fastFrames, slowFrames } from "./trackrun.js";

const S = 512, LO = 115, HI = 165;   // mask 0..255: below LO = background, above HI = hero, a short soft ramp between   // model input: frames fit into 512 px (0.4 s/frame here, ~1 s on a phone), padded right/bottom
let eng = null;

const plugin = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.Segment;
async function engine() {
  if (eng) return eng;
  const P = plugin();
  if (P) {
    await P.load();
    eng = {
      async run(cv) {
        const jpg = cv.toDataURL("image/jpeg", 0.92).split(",")[1];
        const r = await P.run({ jpg, size: S });
        const bin = atob(r.mask), m = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) m[i] = bin.charCodeAt(i);
        return { w: r.w, h: r.h, m };
      },
      free: () => P.free().catch(() => {}),
    };
    return eng;
  }
  let ort;
  try { ort = await import("../dev/ort/ort.wasm.min.mjs"); } catch { throw new Error("Вырез работает в приложении на телефоне"); }
  ort.env.wasm.wasmPaths = new URL("../dev/ort/", import.meta.url).href;
  const ses = await ort.InferenceSession.create(new URL("../dev/isnet_q8.onnx", import.meta.url).href);
  eng = {
    async run(cv) {
      const { width: w, height: h } = cv, d = cv.getContext("2d").getImageData(0, 0, w, h).data, x = new Float32Array(3 * S * S), P2 = S * S;
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const j = (yy * w + xx) * 4, i = yy * S + xx; x[i] = d[j] / 255; x[P2 + i] = d[j + 1] / 255; x[2 * P2 + i] = d[j + 2] / 255; }
      const out = await ses.run({ [ses.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, S, S]) });
      const o = out[ses.outputNames[0]].data, m = new Uint8Array(w * h);
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) m[yy * w + xx] = Math.round(Math.max(0, Math.min(1, o[yy * S + xx])) * 255);
      return { w, h, m };
    },
    free() {},
  };
  return eng;
}
export function freeCutEngine() { eng?.free(); eng = null; }

/* ---------- storage: IndexedDB "eframe-cut", key "<cutId>:<frame>" -> PNG (white, alpha = hero) ---------- */
let dbP;
const db = () => (dbP ??= new Promise((res, rej) => {
  const r = indexedDB.open("eframe-cut", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("m");
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
async function store(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction("m", mode), q = fn(t.objectStore("m")); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error || new Error("Память телефона заполнена")); });
}
const putMask = (k, blob) => store("readwrite", (s) => s.put(blob, k));
const getMask = (k) => store("readonly", (s) => s.get(k));
export function deleteCut(id) {
  return store("readwrite", (s) => s.delete(IDBKeyRange.bound(`${id}:`, `${id}:￿`))).catch(() => {});
}

function maskPng(r) {
  const c = new OffscreenCanvas(r.w, r.h), x = c.getContext("2d"), im = x.createImageData(r.w, r.h);
  for (let i = 0; i < r.m.length; i++) { const j = i * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = 255; im.data[j + 3] = r.m[i]; }
  x.putImageData(im, 0, 0);
  return c.convertToBlob({ type: "image/png" });
}

/* ---------- running: every frame of the layer's piece of video (or one photo) ---------- */
const thumb = (src, c) => { const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height).data; };
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]); return s / (a.length / 2); };

/**
 * Finds the hero in source seconds a..b of the layer's media at `fps` masks a second (a photo: one mask).
 * onStep({ p, i, n, pic }) after every frame; stop() true = stop now. Resolves the layer's `cut` record or null (stopped).
 */
export async function runCut(l, { a = 0, b = 0, fps = 12, onStep, stop }) {
  const e = await engine();
  const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const cv = document.createElement("canvas"), tc = document.createElement("canvas");
  tc.width = 48; tc.height = 27;
  let prev = null, prevBlob = null, n = 0, w = 0, h = 0, started = performance.now(), reused = 0, ran = 0, found = 0, cover = 0;
  const one = async (src, sw, sh, i, p) => {
    if (cv.width !== sw || cv.height !== sh) { cv.width = sw; cv.height = sh; }
    cv.getContext("2d").drawImage(src, 0, 0, sw, sh);
    const th = thumb(cv, tc);
    let blob;
    if (prev && diff(prev, th) < 1.2) { blob = prevBlob; reused++; }   // anime holds a drawing for 2-3 frames: same mask, no model run
    else {
      const r = await e.run(cv); w = r.w; h = r.h;
      let on = 0;
      for (let q = 0; q < r.m.length; q++) {   // owner 2026-12-05 «фон не убрался»: weak 20-60 % guesses made the whole frame see-through, not cut
        const v = r.m[q], o = v <= LO ? 0 : v >= HI ? 255 : Math.round(((v - LO) / (HI - LO)) * 255);
        r.m[q] = o; if (o > 127) on++;
      }
      cover += on / r.m.length; ran++;
      if (on / r.m.length > 0.01) found++;
      blob = await maskPng(r);
    }
    prev = th; prevBlob = blob;
    await putMask(`${id}:${i}`, blob);
    n = i + 1;
    onStep?.({ p, i, pic: cv, eta: p > 0.03 ? ((performance.now() - started) / p) * (1 - p) / 1000 : 0 });
  };
  if (l.kind !== "video") {
    const bm = await createImageBitmap(await getMedia(l.mediaId));
    const k = Math.min(1, S / Math.max(bm.width, bm.height));
    await one(bm, Math.round(bm.width * k), Math.round(bm.height * k), 0, 1);
    bm.close?.();
    return { id, fps: 0, s0: 0, n: 1, w, h, on: true, found, ran, cover: cover / Math.max(1, ran) };
  }
  let src;
  try { src = await fastFrames(l.mediaId, a, b, S); }
  catch { src = await slowFrames(l.mediaId, a, b, fps, S); }
  const span = Math.max(1e-3, b - a);
  let next = 0;
  for await (const [t, frame] of src.frames()) {
    if (stop?.()) { await deleteCut(id); return null; }
    const i = Math.round((t - a) * fps);
    if (i < next) continue;
    await one(frame, src.w, src.h, i, Math.min(1, (t - a) / span));
    next = i + 1;
  }
  if (!n) throw new Error("кадры не прочитались");
  return { id, fps, s0: a, n, w, h, on: true, reused, found, ran, cover: cover / Math.max(1, ran) };
}

/* ---------- drawing: the mask for a source second, from memory (loaded in the background) ---------- */
const cache = new Map(), loading = new Map(), LIMIT = 72;
let onLoaded = () => {};
export function setCutRedraw(fn) { onLoaded = fn; }
const idx = (cut, s) => (cut.fps ? Math.max(0, Math.min(cut.n - 1, Math.round((s - cut.s0) * cut.fps))) : 0);
function load(k) {
  if (cache.has(k) || loading.has(k)) return loading.get(k);
  const p = getMask(k).then((blob) => (blob ? createImageBitmap(blob) : null)).then((bm) => {
    loading.delete(k);
    if (!bm) return null;
    cache.set(k, bm);
    if (cache.size > LIMIT) { const old = cache.keys().next().value; cache.get(old)?.close?.(); cache.delete(old); }
    return bm;
  }).catch(() => { loading.delete(k); return null; });
  loading.set(k, p);
  return p;
}
const last = new Map();   // layer cut id -> mask shown last (held while the next one loads: no unmasked flash)
export function cutMaskAt(cut, s) {
  const i = idx(cut, s), k = `${cut.id}:${i}`;
  const bm = cache.get(k);
  if (bm) { cache.delete(k); cache.set(k, bm); last.set(cut.id, bm); }
  else load(k)?.then((x) => x && onLoaded());
  for (let j = 1; j <= 8 && cut.fps; j++) if (i + j < cut.n) load(`${cut.id}:${i + j}`);   // a few ahead for playback
  return bm || last.get(cut.id) || null;
}
/** export: waits until the mask for this source second is in memory */
export async function cutReady(cut, s) { const k = `${cut.id}:${idx(cut, s)}`; if (!cache.has(k)) await load(k); }

let scr = null;
/** pic (any canvas/image) cut by the mask: the hero stays (inv: the background stays), soft = edge blur in mask pixels */
export function applyCut(pic, cut, s, pw, ph) {
  const m = cutMaskAt(cut, s);
  if (!m) return cut.inv ? pic : null;   // not loaded yet at all: nothing rather than the whole uncut frame
  const W = Math.max(1, Math.round(pw)), H = Math.max(1, Math.round(ph));
  scr ??= document.createElement("canvas");
  if (scr.width !== W || scr.height !== H) { scr.width = W; scr.height = H; }
  const x = scr.getContext("2d");
  x.globalCompositeOperation = "copy"; x.drawImage(pic, 0, 0, W, H);
  x.globalCompositeOperation = cut.inv ? "destination-out" : "destination-in";
  const soft = (cut.soft || 0) * (W / Math.max(1, m.width));
  if (soft > 0.3) x.filter = `blur(${soft.toFixed(1)}px)`;
  x.drawImage(m, 0, 0, W, H);
  x.filter = "none"; x.globalCompositeOperation = "source-over";
  return scr;
}

/** the mask of this source second as a small picture (white = hero) for the window, or null while it loads */
export function cutThumb(cut, s, c) {
  const m = cutMaskAt(cut, s); if (!m) return false;
  const k = Math.min(c.width / m.width, c.height / m.height), w = m.width * k, h = m.height * k, x = c.getContext("2d");
  x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(m, (c.width - w) / 2, (c.height - h) / 2, w, h);
  return true;
}

/* ================= «Тап по герою» (owner 2026-12-05): MobileSAM (MIT). Tap the hero once (more taps add/remove parts);
   on video the hero is then followed frame by frame: each frame is asked with the last mask's box + a point deep inside it
   + the last mask itself. A big jump in size (scene cut, hero gone) stops the run: tap again there. ================= */
const SAM = 1024;
let sam = null;
const b64u8 = (s) => { const bin = atob(s), m = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) m[i] = bin.charCodeAt(i); return m; };
async function samEngine() {
  if (sam) return sam;
  const P = plugin();
  if (P) {
    sam = {
      embed: (cv) => P.samEmbed({ jpg: cv.toDataURL("image/jpeg", 0.9).split(",")[1] }),
      async mask(pts, w, h, prev) { const r = await P.samMask({ pts, outW: w, outH: h, prev }); return { w: r.w, h: r.h, m: b64u8(r.mask), score: r.score }; },
      free: () => P.free().catch(() => {}),
    };
    return sam;
  }
  let ort;
  try { ort = await import("../dev/ort/ort.wasm.min.mjs"); } catch { throw new Error("Тап по герою работает в приложении на телефоне"); }
  ort.env.wasm.wasmPaths = new URL("../dev/ort/", import.meta.url).href;
  const enc = await ort.InferenceSession.create(new URL("../dev/sam_enc.onnx", import.meta.url).href);
  const dec = await ort.InferenceSession.create(new URL("../dev/sam_dec.onnx", import.meta.url).href);
  let emb = null, low = null;
  sam = {
    async embed(cv) {
      const { width: w, height: h } = cv, d = cv.getContext("2d").getImageData(0, 0, w, h).data, x = new Float32Array(w * h * 3);
      for (let i = 0; i < w * h; i++) { x[3 * i] = d[4 * i]; x[3 * i + 1] = d[4 * i + 1]; x[3 * i + 2] = d[4 * i + 2]; }
      emb = (await enc.run({ [enc.inputNames[0]]: new ort.Tensor("float32", x, [h, w, 3]) }))[enc.outputNames[0]]; low = null;
    },
    async mask(pts, w, h, prev) {
      const box = pts.some((p) => p[2] >= 2), all = box ? pts : [...pts, [0, 0, -1]];
      const use = prev && low;
      const r = await dec.run({ image_embeddings: emb, point_coords: new ort.Tensor("float32", Float32Array.from(all.flatMap((p) => [p[0], p[1]])), [1, all.length, 2]),
        point_labels: new ort.Tensor("float32", Float32Array.from(all.map((p) => p[2])), [1, all.length]),
        mask_input: use ? low : new ort.Tensor("float32", new Float32Array(256 * 256), [1, 1, 256, 256]),
        has_mask_input: new ort.Tensor("float32", [use ? 1 : 0], [1]), orig_im_size: new ort.Tensor("float32", [h, w], [2]) });
      low = r.low_res_masks;
      const mk = r.masks.data, m = new Uint8Array(w * h);
      for (let i = 0; i < m.length; i++) m[i] = Math.round(255 / (1 + Math.exp(-mk[i] * 2)));
      return { w, h, m, score: r.iou_predictions.data[0] };
    },
    free() {},
  };
  return sam;
}
export function freeSam() { sam?.free(); sam = null; }

const fit = (w, h, side) => { const k = Math.min(1, side / Math.max(w, h)); return [Math.max(16, Math.round(w * k)), Math.max(16, Math.round(h * k))]; };
/** one frame of the layer's media at source second s, longest side `side` (a canvas) */
async function frameAt(l, s, side) {
  const c = document.createElement("canvas");
  if (l.kind !== "video") {
    const bm = await createImageBitmap(await getMedia(l.mediaId)); [c.width, c.height] = fit(bm.width, bm.height, side);
    c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height); bm.close?.(); return c;
  }
  let src;
  try { src = await fastFrames(l.mediaId, Math.max(0, s - 0.02), s + 0.06, side); } catch { src = await slowFrames(l.mediaId, s, s + 0.01, 30, side); }
  for await (const [, f] of src.frames()) { c.width = src.w; c.height = src.h; c.getContext("2d").drawImage(f, 0, 0, c.width, c.height); break; }
  if (!c.width) throw new Error("кадр не прочитался");
  return c;
}

/* tap screen: the frame under the line is looked at once, every tap asks only the fast decoder */
let tapFrame = null;   // { key, cv, ow, oh }
export async function tapPrepare(l, s) {
  const key = `${l.mediaId}@${l.kind === "video" ? s.toFixed(3) : 0}`;
  if (tapFrame?.key === key) return tapFrame;
  const e = await samEngine(), cv = await frameAt(l, s, SAM);
  await e.embed(cv);
  const [ow, oh] = fit(cv.width, cv.height, S);
  tapFrame = { key, cv, ow, oh };
  return tapFrame;
}
/** taps [[u,v,label]] in parts of the frame (0..1) -> mask { w, h, m } at the 512 size */
export async function tapMask(taps) {
  const f = tapFrame; if (!f) throw new Error("нет кадра");
  return (await samEngine()).mask(taps.map(([u, v, lb]) => [u * f.cv.width, v * f.cv.height, lb]), f.ow, f.oh, false);
}
export function tapForget() { tapFrame = null; }
const union = (a, b) => { if (!b) return a; if (!a) return b; for (let i = 0; i < a.m.length; i++) if (b.m[i] > a.m[i]) a.m[i] = b.m[i]; return a; };
/** Перо (owner 2026-12-05): a zone drawn by hand = polygon [[u,v]...] -> mask at w x h, no AI */
function penMask(pts, w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.beginPath(); pts.forEach(([u, v], i) => (i ? x.lineTo(u * w, v * h) : x.moveTo(u * w, v * h))); x.closePath(); x.fill();
  const d = x.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
  return { w, h, m };
}
const zoneOk = (o) => (o?.pen ? o.pen.length > 2 : o?.length);
/** several zones (each its own taps, e.g. two eyes; a frame; a pen shape) -> one mask */
export async function tapMaskMulti(objs) { let u = null; for (const o of objs) if (zoneOk(o)) u = union(u, o.pen ? penMask(o.pen, tapFrame.ow, tapFrame.oh) : await tapMask(o)); return u; }

/* prompts from the last mask: its box and the point farthest from its edge (chamfer distance on a 64-wide grid) */
function promptsOf(r, W, H) {
  const gw = 64, gh = Math.max(4, Math.round((64 * r.h) / r.w)), d = new Float32Array(gw * gh);
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, area = 0;
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.m[y * r.w + x] > 127) { area++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (!area) return null;
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) d[gy * gw + gx] = r.m[Math.min(r.h - 1, Math.floor(((gy + 0.5) * r.h) / gh)) * r.w + Math.min(r.w - 1, Math.floor(((gx + 0.5) * r.w) / gw))] > 127 ? 1e6 : 0;
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) { const i = gy * gw + gx; if (!d[i]) continue; d[i] = Math.min(d[i], gx ? d[i - 1] + 1 : 1, gy ? d[i - gw] + 1 : 1); }
  let bi = 0;
  for (let gy = gh - 1; gy >= 0; gy--) for (let gx = gw - 1; gx >= 0; gx--) { const i = gy * gw + gx; if (!d[i]) continue; d[i] = Math.min(d[i], gx < gw - 1 ? d[i + 1] + 1 : 1, gy < gh - 1 ? d[i + gw] + 1 : 1); if (d[i] > d[bi]) bi = i; }
  const kx = W / r.w, ky = H / r.h, px = (x1 - x0) * 0.08, py = (y1 - y0) * 0.08;
  return { area, pts: [[((bi % gw) + 0.5) * (W / gw), (Math.floor(bi / gw) + 0.5) * (H / gh), 1],
    [Math.max(0, x0 - px) * kx, Math.max(0, y0 - py) * ky, 2], [Math.min(r.w, x1 + px) * kx, Math.min(r.h, y1 + py) * ky, 3]] };
}

/**
 * Follows the hero picked by `taps` at source second t0 over a..b (video) at fps; writes into `cut` (made if null).
 * Resolves { cut, lostAt (source second or null), stopped }.
 */
export async function runTap(l, { a, b, t0, taps, objs = null, fps = 12, cut = null, onStep, stop, prefix = "t" }) {
  objs = (objs || [taps]).filter(zoneOk);
  const multi = objs.length > 1;
  const e = await samEngine();
  const id = cut?.id || `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const tc = document.createElement("canvas"); tc.width = 48; tc.height = 27;
  const video = l.kind === "video";
  cut = cut ? { ...cut } : { id, fps: video ? fps : 0, s0: video ? a : 0, n: video ? Math.round((b - a) * fps) + 1 : 1, on: true, tap: true };
  const idx = (t) => Math.max(0, Math.min(cut.n - 1, Math.round((t - cut.s0) * cut.fps)));
  let done = 0, lostAt = null;
  const total = video ? Math.max(1, Math.round((b - a) * fps) + 1) : 1, started = performance.now();
  const step = (t, pic) => { done++; const p = Math.min(1, done / total); onStep?.({ p, i: done - 1, pic, eta: p > 0.03 ? ((performance.now() - started) / p) * (1 - p) / 1000 : 0, t }); };
  /* one pass: frames in order; first one uses the taps, the rest follow */
  const pass = async (frames) => {
    let lasts = null, prevTh = null, prevBlob = null;
    for await (const [t, cv] of frames) {
      if (stop?.()) return "stop";
      const th = thumb(cv, tc);
      let blob;
      if (prevTh && lasts && diff(prevTh, th) < 1.2) blob = prevBlob;
      else {
        await e.embed(cv);
        const [ow, oh] = fit(cv.width, cv.height, S);
        const now = [];
        let u = null;
        for (let k = 0; k < objs.length; k++) {
          let r;
          if (!lasts && objs[k].pen) r = penMask(objs[k].pen, ow, oh);
          else if (!lasts) r = await e.mask(objs[k].map(([uu, vv, lb]) => [uu * cv.width, vv * cv.height, lb]), ow, oh, false);
          else {
            const pr = promptsOf(lasts[k], cv.width, cv.height);
            r = pr ? await e.mask(pr.pts, ow, oh, !multi) : null;
            const na = r ? promptsOf(r, cv.width, cv.height)?.area || 0 : 0, oa = pr?.area || 0;
            if (!r || !na || na < oa * 0.35 || na > oa * 2.8) { lostAt = t; return "lost"; }   // scene cut or the hero left
          }
          now.push({ w: r.w, h: r.h, m: r.m.slice() });
          u = union(u, r);
        }
        cut.w = u.w; cut.h = u.h; lasts = now; blob = await maskPng(u);
      }
      prevTh = th; prevBlob = blob;
      await putMask(`${id}:${video ? idx(t) : 0}`, blob);
      cache.delete(`${id}:${video ? idx(t) : 0}`);
      step(t, cv);
    }
    return "ok";
  };
  async function* fwd() {
    if (!video) { yield [0, await frameAt(l, 0, SAM)]; return; }
    let src; try { src = await fastFrames(l.mediaId, t0, b, SAM); } catch { src = await slowFrames(l.mediaId, t0, b, fps, SAM); }
    let next = -1; const c = document.createElement("canvas"); c.width = src.w; c.height = src.h;
    for await (const [t, f] of src.frames()) { const i = idx(t); if (i <= next) continue; next = i; c.getContext("2d").drawImage(f, 0, 0, c.width, c.height); yield [t, c]; }
  }
  let res = await pass(fwd());
  if (res === "stop") return { cut: null, stopped: true };
  const fwdLost = lostAt;
  if (video && t0 - a > 0.5 / fps) {   // back from the tap to the start: frames kept small (JPEG) while read forward, then asked in reverse
    lostAt = null;
    const kept = [];
    let src; try { src = await fastFrames(l.mediaId, a, t0, SAM); } catch { src = await slowFrames(l.mediaId, a, t0, fps, SAM); }
    let next = -1; const c = document.createElement("canvas"); c.width = src.w; c.height = src.h;
    for await (const [t, f] of src.frames()) {
      if (stop?.()) return { cut: null, stopped: true };
      const i = idx(t); if (i <= next || t >= t0 - 0.25 / fps) continue; next = i;
      c.getContext("2d").drawImage(f, 0, 0, c.width, c.height);
      kept.push([t, await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9))]);
    }
    async function* back() {
      // the first frame of this pass is the tap frame again, so the hero is picked by the taps, then followed backwards
      yield [t0, await frameAt(l, t0, SAM)];
      for (let k = kept.length - 1; k >= 0; k--) { const bm = await createImageBitmap(kept[k][1]); c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height); bm.close?.(); yield [kept[k][0], c]; }
    }
    done--;   // the tap frame is counted twice
    res = await pass(back());
    if (res === "stop") return { cut: null, stopped: true };
  }
  return { cut, lostAt: fwdLost ?? lostAt };
}
