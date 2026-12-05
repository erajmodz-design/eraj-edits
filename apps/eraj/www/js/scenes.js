/* «Обрезка» on the home screen (owner 2026-12-05, «оба режима»): finds scene cuts in a video so it can be split there.
 * Reads the video at ~8 frames a second in a tiny size (mediabunny CanvasSink), compares each frame with the one before
 * (mean grey difference + a histogram distance), and calls a cut where the change jumps far above the local level. */
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from "mediabunny";
import { editMedia } from "./media.js";

/** -> sorted source seconds of scene cuts (at least `minGap` apart); onStep(0..1); stop() -> true cancels */
export async function findScenes(mediaId, { from = 0, to = Infinity, minGap = 0.6, onStep, stop } = {}) {
  const blob = await editMedia(mediaId); if (!blob) throw new Error("видео не прочиталось");
  const vt = await new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }).getPrimaryVideoTrack();
  if (!vt || !(await vt.canDecode())) throw new Error("телефон не может прочитать это видео");
  const first = await vt.getFirstTimestamp(), dur = await vt.computeDuration();
  const end = Math.min(to, dur), W = 48, H = 27, STEP = 1 / 8;
  const sink = new CanvasSink(vt, { width: W, height: H, fit: "fill", poolSize: 1 });
  const times = []; for (let s = Math.max(0, from); s < end; s += STEP) times.push(first + s);
  const diffs = [], ts = [];
  let prev = null, prevH = null, i = 0;
  for await (const r of sink.canvasesAtTimestamps(times)) {
    if (stop?.()) break;
    i++;
    if (!r) continue;
    const d = r.canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const g = new Float32Array(W * H), hist = new Float32Array(16);
    for (let k = 0; k < g.length; k++) { const v = d[k * 4] * 0.3 + d[k * 4 + 1] * 0.59 + d[k * 4 + 2] * 0.11; g[k] = v; hist[Math.min(15, v >> 4)]++; }
    if (prev) {
      let s = 0; for (let k = 0; k < g.length; k++) s += Math.abs(g[k] - prev[k]);
      let hd = 0; for (let k = 0; k < 16; k++) hd += Math.abs(hist[k] - prevH[k]);
      diffs.push(s / g.length + (hd / g.length) * 40); ts.push(r.timestamp - first);
    }
    prev = g; prevH = hist;
    if (i % 8 === 0) onStep?.(Math.min(1, i / times.length));
  }
  // a cut = much bigger than the median around it, and big in absolute terms
  const out = [];
  for (let k = 0; k < diffs.length; k++) {
    const win = diffs.slice(Math.max(0, k - 8), k + 9).filter((_, j, a) => a.length > 1).sort((a, b) => a - b), med = win[Math.floor(win.length / 2)] || 0;
    if (diffs[k] > 22 && diffs[k] > med * 2.6 + 6 && (!out.length || ts[k] - out[out.length - 1] >= minGap)) out.push(ts[k]);
  }
  onStep?.(1);
  return out;
}
