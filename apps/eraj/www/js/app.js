/* Eraj: launch intro, project list, new-project settings, editor, export, app settings. */
import { initEditor, openEditor as showEditor, closeEditor, togglePlay, closeSliderSheet, currentProject, mainAction } from "./editor.js";
import { initExport, openExport, startRender } from "./export.js";
import { deleteMedia, forgetMedia } from "./media.js";
import { App, StatusBar } from "./native.js";

const VERSION = "0.3.0";

const ASPECTS = [
  { id: "9:16", w: 9, h: 16, hint: "TikTok" },
  { id: "16:9", w: 16, h: 9, hint: "YouTube" },
  { id: "1:1", w: 1, h: 1, hint: "Квадрат" },
  { id: "4:5", w: 4, h: 5, hint: "Instagram" },
  { id: "3:4", w: 3, h: 4, hint: "Пост" },
];
const QUALITIES = [480, 720, 1080];
const FPS = [24, 30, 60];
const BACKGROUNDS = ["#000000", "#ffffff", "#7a7a86", "#ff1f3d", "#00ff00"];

const DEFAULT_SETTINGS = { aspect: "9:16", quality: 720, fps: 30, intro: true, haptics: true, safeGrid: true };

/* ---------- storage ---------- */
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { toast("Не удалось сохранить"); }
  },
};
let settings = { ...DEFAULT_SETTINGS, ...store.get("eraj.settings", {}) };
let projects = store.get("eraj.projects", []);
const saveSettings = () => store.set("eraj.settings", settings);
const saveProjects = () => store.set("eraj.projects", projects);

/* ---------- helpers ---------- */
const $ = (sel) => document.querySelector(sel);
/** Preset aspect, or a custom one stored as "W:H" (own resolution). */
function aspectOf(id) {
  const preset = ASPECTS.find((a) => a.id === id);
  if (preset) return preset;
  const m = /^(\d+):(\d+)$/.exec(id || "");
  return m ? { id, w: Number(m[1]), h: Number(m[2]), hint: "Своё" } : ASPECTS[0];
}
const isCustomAspect = (id) => !ASPECTS.some((a) => a.id === id);

/** Pixel size: the quality number is the short side; sizes are rounded to even numbers for the video encoder. */
function frameSize(aspectId, quality) {
  const a = aspectOf(aspectId);
  const even = (n) => Math.round(n / 2) * 2;
  if (a.w >= a.h) return { width: even((quality * a.w) / a.h), height: quality };
  return { width: quality, height: even((quality * a.h) / a.w) };
}

function buzz() { if (settings.haptics && navigator.vibrate) navigator.vibrate(8); }

let toastTimer;
function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

function fmtDate(ts) {
  const d = new Date(ts);
  const now = new Date();
  const time = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `сегодня, ${time}`;
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

function nextName() {
  const used = new Set(projects.map((p) => p.name));
  for (let i = projects.length + 1; ; i++) if (!used.has(`Эдит ${i}`)) return `Эдит ${i}`;
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- navigation (with Android back button) ---------- */
const navStack = ["home"];
function show(screen) {
  for (const s of ["home", "editor", "settings"]) $(`#screen-${s}`).classList.toggle("hidden", s !== screen);
}
function go(screen) { navStack.push(screen); show(screen); }
function back() {
  if (!$("#render").classList.contains("hidden")) return; // a render is running or showing its result
  if (!$("#dialog").classList.contains("hidden")) return closeDialog(false);
  if (!$("#sheet-slider").classList.contains("hidden")) return closeSliderSheet();
  const openSheet = document.querySelector(".sheet-backdrop:not(.hidden)");
  if (openSheet) return openSheet.classList.add("hidden");
  if (navStack.length > 1) {
    if (navStack.pop() === "editor") closeEditor();
    const top = navStack[navStack.length - 1];
    if (top === "home") renderHome();
    show(top);
    return;
  }
  App?.exitApp();
}

/* ---------- home ---------- */
function thumbFrame(p) {
  const a = aspectOf(p.aspect);
  const max = 104;
  const scale = max / Math.max(a.w, a.h);
  const img = p.clips?.[0]?.thumb ? `background-image:url(${p.clips[0].thumb});background-size:cover;background-position:center;` : "";
  return `<div class="thumb-frame" style="width:${a.w * scale}px;height:${a.h * scale}px;background-color:${p.background};${img}"></div>`;
}

function renderHome() {
  const grid = $("#project-grid");
  const sorted = [...projects].sort((a, b) => b.updatedAt - a.updatedAt);
  grid.innerHTML = sorted.map((p) => `
    <div class="project" data-id="${p.id}">
      <div class="thumb">${thumbFrame(p)}</div>
      <span class="badge">${p.quality}p · ${p.fps}</span>
      <div class="project-info">
        <b>${escapeHtml(p.name)}</b>
        <small>${p.clips?.length ? `${p.clips.length} кл. · ` : ""}${p.aspect} · ${fmtDate(p.updatedAt)}</small>
      </div>
      <button class="project-more" data-more="${p.id}" aria-label="Меню проекта">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
      </button>
    </div>`).join("");
  $("#empty-home").classList.toggle("hidden", projects.length > 0);
  $("#project-count").textContent = projects.length ? `${projects.length}` : "";
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- segmented controls ---------- */
function renderSeg(el, values, current, label, onPick) {
  el.innerHTML = values.map((v) => `<button data-v="${v}" class="${String(v) === String(current) ? "on" : ""}">${label(v)}</button>`).join("");
  el.onclick = (e) => {
    const b = e.target.closest("button[data-v]");
    if (!b) return;
    buzz();
    el.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    const raw = b.dataset.v;
    onPick(isNaN(raw) ? raw : Number(raw));
  };
}

/* ---------- new project sheet ---------- */
let draft;
function openNewProject() {
  draft = { name: nextName(), aspect: settings.aspect, quality: settings.quality, fps: settings.fps, background: BACKGROUNDS[0] };
  $("#np-name").value = draft.name;

  const aspectRow = $("#np-aspect");
  aspectRow.innerHTML = ASPECTS.map((a) => {
    const s = 30 / Math.max(a.w, a.h);
    return `<button class="aspect ${a.id === draft.aspect ? "on" : ""}" data-v="${a.id}">
      <span class="aspect-box"><i style="width:${a.w * s}px;height:${a.h * s}px"></i></span>
      <b>${a.id}</b><small>${a.hint}</small></button>`;
  }).join("");
  aspectRow.onclick = (e) => {
    const b = e.target.closest(".aspect");
    if (!b) return;
    buzz();
    draft.aspect = b.dataset.v;
    aspectRow.querySelectorAll(".aspect").forEach((x) => x.classList.toggle("on", x === b));
    updateSizeHint();
  };

  renderSeg($("#np-quality"), QUALITIES, draft.quality, (q) => `${q}p`, (q) => { draft.quality = q; updateSizeHint(); });
  renderSeg($("#np-fps"), FPS, draft.fps, (f) => `${f}`, (f) => { draft.fps = f; });

  const bg = $("#np-bg");
  bg.innerHTML = BACKGROUNDS.map((c) => `<button class="swatch ${c === draft.background ? "on" : ""}" data-v="${c}" style="background:${c}" aria-label="Фон ${c}"></button>`).join("");
  bg.onclick = (e) => {
    const b = e.target.closest(".swatch");
    if (!b) return;
    buzz();
    draft.background = b.dataset.v;
    bg.querySelectorAll(".swatch").forEach((x) => x.classList.toggle("on", x === b));
  };

  updateSizeHint();
  $("#sheet-new").classList.remove("hidden");
}

function updateSizeHint() {
  const { width, height } = frameSize(draft.aspect, draft.quality);
  const note = { 480: "быстро, для черновика", 720: "баланс скорости и качества", 1080: "максимум, экспорт дольше" }[draft.quality];
  $("#np-size").textContent = `${width} × ${height} — ${note}`;
}

function createProject() {
  const name = $("#np-name").value.trim() || nextName();
  const now = Date.now();
  const { width, height } = frameSize(draft.aspect, draft.quality);
  const p = { id: uid(), name, aspect: draft.aspect, quality: draft.quality, fps: draft.fps, width, height,
    background: draft.background, duration: 0, layers: [], createdAt: now, updatedAt: now };
  projects.push(p);
  saveProjects();
  $("#sheet-new").classList.add("hidden");
  renderHome();
  openEditor(p.id);
}

/* ---------- project actions ---------- */
let actionId = null;
function openActions(id) {
  actionId = id;
  $("#pa-title").textContent = projects.find((p) => p.id === id)?.name || "";
  $("#sheet-actions").classList.remove("hidden");
}

async function projectAction(kind) {
  const p = projects.find((x) => x.id === actionId);
  $("#sheet-actions").classList.add("hidden");
  if (!p) return;
  if (kind === "open") return openEditor(p.id);
  if (kind === "rename") {
    const name = await dialog({ title: "Переименовать", input: p.name, ok: "Сохранить" });
    if (name && name.trim()) { p.name = name.trim(); p.updatedAt = Date.now(); saveProjects(); renderHome(); }
  }
  if (kind === "duplicate") {
    const copy = { ...structuredClone(p), id: uid(), name: `${p.name} (копия)`, createdAt: Date.now(), updatedAt: Date.now() };
    projects.push(copy); saveProjects(); renderHome(); toast("Копия создана");
  }
  if (kind === "delete") {
    const yes = await dialog({ title: "Удалить проект?", text: `«${p.name}» удалится без возможности вернуть.`, ok: "Удалить" });
    if (yes) { projects = projects.filter((x) => x.id !== p.id); saveProjects(); renderHome(); gcMedia(); toast("Проект удалён"); }
  }
}

/* ---------- dialog ---------- */
let dialogResolve = null;
function dialog({ title, text = "", input = null, ok = "OK" }) {
  $("#dlg-title").textContent = title;
  $("#dlg-text").textContent = text;
  $("#dlg-text").classList.toggle("hidden", !text);
  const inp = $("#dlg-input");
  inp.classList.toggle("hidden", input === null);
  if (input !== null) inp.value = input;
  $("#dlg-ok").textContent = ok;
  $("#dialog").classList.remove("hidden");
  if (input !== null) setTimeout(() => { inp.focus(); inp.select(); }, 50);
  return new Promise((res) => { dialogResolve = res; });
}
function closeDialog(confirmed) {
  $("#dialog").classList.add("hidden");
  const inp = $("#dlg-input");
  const value = confirmed ? (inp.classList.contains("hidden") ? true : inp.value) : null;
  dialogResolve?.(value);
  dialogResolve = null;
}

/* ---------- editor ---------- */
function openEditor(id) {
  const p = projects.find((x) => x.id === id);
  if (!p) return;
  if (navStack[navStack.length - 1] !== "editor") go("editor");
  showEditor(p);
}

function saveProject(p) {
  p.updatedAt = Date.now();
  saveProjects();
  gcMediaSoon();
}

/** Removes stored media files no clip in any project uses any more. */
let gcTimer;
function gcMediaSoon() { clearTimeout(gcTimer); gcTimer = setTimeout(gcMedia, 4000); }
async function gcMedia() {
  const used = new Set(projects.flatMap((p) => (p.clips || []).map((c) => c.mediaId)));
  const known = store.get("eraj.media", []);
  const keep = [];
  for (const id of known) {
    if (used.has(id)) keep.push(id);
    else { forgetMedia(id); await deleteMedia(id).catch(() => {}); }
  }
  for (const id of used) if (!keep.includes(id)) keep.push(id);
  store.set("eraj.media", keep);
}

/* ---------- settings ---------- */
function renderSettings() {
  renderSeg(document.querySelector('[data-setting="aspect"]'), ["9:16", "16:9", "1:1"], settings.aspect, (v) => v, (v) => { settings.aspect = v; saveSettings(); });
  renderSeg(document.querySelector('[data-setting="quality"]'), QUALITIES, settings.quality, (v) => `${v}p`, (v) => { settings.quality = v; saveSettings(); });
  renderSeg(document.querySelector('[data-setting="fps"]'), FPS, settings.fps, (v) => `${v}`, (v) => { settings.fps = v; saveSettings(); });
  for (const key of ["intro", "haptics", "safeGrid"]) {
    const box = document.querySelector(`input[data-setting="${key}"]`);
    box.checked = !!settings[key];
    box.onchange = () => { settings[key] = box.checked; saveSettings(); buzz(); };
  }
  $("#settings-count").textContent = projects.length;
  $("#app-version").textContent = VERSION;
}

/* ---------- events ---------- */
document.addEventListener("click", async (e) => {
  const more = e.target.closest("[data-more]");
  if (more) { buzz(); return openActions(more.dataset.more); }
  const card = e.target.closest(".project[data-id]");
  if (card) { buzz(); return openEditor(card.dataset.id); }

  const el = e.target.closest("[data-action]");
  if (!el) return;
  buzz();
  const a = el.dataset.action;
  if (a === "new-project") openNewProject();
  else if (a === "close-sheet") $("#sheet-new").classList.add("hidden");
  else if (a === "create-project") createProject();
  else if (a === "open-settings") { renderSettings(); go("settings"); }
  else if (a === "back") back();
  else if (a === "soon") toast(el.dataset.soon || "Скоро");
  else if (["add-menu", "overlay", "add-3d", "subtitles", "add-text", "adjust", "project-settings"].includes(a)) mainAction(a);
  else if (a === "close-project-settings") $("#sheet-project").classList.add("hidden");
  else if (a === "play") togglePlay();
  else if (a === "open-export") openExport(currentProject());
  else if (a === "close-export") $("#sheet-export").classList.add("hidden");
  else if (a === "render") startRender();
  else if (a === "close-slider") closeSliderSheet();
  else if (a.startsWith("pa-")) projectAction(a.slice(3));
  else if (a === "wipe") {
    if (!projects.length) return toast("Проектов нет");
    const yes = await dialog({ title: "Удалить все проекты?", text: `Будет удалено проектов: ${projects.length}. Вернуть нельзя.`, ok: "Удалить" });
    if (yes) { projects = []; saveProjects(); renderSettings(); renderHome(); gcMedia(); toast("Все проекты удалены"); }
  }
});

// Tap on the dark area around a sheet closes it.
document.querySelectorAll(".sheet-backdrop").forEach((b) => b.addEventListener("click", (e) => {
  if (e.target !== b) return;
  if (b.id === "sheet-slider") closeSliderSheet();
  else b.classList.add("hidden");
}));
$("#dlg-ok").onclick = () => closeDialog(true);
$("#dlg-cancel").onclick = () => closeDialog(false);
$("#dlg-input").addEventListener("keydown", (e) => { if (e.key === "Enter") closeDialog(true); });
$("#np-name").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });

/* ---------- start ---------- */
function start() {
  App?.addListener("backButton", back);
  StatusBar?.setBackgroundColor({ color: "#0b0b0f" }).catch(() => {});
  StatusBar?.setStyle({ style: "DARK" }).catch(() => {});
  const api = { save: saveProject, toast, buzz, dialog, uid, frameSize, seg: renderSeg, settings: () => settings, aspects: ASPECTS, isCustomAspect };
  initEditor(api);
  initExport(api);

  renderHome();
  show("home");
  const intro = $("#intro");
  if (settings.intro) setTimeout(() => intro.classList.add("done"), 1250);
  else intro.classList.add("done");
  setTimeout(() => intro.remove(), 1700);
}
start();
