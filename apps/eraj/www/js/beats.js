/* Метки бита (owner 2026-12-04, approved mock): beats found in a music row (or tapped by hand), shown as dots on the ruler,
   and a «Биты» effect bar that fires on every mark (flash, zoom hit, shake or any effect from effects.js).
   Data on the audio row: l.beats = { list: [[srcTime, strength 0-1], ...], mode: "all" | "2" | "strong" | "4" }.
   Times are in the SOURCE file, so moving or trimming the row keeps the marks on the music. Tapped marks get strength 1. */
import { efxActive, efxRender, efxGetter } from "./effects.js";

export const BEAT_MODES = [["all", "Все"], ["2", "Через один"], ["strong", "Сильные"], ["4", "Каждый 4-й"]];
export const BEAT_ACTS = [["flash", "Вспышка", "zap"], ["zoom", "Зум-удар", "zoomblur"], ["shake", "Тряска", "shake"], ["cuts", "Склейки", "split"], ["efx", "Эффект", "fxlayer"]];

/** Finds onsets in an AudioBuffer: low band (kick) + full band energy flux, adaptive threshold, 0.18 s apart. */
export function detectBeats(buf) {
  const SR = 11025, step = buf.sampleRate / SR, n = Math.floor(buf.length / step);
  const ch = [...Array(buf.numberOfChannels)].map((_, i) => buf.getChannelData(i));
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) { const j = Math.floor(i * step); let s = 0; for (const c of ch) s += c[j]; x[i] = s / ch.length; }
  const HOP = 128, WIN = 512, F = Math.max(0, Math.floor((n - WIN) / HOP));
  const lo = new Float32Array(F), full = new Float32Array(F);
  let lp = 0; const a = 1 - Math.exp((-2 * Math.PI * 150) / SR);   // one-pole low-pass ~150 Hz for the kick
  const low = new Float32Array(n);
  for (let i = 0; i < n; i++) { lp += a * (x[i] - lp); low[i] = lp; }
  for (let f = 0; f < F; f++) {
    let e1 = 0, e2 = 0;
    for (let k = f * HOP, z = k + WIN; k < z; k++) { e1 += low[k] * low[k]; e2 += x[k] * x[k]; }
    lo[f] = Math.log1p(1000 * e1 / WIN); full[f] = Math.log1p(1000 * e2 / WIN);
  }
  const flux = new Float32Array(F);
  for (let f = 1; f < F; f++) flux[f] = 0.65 * Math.max(0, lo[f] - lo[f - 1]) + 0.35 * Math.max(0, full[f] - full[f - 1]);
  const fps = SR / HOP, half = Math.round(0.75 * fps), gap = Math.round(0.18 * fps);
  const out = [];
  let last = -1e9;
  for (let f = 2; f < F - 2; f++) {   // local max over ±2 frames (±23 ms)
    const v = flux[f];
    if (v <= 0 || v < flux[f - 1] || v < flux[f + 1] || v < flux[f - 2] || v < flux[f + 2]) continue;
    let s = 0, s2 = 0, c = 0;
    for (let k = Math.max(0, f - half); k < Math.min(F, f + half); k++) { s += flux[k]; s2 += flux[k] * flux[k]; c++; }
    const m = s / c, sd = Math.sqrt(Math.max(0, s2 / c - m * m));
    if (v < m + 0.9 * sd || v < 0.02) continue;
    if (f - last < gap) { if (out.length && v > out[out.length - 1][1]) { out[out.length - 1] = [(f * HOP + WIN * 0.8) / SR, v]; last = f; } continue; }
    out.push([(f * HOP + WIN * 0.8) / SR, v]); last = f;   // the hit enters at the window's end
  }
  const sorted = out.map((b) => b[1]).sort((p, q) => p - q), top = sorted[Math.floor(sorted.length * 0.95)] || 1;
  return out.map(([t, v]) => [Math.round(t * 1000) / 1000, Math.min(1, Math.round((v / top) * 100) / 100)]);
}

/** Decodes a media URL and finds its beats (null when the phone cannot decode it). */
export async function beatsFromUrl(url) {
  const data = await (await fetch(url)).arrayBuffer();
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ac = new AC(1, 44100, 44100);
  const buf = await ac.decodeAudioData(data);
  return detectBeats(buf);
}

/** The marks of one row after its mode, in source time. */
export function pickBeats(b) {
  const list = b?.list || [];
  const m = b?.mode || "all";
  if (m === "strong") return list.filter((x) => x[1] >= 0.55).map((x) => x[0]);
  const k = m === "2" ? 2 : m === "4" ? 4 : 1;
  return list.filter((_, i) => i % k === 0).map((x) => x[0]);
}

const memo = { sig: "", out: [] };
/** All marks of the project on the timeline, sorted (cached on a cheap signature). */
export function projectBeats(layers) {
  const rows = layers.filter((l) => l.type === "audio" && l.beats?.list?.length && !l.hidden);
  const sig = rows.map((l) => `${l.id}:${l.start}:${l.in}:${l.duration}:${l.speed || 1}:${l.beats.mode}:${l.beats.list.length}:${l.beats.v || 0}`).join("|");
  if (sig === memo.sig) return memo.out;
  const out = [];
  for (const l of rows) {
    const sp = l.speed || 1;
    for (const s of pickBeats(l.beats)) { const t = l.start + (s - (l.in || 0)) / sp; if (t >= l.start - 1e-6 && t <= l.start + l.duration + 1e-6) out.push(t); }
  }
  out.sort((a, b) => a - b);
  memo.sig = sig; memo.out = out.filter((t, i) => !i || t - out[i - 1] > 0.02);
  return memo.out;
}
/** Shown dots: every found mark of the rows, `on` = picked by the mode (grey = skipped). */
export function rulerBeats(layers) {
  const on = new Set(projectBeats(layers).map((t) => Math.round(t * 100)));
  const out = [];
  for (const l of layers) {
    if (l.type !== "audio" || !l.beats?.list?.length || l.hidden) continue;
    const sp = l.speed || 1;
    for (const [s] of l.beats.list) { const t = l.start + (s - (l.in || 0)) / sp; if (t >= l.start && t <= l.start + l.duration) out.push({ t, on: on.has(Math.round(t * 100)), id: l.id, s }); }
  }
  return out;
}

/* ---------- the «Биты» bar ---------- */
let scratch = null;
const sc = (W, H) => {
  scratch ??= document.createElement("canvas");
  if (scratch.width !== W || scratch.height !== H) { scratch.width = W; scratch.height = H; }
  return scratch;
};
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Draws the beat effect over everything below it. `beats` = projectBeats(), t = timeline time. */
export function applyBeatLayer(ctx, l, t, beats, fps, bg, getProp, lite) {
  const f = l.fx || {};
  const len = Math.max(1, f.len || 3) / fps, amt = (f.amt ?? 80) / 100;
  let i = -1, lo = 0, hi = beats.length - 1;   // last mark at or before t
  const ahead = 0.5 / fps;   // a mark half a frame after this frame still fires on it (the hit lands on the nearest frame)
  while (lo <= hi) { const m = (lo + hi) >> 1; if (beats[m] <= t + ahead) { i = m; lo = m + 1; } else hi = m - 1; }
  if (i < 0 || t - beats[i] >= len || beats[i] < l.start - 1e-4) return;
  const e = Math.min(1, 1 - (t - beats[i]) / len), k = e * e;
  const c = ctx.canvas, W = c.width, H = c.height;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = "none";
  if (f.act === "flash" || !f.act) {
    ctx.globalAlpha = Math.min(1, amt * k); ctx.fillStyle = f.c || "#ffffff"; ctx.fillRect(0, 0, W, H);
  } else if (f.act === "zoom" || f.act === "shake") {
    const s = sc(W, H), sx = s.getContext("2d");
    sx.globalCompositeOperation = "copy"; sx.drawImage(c, 0, 0);
    let z = 1, dx = 0, dy = 0, r = 0;
    if (f.act === "zoom") z = 1 + amt * 0.22 * k;
    else { z = 1 + amt * 0.06 * k; dx = (rnd(i) - 0.5) * amt * 0.09 * W * k; dy = (rnd(i + 9) - 0.5) * amt * 0.09 * H * k; r = (rnd(i + 3) - 0.5) * amt * 0.08 * k; }
    ctx.globalCompositeOperation = "copy"; ctx.fillStyle = bg || "#000"; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
    ctx.translate(W / 2 + dx, H / 2 + dy); ctx.rotate(r); ctx.scale(z, z);
    ctx.drawImage(s, -W / 2, -H / 2);
  } else if (f.act === "efx" && efxActive(l)) {
    const s = sc(W, H), sx = s.getContext("2d");
    sx.globalCompositeOperation = "copy"; sx.drawImage(c, 0, 0);
    const local = t - l.start, o = efxRender(s, l.efx, local, efxGetter(l, local, getProp), lite);
    if (o !== s) { ctx.globalAlpha = Math.min(1, k * 1.15 + 0.05); ctx.drawImage(o, 0, 0, W, H); }
  }
  ctx.restore();
}
