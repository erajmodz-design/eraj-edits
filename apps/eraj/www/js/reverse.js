/* Реверс: makes a backwards copy of one piece of a video (picture and sound) on the phone.
   Why it is not instant: a video file keeps a full picture only every 1-2 s, the frames between are "changes since the
   previous frame", so a frame can only be read forward from the last full picture. We read each group of frames once
   (from its full picture), keep it in memory and write it out back to front, last group first.
   Speed-ups (owner 2026-12-03, "CapCut is slow"): only the used piece, never bigger than the project, the phone's
   hardware decoder/encoder (WebCodecs via mediabunny), groups read once, short key interval so the copy seeks fast. */
import {
  Input, BlobSource, ALL_FORMATS, CanvasSink, AudioBufferSink, EncodedPacketSink,
  Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource,
} from "mediabunny";
import { getMedia } from "./media.js";
import { pickVideoCodec, prepareAudioCodec } from "./export.js";

const MEM_BUDGET = 72e6;   // bytes of decoded frames held at once (~18 frames of 720p, ~8 of 1080p)

/**
 * Reverses source seconds [from, to] of media `mediaId`.
 * opts: { maxSide, job: { cancelled }, onProgress(0..1) }. Returns { blob, frames, fps, width, height, hasAudio }.
 */
export async function reverseMedia(mediaId, from, to, { maxSide = 1280, job = {}, onProgress = () => {} } = {}) {
  const src = await getMedia(mediaId);
  if (!src) throw new Error("Файл клипа пропал из памяти приложения");
  const input = new Input({ source: new BlobSource(src), formats: ALL_FORMATS });
  const vt = await input.getPrimaryVideoTrack();
  if (!vt || !(await vt.canDecode())) throw new Error("Телефон не может прочитать это видео для реверса");
  const first = await vt.getFirstTimestamp();

  // size: as the source, but the long side never above the project's (no point reversing 4K for a 720p edit)
  const sw = vt.displayWidth, sh = vt.displayHeight;
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const width = Math.max(2, Math.round((sw * k) / 2) * 2), height = Math.max(2, Math.round((sh * k) / 2) * 2);
  let fps = 30;
  try { const st = await vt.computePacketStats(120); if (st.averagePacketRate > 1) fps = Math.min(60, Math.round(st.averagePacketRate)); } catch {}
  const N = Math.max(1, Math.round((to - from) * fps));
  const bitrate = Math.round(Math.max(3, Math.min(30, 14 * ((width * height) / (1080 * 1920)) * Math.pow(fps / 30, 0.6))) * 1e6);

  // sound: read the piece, flip it, keep it to feed beside the picture
  let audioBuf = null;
  const at = await input.getPrimaryAudioTrack().catch(() => null);
  if (at && (await at.canDecode().catch(() => false))) {
    try {
      const af = await at.getFirstTimestamp();
      const parts = [];
      let rate = 48000, chans = 2;
      for await (const { buffer, timestamp } of new AudioBufferSink(at).buffers(af + from, af + to)) {
        if (job.cancelled) throw new Error("cancel");
        rate = buffer.sampleRate; chans = buffer.numberOfChannels;
        parts.push({ buffer, at: timestamp - af - from });
      }
      if (parts.length) {
        const len = Math.max(1, Math.round((to - from) * rate));
        audioBuf = new AudioBuffer({ length: len, numberOfChannels: chans, sampleRate: rate });
        for (let ch = 0; ch < chans; ch++) {
          const out = audioBuf.getChannelData(ch);
          for (const { buffer, at: a } of parts) {
            const d = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
            const start = Math.round(a * rate);
            for (let i = Math.max(0, -start); i < d.length && start + i < len; i++) out[start + i] = d[i];
          }
          out.reverse();
        }
      }
    } catch (err) {
      if (err.message === "cancel") throw err;
      console.warn("reverse: sound could not be read, the copy stays silent", err);
      audioBuf = null;
    }
  }
  onProgress(0.05);

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { alpha: false });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new CanvasSource(canvas, { codec: await pickVideoCodec(width, height, bitrate), bitrate, keyFrameInterval: 0.5, latencyMode: "quality" });
  output.addVideoTrack(video, { frameRate: fps });
  let audio = null;
  if (audioBuf) { audio = new AudioBufferSource({ codec: await prepareAudioCodec(), bitrate: 192_000 }); output.addAudioTrack(audio); }
  await output.start();

  let aPos = 0;
  const feedAudio = async (until) => {   // one-second slices just ahead of the picture, so the MP4 gets both interleaved
    if (!audio) return;
    const rate = audioBuf.sampleRate;
    while (aPos < audioBuf.length && aPos < (until + 1) * rate) {
      const len = Math.min(rate, audioBuf.length - aPos);
      const part = new AudioBuffer({ length: len, numberOfChannels: audioBuf.numberOfChannels, sampleRate: rate });
      for (let ch = 0; ch < audioBuf.numberOfChannels; ch++) part.copyToChannel(audioBuf.getChannelData(ch).subarray(aPos, aPos + len), ch);
      await audio.add(part);
      aPos += len;
    }
  };

  try {
    const sink = new CanvasSink(vt, { width, height, fit: "fill", poolSize: 0 });
    const packets = new EncodedPacketSink(vt);
    const budget = Math.max(4, Math.floor(MEM_BUDGET / (width * height * 4)));
    const timeOf = (i) => first + from + (i + 0.5) / fps;   // middle of the frame slot: never lands on the previous frame
    let hi = N, out = 0, last = null;
    while (hi > 0) {
      if (job.cancelled) throw new Error("cancel");
      // this group starts at the full picture before its last frame (read once), split if it would not fit in memory
      const key = await packets.getKeyPacket(timeOf(hi - 1), { metadataOnly: true }).catch(() => null);
      let lo = key ? Math.ceil((key.timestamp - first - from) * fps - 0.5 - 1e-6) : 0;
      lo = Math.max(0, hi - budget, Math.min(lo, hi - 1));
      const times = [];
      for (let i = lo; i < hi; i++) times.push(timeOf(i));
      const frames = [];
      try { if (globalThis.__revFail) throw new Error("Decoding error."); for await (const w of sink.canvasesAtTimestamps(times)) frames.push(w?.canvas || null); }
      catch (err) {   // owner's phone 2026-12-03: «Decoding error.» - the phone's decoder gave up; read the rest through <video>
        if (job.cancelled) throw new Error("cancel");
        console.warn("reverse: decoder failed, falling back to the video player", err);
        await viaPlayer(src, hi, from, fps, (c) => { ctx.drawImage(c, 0, 0, width, height); }, async () => {
          await feedAudio(out / fps); await video.add(out / fps, 1 / fps); out++; onProgress(0.05 + 0.93 * (out / N));
        }, job);
        hi = 0; break;
      }
      for (let j = frames.length - 1; j >= 0; j--) {
        if (job.cancelled) throw new Error("cancel");
        const c = frames[j] || last;
        if (c) { ctx.drawImage(c, 0, 0, width, height); last = c; }
        await feedAudio(out / fps);
        await video.add(out / fps, 1 / fps);
        out++;
      }
      hi = lo;
      onProgress(0.05 + 0.93 * (out / N));
    }
    await feedAudio(Infinity);
    await output.finalize();
  } catch (err) {
    try { await output.cancel(); } catch {}
    throw err;
  }
  onProgress(1);
  return { blob: new Blob([target.buffer], { type: "video/mp4" }), frames: N, fps, width, height, hasAudio: !!audioBuf };
}

/* Fallback reader (phones whose WebCodecs decoder fails): the same player the preview uses, one seek per frame,
   last frame first. Slower (~20-60 ms a frame) but reads whatever the phone can play. */
async function viaPlayer(blob, count, from, fps, draw, add, job) {
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto";
  const url = URL.createObjectURL(blob);
  v.src = url;
  try {
    await new Promise((ok, bad) => { v.onloadeddata = ok; v.onerror = () => bad(new Error("Телефон не может прочитать это видео для реверса")); });
    const seek = (t) => new Promise((ok) => {
      let done = false; const fin = () => { if (!done) { done = true; ok(); } };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(fin);
      v.addEventListener("seeked", () => setTimeout(fin, v.requestVideoFrameCallback ? 80 : 0), { once: true });
      v.currentTime = t;
    });
    for (let i = count - 1; i >= 0; i--) {
      if (job.cancelled) throw new Error("cancel");
      await seek(Math.min(from + (i + 0.5) / fps, (v.duration || 1e9) - 0.001));
      draw(v);
      await add();
    }
  } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
}
