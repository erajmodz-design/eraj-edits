/* Автосубтитры (owner 2026-12-05): Whisper base on the phone, no server.
   transformers.js (lib/transformers.min.js, Apache-2.0) runs onnx-community/whisper-base_timestamped (Apache-2.0, ~77 MB):
   the model and the ONNX Runtime Web engine are downloaded once (Hugging Face + jsdelivr) and kept in the browser cache.
   Word timestamps -> phrases of 2-4 words (owner's choice), each phrase = one text layer on one row. */
const MODEL = "onnx-community/whisper-base_timestamped";
let pipe = null, loading = null;

async function getPipe(onProgress) {
  if (pipe) return pipe;
  if (loading) return loading;
  loading = (async () => {
    const T = await import("../lib/transformers.min.js");
    T.env.allowLocalModels = false;
    if (window.__EF_ORT) T.env.backends.onnx.wasm.wasmPaths = window.__EF_ORT;   // tests in this repo: a local engine copy
    const files = {};
    pipe = await T.pipeline("automatic-speech-recognition", MODEL, {
      device: "wasm", dtype: { encoder_model: "q8", decoder_model_merged: "q8" },
      progress_callback: (p) => {
        if (p.status === "progress" && p.total) { files[p.file] = [p.loaded, p.total];
          const v = Object.values(files), l = v.reduce((a, x) => a + x[0], 0), t = v.reduce((a, x) => a + x[1], 0);
          onProgress?.({ stage: "load", p: t ? l / t : 0, mb: Math.round(t / 1048576) }); }
      },
    });
    return pipe;
  })();
  try { return await loading; } finally { loading = null; }
}

/** whole audio of a media file as 16 kHz mono */
export async function audio16k(url, from = 0, to = Infinity) {
  const buf = await (await fetch(url)).arrayBuffer();
  const tmp = new (window.AudioContext || window.webkitAudioContext)();
  let a; try { a = await tmp.decodeAudioData(buf); } finally { tmp.close?.(); }
  const s0 = Math.max(0, from), s1 = Math.min(a.duration, to), n = Math.max(1, Math.ceil((s1 - s0) * 16000));
  const off = new OfflineAudioContext(1, n, 16000), src = off.createBufferSource();
  src.buffer = a; src.connect(off.destination); src.start(0, s0, s1 - s0);
  return (await off.startRendering()).getChannelData(0);
}

/** words: [{ text, start, end }] in seconds from the audio's start */
export async function transcribe(pcm, { lang = "russian", onProgress, stop } = {}) {
  const p = await getPipe(onProgress);
  const CH = 30 * 16000, words = [];
  for (let off = 0; off < pcm.length; off += CH - 2 * 16000) {   // 30 s windows with a 2 s overlap, words from the overlap kept once
    if (stop?.()) throw new Error("stopped");
    onProgress?.({ stage: "listen", p: off / pcm.length });
    const part = pcm.subarray(off, Math.min(pcm.length, off + CH)), t0 = off / 16000;
    const r = await p(part, { return_timestamps: "word", ...(lang === "auto" ? {} : { language: lang }), task: "transcribe" });
    for (const c of r.chunks || []) {
      const s = t0 + (c.timestamp?.[0] ?? 0), e = t0 + (c.timestamp?.[1] ?? c.timestamp?.[0] ?? 0);
      if (words.length && s < words[words.length - 1].end - 0.05) continue;
      const w = String(c.text || "").trim(); if (w) words.push({ text: w, start: s, end: Math.max(e, s + 0.12) });
    }
    if (off + CH >= pcm.length) break;
  }
  onProgress?.({ stage: "listen", p: 1 });
  return words;
}

/** phrases of min..max words; a pause > 0.6 s or a sentence end closes a phrase early */
export function phrases(words, min = 2, max = 4) {
  const out = []; let cur = [];
  const push = () => { if (cur.length) out.push({ text: cur.map((w) => w.text).join(" ").replace(/\s+([,.!?…])/g, "$1"), start: cur[0].start, end: cur[cur.length - 1].end }); cur = []; };
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1], gap = next ? next.start - w.end : 9, endS = /[.!?…]$/.test(w.text);
    if (cur.length >= max || (cur.length >= min && (gap > 0.6 || endS)) || gap > 1.2) push();
  });
  push();
  for (let i = 0; i < out.length - 1; i++) out[i].end = Math.min(Math.max(out[i].end, out[i].start + 0.3), out[i + 1].start);   // no overlap, readable
  return out;
}
