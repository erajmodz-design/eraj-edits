/* Моушн-блюр by speed on PAUSE (owner 2026-12-03): the preview <video> holds one frame only, so the neighbouring source
   frames inside the shutter window are decoded in the background (WebCodecs via mediabunny) and the exact export-like
   smear appears ~0.2-0.5 s after the line stops. A few windows stay cached, so scrubbing back is instant. */
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from "mediabunny";
import { getMedia } from "./media.js";

const inputs = new Map(), cache = new Map();
let busy = null;
const MAX_SIDE = 960, KEEP = 3;

async function trackOf(mediaId) {
  if (!inputs.has(mediaId)) inputs.set(mediaId, (async () => {
    const blob = await getMedia(mediaId);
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
      if (!tr) return;
      const k = Math.min(1, MAX_SIDE / Math.max(tr.vt.displayWidth, tr.vt.displayHeight));
      const w = Math.round(tr.vt.displayWidth * k), h = Math.round(tr.vt.displayHeight * k);
      const sink = new CanvasSink(tr.vt, { width: w, height: h, fit: "fill", poolSize: 0 });
      const out = [];
      for await (const r of sink.canvasesAtTimestamps(times.map((x) => x + tr.first))) if (r?.canvas) out.push({ img: r.canvas, w, h });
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
