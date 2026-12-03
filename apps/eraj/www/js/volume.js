/* Громкость (owner 2026-12-03): volume up to 200 %, fade in / fade out of the sound, and the sound wave for the row.
 * One place decides the loudness, so the preview and the export sound the same. */
import { getProp } from "./keyframes.js";
import { getMedia } from "./media.js";

export const VOL_MAX = 2;   // 200 %

/** Loudness of `item` at `local` seconds (0..2): its volume (keys too) times the fade in / out of the sound. */
export function soundVol(item, local, len) {
  let v = Math.max(0, Math.min(VOL_MAX, getProp(item, "volume", local)));
  const a = item.afIn || 0, b = item.afOut || 0;
  if (a > 0 && local < a) v *= Math.max(0, local / a);
  if (b > 0 && len - local < b) v *= Math.max(0, (len - local) / b);
  return v;
}
/** True when the item's loudness changes over time (keys or fades): the export then follows a curve. */
export const volChanges = (item) => !!(item.kf?.volume?.length || item.bk?.volume?.length || item.afIn || item.afOut);

/* A <video>/<audio> can only go up to 100 % by itself; louder goes through a Web Audio gain. An element is routed
 * through it only the first time it needs more than 100 %, so plain sounds keep the simple path. */
let ac = null;
export function setElVol(el, v) {
  v = Math.max(0, Math.min(VOL_MAX, v));
  if (v <= 1 && !el._gain) { el.volume = v; return; }
  try {
    if (!el._gain) {
      ac ??= new (window.AudioContext || window.webkitAudioContext)();
      const src = ac.createMediaElementSource(el), g = ac.createGain();
      src.connect(g); g.connect(ac.destination);
      el._gain = g;
    }
    if (ac.state === "suspended") ac.resume().catch(() => {});
    el.volume = 1;
    el._gain.gain.value = v;
  } catch { el.volume = Math.min(1, v); }   // no Web Audio: at least 100 %
}

/* Sound wave: loudest sample in every 1/50 s of the file, decoded once per file. */
const PEAK_RATE = 50;
const peaks = new Map();
export function peaksOf(mediaId, onReady) {
  const p = peaks.get(mediaId);
  if (p) return p.data || null;
  const rec = { data: null };
  peaks.set(mediaId, rec);
  (async () => {
    try {
      const blob = await getMedia(mediaId);
      if (!blob || blob.size > 120e6) return;   // a huge file: no wave rather than a phone out of memory
      ac ??= new (window.AudioContext || window.webkitAudioContext)();
      const buf = await ac.decodeAudioData(await blob.arrayBuffer());
      const ch = buf.getChannelData(0), step = Math.max(1, Math.round(buf.sampleRate / PEAK_RATE)), out = new Float32Array(Math.ceil(ch.length / step));
      let max = 0;
      for (let i = 0; i < out.length; i++) {
        let m = 0;
        for (let j = i * step, e = Math.min(ch.length, j + step); j < e; j += 4) { const a = Math.abs(ch[j]); if (a > m) m = a; }
        out[i] = m; if (m > max) max = m;
      }
      if (max > 0) for (let i = 0; i < out.length; i++) out[i] /= max;
      rec.data = out;
      onReady?.();
    } catch { /* no sound track or not decodable: no wave */ }
  })();
  return null;
}
export const peakAt = (data, sec) => data[Math.max(0, Math.min(data.length - 1, Math.floor(sec * PEAK_RATE)))] || 0;
