/* Editor: gallery import (with permission), preview player, timeline (main track + layer rows),
   clip and layer tools, + menu, 3D objects, text/subtitles, adjustments, project settings. */
import { importFile, mediaUrl } from "./media.js";
import { MIN_CLIP, clipLength, layout, locate, drawFit, fmtTime, projectDuration } from "./timeline.js";
import { drawLayer, hitLayer, layerActive, layerBox, filterOf, ADJUST, TEXT_STYLES } from "./layers.js";
import { SHAPES, MATERIALS, render3D } from "./three3d.js";
import { isNative, Media } from "./native.js";

const $ = (s) => document.querySelector(s);
let ui; // { save, toast, buzz, dialog, uid, frameSize, seg, settings, aspectOf }
let project = null;
let sel = null; // { type: "clip" | "layer", id }
let pxPerSec = 60;
let t = 0;
let playing = false;
let activeClipId = null;
let lastFrameTs = 0;
let lastScrollSet = -1, lastScrollLeft = 0;
let pickMode = "main"; // what the file picker adds: "main" clips or an "overlay" layer
const elements = new Map(); // mediaId -> <video>|<img> for the main track
const layerEls = new Map(); // layerId -> <video>|<img> for overlay media

const canvas = () => $("#preview");
const total = () => projectDuration(project);
const getClip = () => (sel?.type === "clip" ? project.clips.find((c) => c.id === sel.id) : null);
const getLayer = () => (sel?.type === "layer" ? project.layers.find((l) => l.id === sel.id) : null);

const ICON = {
  done: '<path d="M5 12l5 5L20 7"/>',
  adjust: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  trim: '<path d="M6 3v18M18 3v18M6 8h12M6 16h12"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  split: '<path d="M12 2v20M5 7l-3 5 3 5M19 7l3 5-3 5"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  volume: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  del: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  size: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  text: '<path d="M5 6h14M12 6v13"/>',
  style: '<path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-1-1-1.2-1-2.2 0-.8.7-1.3 1.5-1.3H16a5 5 0 0 0 5-5c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  cube: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 22V12M21 7l-9 5-9-5"/>',
  spin: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  media: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/>',
  overlay: '<rect x="3" y="3" width="13" height="13" rx="2"/><rect x="8" y="8" width="13" height="13" rx="2"/>',
  subs: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 14h5M13 14h5M6 10h8"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24">${ICON[k]}</svg>`;

export function initEditor(api) {
  ui = api;
  $("#file-input").addEventListener("change", onFilesPicked);
  $("#tl-scroll").addEventListener("scroll", onScroll, { passive: true });
  $("#track").addEventListener("click", onTrackClick);
  $("#layer-rows").addEventListener("click", onLayerRowClick);
  $("#toolbar-sel").addEventListener("click", onSelTool);
  $("#pick-body").addEventListener("click", onPick);
  setupPinch();
  setupStageGestures();
  setupProjectSheet();
  window.addEventListener("resize", () => { if (project) { fitStage(); renderTimeline(); } });
}

export function openEditor(p) {
  project = p;
  project.clips ??= [];
  project.layers ??= [];
  sel = null;
  t = 0;
  pause();
  refreshHeader();
  requestAnimationFrame(() => { fitStage(); renderTimeline(); seek(0); });
}

export function closeEditor() {
  pause();
  for (const el of [...elements.values(), ...layerEls.values()]) if (el.tagName === "VIDEO") { el.pause(); el.removeAttribute("src"); el.load(); }
  elements.clear();
  layerEls.clear();
  project = null;
}

export const currentProject = () => project;

function refreshHeader() {
  const p = project;
  $("#editor-name").textContent = p.name;
  $("#editor-meta").textContent = `${p.width}×${p.height} · ${p.fps} fps`;
  $("#fps-badge").textContent = `${p.fps} fps`;
  const q = { 1440: "2K", 2160: "4K" }[p.quality] || `${p.quality}p`;
  $("#proj-chip-text").textContent = ui.isCustomAspect(p.aspect) ? `${p.width}×${p.height}` : q;
}

/* ---------- gallery permission + import ---------- */
function androidVersion() {
  const m = navigator.userAgent.match(/Android (\d+)/);
  return m ? Number(m[1]) : 0;
}

/** Asks Android for access to photos and videos before opening the gallery. */
async function ensureGalleryPermission() {
  if (!isNative) return true;
  const alias = androidVersion() >= 13 ? "publicStorage13Plus" : "publicStorage";
  try {
    const st = await Media.checkPermissions();
    if (st[alias] === "granted" || st[alias] === "limited") return true;
    const ok = await ui.dialog({ title: "Доступ к галерее", ok: "Разрешить",
      text: "Eraj нужен доступ к фото и видео, чтобы добавлять их в проект. Файлы остаются на телефоне и никуда не отправляются." });
    if (!ok) return false;
    const res = await Media.requestPermissions({ permissions: [alias] });
    if (res[alias] === "granted" || res[alias] === "limited") return true;
  } catch (err) {
    console.error(err);
  }
  await ui.dialog({ title: "Нет доступа к галерее", ok: "Понятно",
    text: "Открой Настройки → Приложения → Eraj → Разрешения → «Фото и видео» → Разрешить. Потом нажми + ещё раз." });
  return false;
}

async function pickMedia(mode) {
  pause();
  if (!(await ensureGalleryPermission())) return;
  pickMode = mode;
  const input = $("#file-input");
  input.multiple = mode === "main";
  input.value = "";
  input.click();
}

async function onFilesPicked(e) {
  const files = [...e.target.files];
  if (!files.length || !project) return;
  ui.toast(files.length > 1 ? `Добавляю ${files.length} файла…` : "Добавляю…");
  const added = [], errors = [];
  for (const file of files) {
    try {
      const mediaId = ui.uid();
      added.push({ mediaId, info: await importFile(file, mediaId) });
    } catch (err) {
      errors.push(err.message || String(err));
    }
  }
  if (pickMode === "overlay" && added[0]) {
    const { mediaId, info } = added[0];
    const len = info.kind === "video" ? Math.min(info.srcDuration, 5) : 3;
    addLayer({ type: "media", mediaId, kind: info.kind, name: info.name, w: info.width, h: info.height, thumb: info.thumb,
      srcDuration: info.srcDuration, in: 0, duration: len, x: 0.5, y: 0.5, scale: 0.55, rotation: 0, opacity: 1 });
  } else if (added.length) {
    const c = getClip();
    const insertAt = c ? project.clips.indexOf(c) + 1 : project.clips.length;
    const clips = added.map(({ mediaId, info }) => {
      const clip = { id: ui.uid(), mediaId, ...info, fit: "cover", volume: 1 };
      if (info.kind === "video") { clip.in = 0; clip.out = info.srcDuration; } else clip.duration = 3;
      return clip;
    });
    project.clips.splice(insertAt, 0, ...clips);
    commit();
    select({ type: "clip", id: clips[0].id });
    seek(layout(project.clips).starts[insertAt]);
  }
  if (errors.length) await ui.dialog({ title: "Не всё добавилось", text: errors.join("\n"), ok: "Понятно" });
  else if (added.length) ui.toast(`Добавлено: ${added.length}`);
}

/* ---------- layers ---------- */
function addLayer(l) {
  l.id = ui.uid();
  l.start ??= Math.min(t, Math.max(0, total() - 0.1));
  if (!project.clips.length && !project.layers.length) l.start = 0;
  project.layers.push(l);
  commit();
  select({ type: "layer", id: l.id });
  seek(l.start + 0.01);
}

export async function addText(kind = "text") {
  pause();
  const text = await ui.dialog({ title: kind === "subs" ? "Субтитр" : "Текст", input: kind === "subs" ? "" : "ERAJ", ok: "Добавить",
    text: "Новая строка — символ |" });
  if (!text || !String(text).trim()) return;
  const value = String(text).replace(/\s*\|\s*/g, "\n").trim();
  if (kind === "subs") addLayer({ type: "text", text: value, style: "classic", size: 0.062, x: 0.5, y: 0.8, rotation: 0, opacity: 1, duration: 2 });
  else addLayer({ type: "text", text: value, style: "neon", size: 0.11, x: 0.5, y: 0.45, rotation: 0, opacity: 1, duration: 3 });
}

/* ---------- preview ---------- */
function fitStage() {
  const wrap = $(".stage-wrap");
  const availW = wrap.clientWidth - 28, availH = wrap.clientHeight - 28;
  const s = Math.min(availW / project.width, availH / project.height);
  const w = Math.floor(project.width * s), h = Math.floor(project.height * s);
  const stage = $("#stage");
  stage.style.width = `${w}px`;
  stage.style.height = `${h}px`;
  stage.classList.toggle("no-grid", !ui.settings().safeGrid);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas().width = Math.min(project.width, Math.round(w * dpr));
  canvas().height = Math.min(project.height, Math.round(h * dpr));
  draw();
}

function makeVideo(url) {
  const el = document.createElement("video");
  el.playsInline = true;
  el.preload = "auto";
  el.src = url;
  el.addEventListener("seeked", () => { if (el._pendingSeek != null) { const v = el._pendingSeek; el._pendingSeek = null; el.currentTime = v; } else draw(); });
  el.addEventListener("loadeddata", () => draw());
  return el;
}

async function elementFor(clip) {
  let el = elements.get(clip.mediaId);
  if (el) return el;
  const url = await mediaUrl(clip.mediaId);
  if (!url) return null;
  if (clip.kind === "image") { el = new Image(); el.src = url; el.onload = () => draw(); }
  else el = makeVideo(url);
  elements.set(clip.mediaId, el);
  return el;
}

async function layerElement(l) {
  let el = layerEls.get(l.id);
  if (el) return el;
  const url = await mediaUrl(l.mediaId);
  if (!url) return null;
  if (l.kind === "image") { el = new Image(); el.src = url; el.onload = () => draw(); }
  else { el = makeVideo(url); el.muted = true; }
  layerEls.set(l.id, el);
  return el;
}

function mediaSource(el) {
  if (!el) return null;
  if (el.tagName === "IMG") return el.complete && el.naturalWidth ? { img: el, w: el.naturalWidth, h: el.naturalHeight } : null;
  return el.readyState >= 2 ? { img: el, w: el.videoWidth, h: el.videoHeight } : null;
}

function draw() {
  if (!project) return;
  const c = canvas(), ctx = c.getContext("2d");
  const W = c.width, H = c.height;
  ctx.fillStyle = project.background;
  ctx.fillRect(0, 0, W, H);
  const main = layout(project.clips).total;
  if (t < main || (t === main && main > 0 && !playing)) {
    const hit = locate(project.clips, Math.min(t, main - 1e-4));
    const src = hit && mediaSource(elements.get(hit.clip.mediaId));
    if (src) {
      ctx.filter = filterOf(hit.clip.adjust, W);
      drawFit(ctx, src.img, src.w, src.h, W, H, hit.clip.fit);
      ctx.filter = "none";
    }
  }
  const selLayer = getLayer();
  for (const l of project.layers) {
    if (!layerActive(l, t)) continue;
    const src = l.type === "media" ? mediaSource(layerEls.get(l.id)) : null;
    if (l.type === "media" && !src) { layerElement(l); continue; }
    drawLayer(ctx, l, W, H, t, src);
  }
  if (selLayer && layerActive(selLayer, t)) {
    const box = layerBox(ctx, selLayer, W);
    ctx.save();
    ctx.translate(selLayer.x * W, selLayer.y * H);
    ctx.rotate(((selLayer.rotation || 0) * Math.PI) / 180);
    ctx.strokeStyle = "#ff1f3d"; ctx.lineWidth = Math.max(2, W / 300); ctx.setLineDash([W / 60, W / 90]);
    ctx.strokeRect(-box.w / 2, -box.h / 2, box.w, box.h);
    ctx.restore();
  }
}

/** Jump to time `to` (seconds) while paused. */
export async function seek(to, { scroll = true } = {}) {
  if (!project) return;
  t = Math.max(0, Math.min(to, total()));
  updateClock(scroll);
  syncLayerVideos(false);
  const main = layout(project.clips).total;
  const hit = t < main ? locate(project.clips, t) : null;
  if (!hit) return draw();
  const el = await elementFor(hit.clip);
  if (!el) return;
  if (hit.clip.kind === "video") {
    const target = Math.min(hit.clip.in + hit.local, hit.clip.out - 0.001);
    if (Math.abs(el.currentTime - target) > 0.5 / project.fps) {
      if (el.seeking) el._pendingSeek = target; else el.currentTime = target;
    } else draw();
  } else draw();
}

/** Keeps overlay videos at the right frame: seeks when paused, plays muted while the timeline plays. */
function syncLayerVideos(isPlaying) {
  for (const l of project.layers) {
    if (l.type !== "media" || l.kind !== "video") continue;
    const el = layerEls.get(l.id);
    if (!el) { if (layerActive(l, t)) layerElement(l); continue; }
    if (!layerActive(l, t)) { if (!el.paused) el.pause(); continue; }
    const target = Math.min(l.in + (t - l.start), l.srcDuration - 0.001);
    if (isPlaying) {
      if (el.paused) { el.currentTime = target; el.play().catch(() => {}); }
      else if (Math.abs(el.currentTime - target) > 0.25) el.currentTime = target;
    } else {
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - target) > 0.5 / project.fps) { if (el.seeking) el._pendingSeek = target; else el.currentTime = target; }
    }
  }
}

function updateClock(scroll) {
  $("#timecode").textContent = `${fmtTime(t, project.fps)} / ${fmtTime(total(), project.fps)}`;
  if (scroll) {
    const sc = $("#tl-scroll");
    const x = Math.round(t * pxPerSec);
    if (Math.abs(sc.scrollLeft - x) >= 1) { lastScrollSet = x; sc.scrollLeft = x; }
  }
}

/* ---------- playback ---------- */
export function togglePlay() { playing ? pause() : play(); }

function play() {
  if (!project || total() <= 0) return ui.toast("Сначала добавь видео: кнопка +");
  if (t >= total() - 0.01) t = 0;
  playing = true;
  activeClipId = null;
  lastFrameTs = performance.now();
  setPlayIcon();
  requestAnimationFrame(tick);
}

export function pause() {
  playing = false;
  for (const el of [...elements.values(), ...layerEls.values()]) if (el.tagName === "VIDEO" && !el.paused) el.pause();
  activeClipId = null;
  if (project) setPlayIcon();
}

function setPlayIcon() {
  $("#play-btn .i-play").classList.toggle("hidden", playing);
  $("#play-btn .i-pause").classList.toggle("hidden", !playing);
}

async function tick(now) {
  if (!playing || !project) return;
  const dt = Math.min(0.1, (now - lastFrameTs) / 1000);
  lastFrameTs = now;
  const end = total();
  const main = layout(project.clips).total;
  const hit = t < main ? locate(project.clips, t) : null;
  const el = hit && elements.get(hit.clip.mediaId);
  if (hit && !el) { await elementFor(hit.clip); requestAnimationFrame(tick); return; }

  if ((hit?.clip.id ?? null) !== activeClipId) {
    for (const other of elements.values()) if (other !== el && other.tagName === "VIDEO" && !other.paused) other.pause();
    activeClipId = hit?.clip.id ?? null;
    if (hit?.clip.kind === "video") {
      el.currentTime = hit.clip.in + hit.local;
      el.volume = Math.min(1, hit.clip.volume ?? 1);
      el.muted = (hit.clip.volume ?? 1) === 0;
      el.play().catch(() => {});
    }
  }

  if (hit?.clip.kind === "video" && !el.paused && !el.seeking && el.readyState >= 2) {
    t = hit.start + (el.currentTime - hit.clip.in);
    if (el.currentTime >= hit.clip.out - 0.02 || el.ended) t = hit.start + clipLength(hit.clip) + 1e-4;
  } else if (!hit || hit.clip.kind === "image") {
    t += dt;
  }

  if (t >= end) { t = end; pause(); updateClock(true); draw(); return; }
  syncLayerVideos(true);
  updateClock(true);
  draw();
  requestAnimationFrame(tick);
}

/* ---------- timeline ---------- */
function renderTimeline() {
  if (!project) return;
  const sc = $("#tl-scroll");
  const half = sc.clientWidth / 2;
  const end = total();
  $("#tl-inner").style.width = `${half * 2 + end * pxPerSec}px`;
  const track = $("#track");
  track.style.left = `${half}px`;
  track.innerHTML = project.clips.map((c) => {
    const len = clipLength(c);
    const on = sel?.type === "clip" && sel.id === c.id;
    return `<div class="clip ${on ? "sel" : ""}" data-id="${c.id}" style="width:${Math.max(4, len * pxPerSec - 2)}px;background-image:url(${c.thumb})">
      <span class="clip-kind">${c.kind === "video" ? (c.hasAudio ? "♪ видео" : "видео") : "фото"}</span>
      <span class="clip-len">${len.toFixed(1)}s</span></div>`;
  }).join("");
  const rows = [...project.layers].reverse();
  $("#layer-rows").innerHTML = rows.map((l) => {
    const on = sel?.type === "layer" && sel.id === l.id;
    const label = l.type === "text" ? `T ${escapeHtml(l.text.split("\n")[0]).slice(0, 24)}` : l.type === "shape3d" ? `3D ${SHAPES.find((s) => s.id === l.obj.shape)?.name || ""}` : "Наложение";
    const bg = l.type === "media" ? `background-image:url(${l.thumb})` : "";
    return `<div class="lrow"><div class="lbar ${l.type} ${on ? "sel" : ""}" data-lid="${l.id}" style="left:${half + l.start * pxPerSec}px;width:${Math.max(24, l.duration * pxPerSec)}px;${bg}"><span>${label}</span></div></div>`;
  }).join("");
  $("#tl-inner").style.height = `${116 + rows.length * 34 + 8}px`;
  drawRuler(half, end);
  const empty = !project.clips.length && !project.layers.length;
  $("#tl-hint").classList.toggle("hidden", !empty);
  $("#add-btn").classList.toggle("pulse", empty);
  updateSelBar();
  updateClock(true);
}

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function drawRuler(half, end) {
  const ruler = $("#ruler");
  ruler.style.width = $("#tl-inner").style.width;
  const every = pxPerSec >= 120 ? 0.5 : pxPerSec >= 50 ? 1 : pxPerSec >= 25 ? 2 : 5;
  let html = "";
  const stop = Math.max(end, 1) + every;
  for (let s = 0; s <= stop; s += every) {
    const x = half + s * pxPerSec;
    html += `<i class="major" style="left:${x}px"></i><em style="left:${x}px">${Number.isInteger(s) ? s : s.toFixed(1)}s</em>`;
    html += `<i style="left:${x + (every * pxPerSec) / 2}px"></i>`;
  }
  ruler.innerHTML = html;
}

function onScroll() {
  const sc = $("#tl-scroll");
  if (sc.scrollLeft === lastScrollLeft) return; // vertical scroll only
  lastScrollLeft = sc.scrollLeft;
  if (Math.abs(sc.scrollLeft - lastScrollSet) < 1) return;
  lastScrollSet = -1;
  if (playing) pause();
  seek(sc.scrollLeft / pxPerSec, { scroll: false });
}

function onTrackClick(e) {
  const el = e.target.closest(".clip");
  if (!el) return;
  ui.buzz();
  select(sel?.type === "clip" && sel.id === el.dataset.id ? null : { type: "clip", id: el.dataset.id });
}

function onLayerRowClick(e) {
  const el = e.target.closest(".lbar");
  if (!el) return;
  ui.buzz();
  const id = el.dataset.lid;
  if (sel?.type === "layer" && sel.id === id) return select(null);
  select({ type: "layer", id });
  const l = getLayer();
  if (l && !layerActive(l, t)) seek(l.start + 0.01);
}

function select(s) {
  sel = s;
  document.querySelectorAll("#track .clip").forEach((c) => c.classList.toggle("sel", s?.type === "clip" && c.dataset.id === s.id));
  document.querySelectorAll("#layer-rows .lbar").forEach((c) => c.classList.toggle("sel", s?.type === "layer" && c.dataset.lid === s.id));
  updateSelBar();
  draw();
}

function updateSelBar() {
  const bar = $("#toolbar-sel");
  const clip = getClip(), layer = getLayer();
  $("#toolbar-main").classList.toggle("hidden", !!(clip || layer));
  bar.classList.toggle("hidden", !(clip || layer));
  let tools = [];
  if (clip) {
    tools = [["close", "done", "Готово"], ["adjust", "adjust", "Настроить"],
      clip.kind === "video" ? ["trim", "trim", "Обрезка"] : ["length", "clock", "Длина"],
      ["split", "split", "Разрезать"], ["fit", "fit", clip.fit === "cover" ? "Вписать" : "Заполнить"],
      ...(clip.kind === "video" ? [["volume", "volume", "Громкость"]] : []),
      ["left", "left", "Влево"], ["right", "right", "Вправо"], ["copy", "copy", "Копия"], ["delete", "del", "Удалить"]];
  } else if (layer) {
    const specific = layer.type === "text" ? [["edit-text", "text", "Текст"], ["text-style", "style", "Стиль"]]
      : layer.type === "shape3d" ? [["obj3d", "cube", "Объект"], ["spin", "spin", "Вращение"]]
      : [["adjust", "adjust", "Настроить"]];
    tools = [["close", "done", "Готово"], ...specific, ["time", "clock", "Время"], ["transform", "size", "Размер"],
      ["up", "up", "Выше"], ["down", "down", "Ниже"], ["copy", "copy", "Копия"], ["delete", "del", "Удалить"]];
  }
  bar.innerHTML = tools.map(([id, ic, name]) => `<button data-tool="${id}" class="${id === "delete" ? "danger" : ""}">${svg(ic)}<span>${name}</span></button>`).join("");
}

function setupPinch() {
  const sc = $("#tl-scroll");
  let startDist = 0, startPx = 0;
  const dist = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  sc.addEventListener("touchstart", (e) => { if (e.touches.length === 2) { startDist = dist(e); startPx = pxPerSec; } }, { passive: true });
  sc.addEventListener("touchmove", (e) => {
    if (e.touches.length !== 2 || !startDist) return;
    e.preventDefault();
    pxPerSec = Math.max(8, Math.min(400, startPx * (dist(e) / startDist)));
    renderTimeline();
  }, { passive: false });
  sc.addEventListener("touchend", () => { startDist = 0; });
}

/* ---------- moving layers with fingers on the preview ---------- */
function setupStageGestures() {
  const stage = $("#stage");
  const pts = new Map();
  let drag = null;
  const toFrame = (e) => {
    const r = canvas().getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas().width, y: ((e.clientY - r.top) / r.height) * canvas().height };
  };
  stage.addEventListener("pointerdown", (e) => {
    if (!project) return;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      const p = toFrame(e), ctx = canvas().getContext("2d");
      const W = canvas().width, H = canvas().height;
      const active = project.layers.filter((l) => layerActive(l, t));
      let target = getLayer();
      if (!(target && layerActive(target, t) && hitLayer(ctx, target, W, H, p.x, p.y)))
        target = [...active].reverse().find((l) => hitLayer(ctx, l, W, H, p.x, p.y)) || null;
      if (target) {
        if (!(sel?.type === "layer" && sel.id === target.id)) { pause(); select({ type: "layer", id: target.id }); }
        drag = { layer: target, sx: e.clientX, sy: e.clientY, x0: target.x, y0: target.y, moved: false };
      } else {
        drag = null;
        if (sel?.type === "layer") select(null);
      }
    } else if (pts.size === 2 && drag) {
      const [a, b] = [...pts.values()];
      drag.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), a0: Math.atan2(b.y - a.y, b.x - a.x),
        scale0: drag.layer.type === "text" ? drag.layer.size : drag.layer.scale, rot0: drag.layer.rotation || 0 };
    }
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId) || !drag) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = canvas().getBoundingClientRect();
    const l = drag.layer;
    if (pts.size === 1) {
      l.x = drag.x0 + (e.clientX - drag.sx) / r.width;
      l.y = drag.y0 + (e.clientY - drag.sy) / r.height;
      // gentle snap to the centre lines
      if (Math.abs(l.x - 0.5) < 0.015) l.x = 0.5;
      if (Math.abs(l.y - 0.5) < 0.015) l.y = 0.5;
    } else if (pts.size === 2 && drag.pinch) {
      const [a, b] = [...pts.values()];
      const k = Math.hypot(a.x - b.x, a.y - b.y) / drag.pinch.d0;
      const ang = ((Math.atan2(b.y - a.y, b.x - a.x) - drag.pinch.a0) * 180) / Math.PI;
      if (l.type === "text") l.size = Math.max(0.015, Math.min(0.4, drag.pinch.scale0 * k));
      else l.scale = Math.max(0.03, Math.min(3, drag.pinch.scale0 * k));
      l.rotation = Math.round(drag.pinch.rot0 + ang);
    }
    drag.moved = true;
    draw();
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size === 0 && drag) { if (drag.moved) ui.save(project); drag = null; }
    else if (drag && pts.size === 1) {
      const [p] = [...pts.values()];
      Object.assign(drag, { sx: p.x, sy: p.y, x0: drag.layer.x, y0: drag.layer.y, pinch: null });
    }
  };
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);
}

/* ---------- toolbar actions ---------- */
export function mainAction(a) {
  if (!project) return;
  if (a === "add-menu") return openAddMenu();
  if (a === "overlay") return pickMedia("overlay");
  if (a === "add-3d") return open3DPicker(null);
  if (a === "subtitles") return addText("subs");
  if (a === "add-text") return addText("text");
  if (a === "adjust") {
    const main = layout(project.clips).total;
    const hit = t < main ? locate(project.clips, t) : project.clips.length ? locate(project.clips, main - 1e-4) : null;
    if (!hit) return ui.toast("Добавь видео, чтобы настроить цвет");
    select({ type: "clip", id: hit.clip.id });
    return openAdjust(hit.clip);
  }
  if (a === "project-settings") return openProjectSheet();
}

function openAddMenu() {
  pause();
  openPick("Добавить", `<div class="pick-grid">
    <button class="tile" data-pick="add:main"><span class="ico">${svg("media")}</span>Видео / фото</button>
    <button class="tile" data-pick="add:overlay"><span class="ico">${svg("overlay")}</span>Наложение</button>
    <button class="tile" data-pick="add:3d"><span class="ico">${svg("cube")}</span>3D-объект</button>
    <button class="tile" data-pick="add:text"><span class="ico">${svg("text")}</span>Текст</button>
    <button class="tile" data-pick="add:subs"><span class="ico">${svg("subs")}</span>Субтитры</button>
  </div>`);
}

function openPick(title, html) {
  $("#pick-title").textContent = title;
  $("#pick-body").innerHTML = html;
  $("#sheet-pick").classList.remove("hidden");
}
const closePick = () => $("#sheet-pick").classList.add("hidden");

let edit3D = null; // layer being edited in the 3D picker, or null when adding
const thumbs3D = new Map();
function thumb3D(shape, material) {
  const key = `${shape}|${material}`;
  if (!thumbs3D.has(key)) {
    const c = render3D({ obj: { shape, material, spin: 0, wobble: 0 } }, 0.6, 108);
    thumbs3D.set(key, c.toDataURL());
  }
  return thumbs3D.get(key);
}

function open3DPicker(layer) {
  pause();
  edit3D = layer;
  const cur = layer?.obj || { shape: "cube", material: "redchrome" };
  const shapes = SHAPES.map((s) => `<button class="tile ${s.id === cur.shape && layer ? "on" : ""}" data-pick="shape:${s.id}"><img src="${thumb3D(s.id, cur.material)}" width="54" height="54" alt="">${s.name}</button>`).join("");
  const mats = MATERIALS.map((m) => `<button class="tile ${m.id === cur.material ? "on" : ""}" data-pick="mat:${m.id}"><span class="sw" style="background:${m.swatch}"></span>${m.name}</button>`).join("");
  openPick(layer ? "3D-объект" : "Добавить 3D-объект", `<div class="pick-label">Материал</div><div class="pick-grid cols3">${mats}</div>
    <div class="pick-label">Форма${layer ? "" : " — нажми, чтобы добавить"}</div><div class="pick-grid">${shapes}</div>`);
  $("#sheet-pick")._mat = cur.material;
}

function openTextStyles(layer) {
  openPick("Стиль текста", `<div class="pick-grid cols3">${TEXT_STYLES.map((s) =>
    `<button class="tile ${layer.style === s.id ? "on" : ""}" data-pick="tstyle:${s.id}"><span class="ico tstyle-${s.id}">Aa</span>${s.name}</button>`).join("")}</div>`);
}

function onPick(e) {
  const b = e.target.closest("[data-pick]");
  if (!b) return;
  ui.buzz();
  const [kind, v] = b.dataset.pick.split(":");
  if (kind === "add") {
    closePick();
    if (v === "main") return pickMedia("main");
    if (v === "overlay") return pickMedia("overlay");
    if (v === "3d") return open3DPicker(null);
    if (v === "text") return addText("text");
    if (v === "subs") return addText("subs");
  }
  if (kind === "mat") {
    $("#sheet-pick")._mat = v;
    if (edit3D) { edit3D.obj.material = v; commit(); draw(); }
    return open3DPicker(edit3D) ;
  }
  if (kind === "shape") {
    const material = $("#sheet-pick")._mat || "redchrome";
    if (edit3D) { edit3D.obj.shape = v; edit3D.obj.material = material; commit(); draw(); return open3DPicker(edit3D); }
    closePick();
    return addLayer({ type: "shape3d", obj: { shape: v, material, spin: 0.35, wobble: 0.25 }, duration: 3, x: 0.5, y: 0.5, scale: 0.6, rotation: 0, opacity: 1 });
  }
  if (kind === "tstyle") {
    const l = getLayer();
    if (l) { l.style = v; commit(); draw(); openTextStyles(l); }
  }
}

async function onSelTool(e) {
  const b = e.target.closest("[data-tool]");
  if (!b || !project) return;
  ui.buzz();
  pause();
  const tool = b.dataset.tool;
  if (tool === "close") return select(null);
  const layer = getLayer();
  if (layer) return layerTool(tool, layer);
  const clip = getClip();
  if (clip) return clipTool(tool, clip);
}

function clipTool(tool, clip) {
  const i = project.clips.indexOf(clip);
  const { starts } = layout(project.clips);
  if (tool === "adjust") return openAdjust(clip);
  if (tool === "fit") { clip.fit = clip.fit === "cover" ? "contain" : "cover"; commit(); draw(); return ui.toast(clip.fit === "cover" ? "Заполняет кадр" : "Видно целиком"); }
  if (tool === "left" && i > 0) { [project.clips[i - 1], project.clips[i]] = [clip, project.clips[i - 1]]; commit(); return seek(layout(project.clips).starts[i - 1]); }
  if (tool === "right" && i < project.clips.length - 1) { [project.clips[i + 1], project.clips[i]] = [clip, project.clips[i + 1]]; commit(); return seek(layout(project.clips).starts[i + 1]); }
  if (tool === "copy") { const copy = structuredClone(clip); copy.id = ui.uid(); project.clips.splice(i + 1, 0, copy); commit(); select({ type: "clip", id: copy.id }); return ui.toast("Копия добавлена"); }
  if (tool === "delete") { project.clips.splice(i, 1); sel = null; commit(); return seek(Math.min(t, total())); }
  if (tool === "split") {
    const local = t - starts[i];
    if (local < MIN_CLIP || local > clipLength(clip) - MIN_CLIP) return ui.toast("Поставь линию внутрь выбранного клипа");
    const second = structuredClone(clip);
    second.id = ui.uid();
    if (clip.kind === "video") { second.in = clip.in + local; clip.out = second.in; }
    else { second.duration = clip.duration - local; clip.duration = local; }
    project.clips.splice(i + 1, 0, second);
    commit();
    select({ type: "clip", id: second.id });
    return ui.toast("Разрезано");
  }
  if (tool === "trim") return openTrim(clip, starts[i]);
  if (tool === "length") return openSlider("Длина фото", [{ label: "Секунд", min: 0.2, max: 15, step: 0.1, value: clip.duration, fmt: (v) => `${v.toFixed(1)} с`,
    set: (v) => { clip.duration = v; } }], () => seek(starts[i]));
  if (tool === "volume") return openSlider("Громкость", [{ label: "Громкость", min: 0, max: 100, step: 1, value: Math.round((clip.volume ?? 1) * 100), fmt: (v) => `${v}%`,
    set: (v) => { clip.volume = v / 100; } }]);
}

async function layerTool(tool, l) {
  const i = project.layers.indexOf(l);
  if (tool === "adjust") return openAdjust(l);
  if (tool === "edit-text") {
    const text = await ui.dialog({ title: "Текст", input: l.text.replace(/\n/g, " | "), ok: "Сохранить", text: "Новая строка — символ |" });
    if (text && String(text).trim()) { l.text = String(text).replace(/\s*\|\s*/g, "\n").trim(); commit(); draw(); }
    return;
  }
  if (tool === "text-style") return openTextStyles(l);
  if (tool === "obj3d") return open3DPicker(l);
  if (tool === "spin") return openSlider("Вращение", [
    { label: "Скорость", min: -2, max: 2, step: 0.05, value: l.obj.spin, fmt: (v) => `${v.toFixed(2)} об/с`, set: (v) => { l.obj.spin = v; }, preview: draw },
    { label: "Покачивание", min: 0, max: 1, step: 0.05, value: l.obj.wobble, fmt: (v) => `${Math.round(v * 100)}%`, set: (v) => { l.obj.wobble = v; }, preview: draw },
  ]);
  if (tool === "time") {
    const sliders = [
      { label: "Начало", min: 0, max: Math.max(total(), l.start + l.duration) + 5, step: 1 / project.fps, value: l.start, fmt: (v) => fmtTime(v, project.fps),
        set: (v) => { l.start = v; }, preview: () => seek(l.start + 0.01) },
      { label: "Длина", min: 0.2, max: Math.max(30, l.duration), step: 0.1, value: l.duration, fmt: (v) => `${v.toFixed(1)} с`,
        set: (v) => { l.duration = v; }, preview: () => seek(l.start + l.duration - 0.05) },
    ];
    if (l.type === "media" && l.kind === "video")
      sliders.push({ label: "С какого места видео", min: 0, max: Math.max(0, l.srcDuration - 0.1), step: 1 / project.fps, value: l.in, fmt: (v) => fmtTime(v, project.fps),
        set: (v) => { l.in = v; }, preview: () => seek(l.start + 0.01) });
    return openSlider("Время", sliders);
  }
  if (tool === "transform") {
    const isText = l.type === "text";
    return openSlider("Размер и поворот", [
      isText ? { label: "Размер", min: 0.015, max: 0.4, step: 0.005, value: l.size, fmt: (v) => `${Math.round(v * 1000)}`, set: (v) => { l.size = v; }, preview: draw }
        : { label: "Размер", min: 0.03, max: 3, step: 0.01, value: l.scale, fmt: (v) => `${Math.round(v * 100)}%`, set: (v) => { l.scale = v; }, preview: draw },
      { label: "Поворот", min: -180, max: 180, step: 1, value: l.rotation || 0, fmt: (v) => `${v}°`, set: (v) => { l.rotation = v; }, preview: draw },
      { label: "Прозрачность", min: 0, max: 100, step: 1, value: Math.round((l.opacity ?? 1) * 100), fmt: (v) => `${v}%`, set: (v) => { l.opacity = v / 100; }, preview: draw },
    ]);
  }
  if (tool === "up" && i < project.layers.length - 1) { [project.layers[i], project.layers[i + 1]] = [project.layers[i + 1], l]; commit(); return draw(); }
  if (tool === "down" && i > 0) { [project.layers[i], project.layers[i - 1]] = [project.layers[i - 1], l]; commit(); return draw(); }
  if (tool === "copy") {
    const copy = structuredClone(l);
    copy.id = ui.uid();
    copy.x = Math.min(0.95, l.x + 0.04); copy.y = Math.min(0.95, l.y + 0.04);
    project.layers.splice(i + 1, 0, copy);
    commit(); select({ type: "layer", id: copy.id });
    return ui.toast("Копия добавлена");
  }
  if (tool === "delete") {
    project.layers.splice(i, 1);
    const el = layerEls.get(l.id);
    if (el?.tagName === "VIDEO") el.pause();
    layerEls.delete(l.id);
    sel = null; commit(); return seek(Math.min(t, total()));
  }
}

function openAdjust(target) {
  target.adjust ??= {};
  const a = target.adjust;
  openSlider("Настроить", ADJUST.map((d) => ({ label: d.name, min: d.min, max: d.max, step: 1, value: a[d.key] || 0,
    fmt: (v) => (v > 0 && d.min < 0 ? `+${v}` : `${v}`), set: (v) => { a[d.key] = v; }, preview: draw })));
}

function commit() { ui.save(project); renderTimeline(); }

function openTrim(clip, start) {
  const step = 1 / project.fps;
  openSlider("Обрезка", [
    { label: "Начало", min: 0, max: clip.srcDuration, step, value: clip.in, fmt: (v) => fmtTime(v, project.fps),
      set: (v, all) => { clip.in = Math.min(v, clip.out - MIN_CLIP); all[0].value = clip.in; }, preview: () => seek(start) },
    { label: "Конец", min: 0, max: clip.srcDuration, step, value: clip.out, fmt: (v) => fmtTime(v, project.fps),
      set: (v, all) => { clip.out = Math.max(v, clip.in + MIN_CLIP); all[1].value = clip.out; }, preview: () => seek(start + clipLength(clip) - step) },
  ], () => seek(start));
}

/** A bottom sheet with sliders; changes apply live, the timeline redraws when the sheet closes. */
function openSlider(title, sliders, onClose) {
  $("#ss-title").textContent = title;
  const body = $("#ss-body");
  body.innerHTML = sliders.map((s, k) => `<div class="slider-block"><div class="slider-head"><span>${s.label}</span><b id="ss-v${k}"></b></div>
    <input type="range" class="range" id="ss-r${k}" min="${s.min}" max="${s.max}" step="${s.step}"></div>`).join("");
  const paint = () => sliders.forEach((s, k) => {
    const r = $(`#ss-r${k}`);
    r.value = s.value;
    r.style.setProperty("--p", `${((s.value - s.min) / (s.max - s.min || 1)) * 100}%`);
    $(`#ss-v${k}`).textContent = s.fmt(Number(s.value));
  });
  sliders.forEach((s, k) => {
    $(`#ss-r${k}`).oninput = (e) => {
      const v = Number(e.target.value);
      s.value = v;
      s.set(v, sliders); // a setter may clamp s.value (trim keeps start < end)
      paint();
      updateClock(false);
      s.preview?.();
    };
  });
  paint();
  const sheet = $("#sheet-slider");
  sheet.classList.remove("hidden");
  sheet._onClose = () => { commit(); onClose?.(); };
}

export function closeSliderSheet() {
  const sheet = $("#sheet-slider");
  if (sheet.classList.contains("hidden")) return;
  sheet.classList.add("hidden");
  sheet._onClose?.();
  sheet._onClose = null;
}

/* ---------- project settings while editing ---------- */
const PS_QUALITIES = [480, 720, 1080, 1440, 2160];
const PS_FPS = [24, 25, 30, 50, 60];
const PS_BG = ["#000000", "#ffffff", "#7a7a86", "#0b0b0f", "#ff1f3d", "#00ff00"];

function setupProjectSheet() {
  $("#ps-apply").addEventListener("click", () => {
    const even = (n) => Math.round(n / 2) * 2;
    const w = even(Math.max(128, Math.min(3840, Number($("#ps-w").value) || 0)));
    const h = even(Math.max(128, Math.min(3840, Number($("#ps-h").value) || 0)));
    project.aspect = `${w}:${h}`;
    project.quality = Math.min(w, h);
    applyProjectChange();
    ui.toast(`Разрешение ${w}×${h}`);
  });
}

function applyProjectChange() {
  const { width, height } = ui.frameSize(project.aspect, project.quality);
  project.width = width;
  project.height = height;
  ui.save(project);
  refreshHeader();
  fitStage();
  renderTimeline();
  paintProjectSheet();
}

function openProjectSheet() {
  pause();
  paintProjectSheet();
  $("#sheet-project").classList.remove("hidden");
}

function paintProjectSheet() {
  const custom = ui.isCustomAspect(project.aspect);
  const row = $("#ps-aspect");
  row.innerHTML = ui.aspects.map((a) => {
    const s = 30 / Math.max(a.w, a.h);
    return `<button class="aspect ${a.id === project.aspect ? "on" : ""}" data-v="${a.id}"><span class="aspect-box"><i style="width:${a.w * s}px;height:${a.h * s}px"></i></span><b>${a.id}</b><small>${a.hint}</small></button>`;
  }).join("") + `<button class="aspect ${custom ? "on" : ""}" data-v="custom"><span class="aspect-box">${svg("style").replace("<svg", '<svg style="width:26px;height:26px"')}</span><b>Своё</b><small>${custom ? `${project.width}×${project.height}` : "W × H"}</small></button>`;
  row.onclick = (e) => {
    const b = e.target.closest(".aspect");
    if (!b) return;
    ui.buzz();
    if (b.dataset.v === "custom") {
      $("#ps-custom").classList.remove("hidden");
      $("#ps-w").value = project.width; $("#ps-h").value = project.height;
      return;
    }
    project.aspect = b.dataset.v;
    if (!PS_QUALITIES.includes(project.quality)) project.quality = 1080;
    $("#ps-custom").classList.add("hidden");
    applyProjectChange();
  };
  $("#ps-custom").classList.toggle("hidden", !custom);
  if (custom) { $("#ps-w").value = project.width; $("#ps-h").value = project.height; }
  ui.seg($("#ps-quality"), PS_QUALITIES, PS_QUALITIES.includes(project.quality) ? project.quality : "", (q) => ({ 1440: "2K", 2160: "4K" }[q] || `${q}p`), (q) => {
    if (custom) { const k = q / project.quality; project.quality = q; project.aspect = `${Math.round((project.width * k) / 2) * 2}:${Math.round((project.height * k) / 2) * 2}`; }
    else project.quality = q;
    applyProjectChange();
  });
  $("#ps-size").textContent = `${project.width} × ${project.height}${project.quality >= 1440 ? " — 4K/2K экспорт тянет не каждый телефон" : ""}`;
  ui.seg($("#ps-fps"), PS_FPS, project.fps, (f) => `${f}`, (f) => { project.fps = f; applyProjectChange(); });
  const bg = $("#ps-bg");
  const isPreset = PS_BG.includes(project.background);
  bg.innerHTML = PS_BG.map((c) => `<button class="swatch ${c === project.background ? "on" : ""}" data-v="${c}" style="background:${c}"></button>`).join("")
    + `<label class="swatch custom ${isPreset ? "" : "on"}" title="Свой цвет"><input type="color" id="ps-color" value="${project.background}"></label>`;
  bg.onclick = (e) => {
    const b = e.target.closest(".swatch[data-v]");
    if (!b) return;
    ui.buzz();
    project.background = b.dataset.v;
    applyProjectChange();
  };
  $("#ps-color").oninput = (e) => { project.background = e.target.value; ui.save(project); draw(); };
  $("#ps-color").onchange = () => paintProjectSheet();
}
