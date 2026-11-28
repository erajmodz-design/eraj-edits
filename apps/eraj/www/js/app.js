/* Eframe: launch intro, project list, new-project settings, editor, export, app settings. */
import { initEditor, openEditor as showEditor, closeEditor, togglePlay, closeSliderSheet, currentProject, mainAction, editorBack, openAddPanel, addText } from "./editor.js";
import { projectDuration } from "./timeline.js";
import { initExport, openExport, startRender } from "./export.js";
import { deleteMedia, forgetMedia } from "./media.js";
import { App, StatusBar, isNative } from "./native.js";
import { mountProjectForm } from "./projectform.js";
import { playSplash } from "./splash.js";

const VERSION = "0.12.1";

const ASPECTS = [
  { id: "9:16", w: 9, h: 16, hint: "TikTok" },
  { id: "16:9", w: 16, h: 9, hint: "YouTube" },
  { id: "1:1", w: 1, h: 1, hint: "Квадрат" },
  { id: "4:5", w: 4, h: 5, hint: "Instagram" },
  { id: "4:3", w: 4, h: 3, hint: "ТВ" },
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
  for (const s of ["home", "editor", "settings"]) {
    const el = $(`#screen-${s}`);
    el.classList.toggle("hidden", s !== screen);
    if (s !== screen) el.classList.remove("no-enter");   // safe only while hidden: removing it on screen restarts the animation
  }
}
function go(screen) { navStack.push(screen); show(screen); }
function back() {
  if (!$("#render").classList.contains("hidden")) return; // a render is running or showing its result
  if (!$("#dialog").classList.contains("hidden")) return closeDialog(false);
  if (selecting && navStack[navStack.length - 1] !== "editor") return setSelecting(false);
  if (navStack[navStack.length - 1] === "editor" && !document.querySelector(".sheet-backdrop:not(.hidden)") && editorBack()) return;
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
  const thumb = p.clips?.[0]?.thumb;
  if (thumb) return `<div class="thumb-frame" style="background-image:url(${thumb});background-position:center;"></div>`;
  const k = 70 / Math.max(a.w, a.h);
  return `<div class="thumb-frame blank" style="background-color:${p.background};"></div><i class="thumb-shape" style="width:${a.w * k}%;height:${a.h * k}%"></i>`;
}

/* 0:15, 1:24, 12:05, 1:02:10 */
function fmtDur(t) {
  const s = Math.round(t || 0), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

let selected = new Set(), selecting = false;
function setSelecting(on) {
  selecting = on;
  if (!on) selected.clear();
  $("#screen-home").classList.toggle("selecting", on);
  updateSel();
}
function updateSel() {
  $("#sel-count").textContent = `Выбрано: ${selected.size}`;
  $("#screen-home .trash-btn").classList.toggle("off", !selected.size);
  document.querySelectorAll("#project-grid .project").forEach((c) => c.classList.toggle("sel", selected.has(c.dataset.id)));
}
function toggleSel(id) {
  selected.has(id) ? selected.delete(id) : selected.add(id);
  if (!selected.size) return setSelecting(false);
  updateSel();
}
async function deleteSelected() {
  const n = selected.size;
  if (!n) return;
  const word = n === 1 ? "проект" : n < 5 ? "проекта" : "проектов";
  const yes = await dialog({ title: `Удалить ${n} ${word}?`, text: "Удалённые проекты нельзя вернуть.", ok: "Удалить", danger: true });
  if (!yes) return;
  projects = projects.filter((x) => !selected.has(x.id));
  saveProjects(); setSelecting(false); renderHome(); gcMedia(); toast(n === 1 ? "Проект удалён" : `Удалено: ${n}`);
}

let homeSort = store.get("eframe.homeSort", "recent"), homeQuery = "";
const SORTS = { recent: "Последние", name: "Название", length: "Длительность" };
function renderHome() {
  const grid = $("#project-grid");
  const q = homeQuery.trim().toLowerCase();
  const list = projects.filter((p) => !q || p.name.toLowerCase().includes(q));
  const cmp = { recent: (a, b) => b.updatedAt - a.updatedAt, name: (a, b) => a.name.localeCompare(b.name, "ru"), length: (a, b) => projectDuration(b) - projectDuration(a) }[homeSort] || ((a, b) => b.updatedAt - a.updatedAt);
  const sorted = list.sort(cmp);
  $("#sort-label").textContent = SORTS[homeSort] || SORTS.recent;
  $("#project-count").textContent = projects.length ? String(projects.length) : "";
  document.querySelectorAll("#sort-menu [data-sort]").forEach((b) => b.classList.toggle("on", b.dataset.sort === homeSort));
  grid.innerHTML = sorted.map((p) => `
    <div class="project${selected.has(p.id) ? " sel" : ""}" data-id="${p.id}"><span class="sel-mark"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg></span>
      <div class="thumb">${thumbFrame(p)}<span class="pill dur">${fmtDur(projectDuration(p))}</span><span class="pill fmt">${p.quality}p · ${p.fps} FPS</span></div>
      <div class="project-info">
        <b>${escapeHtml(p.name)}</b>
        <small>${fmtDate(p.updatedAt)} · ${p.aspect}</small>
      </div>
      <button class="project-more" data-more="${p.id}" aria-label="Меню проекта">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
      </button>
    </div>`).join("");
  $("#empty-home").classList.toggle("hidden", sorted.length > 0);
  $("#empty-home p").textContent = projects.length ? "Ничего не нашлось" : "Проектов пока нет";
  $("#empty-hint").textContent = projects.length ? "Попробуй другое название" : "Нажми «+» внизу, чтобы создать первый";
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
let quickStart = null;
function openNewProject(quick = null) {
  quickStart = quick;
  draft = { name: nextName(), aspect: settings.aspect, quality: settings.quality, fps: settings.fps, background: "#000000" };
  $("#np-name").value = draft.name;
  mountProjectForm($("#np-form"), { get: () => draft, set: (patch) => Object.assign(draft, patch), frameSize, buzz });
  $("#sheet-new").classList.remove("hidden");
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
  const q = quickStart; quickStart = null;
  if (q === "subs") setTimeout(() => addText("subs"), 350);
  else if (q) setTimeout(() => openAddPanel(q), 350);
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
    const yes = await dialog({ title: "Удалить проект?", text: `«${p.name}» удалится без возможности вернуть.`, ok: "Удалить", danger: true });
    if (yes) { projects = projects.filter((x) => x.id !== p.id); saveProjects(); renderHome(); gcMedia(); toast("Проект удалён"); }
  }
}

/* ---------- dialog ---------- */
let dialogResolve = null;
function dialog({ title, text = "", input = null, ok = "OK", danger = false }) {
  $("#dlg-ok").classList.toggle("danger-btn", danger);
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
  if (more) { buzz(); if (selecting) return toggleSel(more.dataset.more); return openActions(more.dataset.more); }
  const card = e.target.closest(".project[data-id]");
  if (card) {
    if (Date.now() - longPressAt < 600) return;           // the click that ends a long press
    buzz();
    if (selecting) return toggleSel(card.dataset.id);
    return openEditor(card.dataset.id);
  }
  if (!e.target.closest("#plus-menu, .nav-plus")) $("#plus-menu").classList.add("hidden");
  if (!e.target.closest("#sort-menu, .sort-btn")) $("#sort-menu").classList.add("hidden");
  const plus = e.target.closest("[data-plus]");
  if (plus) { buzz(); $("#plus-menu").classList.add("hidden"); if (plus.dataset.plus === "xml") return toast("Импорт пресетов Alight Motion скоро"); return openNewProject(plus.dataset.plus === "new" ? null : plus.dataset.plus); }
  const sortBtn = e.target.closest("[data-sort]");
  if (sortBtn) { buzz(); homeSort = sortBtn.dataset.sort; store.set("eframe.homeSort", homeSort); $("#sort-menu").classList.add("hidden"); renderHome(); return; }
  const quick = e.target.closest("[data-quick]");
  if (quick) { buzz(); return openNewProject(quick.dataset.quick); }

  const el = e.target.closest("[data-action]");
  if (!el) return;
  buzz();
  const a = el.dataset.action;
  if (a === "new-project") openNewProject();
  if (a === "sel-cancel") setSelecting(false);
  if (a === "sel-delete") deleteSelected();
  if (a === "pa-select") { $("#sheet-actions").classList.add("hidden"); selected.add(actionId); setSelecting(true); }
  if (a === "plus-menu") $("#plus-menu").classList.toggle("hidden");
  if (a === "home-sort") $("#sort-menu").classList.toggle("hidden");
  if (a === "home-search") { $("#search-row").classList.remove("hidden"); $("#home-search").focus(); }
  if (a === "home-search-close") { $("#search-row").classList.add("hidden"); $("#home-search").value = ""; homeQuery = ""; renderHome(); }
  if (a === "nav-home") $("#proj-scroll").scrollTo({ top: 0, behavior: "smooth" });
  else if (a === "close-sheet") $("#sheet-new").classList.add("hidden");
  else if (a === "create-project") createProject();
  else if (a === "open-settings") { renderSettings(); go("settings"); }
  else if (a === "back") back();
  else if (a === "soon") toast(el.dataset.soon || "Скоро");
  else if (["add-menu", "overlay", "add-3d", "subtitles", "add-text", "adjust", "project-settings", "music", "filters", "anim", "undo", "redo", "to-start", "to-end", "keyframe", "fullscreen"].includes(a)) mainAction(a);
  else if (a === "clear-name") { $("#np-name").value = ""; $("#np-name").focus(); }
  else if (a === "close-project-settings") $("#sheet-project").classList.add("hidden");
  else if (a === "play") togglePlay();
  else if (a === "open-export") openExport(currentProject());
  else if (a === "close-export") $("#sheet-export").classList.add("hidden");
  else if (a === "render") startRender();
  else if (a === "close-slider") closeSliderSheet();
  else if (a.startsWith("pa-")) projectAction(a.slice(3));
  else if (a === "wipe") {
    if (!projects.length) return toast("Проектов нет");
    const yes = await dialog({ title: "Удалить все проекты?", text: `Будет удалено проектов: ${projects.length}. Вернуть нельзя.`, ok: "Удалить", danger: true });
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
  StatusBar?.setBackgroundColor({ color: "#0A0B0D" }).catch(() => {});
  StatusBar?.setStyle({ style: "DARK" }).catch(() => {});
  const api = { save: saveProject, toast, buzz, dialog, uid, frameSize, seg: renderSeg, settings: () => settings, aspects: ASPECTS, isCustomAspect };
  initEditor(api);
  initExport(api);

  $("#screen-home").classList.add("no-enter");   // the first screen appears at once after the launch logo (no fade/slide)
  renderHome();
  show("home");
  document.documentElement.dataset.homeReady = "1";   // the Android launch screen waits for this (MainActivity)
  const intro = $("#intro");
  // In the app the logo already draws itself in the native splash (MainActivity); the web copy is for the browser.
  if (!settings.intro || isNative) { intro.remove(); return; }
  const tap = () => { if (settings.haptics && navigator.vibrate) navigator.vibrate(12); };
  playSplash(intro, { haptic: tap }).catch(() => {}).finally(() => intro.remove());
}
start();

$("#home-search").addEventListener("input", (e) => { homeQuery = e.target.value; renderHome(); });

/* press = card comes toward the finger; hold = select several */
let longPressAt = 0, pressTimer = 0, pressCard = null, pressX = 0, pressY = 0;
const grid = $("#project-grid");
function endPress() { clearTimeout(pressTimer); pressCard?.classList.remove("pressed"); pressCard = null; }
grid.addEventListener("pointerdown", (e) => {
  const card = e.target.closest(".project[data-id]");
  if (!card) return;
  pressCard = card; pressX = e.clientX; pressY = e.clientY;
  card.classList.add("pressed");
  pressTimer = setTimeout(() => {
    longPressAt = Date.now();
    navigator.vibrate?.(30);
    card.classList.remove("pressed");
    if (!selecting) { selected.clear(); setSelecting(true); }
    selected.add(card.dataset.id); updateSel();
    pressCard = null;
  }, 450);
});
grid.addEventListener("pointermove", (e) => { if (pressCard && Math.hypot(e.clientX - pressX, e.clientY - pressY) > 10) endPress(); });
["pointerup", "pointercancel", "pointerleave"].forEach((t) => grid.addEventListener(t, endPress));
$("#proj-scroll").addEventListener("scroll", endPress, { passive: true });
grid.addEventListener("contextmenu", (e) => e.preventDefault());
