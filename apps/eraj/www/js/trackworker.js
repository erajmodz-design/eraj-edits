/* Захват объекта in its own thread (owner 2026-12-04: «в начале немного лагает»): the corner search and the point
   following run here, so the screen stays smooth; the page only decodes frames and sends their pixels. */
import { toGray, pyramid, makeTracker } from "./track.js";

let tr = null;
self.onmessage = (e) => {
  const { id, type, rgba, w, h, quad, plane } = e.data;
  try {
    const px = new Uint8Array(rgba), P = pyramid(px.length === w * h ? { d: Float32Array.from(px), w, h } : toGray(px, w, h));   // 1-byte grey or RGBA
    if (type === "start") { tr = makeTracker(plane); self.postMessage({ id, ok: tr.start(P, quad) }); }
    else self.postMessage({ id, r: tr.step(P) });
  } catch (err) { self.postMessage({ id, error: String(err?.message || err) }); }
};
