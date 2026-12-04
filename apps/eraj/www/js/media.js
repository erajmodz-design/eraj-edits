/* Media library: files picked from the gallery are kept in IndexedDB so projects reopen after the app restarts. */
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from "mediabunny";

const DB_NAME = "eraj";
const STORE = "media";
let dbPromise;

function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Хранилище переполнено"));
  });
}

export const putMedia = (id, blob) => tx("readwrite", (s) => s.put(blob, id));
export const deleteMedia = (id) => tx("readwrite", (s) => s.delete(id));

const blobCache = new Map();
export async function getMedia(id) {
  if (blobCache.has(id)) return blobCache.get(id);
  const blob = await tx("readonly", (s) => s.get(id));
  if (blob) blobCache.set(id, blob);
  return blob;
}

const urlCache = new Map();
const urlLoading = new Map();
export function mediaUrl(id) {
  if (urlCache.has(id)) return Promise.resolve(urlCache.get(id));
  if (!urlLoading.has(id)) urlLoading.set(id, mediaUrlLoad(id).finally(() => urlLoading.delete(id)));
  return urlLoading.get(id);
}
async function mediaUrlLoad(id) {
  const px = proxyOf(id);
  if (px) { urlCache.set(id, px); return px; }   // «Лёгкая копия»: the editor plays and seeks the light 540p copy
  const blob = await getMedia(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
}

/* «Лёгкая копия» (proxy, owner 2026-12-04): long videos get a 540p copy with a key frame every 0.5 s made by the phone
   (ProxyPlugin.java). The preview, Захват объекта and the pause blur read it; the EXPORT always reads the original
   (getMedia). Map mediaId -> file URL, kept in localStorage. */
const PX_KEY = "eframe.proxy";
const pxMap = () => { try { return JSON.parse(localStorage.getItem(PX_KEY) || "{}"); } catch { return {}; } };
export const proxyOf = (id) => pxMap()[id]?.url || null;
export const proxyFailed = (id) => !!pxMap()[id]?.failed;
export function setProxy(id, val) {   // val = { url } or { failed: true }
  const m = pxMap(); m[id] = val; localStorage.setItem(PX_KEY, JSON.stringify(m));
  const old = urlCache.get(id);
  if (old?.startsWith("blob:")) URL.revokeObjectURL(old);
  urlCache.delete(id); pxBlobs.delete(id);
}
const pxBlobs = new Map();
/** The picture source for editing (proxy when there is one). Never use this for the export. */
export async function editMedia(id) {
  const px = proxyOf(id);
  if (px) {
    try { if (!pxBlobs.has(id)) pxBlobs.set(id, await (await fetch(px)).blob()); return pxBlobs.get(id); }
    catch (err) { console.warn("proxy missing, using the original", err); }
  }
  return getMedia(id);
}

export function forgetMedia(id) {
  const url = urlCache.get(id);
  if (url) URL.revokeObjectURL(url);
  urlCache.delete(id);
  blobCache.delete(id);
}

function thumbFrom(source, sw, sh, size = 120) {
  const s = size / Math.max(sw, sh);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(sw * s));
  c.height = Math.max(1, Math.round(sh * s));
  c.getContext("2d").drawImage(source, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.7);
}

/** Waits for a media element event, or fails after `ms`. */
const once = (el, ev, ms = 10000) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error("timeout")), ms);
  el.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true });
  el.addEventListener("error", () => { clearTimeout(t); rej(new Error("decode")); }, { once: true });
});

/** Second way to read a video: the phone's own player. Used when the fast decoder can't open the file. */
async function probeWithElement(file) {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  try {
    await once(v, "loadedmetadata");
    if (!v.videoWidth || !Number.isFinite(v.duration)) throw new Error("decode");
    v.currentTime = Math.min(0.2, v.duration / 2);
    await once(v, "seeked");
    return { kind: "video", name: file.name, width: v.videoWidth, height: v.videoHeight, srcDuration: v.duration,
      hasAudio: true, thumb: thumbFrom(v, v.videoWidth, v.videoHeight), fallback: true };
  } finally {
    v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url);
  }
}

async function readImage(file) {
  try {
    const bmp = await createImageBitmap(file);
    const out = { width: bmp.width, height: bmp.height, thumb: thumbFrom(bmp, bmp.width, bmp.height) };
    bmp.close();
    return out;
  } catch {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
      return { width: img.naturalWidth, height: img.naturalHeight, thumb: thumbFrom(img, img.naturalWidth, img.naturalHeight) };
    } catch {
      throw new Error(`«${file.name}»: телефон не может открыть это фото. Если это HEIC — сохрани его как JPG.`);
    } finally { URL.revokeObjectURL(url); }
  }
}

/** Reads a picked file, stores it and returns the clip description (or throws a readable Russian error). */
export async function importFile(file, id) {
  if (file.type.startsWith("image/") || /\.(heic|heif|webp|png|jpe?g|gif)$/i.test(file.name)) {
    const img = await readImage(file);
    await putMedia(id, file);
    return { kind: "image", name: file.name, ...img, srcDuration: 0, hasAudio: false };
  }
  let info = null;
  try {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (track && (await track.canDecode())) {
      const duration = await input.computeDuration();
      const audio = await input.getPrimaryAudioTrack().catch(() => null);
      const hasAudio = !!audio && (await audio.canDecode().catch(() => false));
      const sink = new CanvasSink(track, { width: 160, height: Math.round((160 * track.displayHeight) / track.displayWidth), fit: "fill" });
      const first = await sink.getCanvas(Math.min(0.2, duration / 2));
      const thumb = first ? thumbFrom(first.canvas, first.canvas.width, first.canvas.height) : "";
      info = { kind: "video", name: file.name, width: track.displayWidth, height: track.displayHeight, srcDuration: duration, hasAudio, thumb };
    }
  } catch (err) {
    console.warn("fast decoder failed, trying the phone player", err);
  }
  if (!info) {
    try { info = await probeWithElement(file); }
    catch { throw new Error(`«${file.name}»: телефон не может прочитать это видео. Попробуй другой файл или пересохрани его в галерее (например, обрезкой).`); }
  }
  await putMedia(id, file);
  return info;
}

/** Reads a picked music/sound file, stores it and returns its description. */
export async function importAudio(file, id) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let track;
  try { track = await input.getPrimaryAudioTrack(); } catch { track = null; }
  if (!track) throw new Error(`«${file.name}»: это не звуковой файл`);
  if (!(await track.canDecode())) throw new Error(`«${file.name}»: телефон не может прочитать этот звук (${track.codec || "?"})`);
  const duration = await input.computeDuration();
  await putMedia(id, file);
  return { name: file.name.replace(/\.[^.]+$/, ""), srcDuration: duration };
}

/** Saves a drawing (PNG blob) as a picture in the media store. */
export const putDrawing = (id, blob) => putMedia(id, blob);
