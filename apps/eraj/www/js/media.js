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
export async function mediaUrl(id) {
  if (urlCache.has(id)) return urlCache.get(id);
  const blob = await getMedia(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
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

/** Reads a picked file, stores it and returns the clip description (or throws a readable Russian error). */
export async function importFile(file, id) {
  if (file.type.startsWith("image/")) {
    const bmp = await createImageBitmap(file);
    const info = { kind: "image", name: file.name, width: bmp.width, height: bmp.height,
      srcDuration: 0, hasAudio: false, thumb: thumbFrom(bmp, bmp.width, bmp.height) };
    bmp.close();
    await putMedia(id, file);
    return info;
  }

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let track;
  try {
    track = await input.getPrimaryVideoTrack();
  } catch {
    throw new Error(`«${file.name}»: формат не поддерживается`);
  }
  if (!track) throw new Error(`«${file.name}»: в файле нет видео`);
  if (!(await track.canDecode())) throw new Error(`«${file.name}»: телефон не может прочитать этот кодек (${track.codec || "?"})`);
  const duration = await input.computeDuration();
  const audio = await input.getPrimaryAudioTrack().catch(() => null);
  const hasAudio = !!audio && (await audio.canDecode().catch(() => false));
  const sink = new CanvasSink(track, { width: 160, height: Math.round((160 * track.displayHeight) / track.displayWidth), fit: "fill" });
  const first = await sink.getCanvas(Math.min(0.2, duration / 2));
  const thumb = first ? thumbFrom(first.canvas, first.canvas.width, first.canvas.height) : "";
  await putMedia(id, file);
  return { kind: "video", name: file.name, width: track.displayWidth, height: track.displayHeight,
    srcDuration: duration, hasAudio, thumb };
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
