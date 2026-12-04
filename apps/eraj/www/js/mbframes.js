/* Моушн-блюр by speed on PAUSE (owner 2026-12-03): the preview <video> holds one frame only, so the neighbouring source
   frames inside the shutter window are decoded in the background (WebCodecs via mediabunny) and the exact export-like
   smear appears ~0.2-0.5 s after the line stops. A few windows stay cached, so scrubbing back is instant. */
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from "mediabunny";
import { editMedia, mediaUrl } from "./media.js";

const inputs = new Map(), cache = new Map();
let busy = null;
const MAX_SIDE = 960, KEEP = 3;

async function trackOf(mediaId) {
  if (!inputs.has(mediaId)) inputs.set(mediaId, (async () => {
    const blob = await editMedia(mediaId);
    if (!blob) return null;
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    const vt = await input.getPrimaryVideoTrack();
    if (!vt || !(await vt.canDecode())) return null;
    return { vt, first: await vt.getFirstTimestamp() };
  })().catch(() => null));
  return inputs.get(mediaId);
}

/** Pictures at source seconds `times` of media `mediaId`, or null while they are being decoded (onReady redraws). */
export function velFrames(mediaId, times, onReady) {
  const key = mediaId + "|" + times.map((x) => x.toFixed(3)).join(",");
  if (cache.has(key)) { const v = cache.get(key); cache.delete(key); cache.set(key, v); return v; }   // most recent last
  if (busy) { busy.next = { mediaId, times, onReady }; return null; }   // only the newest request waits
  busy = { key };
  (async () => {
    try {
      const tr = await trackOf(mediaId);
      if (!tr) {   // WebCodecs cannot decode this file (owner 2026-12-04: his anime rip showed no blur and no arrows): the player's own decoder
        const out = await playerFrames(mediaId, times);
        if (out?.length) { cache.set(key, out); while (cache.size > KEEP) cache.delete(cache.keys().next().value); onReady(); }
        return;
      }
      const k = Math.min(1, MAX_SIDE / Math.max(tr.vt.displayWidth, tr.vt.displayHeight));
      const w = Math.round(tr.vt.displayWidth * k), h = Math.round(tr.vt.displayHeight * k);
      const sink = new CanvasSink(tr.vt, { width: w, height: h, fit: "fill", poolSize: 0 });
      let out = [];
      try { for await (const r of sink.canvasesAtTimestamps(times.map((x) => x + tr.first))) if (r?.canvas) out.push({ img: r.canvas, w, h }); }
      catch (err) { console.warn("pause smear: WebCodecs failed, using the player", err); }
      if (!out.length) out = (await playerFrames(mediaId, times)) || [];   // «can decode» said yes but gave nothing (phone HEVC 10-bit)
      if (out.length) { cache.set(key, out); while (cache.size > KEEP) cache.delete(cache.keys().next().value); onReady(); }
    } catch (err) { console.warn("pause smear: frames could not be decoded", err); }
    finally {
      const nx = busy?.next; busy = null;
      if (nx) velFrames(nx.mediaId, nx.times, nx.onReady);
    }
  })();
  return null;
}
export function forgetVelFrames() { cache.clear(); }

/* Fallback: a hidden <video> of the same file is seeked to each time and copied small (slower, but reads whatever the
   preview plays). One player per file, kept for the next pauses. */
const players = new Map();
async function playerFrames(mediaId, times) {
  let v = players.get(mediaId);
  if (!v) {
    const url = await mediaUrl(mediaId);
    if (!url) return null;
    v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
    players.set(mediaId, v);
  }
  const once = (ev, ms = 6000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("видео не отвечает")), ms);
    v.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true });
  });
  if (v.readyState < 2) await once("loadeddata");
  const k = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight));
  const w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k), out = [];
  for (const t of times) {
    if (Math.abs(v.currentTime - t) > 1e-4) { v.currentTime = t; await once("seeked"); }
    const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
    c.getContext("2d").drawImage(v, 0, 0, w, h);
    out.push({ img: c, w, h });
  }
  clearTimeout(v._idle);   // a hidden player holds a hardware codec (the screen recorder failed in Eframe): let it go when idle
  v._idle = setTimeout(() => { if (players.get(mediaId) === v) { v.removeAttribute("src"); v.load(); players.delete(mediaId); } }, 5000);
  return out;
}
/** A media got its light copy: decoders opened on the original are dropped. */
export function forgetVelMedia(id) { inputs.delete(id); players.get(id)?.removeAttribute("src"); players.delete(id); cache.clear(); }
