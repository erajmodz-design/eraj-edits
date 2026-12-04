/* Захват объекта: decodes the video's frames small (WebCodecs via mediabunny) and runs the tracker over them, forward or
   back from the line. The UI gets every frame's quad at once (the frame rides the object, the trail grows). */
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from "mediabunny";
import { editMedia, mediaUrl } from "./media.js";
import { toGray, pyramid, makeTracker } from "./track.js";

const SIDE = 480, MAX_BACK = 300;   // backward: 10 s of frames at most (kept as 1-byte grey, ~40 MB)   // tracking size; frames kept in memory for a backward run

/**
 * Follows `quad` (8 parts of the picture at source second `from`) to source second `to` (earlier = backward).
 * onStep({ t, quad, p }) for every frame (p = 0..1); stop() true = stop now. Resolves { samples, lost, at }.
 */
/* Two ways to read frames. Fast: WebCodecs (mediabunny). Some phone videos play in the preview but WebCodecs cannot
   decode them (owner 2026-12-04: anime rips, often HEVC 10-bit) - then the frames come from a hidden <video> seeked
   frame by frame, the same decoder as the preview (slower, but it reads whatever the preview can play). */
export async function fastFrames(mediaId, a, b, side = SIDE) {
  const blob = await editMedia(mediaId);
  if (!blob) throw new Error("нет файла видео");
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const vt = await input.getPrimaryVideoTrack();
  if (!vt || !(await vt.canDecode())) throw new Error("кодек не читается");
  const first = await vt.getFirstTimestamp();
  const k = Math.min(1, side / Math.max(vt.displayWidth, vt.displayHeight));
  const w = Math.max(16, Math.round(vt.displayWidth * k)), h = Math.max(16, Math.round(vt.displayHeight * k));
  const sink = new CanvasSink(vt, { width: w, height: h, fit: "fill", poolSize: 2 });
  const it = sink.canvases(first + a, first + b + 1e-3)[Symbol.asyncIterator]();
  const one = await it.next();   // a test frame: a decoder that cannot really decode fails here, not half-way
  if (one.done || !one.value?.canvas) throw new Error("кадры не декодируются");
  async function* frames() {
    for (let r = one; !r.done; r = await it.next()) yield [r.value.timestamp - first, r.value.canvas];
  }
  return { w, h, frames };
}
export async function slowFrames(mediaId, a, b, fps, side = SIDE) {
  const url = await mediaUrl(mediaId);
  if (!url) throw new Error("нет файла видео");
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.crossOrigin = "anonymous"; v.src = url;
  const once = (ev, ms = 8000) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("видео не отвечает")), ms);
    v.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true }); v.addEventListener("error", () => { clearTimeout(t); rej(new Error("плеер не открыл видео")); }, { once: true }); });
  if (v.readyState < 2) await once("loadeddata");
  const k = Math.min(1, side / Math.max(v.videoWidth, v.videoHeight));
  const w = Math.max(16, Math.round(v.videoWidth * k)), h = Math.max(16, Math.round(v.videoHeight * k));
  const end = Math.min(b, (v.duration || b) - 0.5 / fps);
  async function* frames() {
    try {
      for (let i = 0, t = a; t <= end + 1e-6; i++, t = a + i / fps) {
        v.currentTime = t; await once("seeked");
        yield [t, v];
      }
    } finally { v.removeAttribute("src"); v.load(); }
  }
  return { w, h, frames };
}

/**
 * Follows `quad` (8 parts of the picture at source second `from`) to source second `to` (earlier = backward).
 * onStep({ t, quad, p }) for every frame (p = 0..1); stop() true = stop now. Resolves { samples, lost, at, slow }.
 */
export async function runTrack(mediaId, { from, to, quad, plane, onStep, stop, fps = 30 }) {
  const b = Math.max(from, to), a = to < from ? Math.max(to, from - MAX_BACK / fps) : from;   // backward: at most MAX_BACK frames before the line
  let src, slow = false;
  try { src = await fastFrames(mediaId, a, b); }
  catch (err) { console.warn("track: fast frames failed, using the player", err); src = await slowFrames(mediaId, a, b, fps); slow = true; }
  const { w, h } = src;
  const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const g8 = (rgba) => { const o = new Uint8Array(w * h); for (let i = 0, j = 0; i < o.length; i++, j += 4) o[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8; return o; };
  const gray = (c) => { cx.drawImage(c, 0, 0, w, h); return cx.getImageData(0, 0, w, h).data; };   // RGBA bytes; grey is made where the tracker runs
  const toPx = (q) => q.map((v, i) => v * (i % 2 ? h : w)), toUv = (q) => q.map((v, i) => v / (i % 2 ? h : w));
  const back = to < from, span = Math.max(1e-3, b - a);
  const tr = trackerThread(plane, w, h), samples = [];
  try {
  const pause = () => new Promise((r) => setTimeout(r, 0));   // let the screen draw between frames
  let started = false, lost = false, at = from;
  const GIVE_UP = 2.5;   // seconds the object may stay hidden (owner: a hand often covers it in anime)
  let gap = [];   // frames while the object is hidden: filled smoothly once it is found again
  const feed = async (ts, g) => {
    if (!started) {
      if (!(await tr.start(g, toPx(quad)))) return "flat";
      started = true; samples.push([ts, ...quad]); onStep?.({ t: ts, quad, p: 0 }); return "";
    }
    const r = await tr.step(g);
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
    for await (const [ts, img] of src.frames()) {
      if (stop?.()) break;
      if (ts < a - 0.05) continue;
      const res = await feed(ts, gray(img));
      if (res === "flat") return { samples, lost: false, flat: true, at, slow };
      if (res) break;
    }
  } else {   // backward: the frames are decoded forward, kept small, then tracked from the line to the start
    const frames = [];
    for await (const [ts, img] of src.frames()) {
      if (stop?.()) return { samples, lost: false, at, slow };
      if (ts > b + 1e-3) break;
      frames.push([ts, g8(gray(img))]);
      if (frames.length > MAX_BACK) frames.shift();
      onStep?.({ t: ts, quad: null, p: 0.3 * Math.min(1, (ts - a) / span) });   // reading the frames: the first third of the bar
    }
    for (let i = frames.length - 1; i >= 0; i--) {
      if (stop?.()) break;
      const res = await feed(frames[i][0], frames[i][1]);
      if (res === "flat") return { samples, lost: false, flat: true, at, slow };
      if (res) break;
    }
    samples.reverse();
  }
  return { samples, lost, at, slow };
  } finally { tr.close(); }
}

/** The tracker in a worker thread; if workers are not possible here, the same tracker on this thread. */
function trackerThread(plane, w, h) {
  const local = () => {
    const t = makeTracker(plane), P = (px) => pyramid(px.length === w * h ? { d: Float32Array.from(px), w, h } : toGray(px, w, h));
    return { start: async (px, q) => t.start(P(px), q), step: async (px) => t.step(P(px)), close() {} };
  };
  let wk = null;
  try { wk = new Worker(new URL("./trackworker.js", import.meta.url), { type: "module" }); } catch { wk = null; }
  if (!wk) return local();
  let n = 0, fallback = null;
  const wait = new Map();
  wk.onmessage = (e) => { const f = wait.get(e.data.id); wait.delete(e.data.id); f?.(e.data); };
  wk.onerror = (e) => { e.preventDefault?.(); for (const f of wait.values()) f({ error: "worker" }); wait.clear(); };
  const ask = (msg, px) => new Promise((res, rej) => {
    const id = ++n; wait.set(id, (d) => (d.error ? rej(new Error(d.error)) : res(d)));
    const buf = px.buffer.slice(0);   // own copy: the canvas buffer is reused for the next frame
    wk.postMessage({ ...msg, id, rgba: buf, w, h }, [buf]);
  });
  return {
    async start(px, quad) {   // the thread could not start (old WebView): the same tracker on the page instead
      try { return (await ask({ type: "start", quad, plane }, px)).ok; }
      catch (err) { console.warn("track worker failed, tracking on the page", err); wk.terminate(); fallback = local(); return fallback.start(px, quad); }
    },
    step: async (px) => (fallback ? fallback.step(px) : (await ask({ type: "step" }, px)).r),
    close: () => wk.terminate(),
  };
}
