/* Eraj — stage 1: launch intro, project list, new-project settings, editor shell, app settings. */
"use strict";

const VERSION = "0.1.0";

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
const aspectOf = (id) => ASPECTS.find((a) => a.id === id) || ASPECTS[0];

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
  if (!$("#dialog").classList.contains("hidden")) return closeDialog(false);
  const openSheet = document.querySelector(".sheet-backdrop:not(.hidden)");
  if (openSheet) return openSheet.classList.add("hidden");
  if (navStack.length > 1) {
    navStack.pop();
    const top = navStack[navStack.length - 1];
    if (top === "home") renderHome();
    show(top);
    return;
  }
  const App = window.Capacitor?.Plugins?.App;
  if (App) App.exitApp();
}

/* ---------- home ---------- */
function thumbFrame(p) {
  const a = aspectOf(p.aspect);
  const max = 104;
  const scale = max / Math.max(a.w, a.h);
  return `<div class="thumb-frame" style="width:${a.w * scale}px;height:${a.h * scale}px;background:${p.background}"></div>`;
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
        <small>${p.aspect} · ${fmtDate(p.updatedAt)}</small>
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
    if (yes) { projects = projects.filter((x) => x.id !== p.id); saveProjects(); renderHome(); toast("Проект удалён"); }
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

/* ---------- editor shell ---------- */
let currentId = null;
function openEditor(id) {
  const p = projects.find((x) => x.id === id);
  if (!p) return;
  currentId = id;
  $("#editor-name").textContent = p.name;
  $("#editor-meta").textContent = `${p.width}×${p.height} · ${p.aspect}`;
  $("#fps-badge").textContent = `${p.fps} fps`;
  $("#timecode").textContent = "00:00:00";
  const stage = $("#stage");
  stage.style.background = p.background;
  stage.classList.toggle("no-grid", !settings.safeGrid);
  if (navStack[navStack.length - 1] !== "editor") go("editor");
  requestAnimationFrame(() => { fitStage(); drawRuler(p.fps); });
}

function fitStage() {
  const p = projects.find((x) => x.id === currentId);
  if (!p) return;
  const wrap = $(".stage-wrap");
  const availW = wrap.clientWidth - 28, availH = wrap.clientHeight - 28;
  const s = Math.min(availW / p.width, availH / p.height);
  const stage = $("#stage");
  stage.style.width = `${Math.floor(p.width * s)}px`;
  stage.style.height = `${Math.floor(p.height * s)}px`;
}

function drawRuler(fps) {
  // One second = 80px; the playhead sits at the centre, so time 0 starts there.
  const ruler = $("#ruler");
  const pxPerSec = 80, start = ruler.clientWidth / 2;
  const step = fps >= 60 ? 6 : fps >= 30 ? 5 : 4; // minor ticks per second
  let html = "";
  for (let sec = 0; start + sec * pxPerSec < ruler.clientWidth + pxPerSec; sec++) {
    const x = start + sec * pxPerSec;
    html += `<i class="major" style="left:${x}px"></i><em style="left:${x}px">${sec}s</em>`;
    for (let k = 1; k < step; k++) html += `<i style="left:${x + (k * pxPerSec) / step}px"></i>`;
  }
  ruler.innerHTML = html;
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
  else if (a.startsWith("pa-")) projectAction(a.slice(3));
  else if (a === "wipe") {
    if (!projects.length) return toast("Проектов нет");
    const yes = await dialog({ title: "Удалить все проекты?", text: `Будет удалено проектов: ${projects.length}. Вернуть нельзя.`, ok: "Удалить" });
    if (yes) { projects = []; saveProjects(); renderSettings(); renderHome(); toast("Все проекты удалены"); }
  }
});

// Tap on the dark area around a sheet closes it.
document.querySelectorAll(".sheet-backdrop").forEach((b) => b.addEventListener("click", (e) => { if (e.target === b) b.classList.add("hidden"); }));
$("#dlg-ok").onclick = () => closeDialog(true);
$("#dlg-cancel").onclick = () => closeDialog(false);
$("#dlg-input").addEventListener("keydown", (e) => { if (e.key === "Enter") closeDialog(true); });
$("#np-name").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
window.addEventListener("resize", () => { if (!$("#screen-editor").classList.contains("hidden")) { fitStage(); const p = projects.find((x) => x.id === currentId); if (p) drawRuler(p.fps); } });

/* ---------- start ---------- */
function start() {
  const cap = window.Capacitor?.Plugins;
  cap?.App?.addListener("backButton", back);
  cap?.StatusBar?.setBackgroundColor?.({ color: "#0b0b0f" }).catch(() => {});
  cap?.StatusBar?.setStyle?.({ style: "DARK" }).catch(() => {});

  renderHome();
  show("home");
  const intro = $("#intro");
  if (settings.intro) setTimeout(() => intro.classList.add("done"), 1250);
  else intro.classList.add("done");
  setTimeout(() => intro.remove(), 1700);
}
start();
