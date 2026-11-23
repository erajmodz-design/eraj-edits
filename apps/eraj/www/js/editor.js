/* Editor: gallery import, preview player, scrollable timeline with clips, clip tools. */
import { importFile, mediaUrl } from "./media.js";
import { MIN_CLIP, clipLength, layout, locate, drawFit, fmtTime } from "./timeline.js";

const $ = (s) => document.querySelector(s);
let ui; // { save, toast, buzz, dialog, uid }
let project = null;
let selectedId = null;
let pxPerSec = 60;
let t = 0;
let playing = false;
let activeClipId = null;
let lastFrameTs = 0;
let lastScrollSet = -1;
const elements = new Map(); // mediaId -> <video>|<img>

const canvas = () => $("#preview");

export function initEditor(api) {
  ui = api;
  $("#file-input").addEventListener("change", onFilesPicked);
  $("#tl-scroll").addEventListener("scroll", onScroll, { passive: true });
  $("#track").addEventListener("click", onTrackClick);
  $("#toolbar-clip").addEventListener("click", onClipTool);
  setupPinch();
  window.addEventListener("resize", () => { if (project) { fitStage(); renderTimeline(); } });
}

export function openEditor(p) {
  project = p;
  project.clips ??= [];
  selectedId = null;
  t = 0;
  pause();
  $("#editor-name").textContent = p.name;
  $("#editor-meta").textContent = `${p.width}×${p.height} · ${p.aspect}`;
  $("#fps-badge").textContent = `${p.fps} fps`;
  requestAnimationFrame(() => { fitStage(); renderTimeline(); seek(0); });
}

export function closeEditor() {
  pause();
  for (const el of elements.values()) if (el.tagName === "VIDEO") { el.pause(); el.removeAttribute("src"); el.load(); }
  elements.clear();
  project = null;
}

export const currentProject = () => project;
export const isPlaying = () => playing;

/* ---------- import ---------- */
export function pickMedia() { pause(); $("#file-input").value = ""; $("#file-input").click(); }

async function onFilesPicked(e) {
  const files = [...e.target.files];
  if (!files.length || !project) return;
  ui.toast(files.length > 1 ? `Добавляю ${files.length} файла…` : "Добавляю…");
  const insertAt = selectedId ? project.clips.findIndex((c) => c.id === selectedId) + 1 : project.clips.length;
  const added = [];
  const errors = [];
  for (const file of files) {
    try {
      const mediaId = ui.uid();
      const info = await importFile(file, mediaId);
      const clip = { id: ui.uid(), mediaId, ...info, fit: "cover", volume: 1 };
      if (info.kind === "video") { clip.in = 0; clip.out = info.srcDuration; }
      else clip.duration = 3;
      added.push(clip);
    } catch (err) {
      errors.push(err.message || String(err));
    }
  }
  project.clips.splice(insertAt, 0, ...added);
  ui.save(project);
  renderTimeline();
  if (added.length) {
    const { starts } = layout(project.clips);
    selectClip(added[0].id);
    seek(starts[insertAt]);
  }
  if (errors.length) await ui.dialog({ title: "Не всё добавилось", text: errors.join("\n"), ok: "Понятно" });
  else ui.toast(`Добавлено: ${added.length}`);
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

async function elementFor(clip) {
  let el = elements.get(clip.mediaId);
  if (el) return el;
  const url = await mediaUrl(clip.mediaId);
  if (!url) return null;
  if (clip.kind === "image") {
    el = new Image();
    el.src = url;
    el.onload = () => draw();
  } else {
    el = document.createElement("video");
    el.playsInline = true;
    el.preload = "auto";
    el.src = url;
    el.addEventListener("seeked", () => { if (el._pendingSeek != null) { const v = el._pendingSeek; el._pendingSeek = null; el.currentTime = v; } else draw(); });
    el.addEventListener("loadeddata", () => draw());
  }
  elements.set(clip.mediaId, el);
  return el;
}

function draw() {
  if (!project) return;
  const c = canvas(), ctx = c.getContext("2d");
  ctx.fillStyle = project.background;
  ctx.fillRect(0, 0, c.width, c.height);
  const hit = locate(project.clips, t);
  if (!hit) return;
  const el = elements.get(hit.clip.mediaId);
  if (!el) return;
  if (hit.clip.kind === "image" && el.complete && el.naturalWidth) drawFit(ctx, el, el.naturalWidth, el.naturalHeight, c.width, c.height, hit.clip.fit);
  else if (hit.clip.kind === "video" && el.readyState >= 2) drawFit(ctx, el, el.videoWidth, el.videoHeight, c.width, c.height, hit.clip.fit);
}

/** Jump to time `to` (seconds on the timeline) while paused. */
export async function seek(to, { scroll = true } = {}) {
  if (!project) return;
  const { total } = layout(project.clips);
  t = Math.max(0, Math.min(to, total));
  updateClock(scroll);
  const hit = locate(project.clips, t);
  if (!hit) return draw();
  const el = await elementFor(hit.clip);
  if (!el) return;
  if (hit.clip.kind === "video") {
    const target = Math.min(hit.clip.in + hit.local, hit.clip.out - 0.001);
    if (Math.abs(el.currentTime - target) > 0.5 / project.fps) {
      if (el.seeking) el._pendingSeek = target;
      else el.currentTime = target;
    } else draw();
  } else draw();
}

function updateClock(scroll) {
  const { total } = layout(project.clips);
  $("#timecode").textContent = `${fmtTime(t, project.fps)} / ${fmtTime(total, project.fps)}`;
  if (scroll) {
    const sc = $("#tl-scroll");
    const x = Math.round(t * pxPerSec);
    if (Math.abs(sc.scrollLeft - x) >= 1) { lastScrollSet = x; sc.scrollLeft = x; }
  }
}

/* ---------- playback ---------- */
export function togglePlay() { playing ? pause() : play(); }

function play() {
  if (!project?.clips.length) return ui.toast("Сначала добавь видео или картинку");
  const { total } = layout(project.clips);
  if (t >= total - 0.01) t = 0;
  playing = true;
  activeClipId = null;
  lastFrameTs = performance.now();
  setPlayIcon();
  requestAnimationFrame(tick);
}

export function pause() {
  playing = false;
  for (const el of elements.values()) if (el.tagName === "VIDEO" && !el.paused) el.pause();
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
  const { total } = layout(project.clips);
  const hit = locate(project.clips, t);
  const el = hit && elements.get(hit.clip.mediaId);
  if (!el) { await elementFor(hit.clip); requestAnimationFrame(tick); return; }

  if (hit.clip.id !== activeClipId) {
    for (const other of elements.values()) if (other !== el && other.tagName === "VIDEO" && !other.paused) other.pause();
    activeClipId = hit.clip.id;
    if (hit.clip.kind === "video") {
      el.currentTime = hit.clip.in + hit.local;
      el.volume = Math.min(1, hit.clip.volume ?? 1);
      el.muted = (hit.clip.volume ?? 1) === 0;
      el.play().catch(() => {});
    }
  }

  if (hit.clip.kind === "video" && !el.paused && !el.seeking && el.readyState >= 2) {
    t = hit.start + (el.currentTime - hit.clip.in);
    if (el.currentTime >= hit.clip.out - 0.02 || el.ended) t = hit.start + clipLength(hit.clip) + 1e-4;
  } else if (hit.clip.kind === "image") {
    t += dt;
  }

  if (t >= total) { t = total; pause(); updateClock(true); draw(); return; }
  updateClock(true);
  draw();
  requestAnimationFrame(tick);
}

/* ---------- timeline ---------- */
function renderTimeline() {
  if (!project) return;
  const sc = $("#tl-scroll");
  const half = sc.clientWidth / 2;
  const { total } = layout(project.clips);
  const inner = $("#tl-inner");
  inner.style.width = `${half * 2 + total * pxPerSec}px`;
  const track = $("#track");
  track.style.left = `${half}px`;
  track.innerHTML = project.clips.map((c) => {
    const len = clipLength(c);
    return `<div class="clip ${c.id === selectedId ? "sel" : ""}" data-id="${c.id}" style="width:${Math.max(4, len * pxPerSec - 2)}px;background-image:url(${c.thumb})">
      <span class="clip-kind">${c.kind === "video" ? (c.hasAudio ? "♪ видео" : "видео") : "фото"}</span>
      <span class="clip-len">${len.toFixed(1)}s</span></div>`;
  }).join("");
  drawRuler(half, total);
  $("#tl-empty").classList.toggle("hidden", project.clips.length > 0);
  updateClipBar();
  updateClock(true);
}

function drawRuler(half, total) {
  const ruler = $("#ruler");
  ruler.style.width = $("#tl-inner").style.width;
  const every = pxPerSec >= 120 ? 0.5 : pxPerSec >= 50 ? 1 : pxPerSec >= 25 ? 2 : 5;
  let html = "";
  const end = Math.max(total, 1) + every;
  for (let s = 0; s <= end; s += every) {
    const x = half + s * pxPerSec;
    html += `<i class="major" style="left:${x}px"></i><em style="left:${x}px">${Number.isInteger(s) ? s : s.toFixed(1)}s</em>`;
    html += `<i style="left:${x + (every * pxPerSec) / 2}px"></i>`;
  }
  ruler.innerHTML = html;
}

function onScroll() {
  const sc = $("#tl-scroll");
  if (Math.abs(sc.scrollLeft - lastScrollSet) < 1) return;
  lastScrollSet = -1;
  if (playing) pause();
  seek(sc.scrollLeft / pxPerSec, { scroll: false });
}

function onTrackClick(e) {
  const el = e.target.closest(".clip");
  if (!el) return;
  ui.buzz();
  selectClip(el.dataset.id === selectedId ? null : el.dataset.id);
}

function selectClip(id) {
  selectedId = id;
  document.querySelectorAll("#track .clip").forEach((c) => c.classList.toggle("sel", c.dataset.id === id));
  updateClipBar();
}

function updateClipBar() {
  const clip = project?.clips.find((c) => c.id === selectedId);
  $("#toolbar-main").classList.toggle("hidden", !!clip);
  $("#toolbar-clip").classList.toggle("hidden", !clip);
  if (!clip) return;
  document.querySelectorAll("#toolbar-clip [data-only]").forEach((b) => b.classList.toggle("hidden", b.dataset.only !== clip.kind));
  $("#fit-label").textContent = clip.fit === "cover" ? "Вписать" : "Заполнить";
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

/* ---------- clip tools ---------- */
async function onClipTool(e) {
  const b = e.target.closest("[data-clip]");
  if (!b || !project) return;
  ui.buzz();
  pause();
  const i = project.clips.findIndex((c) => c.id === selectedId);
  const clip = project.clips[i];
  if (!clip) return;
  const tool = b.dataset.clip;
  const { starts } = layout(project.clips);

  if (tool === "close") return selectClip(null);
  if (tool === "fit") { clip.fit = clip.fit === "cover" ? "contain" : "cover"; commit(); return ui.toast(clip.fit === "cover" ? "Заполняет кадр" : "Видно целиком"); }
  if (tool === "left" && i > 0) { [project.clips[i - 1], project.clips[i]] = [project.clips[i], project.clips[i - 1]]; commit(); return seek(layout(project.clips).starts[i - 1]); }
  if (tool === "right" && i < project.clips.length - 1) { [project.clips[i + 1], project.clips[i]] = [project.clips[i], project.clips[i + 1]]; commit(); return seek(layout(project.clips).starts[i + 1]); }
  if (tool === "copy") { const copy = { ...clip, id: ui.uid() }; project.clips.splice(i + 1, 0, copy); commit(); selectClip(copy.id); return ui.toast("Копия добавлена"); }
  if (tool === "delete") { project.clips.splice(i, 1); selectedId = null; commit(); return seek(Math.min(t, layout(project.clips).total)); }
  if (tool === "split") {
    const local = t - starts[i];
    if (local < MIN_CLIP || local > clipLength(clip) - MIN_CLIP) return ui.toast("Поставь линию внутрь выбранного клипа");
    const second = { ...clip, id: ui.uid() };
    if (clip.kind === "video") { second.in = clip.in + local; clip.out = second.in; }
    else { second.duration = clip.duration - local; clip.duration = local; }
    project.clips.splice(i + 1, 0, second);
    commit();
    selectClip(second.id);
    return ui.toast("Разрезано");
  }
  if (tool === "trim") return openTrim(clip, starts[i]);
  if (tool === "length") return openSlider("Длина фото", [{ label: "Секунд", min: 0.2, max: 15, step: 0.1, value: clip.duration, fmt: (v) => `${v.toFixed(1)} с`,
    set: (v) => { clip.duration = v; } }], () => seek(starts[i]));
  if (tool === "volume") return openSlider("Громкость", [{ label: "Громкость", min: 0, max: 100, step: 1, value: Math.round((clip.volume ?? 1) * 100), fmt: (v) => `${v}%`,
    set: (v) => { clip.volume = v / 100; } }]);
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

/** A bottom sheet with one or more sliders; changes apply live, the timeline redraws when the sheet closes. */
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
