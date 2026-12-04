/* Захват объекта: decodes the video's frames small (WebCodecs via mediabunny) and runs the tracker over them, forward or
   back from the line. The UI gets every frame's quad at once (the frame rides the object, the trail grows). */
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from "mediabunny";
import { getMedia } from "./media.js";
import { toGray, pyramid, makeTracker } from "./track.js";

const SIDE = 480, MAX_BACK = 900;   // tracking size; frames kept in memory for a backward run

/**
 * Follows `quad` (8 parts of the picture at source second `from`) to source second `to` (earlier = backward).
 * onStep({ t, quad, p }) for every frame (p = 0..1); stop() true = stop now. Resolves { samples, lost, at }.
 */
export async function runTrack(mediaId, { from, to, quad, plane, onStep, stop }) {
  const blob = await getMedia(mediaId);
  if (!blob) throw new Error("no media");
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const vt = await input.getPrimaryVideoTrack();
  if (!vt || !(await vt.canDecode())) throw new Error("cannot decode");
  const first = await vt.getFirstTimestamp();
  const k = Math.min(1, SIDE / Math.max(vt.displayWidth, vt.displayHeight));
  const w = Math.max(16, Math.round(vt.displayWidth * k)), h = Math.max(16, Math.round(vt.displayHeight * k));
  const sink = new CanvasSink(vt, { width: w, height: h, fit: "fill", poolSize: 2 });
  const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const gray = (c) => { cx.drawImage(c, 0, 0, w, h); return toGray(cx.getImageData(0, 0, w, h).data, w, h); };
  const toPx = (q) => q.map((v, i) => v * (i % 2 ? h : w)), toUv = (q) => q.map((v, i) => v / (i % 2 ? h : w));
  const back = to < from, a = Math.min(from, to), b = Math.max(from, to), span = Math.max(1e-3, b - a);
  const tr = makeTracker(plane), samples = [];
  const pause = () => new Promise((r) => setTimeout(r, 0));   // let the screen draw between frames
  let started = false, lost = false, at = from;
  const GIVE_UP = 2.5;   // seconds the object may stay hidden (owner: a hand often covers it in anime)
  let gap = [];   // frames while the object is hidden: filled smoothly once it is found again
  const feed = async (ts, g) => {
    if (!started) {
      if (!tr.start(pyramid(g), toPx(quad))) return "flat";
      started = true; samples.push([ts, ...quad]); onStep?.({ t: ts, quad, p: 0 }); return "";
    }
    const r = tr.step(pyramid(g));
    const uv = toUv(r.quad);
    if (!r.ok) {
      if (!gap.length) at = ts;   // where it went out of sight
      gap.push(ts);
      if (Math.abs(ts - gap[0]) > GIVE_UP) { lost = true; return "lost"; }
      onStep?.({ t: ts, quad: null, guess: uv, hidden: true, p: Math.min(1, Math.abs(ts - from) / span) });
      await pause();
      return "";
    }
    if (gap.length) {   // back in sight: the hidden frames glide from the last seen place to this one
      const a0 = samples[samples.length - 1], t0 = a0[0];
      for (const gt of gap) { const f = (gt - t0) / (ts - t0 || 1); const q = a0.slice(1).map((v, i) => v + (uv[i] - v) * f); samples.push([gt, ...q]); onStep?.({ t: gt, quad: q, p: Math.min(1, Math.abs(gt - from) / span) }); }
      gap = [];
    }
    samples.push([ts, ...uv]); at = ts;
    onStep?.({ t: ts, quad: uv, p: Math.min(1, Math.abs(ts - from) / span) });
    await pause();
    return "";
  };
  if (!back) {
    for await (const r of sink.canvases(first + a, first + b + 1e-3)) {
      if (stop?.()) break;
      const ts = r.timestamp - first;
      if (ts < a - 0.05) continue;
      const res = await feed(ts, gray(r.canvas));
      if (res === "flat") return { samples, lost: false, flat: true, at };
      if (res) break;
    }
  } else {   // backward: the frames are decoded forward, kept small, then tracked from the line to the start
    const frames = [];
    for await (const r of sink.canvases(first + a, first + b + 1e-3)) {
      if (stop?.()) return { samples, lost: false, at };
      const ts = r.timestamp - first;
      if (ts > b + 1e-3) break;
      frames.push([ts, gray(r.canvas)]);
      if (frames.length > MAX_BACK) frames.shift();
      onStep?.({ t: ts, quad: null, p: 0.3 * Math.min(1, (ts - a) / span) });   // reading the frames: the first third of the bar
    }
    for (let i = frames.length - 1; i >= 0; i--) {
      if (stop?.()) break;
      const res = await feed(frames[i][0], frames[i][1]);
      if (res === "flat") return { samples, lost: false, flat: true, at };
      if (res) break;
    }
    samples.reverse();
  }
  return { samples, lost, at };
}
