/* Export: settings sheet (resolution, fps, bitrate, sound) and the renderer that encodes an MP4 on the phone. */
import {
  Input, BlobSource, ALL_FORMATS, CanvasSink, AudioBufferSink,
  Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource,
  canEncodeVideo, canEncodeAudio,
} from "mediabunny";
import { getMedia } from "./media.js";
import { clipLength, layout, drawFit } from "./timeline.js";
import { isNative, Filesystem, Media, Share } from "./native.js";

const $ = (s) => document.querySelector(s);
const QUALITIES = [480, 720, 1080];
const FPS = [24, 30, 60];
const AUDIO_BITRATE = 192_000;
let ui, project, opts;
let cancelled = false;
let lastFile = null; // { uri | blob, name }

export function initExport(api) {
  ui = api;
  $("#ex-bitrate").addEventListener("input", (e) => { opts.bitrate = Number(e.target.value); opts.autoBitrate = false; paint(); });
  $("#ex-auto").addEventListener("click", () => { ui.buzz(); opts.autoBitrate = true; opts.bitrate = autoBitrate(); paint(); });
  $("#ex-audio").addEventListener("change", (e) => { opts.audio = e.target.checked; paint(); });
  $("#render-cancel").addEventListener("click", () => { cancelled = true; $("#render-stage").textContent = "Отменяю…"; });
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
  if (!project.clips?.length) return ui.toast("Добавь хотя бы один клип");
  opts = { quality: project.quality, fps: project.fps, autoBitrate: true, bitrate: 0, audio: true, ...(project.export || {}) };
  if (opts.autoBitrate) opts.bitrate = autoBitrate();
  ui.seg($("#ex-res"), QUALITIES, opts.quality, (q) => `${q}p`, (q) => { opts.quality = q; if (opts.autoBitrate) opts.bitrate = autoBitrate(); paint(); });
  ui.seg($("#ex-fps"), FPS, opts.fps, (f) => `${f}`, (f) => { opts.fps = f; if (opts.autoBitrate) opts.bitrate = autoBitrate(); paint(); });
  $("#ex-audio").checked = opts.audio;
  paint();
  $("#sheet-export").classList.remove("hidden");
}

function paint() {
  const { width, height } = ui.frameSize(project.aspect, opts.quality);
  const { total } = layout(project.clips);
  const hasAudio = project.clips.some((c) => c.kind === "video" && c.hasAudio);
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
    const { buffer, codec } = await render(project, opts, progress);
    if (cancelled) throw new Error("cancel");
    setStage("Сохраняю в галерею…", 1);
    const name = `Eraj_${project.name.replace(/[^\p{L}\p{N}_-]+/gu, "_")}_${stamp()}`;
    const where = await saveVideo(buffer, name);
    const secs = ((performance.now() - t0) / 1000).toFixed(0);
    setStage("Готово!", 1);
    $("#render-info").textContent = `${where}\n${(buffer.byteLength / 1e6).toFixed(1)} МБ · ${codec} · рендер ${secs} с`;
    $("#render-actions").classList.add("hidden");
    $("#render-done").classList.remove("hidden");
    $("#render-share").classList.toggle("hidden", !lastFile);
    ui.buzz();
  } catch (err) {
    $("#render").classList.add("hidden");
    if (err.message === "cancel") return ui.toast("Рендер отменён");
    console.error(err);
    ui.dialog({ title: "Рендер не удался", text: String(err.message || err), ok: "Понятно" });
  }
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
async function pickVideoCodec(width, height, bitrate) {
  for (const codec of ["avc", "hevc", "vp9", "av1"])
    if (await canEncodeVideo(codec, { width, height, bitrate })) return codec;
  throw new Error("Телефон не умеет кодировать видео в этом размере. Попробуй 720p.");
}

async function prepareAudioCodec() {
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

async function mixAudio(p, total, onProgress) {
  const rate = 48000;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(total * rate)), rate);
  const { starts } = layout(p.clips);
  const withSound = p.clips.map((c, i) => [c, starts[i]]).filter(([c]) => c.kind === "video" && c.hasAudio && (c.volume ?? 1) > 0);
  if (!withSound.length) return null;
  let n = 0;
  for (const [clip, start] of withSound) {
    if (cancelled) throw new Error("cancel");
    const input = await inputFor(clip.mediaId);
    const track = await input.getPrimaryAudioTrack();
    if (!track) continue;
    const first = await track.getFirstTimestamp();
    const gain = ctx.createGain();
    gain.gain.value = clip.volume ?? 1;
    gain.connect(ctx.destination);
    const end = start + clipLength(clip);
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(first + clip.in, first + clip.out)) {
      const when = start + (timestamp - first - clip.in);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);
      const offset = Math.max(0, start - when);
      if (offset >= buffer.duration) continue;
      src.start(Math.max(when, start), offset);
      src.stop(end);
    }
    onProgress(++n, withSound.length);
  }
  return ctx.startRendering();
}

async function render(p, o, onProgress) {
  inputs.clear();
  const { width, height } = ui.frameSize(p.aspect, o.quality);
  const fps = o.fps;
  const bitrate = o.bitrate * 1e6;
  const { starts, total } = layout(p.clips);
  const frames = Math.max(1, Math.round(total * fps));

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

  const started = performance.now();
  let frame = 0;
  for (let i = 0; i < p.clips.length; i++) {
    const clip = p.clips[i];
    const start = starts[i], end = start + clipLength(clip);
    const first = Math.ceil(start * fps - 1e-6), last = Math.min(frames, Math.ceil(end * fps - 1e-6));
    if (last <= first) continue;

    const paintFrame = async (src, sw, sh) => {
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, width, height);
      if (src) drawFit(ctx, src, sw, sh, width, height, clip.fit);
      if (frame % fps === 0) await feedAudio(frame / fps);
      await video.add(frame / fps, 1 / fps);
      frame++;
      onProgress("Кадры…", frame, frames, started);
      if (cancelled) { await output.cancel(); throw new Error("cancel"); }
    };

    if (clip.kind === "image") {
      const bmp = await createImageBitmap(await getMedia(clip.mediaId));
      for (let f = first; f < last; f++) await paintFrame(bmp, bmp.width, bmp.height);
      bmp.close();
      continue;
    }

    const input = await inputFor(clip.mediaId);
    const track = await input.getPrimaryVideoTrack();
    const offset = await track.getFirstTimestamp();
    const sink = new CanvasSink(track, { poolSize: 2 });
    const times = [];
    for (let f = first; f < last; f++) times.push(offset + Math.min(clip.in + (f / fps - start), clip.out - 0.001));
    let prev = null;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      const c = wrapped?.canvas || prev;
      prev = c;
      await paintFrame(c, c?.width, c?.height);
    }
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
  const find = async () => (await Media.getAlbums()).albums.find((a) => a.name === "Eraj");
  let album = await find();
  if (!album) { await Media.createAlbum({ name: "Eraj" }); album = await find(); }
  return album?.identifier;
}

/** Writes the MP4 to the app cache in chunks (the bridge only carries text), then copies it into the gallery album "Eraj". */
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
    return "Сохранено в галерею, альбом «Eraj»";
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
