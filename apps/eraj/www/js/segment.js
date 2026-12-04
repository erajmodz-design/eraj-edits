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
