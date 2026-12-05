/* Eframe: launch intro, project list, new-project settings, editor, export, app settings. */
import { docHtml } from "./docs.js";
import { initEditor, openEditor as showEditor, closeEditor, togglePlay, closeSliderSheet, currentProject, mainAction, editorBack, openAddPanel, addText, openAutoCut, openSubsStart, openSlots, mineData, mineDelete, shareMine, openMineFile } from "./editor.js";
import { projectDuration } from "./timeline.js";
import { initExport, openExport, startRender } from "./export.js";
import { deleteMedia, forgetMedia, importFile } from "./media.js";
import { parseAlight } from "./amimport.js";
import { lutLibrary } from "./luts.js";
import { App, StatusBar, isNative, Gallery, Share } from "./native.js";
import { mountProjectForm } from "./projectform.js";
import { playSplash } from "./splash.js";

const VERSION = "0.21.32";
window.EFRAME_VERSION = VERSION;   // shown in the playback report (editor.js)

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
  t.classList.toggle("low", navStack[navStack.length - 1] === "home");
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
  for (let i = projects.length + 1; ; i++) if (!used.has(`Проект ${i}`)) return `Проект ${i}`;
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- navigation (with Android back button) ---------- */
const navStack = ["home"];
function show(screen) {
  for (const s of ["home", "editor", "settings", "doc", "mine", "exports"]) {
    const el = $(`#screen-${s}`);
    el.classList.toggle("hidden", s !== screen);
    if (s !== screen) el.classList.remove("no-enter");   // safe only while hidden: removing it on screen restarts the animation
  }
}
/* tabs: Проекты · Экспорты · Мои · Настройки share one dock; switching = cross-fade + a short slide towards the tapped side */
const TABS = ["home", "exports", "mine", "settings"];
let tabRun = null;
function syncDock(top = navStack[navStack.length - 1]) {
  const d = $("#dock"); if (!d) return;
  d.classList.toggle("off", !TABS.includes(top));
  d.querySelectorAll("[data-tab-nav]").forEach((b) => b.classList.toggle("on", b.dataset.tabNav === top));
}
function tabTo(name) {
  const from = navStack[navStack.length - 1];
  if (from === name || !TABS.includes(from)) { if (!TABS.includes(from)) { navStack.splice(0, navStack.length, ...(name === "home" ? ["home"] : ["home", name])); show(name); syncDock(); } return; }
  tabRun?.();
  navStack.splice(0, navStack.length, ...(name === "home" ? ["home"] : ["home", name]));
  if (name === "home") renderHome();
  syncDock();
  const a = $(`#screen-${from}`), b = $(`#screen-${name}`), dir = TABS.indexOf(name) > TABS.indexOf(from) ? 1 : -1;
  for (const s of ["home", "editor", "settings", "doc", "mine", "exports"]) if (s !== from && s !== name) $(`#screen-${s}`).classList.add("hidden");
  b.classList.add("no-enter"); a.classList.remove("hidden"); b.classList.remove("hidden");
  a.style.zIndex = 1; b.style.zIndex = 2;
  const o = { duration: 230, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" };
  const an = [
    a.animate([{ opacity: 1, transform: "translateX(0)" }, { opacity: 0, transform: `translateX(${-dir * 28}px)` }], { ...o, duration: 170 }),
    b.animate([{ opacity: 0, transform: `translateX(${dir * 36}px)` }, { opacity: 1, transform: "translateX(0)" }], o),
  ];
  let done = false;
  const end = () => { if (done) return; done = true; an.forEach((x) => x.cancel()); a.style.zIndex = b.style.zIndex = ""; a.classList.add("hidden"); if (tabRun === end) tabRun = null; };
  tabRun = end;
  an[1].finished.then(end, () => {});
}
function go(screen) {
  if (TABS.includes(screen) && TABS.includes(navStack[navStack.length - 1])) return tabTo(screen);
  syncDock(screen);
  const from = navStack[navStack.length - 1];
  navStack.push(screen);
  pushAnim(from, screen, false);
}
function back() {
  if (!$("#render").classList.contains("hidden")) return; // a render is running or showing its result
  if (!$("#dialog").classList.contains("hidden")) return closeDialog(false);
  if (selecting && navStack[navStack.length - 1] !== "editor") return setSelecting(false);
  if (navStack[navStack.length - 1] === "editor" && !document.querySelector(".sheet-backdrop:not(.hidden)") && editorBack()) return;
  if (!$("#sheet-slider").classList.contains("hidden")) return closeSliderSheet();
  const openSheet = document.querySelector(".sheet-backdrop:not(.hidden)");
  if (openSheet) return openSheet.classList.add("hidden");
  if (!$("#plus-menu").classList.contains("hidden")) { $("#screen-home").classList.remove("plus-open"); return $("#plus-menu").classList.add("hidden"); }
  if (navStack.length === 2 && TABS.includes(navStack[1])) return tabTo("home");   // a tab: back = Проекты
  if (navStack.length > 1) return popScreen();
  App?.exitApp();
}
function popScreen(fromX = 0) {
  const leaving = navStack.pop();
  const top = navStack[navStack.length - 1];
  if (top === "home") renderHome();
  syncDock(top);
  pushAnim(top, leaving, true, fromX, () => { if (leaving === "editor" && navStack[navStack.length - 1] !== "editor") closeEditor(); });
}

/* Telegram-style push: the new screen slides in from the right, the one below shifts 25 % left and dims.
   Only transform/opacity change (GPU), every run cancels the previous one, so taps never wait. */
const PUSH_MS = 260, EASE = "cubic-bezier(.2,.8,.2,1)";
let pushRun = null;
function pushAnim(under, over, reverse, fromX = 0, done) {
  pushRun?.finish();
  const a = $(`#screen-${under}`), b = $(`#screen-${over}`), dim = $("#nav-dim");
  for (const s of ["home", "editor", "settings", "doc", "mine", "exports"]) if (s !== under && s !== over) $(`#screen-${s}`).classList.add("hidden");
  a.classList.remove("hidden"); b.classList.remove("hidden");
  a.style.zIndex = 1; dim.style.zIndex = 2; b.style.zIndex = 3; dim.hidden = false;
  const w = innerWidth, x0 = reverse ? fromX : w, x1 = reverse ? w : 0;
  const k0 = x0 / w, k1 = x1 / w;   // 1 = new screen fully out
  const opts = { duration: PUSH_MS * (reverse ? Math.max(.4, 1 - k0) : 1), easing: EASE, fill: "both" };
  const anims = [
    b.animate([{ transform: `translateX(${x0}px)` }, { transform: `translateX(${x1}px)` }], opts),
    a.animate([{ transform: `translateX(${-(1 - k0) * w * .25}px)` }, { transform: `translateX(${-(1 - k1) * w * .25}px)` }], opts),
    dim.animate([{ opacity: (1 - k0) * .45 }, { opacity: (1 - k1) * .45 }], opts),
  ];
  let cleaned = false;
  const cleanup = () => {   // synchronous, so a new transition never races an old one
    if (cleaned) return;
    cleaned = true;
    anims.forEach((x) => x.cancel());
    a.style.zIndex = b.style.zIndex = dim.style.zIndex = ""; dim.hidden = true;
    (reverse ? b : a).classList.add("hidden");
    if (pushRun === run) pushRun = null;
    done?.();
  };
  const run = { finish: cleanup };
  pushRun = run;
  anims[0].finished.then(cleanup, () => {});
}

/* swipe from the left edge = back, the screen follows the finger */
(() => {
  let drag = null, snapping = false;
  document.addEventListener("pointerdown", (e) => {
    if (navStack.length < 2 || (navStack.length === 2 && TABS.includes(navStack[1])) || e.clientX > 22 || pushRun || snapping || document.querySelector(".sheet-backdrop:not(.hidden)") || !$("#dialog").classList.contains("hidden")) return;
    if (!$("#render").classList.contains("hidden") || e.target.closest("#stage, .stage, .tf-pad, .tf-panel, .dial, .curve-panel, .tl-scroll, .add-panel, .obj-panel")) return;
    drag = { x: e.clientX, t: performance.now(), dx: 0, on: false, id: e.pointerId };
  }, true);
  document.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = Math.max(0, e.clientX - drag.x);
    if (!drag.on && dx > 10) {
      drag.on = true;
      const top = navStack[navStack.length - 1], under = navStack[navStack.length - 2];
      drag.a = $(`#screen-${under}`); drag.b = $(`#screen-${top}`);
      drag.a.classList.remove("hidden"); drag.a.style.zIndex = 1; $("#nav-dim").hidden = false; $("#nav-dim").style.zIndex = 2; drag.b.style.zIndex = 3;
    }
    if (!drag.on) return;
    e.preventDefault();
    drag.dx = dx; drag.v = dx / Math.max(1, performance.now() - drag.t);
    const w = innerWidth, k = Math.min(1, dx / w);
    drag.b.style.transform = `translateX(${dx}px)`;
    drag.a.style.transform = `translateX(${-(1 - k) * w * .25}px)`;
    $("#nav-dim").style.opacity = (1 - k) * .45;
  }, { capture: true, passive: false });
  const end = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.on) return;
    const w = innerWidth, k = d.dx / w;
    d.b.style.transform = d.a.style.transform = $("#nav-dim").style.opacity = "";
    if (k > .35 || d.v > .6) { popScreen(d.dx); return; }   // closeEditor() now also closes drawing / transform / curves
    const a = d.a, b = d.b, dim = $("#nav-dim"), o = { duration: 200, easing: EASE };   // not far enough: snap back
    b.animate([{ transform: `translateX(${d.dx}px)` }, { transform: "translateX(0)" }], o);
    a.animate([{ transform: `translateX(${-(1 - k) * w * .25}px)` }, { transform: `translateX(${-w * .25}px)` }], o);
    snapping = true;   // no new swipe or push may start until the snap-back has cleaned up (bug hunt #5)
    dim.animate([{ opacity: (1 - k) * .45 }, { opacity: .45 }], o).finished.then(() => {
      snapping = false;
      if (pushRun) return;
      a.classList.add("hidden"); a.style.zIndex = b.style.zIndex = dim.style.zIndex = ""; dim.hidden = true;
    });
  };
  document.addEventListener("pointerup", end, true);
  document.addEventListener("pointercancel", end, true);
})();

/* ---------- home ---------- */
function thumbFrame(p) {
  const a = aspectOf(p.aspect);
  const thumb = p.clips?.[0]?.thumb || p.layers?.find((l) => l.thumb)?.thumb;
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
  const before = new Map([...grid.children].map((c) => [c.dataset.id, c.getBoundingClientRect()]));
  const firstPaint = !grid.dataset.painted; grid.dataset.painted = "1";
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
  if (!firstPaint) flipGrid(grid, before);
  $("#empty-home").classList.toggle("hidden", sorted.length > 0);
  $("#empty-home p").textContent = projects.length ? "Ничего не нашлось" : "Проектов пока нет";
}

/* cards glide to their new places (sort, delete, duplicate, search); new ones fade in */
function flipGrid(grid, before) {
  let n = 0;
  for (const c of grid.children) {
    const old = before.get(c.dataset.id), now = c.getBoundingClientRect();
    if (old) {
      const dx = old.left - now.left, dy = old.top - now.top;
      if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
    } else {
      c.animate([{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 260, delay: Math.min(n++, 6) * 30, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
    }
  }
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
/* «Импорт видео» (owner 2026-12-05: «импорт — открывать сразу галерею»): no project form, default settings, the gallery at once */
function quickProject(quick) {
  quickStart = quick;
  draft = { name: nextName(), aspect: settings.aspect, quality: settings.quality, fps: settings.fps, background: "#000000" };
  $("#np-name").value = draft.name;
  createProject();
}
function openNewProject(quick = null) {
  quickStart = quick;
  draft = { name: nextName(), aspect: settings.aspect, quality: settings.quality, fps: settings.fps, background: "#000000" };
  $("#np-name").value = draft.name;
  mountProjectForm($("#np-form"), { get: () => draft, set: (patch) => Object.assign(draft, patch), frameSize, buzz });
  // build first, slide up on the next frame: doing both in one frame made the opening stutter (owner: "паузы и задержки")
  requestAnimationFrame(() => requestAnimationFrame(() => openSheetSmooth($("#sheet-new"))));
}

/* The new-project window: rises a short way while fading in (a full-height slide of this heavy window stuttered on
   the owner's phone), then its parts appear one after another. Only opacity/transform, all on the GPU. */
function openSheetSmooth(back) {
  const sheet = back.querySelector(".sheet");
  sheet.style.transition = "none";
  back.classList.remove("hidden");
  const ease = "cubic-bezier(.2,.9,.25,1)";
  sheet.animate([{ transform: "translateY(64px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 340, easing: ease });
  const parts = [...sheet.querySelectorAll(":scope > h2, :scope > .pf-name, .pf-frame, .pf-row, :scope > .pf-actions")];
  parts.forEach((el, i) => el.animate([{ transform: "translateY(12px)", opacity: 0 }, { transform: "none", opacity: 1 }],
    { duration: 300, delay: 60 + Math.min(i, 10) * 28, easing: ease, fill: "backwards" }));
  setTimeout(() => { sheet.style.transition = ""; }, 400);
}

function createProject() {
  document.activeElement?.blur?.();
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
  if (q === "subs") setTimeout(() => openSubsStart(), 350);
  else if (q === "cut") setTimeout(() => openAutoCut(), 350);
  else if (q) setTimeout(() => openAddPanel(q), 350);
}

/* ---------- Импорт XML (Alight Motion preset -> project with slots; amimport.js reads it as data only) ---------- */
function slotCard(slot, i) {   // a placeholder picture in the slot's shape until the user puts his own file there
  const k = Math.min(1, 720 / Math.max(slot.w, slot.h)), w = Math.max(64, Math.round(slot.w * k)), h = Math.max(64, Math.round(slot.h * k));
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d");
  x.fillStyle = "#1c1e26"; x.fillRect(0, 0, w, h); x.strokeStyle = "#5c6070"; x.setLineDash([14, 10]); x.lineWidth = 4; x.strokeRect(10, 10, w - 20, h - 20);
  x.fillStyle = "#c9c3b6"; x.textAlign = "center"; x.font = `600 ${Math.round(w / 9)}px Roboto, sans-serif`;
  x.fillText(`${slot.kind === "video" ? "Видео" : "Фото"} ${i + 1}`, w / 2, h / 2); x.font = `${Math.round(w / 16)}px Roboto, sans-serif`; x.fillStyle = "#8f95a3"; x.fillText("вставь своё", w / 2, h / 2 + w / 9);
  return new Promise((res) => c.toBlob((b) => res(new File([b], `slot-${i + 1}.png`, { type: "image/png" })), "image/png"));
}
function importXml() {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".xml,text/xml,application/xml,*/*";
  inp.onchange = async () => {
    const f = inp.files?.[0]; if (!f) return;
    if (f.size > 2 * 1024 * 1024) return toast("Файл слишком большой для пресета");
    let r; try { r = parseAlight(await f.text()); } catch (err) { return toast(String(err?.message || err).slice(0, 90)); }
    toast("Переношу пресет…");
    const ratio = r.width / r.height, best = ASPECTS.reduce((a, b) => (Math.abs(b.w / b.h - ratio) < Math.abs(a.w / a.h - ratio) ? b : a));
    const g = (a, b) => (b ? g(b, a % b) : a), d = g(r.width, r.height);
    const aspect = Math.abs(best.w / best.h - ratio) < 0.01 ? best.id : `${r.width / d}:${r.height / d}`;
    const fps = FPS.includes(r.fps) ? r.fps : 30, { width, height } = frameSize(aspect, settings.quality);
    const media = {};
    try { for (const [i, s] of r.slots.entries()) { const id = uid(); media[s.key] = { id, info: await importFile(await slotCard(s, i), id) }; } }
    catch (err) { console.error(err); return toast("Не получилось подготовить слоты"); }
    const layers = r.layers.map((l) => { const m = media[l.slot]; if (!m) return { ...l, id: uid() }; return { ...l, id: uid(), mediaId: m.id, kind: "image", w: m.info.width, h: m.info.height, thumb: m.info.thumb, srcDuration: m.info.srcDuration }; });
    const now = Date.now();
    const p = { id: uid(), name: r.name || nextName(), aspect, quality: settings.quality, fps, width, height, background: r.background, duration: r.duration,
      layers, slots: r.slots.map((s) => ({ key: s.key, kind: s.kind })), createdAt: now, updatedAt: now };
    projects.push(p); saveProjects(); renderHome(); openEditor(p.id);
    setTimeout(() => { openSlots(); if (r.skipped.length) toast(`Не перенеслось: ${r.skipped.slice(0, 4).join(", ")}`); }, 450);
  };
  inp.click();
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
function dialog({ title, text = "", input = null, ok = "OK", danger = false, single = false }) {
  $("#dlg-cancel").classList.toggle("hidden", single);   // single = one OK button (info windows)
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
  document.activeElement?.blur?.();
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
  const used = new Set(projects.flatMap((p) => [...(p.clips || []), ...(p.layers || [])].flatMap((c) => [c.mediaId, c.rev?.mediaId, c.revCache?.id, c.revCache?.src, c.adjust?.cube?.id]).filter(Boolean)));
  for (const x of lutLibrary()) used.add(x.id);   // the LUT list keeps its files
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
  for (const key of ["haptics", "safeGrid"]) {
    const box = document.querySelector(`input[data-setting="${key}"]`);
    box.checked = !!settings[key];
    box.onchange = () => { settings[key] = box.checked; saveSettings(); buzz(); };
  }
  $("#settings-count").textContent = projects.length;
  $("#app-version").textContent = VERSION;
  $("#app-version2").textContent = VERSION;
  navigator.storage?.estimate?.().then((e) => { const mb = (e.usage || 0) / 1048576; $("#settings-space").textContent = mb >= 1024 ? `${(mb / 1024).toFixed(1)} ГБ` : `${Math.round(mb)} МБ`; }).catch(() => { $("#settings-space").textContent = "—"; });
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
  if (!e.target.closest("#plus-menu, .nav-plus")) { $("#plus-menu").classList.add("hidden"); $("#screen-home").classList.remove("plus-open"); }
  if (!e.target.closest("#sort-menu, .sort-btn")) $("#sort-menu").classList.add("hidden");
  const plus = e.target.closest("[data-plus]");
  if (plus) { buzz(); $("#plus-menu").classList.add("hidden"); $("#screen-home").classList.remove("plus-open"); if (plus.dataset.plus === "xml") return importXml(); if (plus.dataset.plus === "media") return quickProject("media"); return openNewProject(plus.dataset.plus === "new" ? null : plus.dataset.plus); }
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
  if (a === "plus-menu") { if (navStack[navStack.length - 1] !== "home") tabTo("home"); $("#plus-menu").classList.toggle("hidden"); }
  $("#screen-home").classList.toggle("plus-open", !$("#plus-menu").classList.contains("hidden"));
  if (a === "home-sort") $("#sort-menu").classList.toggle("hidden");
  if (a === "home-search") { $("#search-row").classList.remove("hidden"); $("#home-search").focus(); }
  if (a === "home-search-close") { $("#search-row").classList.add("hidden"); $("#home-search").value = ""; homeQuery = ""; renderHome(); }
  if (a === "nav-home") { if (navStack[navStack.length - 1] === "home") $("#proj-scroll").scrollTo({ top: 0, behavior: "smooth" }); else tabTo("home"); }
  else if (a === "close-sheet") $("#sheet-new").classList.add("hidden");
  else if (a === "create-project") createProject();
  else if (a === "open-settings") { renderSettings(); go("settings"); }
  else if (a === "open-exports") { renderExports(); go("exports"); }
  else if (a === "ex-open") openExport_(el.dataset.i);
  else if (a === "ex-close") closeExPlayer();
  else if (a === "ex-share") shareEx();
  else if (a === "open-mine") { renderMine(); go("mine"); }
  else if (a === "mine-share") shareMine();
  else if (a === "mine-load") openMineFile();
  else if (a === "mine-del") { mineDelete(el.dataset.kind, Number(el.dataset.i)); renderMine(); }
  else if (a === "open-doc") { const d = docHtml(el.dataset.doc); if (d) { $("#doc-title").textContent = d.title; $("#doc-body").innerHTML = d.html; $("#doc-body").scrollTop = 0; go("doc"); } }
  else if (a === "back") back();
  else if (a === "soon") toast(el.dataset.soon || "Скоро");
  else if (["add-menu", "overlay", "add-3d", "subtitles", "add-text", "adjust", "project-settings", "music", "filters", "anim", "undo", "redo", "to-start", "to-end", "keyframe", "fullscreen", "curves-sheet"].includes(a)) mainAction(a);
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
$("#home-search").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });

/* press = card comes toward the finger; hold = select several */
let longPressAt = 0, pressTimer = 0, pressCard = null, pressX = 0, pressY = 0;
const grid = $("#project-grid");
let liftTimer = 0;
function endPress() { clearTimeout(pressTimer); clearTimeout(liftTimer); pressCard?.classList.remove("pressed"); pressCard = null; }
grid.addEventListener("pointerdown", (e) => {
  const card = e.target.closest(".project[data-id]");
  if (!card) return;
  pressCard = card; pressX = e.clientX; pressY = e.clientY;
  liftTimer = setTimeout(() => pressCard === card && card.classList.add("pressed"), 90);
  pressTimer = setTimeout(() => {
    longPressAt = Date.now();
    navigator.vibrate?.(30);
    card.classList.remove("pressed");
    if (!selecting) { selected.clear(); setSelecting(true); }
    selected.add(card.dataset.id); updateSel();
    pressCard = null;
  }, 450);
});
grid.addEventListener("pointermove", (e) => { if (pressCard && Math.hypot(e.clientX - pressX, e.clientY - pressY) > 6) endPress(); });
["pointerup", "pointercancel", "pointerleave"].forEach((t) => grid.addEventListener(t, endPress));
$("#proj-scroll").addEventListener("scroll", endPress, { passive: true });
grid.addEventListener("contextmenu", (e) => e.preventDefault());

/* drag a bottom window down by its top part to close it (Telegram) */
document.addEventListener("pointerdown", (e) => {
  const sheet = e.target.closest(".sheet-backdrop:not(.hidden) .sheet");
  if (!sheet || e.target.closest("input, button:not(.sheet-grip), .pf-frames, .pf-menu, .pages, .range, .dial")) return;
  if (e.clientY - sheet.getBoundingClientRect().top > 64 || sheet.scrollTop > 0) return;
  let y0 = e.clientY, on = false, dy = 0;
  const id = e.pointerId, trail = [];   // recent finger positions: the release speed, not the average
  const move = (ev) => {
    if (ev.pointerId !== id) return;
    if (!on) { if (ev.clientY - y0 < 4) return; on = true; y0 = ev.clientY; sheet.classList.add("dragging"); }   // starts from here: no 4 px jump
    const raw = ev.clientY - y0;
    dy = raw >= 0 ? raw : raw * 0.2;   // pulled up: rubber-band resistance instead of a dead stop
    sheet.style.transform = `translateY(${dy}px)`;
    trail.push([performance.now(), ev.clientY]); while (trail.length > 2 && trail[trail.length - 1][0] - trail[0][0] > 90) trail.shift();
  };
  const up = (ev) => {
    if (ev.pointerId !== id) return;
    removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    sheet.classList.remove("dragging"); sheet.style.transform = "";
    const [a, b] = [trail[0], trail[trail.length - 1]];
    const v = a && b && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;   // px per ms at the moment of release
    if (dy > sheet.offsetHeight * .25 || (dy > 30 && v > .5)) {   // close exactly the window that was dragged (bug hunt #6)
      const backdrop = sheet.closest(".sheet-backdrop");
      if (backdrop.id === "sheet-slider") closeSliderSheet(); else backdrop.classList.add("hidden");
    }
  };
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
});

/* keyboard: when it opens or closes the page resizes; glide the open window to its new place instead of jumping */
(() => {
  let h = innerHeight;
  addEventListener("resize", () => {
    const dh = innerHeight - h; h = innerHeight;
    if (!dh) return;
    for (const el of document.querySelectorAll(".sheet-backdrop:not(.hidden) .sheet, .dialog-backdrop:not(.hidden) .dialog")) {
      el.animate([{ transform: `translateY(${-dh}px)` }, { transform: "translateY(0)" }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  });
})();

/* every element that appears (search row, menus inside panels, empty state, editor panels...) fades and rises in,
   instead of popping in one frame (owner: smoothness on absolutely every element) */
(() => {
  const SKIP = ".screen, .sheet-backdrop, .dialog-backdrop, .plus-menu, .sort-menu, .nav-dim, #intro, #render, .toast, .obj-panel, .tf-panel, .add-panel, .curve-panel, .pf-menu";
  const appear = [{ opacity: 0, transform: "translateY(6px) scale(.98)" }, { opacity: 1, transform: "none" }];
  new MutationObserver((list) => {
    for (const m of list) {
      const el = m.target;
      if (!(el instanceof HTMLElement) || el.classList.contains("hidden") || !(m.oldValue || "").split(" ").includes("hidden")) continue;
      if (el.matches(SKIP) || el.closest(".sheet-backdrop.hidden")) continue;
      el.animate(appear, { duration: 200, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
})();

/* «Мои» (owner 2026-12-05): saved effects, transitions, blur templates and text styles in one place; names are user text -> escaped */
function renderMine() {
  const d = mineData(), esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const DEL = '<svg viewBox="0 0 24 24"><path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>';
  const part = (k, title, list, how) => `<h3>${title} <small>${list.length}</small></h3><div class="card">${list.length
    ? list.map((n, i) => `<div class="row mine-row"><span>${esc(n)}</span><button class="icon-btn mine-del" data-action="mine-del" data-kind="${k}" data-i="${i}" aria-label="Удалить">${DEL}</button></div>`).join("")
    : `<div class="row mine-empty"><span>${how}</span></div>`}</div>`;
  $("#mine-body").innerHTML = `<div class="mine-acts"><button class="mine-btn" data-action="mine-share">Поделиться файлом</button><button class="mine-btn ghost" data-action="mine-load">Загрузить .eframe</button></div>`
    + part("fx", "Эффекты", d.fx, "Сохрани стопку в окне Эффекты → •••")
    + part("tr", "Переходы", d.tr, "Сохрани переход в окне Переходы → ★")
    + part("blur", "Моушн-блюр", d.blur, "Сохрани схему в окне Моушн-блюр")
    + part("text", "Стили текста", d.text, "Сохрани стиль в окне Стиль текста");
}

/* «Экспорты» (owner 2026-12-05 «Проекты > Экспорты > + ...»): the finished videos = the gallery album «Eframe» export.js saves to.
   Tap = watch here, «Поделиться» = TikTok/Telegram via the share sheet. Nothing is deleted from here (the gallery owns the files). */
let exItems = [], exCur = null;
async function renderExports() {
  const box = $("#ex-body");
  if (!isNative || !Gallery) { box.innerHTML = '<p class="ex-empty">Готовые видео появятся здесь в приложении на телефоне.</p>'; return; }
  box.innerHTML = '<p class="ex-empty">Загружаю…</p>';
  try { exItems = ((await Gallery.list({ kind: "visual", limit: 60, bucket: "Eframe" })).items || []).filter((x) => x.type === "video"); }
  catch { exItems = []; }
  if (!exItems.length) { box.innerHTML = '<p class="ex-empty">Пока пусто. Нажми «Экспорт» в проекте — видео появится здесь.</p>'; return; }
  const fmt = (d) => `${Math.floor(d / 60)}:${String(Math.round(d % 60)).padStart(2, "0")}`;
  const day = (s) => new Date(s * 1000).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  box.innerHTML = `<div class="ex-grid">${exItems.map((x, i) => `<button class="ex-card" data-action="ex-open" data-i="${i}"><img alt="" data-exid="${x.id}"><b>${fmt(x.duration || 0)}</b><span>${day(x.date)}</span></button>`).join("")}</div>`;
  try {
    const { paths } = await Gallery.thumbs({ items: exItems.slice(0, 60).map((x) => ({ id: x.id, type: x.type })) });
    for (const [id, pth] of Object.entries(paths || {})) { const im = box.querySelector(`img[data-exid="${id}"]`); if (im) im.src = window.Capacitor?.convertFileSrc?.(pth) || pth; }
  } catch { /* no thumbs: cards stay dark */ }
}
async function openExport_(i) {
  const x = exItems[Number(i)]; if (!x) return;
  try {
    const { path } = await Gallery.copy({ uri: x.uri, name: x.name || "eframe.mp4" });
    exCur = path;
    const v = $("#ex-video"); v.src = window.Capacitor?.convertFileSrc?.(path) || path;
    $("#ex-player").classList.remove("hidden"); v.play().catch(() => {});
  } catch { toast("Не открылось видео"); }
}
function closeExPlayer() { const v = $("#ex-video"); v.pause(); v.removeAttribute("src"); v.load(); $("#ex-player").classList.add("hidden"); }
async function shareEx() { if (!exCur) return; try { await Share.share({ title: "Eframe", files: [exCur.startsWith("file:") ? exCur : "file://" + exCur] }); } catch { /* closed */ } }
