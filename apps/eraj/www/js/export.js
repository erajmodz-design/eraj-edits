/* Export: settings sheet (resolution, fps, bitrate, sound) and the renderer that encodes an MP4 on the phone. */
import { cutReady } from "./segment.js";
import {
  Input, BlobSource, ALL_FORMATS, CanvasSink, AudioBufferSink,
  Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource,
  canEncodeVideo, canEncodeAudio,
} from "mediabunny";
import { getMedia, mediaUrl } from "./media.js";
import { preloadCubes } from "./luts.js";
import { TEXT_FONTS, fontCss } from "./layers.js";
import { clipLength, layout, locate, drawFit, projectDuration, migrateClips } from "./timeline.js";
import { drawLayer, drawMain, layerActive, mbOn, mbWindow, mbK, drawLayerMB, matteIds, drawMatted } from "./layers.js";
import { flowBlur } from "./flowblur.js";
import { bfxOn, bfxRender } from "./blurfx.js";
import { applyFx } from "./fxlayers.js";
import { efxActive, efxRender, efxGetter, applyEfxLayer } from "./effects.js";
import { projectBeats, applyBeatLayer } from "./beats.js";
import { trStateOf, drawTr } from "./transitions.js";
let fxCv = null;
import { srcTime, getProp, setTrackCtx, fxBox } from "./keyframes.js";
import { loadModel } from "./model3d.js";
import { soundVol, volChanges } from "./volume.js";
import { bopOn, bopFrame, bopEnv } from "./bop.js";
import { bassOn, bassFrame, bassSpecAsync } from "./bass.js";
import { twxOn, sfOf, twxWindow, twxFrame, twxStream } from "./twixtor.js";
import { isNative, Filesystem, Media, Share } from "./native.js";

const $ = (s) => document.querySelector(s);
const QUALITIES = [480, 720, 1080, 1440, 2160];
const FPS = [24, 25, 30, 50, 60];
const qLabel = (q) => ({ 1440: "2K", 2160: "4K" }[q] || `${q}p`);
const AUDIO_BITRATE = 192_000;
let ui, project, opts;
let cancelled = false;
let cancelNow = null;   // rejects the running export at once: «Отмена» never waits for a stuck decoder
/** Fails with `msg` if `p` takes longer than `ms` (a phone decoder that never answers must not hang the export). */
const within = (p, ms, msg) => { let to; return Promise.race([p, new Promise((_, rej) => { to = setTimeout(() => rej(new Error(msg)), ms); })]).finally(() => clearTimeout(to)); };
let lastFile = null; // { uri | blob, name }

export function initExport(api) {
  ui = api;
  $("#ex-bitrate").addEventListener("input", (e) => { opts.bitrate = Number(e.target.value); opts.autoBitrate = false; paint(); });
  $("#ex-auto").addEventListener("click", () => { ui.buzz(); opts.autoBitrate = true; opts.bitrate = autoBitrate(); paint(); });
  $("#ex-audio").addEventListener("change", (e) => { opts.audio = e.target.checked; paint(); });
  $("#render-cancel").addEventListener("click", () => { cancelled = true; $("#render-stage").textContent = "Отменяю…"; cancelNow?.(new Error("cancel")); });
  $("#render-close").addEventListener("click", () => $("#render").classList.add("hidden"));
  $("#render-share").addEventListener("click", shareLast);
}

/** Recommended bitrate in Mbit/s: about 12 for 1080p at 30 fps, scaled by pixels and frame rate. */
function autoBitrate() {
  const { width, height } = ui.frameSize(project.aspect, opts.quality);
  const v = 12 * ((width * height) / (1080 * 1920)) * Math.pow(opts.fps / 30, 0.6);
  return Math.max(2, Math.min(40, Math.round(v)));
}

export function openExport(p) {
  project = p;
  migrateClips(project);
  if (!project.clips?.length && !project.layers?.length) return ui.toast("Добавь хотя бы один клип");
  opts = { quality: project.quality, fps: project.fps, autoBitrate: true, bitrate: 0, audio: true, ...(project.export || {}) };
  if (opts.autoBitrate) opts.bitrate = autoBitrate();
  const qualities = [...new Set([...QUALITIES, project.quality])].sort((a, b) => a - b);
  ui.seg($("#ex-res"), qualities, opts.quality, qLabel, (q) => { opts.quality = q; if (opts.autoBitrate) opts.bitrate = autoBitrate(); paint(); });
  ui.seg($("#ex-fps"), FPS, opts.fps, (f) => `${f}`, (f) => { opts.fps = f; if (opts.autoBitrate) opts.bitrate = autoBitrate(); paint(); });
  $("#ex-audio").checked = opts.audio;
  paint();
  $("#sheet-export").classList.remove("hidden");
}

function paint() {
  const { width, height } = ui.frameSize(project.aspect, opts.quality);
  const total = projectDuration(project);
  const hasAudio = project.clips.some((c) => c.kind === "video" && c.hasAudio) || (project.layers || []).some((l) => !l.hidden && (l.type === "audio" || (l.type === "media" && l.kind === "video" && l.hasAudio)));
  const mb = ((opts.bitrate * 1e6 + (opts.audio && hasAudio ? AUDIO_BITRATE : 0)) * total) / 8 / 1e6;
  const r = $("#ex-bitrate");
  r.value = opts.bitrate;
  r.style.setProperty("--p", `${((opts.bitrate - 2) / 38) * 100}%`);
  $("#ex-bitrate-val").textContent = `${opts.bitrate} Мбит/с${opts.autoBitrate ? " · авто" : ""}`;
  $("#ex-size").textContent = `${width} × ${height}`;
  $("#ex-summary").innerHTML = `Длина <b>${total.toFixed(1)} с</b> · кадров <b>${Math.ceil(total * opts.fps)}</b><br>
    Файл примерно <b>${mb < 1 ? mb.toFixed(1) : Math.round(mb)} МБ</b> · MP4 (H.264${opts.audio && hasAudio ? " + AAC" : ", без звука"})`;
}

export async function startRender() {
  $("#sheet-export").classList.add("hidden");
  project.export = { ...opts };
  ui.save(project);
  cancelled = false;
  lastFile = null;
  showRender();
  try {
    const t0 = performance.now();
    await preloadCubes(project);
    // BUG owner 2026-12-04 (many tiny pieces): export froze at 0 % and «Отмена» stayed on «Отменяю…» forever, because
    // cancel was only read between frames. Now it rejects at once; the render below stops at its next check.
    const job = render(project, opts, progress);
    job.catch(() => {});
    const { buffer, codec } = await Promise.race([job, new Promise((_, rej) => { cancelNow = rej; })]);
    if (cancelled) throw new Error("cancel");
    setStage("Сохраняю в галерею…", 1);
    const name = `Eframe_${project.name.replace(/[^\p{L}\p{N}_-]+/gu, "_")}_${stamp()}`;
    const where = await saveVideo(buffer, name);
    const secs = ((performance.now() - t0) / 1000).toFixed(0);
    setStage("Готово!", 1);
    $("#render-info").textContent = `${where}\n${(buffer.byteLength / 1e6).toFixed(1)} МБ · ${codec} · рендер ${secs} с`;
    $("#render-actions").classList.add("hidden");
    $("#render-done").classList.remove("hidden");
    $("#render-share").classList.toggle("hidden", !lastFile);
    ui.buzz();
  } catch (err) {
    cancelled = true;   // a failed or cancelled export must not keep decoding in the background
    $("#render").classList.add("hidden");
    if (err.message === "cancel") return ui.toast("Рендер отменён");
    console.error(err);
    ui.dialog({ title: "Рендер не удался", text: String(err.message || err), ok: "Понятно" });
  } finally { cancelNow = null; }
}

function showRender() {
  $("#render").classList.remove("hidden");
  $("#render-actions").classList.remove("hidden");
  $("#render-done").classList.add("hidden");
  $("#render-info").textContent = "";
  setStage("Подготовка…", 0);
}

function setStage(text, frac) {
  $("#render-stage").textContent = text;
  $("#render-pct").textContent = `${Math.floor(frac * 100)}%`;
  $("#render-arc").style.strokeDashoffset = String(326.7 * (1 - frac));
}

let lastPaint = 0;
function progress(stage, done, total, started) {
  const now = performance.now();
  if (now - lastPaint < 120 && done < total) return;
  lastPaint = now;
  setStage(stage, total ? done / total : 0);
  if (stage.startsWith("Кадры") && done > 5) {
    const perFrame = (now - started) / done;
    const left = Math.round(((total - done) * perFrame) / 1000);
    $("#render-info").textContent = `${done} / ${total} кадров · осталось ~${left} с`;
  }
}

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");

/* ---------- renderer ---------- */
export async function pickVideoCodec(width, height, bitrate) {
  for (const codec of ["avc", "hevc", "vp9", "av1"])
    if (await canEncodeVideo(codec, { width, height, bitrate })) return codec;
  throw new Error("Телефон не умеет кодировать видео в этом размере. Попробуй 720p.");
}

export async function prepareAudioCodec() {
  if (await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate: AUDIO_BITRATE })) return "aac";
  const { registerAacEncoder } = await import("../vendor/mediabunny-aac-encoder.js");
  registerAacEncoder();
  return "aac";
}

const inputs = new Map();
async function inputFor(mediaId) {
  if (!inputs.has(mediaId)) {
    const blob = await getMedia(mediaId);
    if (!blob) throw new Error("Файл клипа пропал из памяти приложения. Удали клип и добавь заново.");
    inputs.set(mediaId, new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }));
  }
  return inputs.get(mediaId);
}

/** Audio buffers of a piece, but a decoder that stops answering for 8 s ends that piece (silent) instead of hanging. */
async function* timedBuffers(sink, a, b) {
  const it = sink.buffers(a, b)[Symbol.asyncIterator]();
  try {
    for (;;) {
      const r = await within(it.next(), 8000, "audio-timeout").catch((e) => { console.warn("sound of a piece stopped decoding", e); return { done: true }; });
      if (r.done || cancelled) return;
      yield r.value;
    }
  } finally { await within(Promise.resolve(it.return?.()), 2000, "close").catch(() => {}); }
}

async function mixAudio(p, total, onProgress) {
  const rate = 48000;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(total * rate)), rate);
  const { starts } = layout(p.clips);
  const withSound = p.clips.map((c, i) => [c, starts[i]]).filter(([c]) => c.kind === "video" && c.hasAudio && ((c.volume ?? 1) > 0 || volChanges(c)));
  // sound of video rows counts like the old main track; hidden rows (eye off) are muted
  // speed with keys (time remap) is silent in the export for now: the sound would have to stretch frame by frame
  const music = (p.layers || []).filter((l) => !l.hidden && !l.muted && !(l.kf?.speed?.length) && ((l.volume ?? 1) > 0 || l.kf?.volume || l.bk?.volume) && !l.freeze
    && (l.type === "audio" || (l.type === "media" && l.kind === "video" && l.hasAudio)));
  if (!withSound.length && !music.length) return null;
  const all = music.length + withSound.length;
  let n = 0;
  for (const l of music) {
    if (cancelled) throw new Error("cancel");
    onProgress(n++, all);
    let track = null;
    try { track = await (await inputFor(l.mediaId)).getPrimaryAudioTrack(); } catch { track = null; }
    if (!track || !(await track.canDecode().catch(() => false))) continue;
    const first = await track.getFirstTimestamp();
    const gain = ctx.createGain();
    gain.gain.value = soundVol(l, 0, l.duration);
    if (volChanges(l)) {   // volume with keys / fades: the same curve as in the preview, 50 points a second
      const n = Math.max(2, Math.ceil(l.duration * 50)), curve = new Float32Array(n);
      for (let i = 0; i < n; i++) curve[i] = soundVol(l, (i / (n - 1)) * l.duration, l.duration);
      gain.gain.setValueCurveAtTime(curve, l.start, l.duration);
    }
    gain.connect(ctx.destination);
    const end = Math.min(total, l.start + l.duration);
    const sp = l.speed || 1;   // speed: the source piece plays faster/slower (pitch follows, like a tape)
    for await (const { buffer, timestamp } of timedBuffers(new AudioBufferSink(track), first + l.in, first + l.in + l.duration * sp)) {
      if (cancelled) break;
      const when = l.start + (timestamp - first - l.in) / sp;
      const offset = Math.max(0, l.start - when);
      if (offset * sp >= buffer.duration || when >= end) continue;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = sp;
      src.connect(gain);
      src.start(Math.max(when, l.start), offset * sp);
      src.stop(end);
    }
  }
  for (const [clip, start] of withSound) {
    if (cancelled) throw new Error("cancel");
    let track = null;
    try { track = await (await inputFor(clip.mediaId)).getPrimaryAudioTrack(); } catch { track = null; }
    if (!track || !(await track.canDecode().catch(() => false))) { onProgress(++n, all); continue; }
    const first = await track.getFirstTimestamp();
    const gain = ctx.createGain();
    const clen = clipLength(clip);
    gain.gain.value = soundVol(clip, 0, clen);
    if (volChanges(clip)) {   // keys / fades on a main-track video
      const n = Math.max(2, Math.ceil(clen * 50)), curve = new Float32Array(n);
      for (let i = 0; i < n; i++) curve[i] = soundVol(clip, (i / (n - 1)) * clen, clen);
      gain.gain.setValueCurveAtTime(curve, start, clen);
    }
    gain.connect(ctx.destination);
    const end = start + clipLength(clip);
    try {
      for await (const { buffer, timestamp } of timedBuffers(new AudioBufferSink(track), first + clip.in, first + clip.out)) {
        if (cancelled) break;
        const when = start + (timestamp - first - clip.in);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(gain);
        const offset = Math.max(0, start - when);
        if (offset >= buffer.duration) continue;
        src.start(Math.max(when, start), offset);
        src.stop(end);
      }
    } catch (err) { console.warn("sound of a clip could not be decoded, it stays silent", err); }
    onProgress(++n, all);
  }
  if (cancelled) throw new Error("cancel");
  return ctx.startRendering();
}

/** Source frames averaged per output frame for the speed smear: more when the clip runs fast. */
const velN = () => 1;   // the old frame blending by speed made ghosts on anime (owner's Gojo export): speed now goes through flowBlur too
const innerOn = (l) => mbOn(l) && (l.mblur.inner || l.mblur.vel) && l.kind === "video" && !l.freeze;   // «Видео»: this frame + 3 ahead
const flowQ = new Map();

/** Frames by seeking the phone's own video player: slower, but opens files the fast decoder can't. */
async function elementStream(mediaId, times, ring = 0) {
  const blob = await getMedia(mediaId);
  const url = URL.createObjectURL(blob);
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  await within(new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error("Видео не читается даже плеером телефона")); }), 15000, "Видео не открылось за 15 с");
  let i = 0;
  const cops = [];
  return {
    async next() {
      const t = times[Math.min(i++, times.length - 1)];
      if (Math.abs(v.currentTime - t) > 0.001) {
        v.currentTime = t;
        await new Promise((res) => { const to = setTimeout(res, 3000); v.onseeked = () => { clearTimeout(to); res(); }; });
      }
      if (!ring) return { img: v, w: v.videoWidth, h: v.videoHeight };
      // BUG owner 2026-12-04 (export had no blur at all): the player is ONE picture, so the 4-frame blur window held the
      // same frame 4 times = no motion. Each frame is copied into its own canvas of a small ring.
      const c = (cops[i % ring] ??= document.createElement("canvas"));
      if (c.width !== v.videoWidth || c.height !== v.videoHeight) { c.width = v.videoWidth; c.height = v.videoHeight; }
      c.getContext("2d").drawImage(v, 0, 0);
      return { img: c, w: c.width, h: c.height };
    },
    async close() { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); },
  };
}

/** Decodes the frames of one media file at the given source times, one per call of next(). Falls back to the player. */
async function frameStream(mediaId, times, poolSize = 3) {
  let fast = null;
  try {
    const input = await inputFor(mediaId);
    const track = await input.getPrimaryVideoTrack();
    if (track && (await track.canDecode())) {
      const offset = await track.getFirstTimestamp();
      const sink = new CanvasSink(track, { poolSize });
      const it = sink.canvasesAtTimestamps(times.map((x) => x + offset))[Symbol.asyncIterator]();
      fast = { it };
    }
  } catch (err) { console.warn("fast decoder failed", err); }
  let slow = fast ? null : await elementStream(mediaId, times, poolSize > 3 ? poolSize + 1 : 0);
  let prev = null, used = 0;
  return {
    async next() {
      if (!slow) {
        try {
          const r = await within(fast.it.next(), 12000, "decode-timeout");
          used++;
          const c = r.done ? prev?.img : r.value?.canvas || prev?.img;
          if (c) prev = { img: c, w: c.width, h: c.height };
          return prev;
        } catch (err) {
          console.warn("decoding error, switching to the phone player", err);
          slow = await elementStream(mediaId, times.slice(used), poolSize > 3 ? poolSize + 1 : 0);
        }
      }
      prev = await within(slow.next(), 15000, "Кадр видео не читается: попробуй экспорт ещё раз или меньшее качество");
      return prev;
    },
    // awaited: the decoder is really closed before the next piece opens its own (a phone has only a few hardware
    // decoders; 100+ tiny pieces each leaving one open hung the export at 0 %)
    async close() { await Promise.all([within(Promise.resolve(fast?.it.return?.()), 3000, "close").catch(() => {}), slow?.close()]); },
  };
}

async function loadFonts() {
  const faces = ['600 40px "Oswald"', '800 40px "Unbounded"', '400 40px "Russo One"', ...TEXT_FONTS.filter((f) => f.serif).map((f) => fontCss(f, 40))];
  await Promise.all(faces.map((f) => document.fonts.load(f, "Аa").catch(() => {})));
}

async function render(p, o, onProgress) {
  inputs.clear();
  await loadFonts();
  const { width, height } = ui.frameSize(p.aspect, o.quality);
  const fps = o.fps;
  const bitrate = o.bitrate * 1e6;
  const { starts, total: mainTotal } = layout(p.clips);
  const total = projectDuration(p);
  const frames = Math.max(1, Math.round(total * fps));
  const layers = p.layers || [];
  await Promise.all(layers.filter((l) => l.type === "model3d").map((l) => loadModel(l.mediaId)));   // 3D models ready before frame 1

  const codec = await pickVideoCodec(width, height, bitrate);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { alpha: false });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2, latencyMode: "quality" });
  output.addVideoTrack(video, { frameRate: fps });

  let audioBuffer = null;
  if (o.audio) {
    const started = performance.now();
    audioBuffer = await mixAudio(p, total, (d, n) => onProgress("Собираю звук…", d, n, started));
  }
  let audio = null;
  if (audioBuffer) {
    audio = new AudioBufferSource({ codec: await prepareAudioCodec(), bitrate: AUDIO_BITRATE });
    output.addAudioTrack(audio);
  }

  await output.start();

  // Audio goes in one-second slices just ahead of the video, so the MP4 muxer gets both tracks interleaved.
  let audioPos = 0;
  const feedAudio = async (until) => {
    if (!audio) return;
    const rate = audioBuffer.sampleRate;
    while (audioPos < audioBuffer.length && audioPos < (until + 1) * rate) {
      const len = Math.min(rate, audioBuffer.length - audioPos);
      const part = new AudioBuffer({ length: len, numberOfChannels: audioBuffer.numberOfChannels, sampleRate: rate });
      for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++)
        part.copyToChannel(audioBuffer.getChannelData(ch).subarray(audioPos, audioPos + len), ch);
      await audio.add(part);
      audioPos += len;
    }
  };

  const bitmaps = new Map();
  const bitmap = async (mediaId) => {
    if (!bitmaps.has(mediaId)) {
      const bmp = await createImageBitmap(await getMedia(mediaId));
      bitmaps.set(mediaId, { img: bmp, w: bmp.width, h: bmp.height });
    }
    return bitmaps.get(mediaId);
  };

  let mainStream = null, mainClipId = null;
  const layerStreams = new Map(), twxStreams = new Map();
  const started = performance.now();
  try {
    for (let f = 0; f < frames; f++) {
      const t = f / fps;
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, width, height);

      // main track
      if (t < mainTotal) {
        const hit = locate(p.clips, t);
        const clip = hit.clip;
        if (clip.id !== mainClipId) {
          await mainStream?.close();
          mainStream = null;
          mainClipId = clip.id;
          if (clip.kind === "video") {
            const end = starts[hit.index] + clipLength(clip);
            const times = [];
            for (let g = f; g < frames && g / fps < end; g++) times.push(clip.freeze ? clip.in : Math.min(clip.in + (g / fps - starts[hit.index]), clip.out - 0.001));
            mainStream = await frameStream(clip.mediaId, times);
          }
        }
        const src = clip.kind === "video" ? await mainStream.next() : await bitmap(clip.mediaId);
        if (src) drawMain(ctx, clip, src, t - starts[hit.index], width, height);
      }

      // layers, bottom to top
      const srcs = new Map(), mattes = matteIds(layers);
      for (const l of layers) {
        if (l.type === "audio" || (l.hidden && !mattes.has(l.id))) continue;
        if (!layerActive(l, t)) {
          if (layerStreams.has(l.id)) { await layerStreams.get(l.id).close(); layerStreams.delete(l.id); flowQ.delete(l.id); }
          if (twxStreams.has(l.id)) { await twxStreams.get(l.id)?.close(); twxStreams.delete(l.id); }
          continue;
        }
        let src = null;
        if (twxOn(l)) {   // Twixtor: in-between frames from source frames read in order
          if (!twxStreams.has(l.id)) twxStreams.set(l.id, await twxStream(l.mediaId, sfOf(l), Math.max(width, height)));
          const ts = twxStreams.get(l.id);
          if (ts) {
            const sf = sfOf(l), s = Math.max(0, Math.min(srcTime(l, t - l.start), (l.srcDuration || 1e9) - 0.001)), w = twxWindow(s, sf, l.srcDuration);
            src = twxFrame(await ts.frames(w.idx), s, sf, l.twx.mode);
            srcs.set(l.id, src); continue;
          }
        }
        if (l.type === "media" && l.kind === "video") {
          const nv = velN(l);   // Моушн-блюр by speed: several source frames inside each frame's shutter window
          if (!layerStreams.has(l.id)) {
            const times = [], st = (x) => Math.max(0, Math.min(srcTime(l, x - l.start), l.srcDuration - 0.001));
            for (let g = f; g < frames && g / fps < l.start + l.duration; g++) {
              if (l.freeze) { times.push(l.in); continue; }
              if (innerOn(l)) { times.push(st(g / fps)); if (!(g + 1 < frames && (g + 1) / fps < l.start + l.duration)) for (let j = 1; j <= 3; j++) times.push(st((g + j) / fps)); }
              else if (nv > 1) { const [a, b] = mbWindow(l, g / fps, fps); for (let i = 0; i < nv; i++) times.push(st(a + ((b - a) * (i + 0.5)) / nv)); }
              else times.push(st(g / fps));
            }
            layerStreams.set(l.id, await frameStream(l.mediaId, times, nv > 1 ? nv + 3 : innerOn(l) ? 8 : 3));
            flowQ.delete(l.id);
          }
          if (innerOn(l)) {   // a window of 4 frames slides along one stream: each frame is decoded once
            const st = layerStreams.get(l.id);
            let q = flowQ.get(l.id);
            if (!q) { q = []; for (let j = 0; j < 4; j++) q.push(await st.next()); flowQ.set(l.id, q); }
            src = flowBlur(q, mbK(l, t), l.mblur.phase, { max: l.mblur.max ?? 8, detail: l.mblur.detail ?? 50, smooth: l.mblur.smooth ?? 2, protect: l.mblur.protect, thr: l.mblur.thr, rgb: l.mblur.rgb, edge: l.mblur.edge });
            q.shift(); q.push(await st.next());
          }
          else if (nv > 1 && !l.freeze) { src = []; for (let i = 0; i < nv; i++) src.push(await layerStreams.get(l.id).next()); }
          else src = await layerStreams.get(l.id).next();
        } else if (l.type === "media") src = await bitmap(l.mediaId);
        srcs.set(l.id, src);   // one frame per stream per frame: pictures first, drawing after (a matte needs its picture)
      }
      { const bt = projectBeats(p.layers); for (const l of layers) { const sr = srcs.get(l.id); if (bopOn(l) && sr && !Array.isArray(sr)) srcs.set(l.id, bopFrame(sr, l.bop, t, bt, l.id, Math.max(width, height), l.kind === "video" ? srcTime(l, t - l.start) : null)); }
        for (const l of layers) { const sr = srcs.get(l.id); if (!bassOn(l) || !sr || Array.isArray(sr)) continue;   // «Бас»
          const A = p.layers.filter((x) => x.type === "audio" && !x.hidden), mus = A.find((x) => x.start < l.start + l.duration && x.start + x.duration > l.start) || A[0];
          const spec = mus ? await bassSpecAsync(mus.mediaId, mediaUrl) : null, ms = mus ? (t - mus.start) * (mus.speed || 1) + (mus.in || 0) : null;
          srcs.set(l.id, bassFrame(sr, l.bass, { ms, spec, beat: bopEnv(t, bt.length ? bt : null), st: l.kind === "video" ? srcTime(l, t - l.start) : null, key: "bs" + l.id, maxSide: Math.max(width, height) })); } }   // Вайб
      setTrackCtx(layers, width, height);   // Захват объекта: pinned layers find their video
      for (const l of layers) {
        if (l.type === "audio" || l.hidden || !layerActive(l, t) || mattes.has(l.id)) continue;
        if (l.type === "fx") { if (l.fx?.kind === "beat") applyBeatLayer(ctx, l, t, projectBeats(p.layers), p.fps || fps, p.background, getProp, false); else if (l.fx?.kind === "efx") applyEfxLayer(ctx, l, t - l.start, getProp, p.background, false); else applyFx(ctx, l, t - l.start, (k) => getProp(l, "fx." + k, t - l.start), fps, p.background, false); continue; }   // Эффект-слой
        if (l.cut?.on && l.cut.n) await cutReady(l.cut, l.cut.fps ? srcTime(l, t - l.start) : 0);
        for (const mg of [l.magic, ...(l.magics || [])]) if (mg?.n && !mg.obj) { const ms = mg.fps ? srcTime(l, t - l.start) : 0; for (let i = 0; i <= (mg.type === "trail" ? 5 : 0); i++) await cutReady(mg, ms - i / (mg.fps || 1)); }   // Колдовать   // Вырезать героя: this frame's mask in memory first
        const m = l.matte?.id && layers.find((x) => x.id === l.matte.id && x.id !== l.id);
        const sv = srcs.get(l.id);
        const fxA = bfxOn(l) ? getProp(l, "bfx.amt", t - l.start) : 0;   // Блюр-эффект: layer into its own picture, then one GPU pass
        let dc = ctx;
        const trS = trStateOf(l, t, layers, fps), useFx = fxA > 0.5 || (fxA > 0 && l.bfx.type === "rgb"), useE = efxActive(l);
        if (useFx || trS || useE) {
          fxCv ??= new OffscreenCanvas(width, height);
          if (fxCv.width !== width || fxCv.height !== height) { fxCv.width = width; fxCv.height = height; }
          dc = fxCv.getContext("2d"); dc.clearRect(0, 0, width, height);
        }
        if (m) drawMatted(dc, l, m, width, height, t, Array.isArray(sv) ? sv[sv.length >> 1] : sv, [srcs.get(m.id)].flat()[0]);
        else if (mbOn(l)) drawLayerMB(dc, l, width, height, t, sv, { fps, max: 16 });
        else drawLayer(dc, l, width, height, t, Array.isArray(sv) ? sv[sv.length >> 1] : sv);
        if (dc !== ctx) {
          let pic = useFx ? bfxRender(fxCv, l.bfx, fxA, false) : fxCv;
          if (useE) pic = efxRender(pic, l.efx, t - l.start, efxGetter(l, t - l.start, getProp), false, fxBox(l, t - l.start, width, height));   // Эффекты stack
          const gco = ctx.globalCompositeOperation; if (l.blend) ctx.globalCompositeOperation = l.blend;   // Наложение survives the effects pass
          if (trS) drawTr(ctx, pic, trS, false); else ctx.drawImage(pic, 0, 0, width, height);
          ctx.globalCompositeOperation = gco;
        }
      }

      if (f % fps === 0) await feedAudio(t);
      await video.add(t, 1 / fps);
      onProgress("Кадры…", f + 1, frames, started);
      if (cancelled) { await output.cancel().catch(() => {}); throw new Error("cancel"); }
    }
  } finally {
    mainStream?.close();
    for (const s of layerStreams.values()) s.close();
    for (const s of twxStreams.values()) s?.close();
    for (const b of bitmaps.values()) b.img.close();
  }

  await feedAudio(Infinity);
  audio?.close();
  video.close();
  onProgress("Упаковываю файл…", 1, 1, started);
  await output.finalize();
  inputs.clear();
  return { buffer: target.buffer, codec: codec === "avc" ? "H.264" : codec.toUpperCase() };
}

/* ---------- saving ---------- */
function toBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function albumId() {
  const find = async () => (await Media.getAlbums()).albums.find((a) => a.name === "Eframe");
  let album = await find();
  if (!album) { await Media.createAlbum({ name: "Eframe" }); album = await find(); }
  return album?.identifier;
}

/** Writes the MP4 to the app cache in chunks (the bridge only carries text), then copies it into the gallery album "Eframe". */
async function saveVideo(buffer, name) {
  const bytes = new Uint8Array(buffer);
  if (!isNative) {
    const blob = new Blob([bytes], { type: "video/mp4" });
    lastFile = { blob, name };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${name}.mp4`;
    a.click();
    return "Файл скачан браузером";
  }
  const path = `${name}.mp4`;
  const CHUNK = 3 * 1024 * 1024; // multiple of 3, so every chunk is valid base64 on its own
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const data = toBase64(bytes.subarray(i, i + CHUNK));
    if (i === 0) await Filesystem.writeFile({ path, data, directory: "CACHE" });
    else await Filesystem.appendFile({ path, data, directory: "CACHE" });
    setStage("Сохраняю в галерею…", Math.min(1, (i + CHUNK) / bytes.length));
  }
  const { uri } = await Filesystem.getUri({ path, directory: "CACHE" });
  lastFile = { uri, name };
  try {
    await Media.saveVideo({ path: uri, albumIdentifier: await albumId(), fileName: name });
    return "Сохранено в галерею, альбом «Eframe»";
  } catch (err) {
    console.error(err);
    return "В галерею сохранить не вышло: нажми «Поделиться» и сохрани оттуда";
  }
}

async function shareLast() {
  if (!lastFile) return;
  if (isNative) {
    try { await Share.share({ title: lastFile.name, files: [lastFile.uri] }); } catch { /* closed */ }
  } else if (navigator.share && lastFile.blob) {
    navigator.share({ files: [new File([lastFile.blob], `${lastFile.name}.mp4`, { type: "video/mp4" })] }).catch(() => {});
  }
}
