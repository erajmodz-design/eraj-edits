/* FlashMuz mini app. All text from servers goes in with textContent only (never innerHTML). */
"use strict";
const tg = window.Telegram?.WebApp;
const INIT = tg?.initData || "";
const $ = (s) => document.querySelector(s);
const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>',
  dl: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zM20 6v12L9.5 12z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M16 6h2v12h-2zM4 6v12l10.5-6z"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8z"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/></svg>',
};
const haptic = (k = "light") => { try { tg?.HapticFeedback?.impactOccurred(k); } catch (e) {} };
const okHaptic = () => { try { tg?.HapticFeedback?.notificationOccurred("success"); } catch (e) {} };
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

if (!INIT) {   // opened without Telegram's user data: nothing can load, say how to open it right
  document.addEventListener("DOMContentLoaded", () => {}, { once: true });
  setTimeout(() => { const d = document.createElement("div"); d.className = "noinit";
    d.innerHTML = "<b>Открой FlashMuz через кнопку «▶ Открыть»</b><span>слева от поля ввода в чате с ботом</span>";
    document.body.append(d); }, 0);
}
async function api(path, body, tries = 2) {
  const opt = { headers: { "X-Init-Data": INIT } };
  if (body !== undefined) {
    if (body instanceof Blob) { opt.method = "POST"; opt.body = body; }
    else { opt.method = "POST"; opt.body = JSON.stringify(body); opt.headers["Content-Type"] = "application/json"; }
  }
  let r;
  try { r = await fetch(path, opt); }
  catch (e) { if (tries > 0) { await new Promise((ok) => setTimeout(ok, 1200)); return api(path, body, tries - 1); } throw e; }
  if (r.status >= 500 && tries > 0) { await new Promise((ok) => setTimeout(ok, 1200)); return api(path, body, tries - 1); }
  if (r.status === 429) { toast("Слишком много действий подряд — подожди минуту"); throw new Error(429); }
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
function toast(text) {
  const t = $("#toast"); t.textContent = text; t.classList.add("on");
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), 2200);
}

/* ---------- covers: real picture, or a calm gradient made from the title ---------- */
function coverBg(el, t) {
  if (t.img) {
    const url = encodeURI(t.img); el.classList.add("img-wait");
    const im = new Image(); im.onload = () => { el.style.backgroundImage = `url("${url}")`; el.classList.remove("img-wait"); };
    im.onerror = () => { t.img = ""; coverBg(el, t); el.classList.remove("img-wait"); }; im.src = t.img; return;
  }
  let h = 0; for (const ch of t.title + t.artist) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pairs = [["#0284c7", "#052e1a"], ["#16a34a", "#0c1a24"], ["#0e7490", "#0b0f14"], ["#38bdf8", "#14532d"], ["#22c55e", "#0b2230"]];
  const [a, b] = pairs[h % pairs.length];
  el.style.backgroundImage = `linear-gradient(${135 + (h % 90)}deg, ${a}, ${b})`;
}

/* ---------- lists ---------- */
const queue = []; // the list the current track came from (for next / previous)
function rowsInto(box, tracks, emptyText) {
  box.textContent = "";
  if (!tracks.length) { const p = document.createElement("p"); p.className = "empty"; p.textContent = emptyText || "Пока пусто"; box.append(p); return; }
  addRows(box, tracks, tracks, 0);
}
function addRows(box, items, tracks, from) {   // tracks = the whole list (next / previous), items = rows to add
  items.forEach((t, j) => { const i = from + j;
    const row = $("#row-t").content.firstElementChild.cloneNode(true);
    row.style.animationDelay = `${Math.min(j, 10) * 35}ms`;
    coverBg(row.querySelector(".cov"), t);
    row.querySelector("b").textContent = t.title;
    row.querySelector("span").textContent = [t.artist, t.dur ? fmt(t.dur) : ""].filter(Boolean).join(" · ");
    row.querySelector(".pl").innerHTML = ICON.play;
    row.querySelector(".dl").innerHTML = ICON.dl;
    row.dataset.key = t.key;
    row.querySelector(".pl").onclick = (e) => { e.stopPropagation(); toggle(t, tracks); };
    row.querySelector(".dl").onclick = (e) => { e.stopPropagation(); download(t, row.querySelector(".dl")); };
    row.onclick = () => { if (cur?.key !== t.key) play(t, tracks); openPlayer(); };
    box.append(row);
  });
  markPlaying();
}
/* endless lists: near the bottom of Топ / Фонк / Для тебя the next page of fresh YouTube songs is added */
const sentinel = document.createElement("div"); sentinel.className = "more-load"; $("#home-list").after(sentinel);
const pageOf = {}; let loadingMore = false;
async function loadMore() {
  if (loadingMore || !["top", "phonk", "foryou"].includes(chip) || $("#home-main").classList.contains("hidden")) return;
  const name = chip, list = name === "foryou" ? forYou?.tracks : homeData?.[name];
  if (!list || !list.length) return;
  loadingMore = true; sentinel.classList.add("on");
  const page = pageOf[name] = (pageOf[name] ?? -1) + 1;
  try {
    const r = await api(`/api/more?list=${name === "phonk" ? "phonk" : "top"}&page=${page + (name === "foryou" ? 7 : 0)}`);
    if (chip === name) {
      const have = new Set(list.map((t) => t.key)), fresh = r.tracks.filter((t) => !have.has(t.key));
      const from = list.length; list.push(...fresh); addRows($("#home-list"), fresh, list, from);
    }
  } catch (e) {}
  loadingMore = false; sentinel.classList.remove("on");
  if (sentinel.getBoundingClientRect().top < innerHeight + 600) loadMore();   // still at the bottom: keep going
}
new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) loadMore(); }, { rootMargin: "600px" }).observe(sentinel);
function skeleton(box, n = 5) { box.textContent = ""; for (let i = 0; i < n; i++) { const d = document.createElement("div"); d.className = "skel"; box.append(d); } }
function cardsInto(box, tracks) {
  box.textContent = "";
  tracks.forEach((t, i) => {
    const c = document.createElement("div"); c.className = "card"; c.style.animationDelay = `${i * 50}ms`;
    const ci = document.createElement("div"); ci.className = "ci"; coverBg(ci, t);
    const p = document.createElement("button"); p.className = "play"; p.innerHTML = ICON.play; ci.append(p);
    const b = document.createElement("b"); b.textContent = t.title;
    const s = document.createElement("span"); s.textContent = t.artist;
    c.append(ci, b, s);
    c.onclick = () => { if (cur?.key !== t.key) play(t, tracks); openPlayer(); };
    p.onclick = (e) => { e.stopPropagation(); toggle(t, tracks); };
    box.append(c);
  });
}

/* ---------- player: 30-second preview ---------- */
const audio = new Audio(); audio.preload = "none";
// «Для тебя» learns from a track only after 10 seconds really played (owner 2026-12-03: an accidental tap must not count)
let heard = 0, heardSent = false, lastT = 0;
audio.addEventListener("timeupdate", () => {
  const d = audio.currentTime - lastT; lastT = audio.currentTime;
  if (d > 0 && d < 1.5) heard += d;
  if (!heardSent && heard >= 10 && cur && cur.src !== "shazam") { heardSent = true; api("/api/played", { key: cur.key }).catch(() => {}); }
});
let cur = null, list = [], startAt = 0, favSet = new Set();
let LEN = 30;   // Free: 30-second listening; PRO: the whole track (the server sends PRO the full file)
const isPro = () => !!(me && me.pro);
function play(t, from) {
  haptic();
  cur = t; list = from || [t]; heard = 0; heardSent = false;
  audio.src = t.preview || `/api/preview/${encodeURIComponent(t.key)}?init=${encodeURIComponent(INIT)}`;
  setLoading(true);
  startAt = 0;
  LEN = 30;
  audio.onloadedmetadata = () => {
    if (isPro() && !t.preview) { LEN = isFinite(audio.duration) ? audio.duration : (t.dur || 30); $("#pl-len").textContent = fmt(LEN); return; }
    $("#pl-len").textContent = "0:30";   // Free: a 30-second taste from the middle of the song
    if (isFinite(audio.duration) && audio.duration > 75) { startAt = Math.min(30, audio.duration - LEN); audio.currentTime = startAt; }
  };
  audio.play().catch((e) => { if (e.name !== "AbortError") { setLoading(false); toast("Не получилось включить трек"); } });
  showMini(); fillPlayer(); markPlaying();
}
function setLoading(on) {   // SoundCloud tracks take a few seconds on the server: show it instead of a dead button
  document.body.classList.toggle("loading-track", on);
  $("#mini-sub").textContent = on ? "Загружаю…" : $("#mini-sub").textContent;
}
audio.addEventListener("playing", () => setLoading(false));
audio.addEventListener("error", () => setLoading(false));
function toggle(t, from) {
  if (cur?.key === t.key) { audio.paused ? audio.play() : audio.pause(); haptic(); }
  else play(t, from);
}
function step(d) { const i = list.findIndex((x) => x.key === cur?.key); const n = list[i + d]; if (n) play(n, list); }
let rafP = 0;
function progressLoop() {
  const p = Math.max(0, audio.currentTime - startAt);
  if (p >= LEN && !(isPro() && !cur?.preview)) { audio.pause(); audio.currentTime = startAt; }
  const k = Math.min(1, p / LEN);
  $("#mini-bar").style.transform = $("#pl-bar").style.transform = `scaleX(${k})`;
  knob.style.transform = `translateX(${k * $("#pl-prog .tr").clientWidth}px)`;
  const tt = fmt(Math.min(p, LEN));
  if ($("#pl-cur").textContent !== tt) { $("#pl-cur").textContent = tt; $("#mini-sub").textContent = isPro() && !cur?.preview ? `${tt} / ${fmt(LEN)}` : `Прослушивание · ${tt} / 0:30`; }
  rafP = audio.paused ? 0 : requestAnimationFrame(progressLoop);
}
const knob = document.createElement("i"); knob.className = "knob"; $("#pl-prog .tr").append(knob);
audio.addEventListener("play", () => { cancelAnimationFrame(rafP); rafP = requestAnimationFrame(progressLoop); });
audio.addEventListener("seeked", () => requestAnimationFrame(progressLoop));
audio.onplay = audio.onpause = () => { const ic = audio.paused ? ICON.play : ICON.pause; $("#mini-pp").innerHTML = ic; $("#pl-pp").innerHTML = ic; markPlaying(); };
audio.onerror = () => { if (cur) toast("Этот трек сейчас не играет, попробуй другой"); setLoading(false); };
function markPlaying() {
  document.querySelectorAll(".row").forEach((r) => {
    const on = r.dataset.key === cur?.key; r.classList.toggle("on", on);
    r.querySelector(".pl").innerHTML = on && !audio.paused ? ICON.pause : ICON.play;
  });
}
function showMini() {
  const m = $("#mini"); m.classList.remove("hidden");
  coverBg($("#mini-cov"), cur); $("#mini-title").textContent = cur.title;
}
function fillPlayer() {
  if (!cur) return;
  coverBg($("#pl-art"), cur);
  $("#pl-title").textContent = cur.title; $("#pl-artist").textContent = cur.artist;
  const chips = $("#pl-chips"); chips.textContent = "";
  [cur.dur ? fmt(cur.dur) : "", { audius: "Audius", jamendo: "Jamendo", sc: "SoundCloud", yt: "YouTube" }[cur.src] || ""].filter(Boolean)
    .forEach((x) => { const s = document.createElement("span"); s.textContent = x; chips.append(s); });
  $("#pl-star").classList.toggle("on", favSet.has(cur.key)); syncFollowBtn();
}
const backdrop = document.createElement("div"); backdrop.className = "backdrop"; document.body.append(backdrop);
backdrop.onclick = () => closePlayer();
function openPlayer() { fillPlayer(); haptic(); $("#player").classList.add("open"); backdrop.classList.add("on"); document.body.classList.add("sheet-open"); tg?.BackButton?.show(); }
function closePlayer() { $("#player").classList.remove("open"); backdrop.classList.remove("on"); document.body.classList.remove("sheet-open"); if (!$("#rec").classList.contains("hidden")) return; tg?.BackButton?.hide(); }
/* drag the player down to close (follows the finger, flick closes) */
(() => {
  const sh = $("#player"); let y0 = null, t0 = 0, dy = 0;
  sh.addEventListener("touchstart", (e) => { if (e.target.closest(".prog,.ctl,.get,.star")) return; y0 = e.touches[0].clientY; t0 = Date.now(); dy = 0; sh.style.transition = "none"; }, { passive: true });
  sh.addEventListener("touchmove", (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = `translateY(${dy}px)`; backdrop.style.opacity = String(.55 * Math.max(0, 1 - dy / 400)); }, { passive: true });
  sh.addEventListener("touchend", () => {
    if (y0 === null) return; sh.style.transition = ""; sh.style.transform = ""; backdrop.style.opacity = "";
    const v = dy / Math.max(1, Date.now() - t0); y0 = null;
    if (dy > 140 || v > 0.6) closePlayer();
  });
})();

/* ---------- download: the full track goes to the chat with the bot ---------- */
async function download(t, btn) {
  haptic("medium");
  try {
    const r = await api("/api/send", { key: t.key });
    if (r.limit) return showLimit();
    if (!r.ok) return toast("Не получилось, попробуй ещё раз");
    okHaptic(); toast("Отправил в чат ✓");
    if (btn) { btn.classList.add("done"); btn.innerHTML = ICON.ok; }
    refreshMe();
  } catch (e) { toast("Нет связи с ботом"); }
}

/* ---------- home ---------- */
let homeData = null, chip = "foryou", forYou = null;
async function loadHome() {
  skeleton($("#home-list"));
  try { homeData = await api("/api/home"); } catch (e) { homeData = { trending: [], top: [], phonk: [] }; toast("Нет связи с ботом"); }
  cardsInto($("#trending"), homeData.trending);
  showChip(chip);
}
const ink = document.createElement("i"); ink.className = "ink"; $("#chips").append(ink);
function moveInk() { const b = $("#chips button.on"); if (b) { ink.style.width = `${b.offsetWidth}px`; ink.style.transform = `translateX(${b.offsetLeft}px)`; } }
async function showChip(name) {
  const box = $("#home-list"), changed = chip !== name;
  chip = name;
  document.querySelectorAll("#chips button").forEach((b) => b.classList.toggle("on", b.dataset.list === name));
  moveInk();
  $("#why").classList.add("hidden");   // owner 2026-12-03: no «Потому что ты слушаешь…» line
  if (changed && box.children.length) { box.classList.add("fading"); await new Promise((r) => setTimeout(r, 160)); box.classList.remove("fading"); }
  if (name === "recent") { const lib = await loadLib(); return rowsInto($("#home-list"), lib.recent, "Здесь появятся треки, которые ты скачал"); }
  if (name === "foryou") {
    if (!forYou) { skeleton(box, 5); try { forYou = await api("/api/foryou"); } catch (e) { forYou = { tracks: [], why: "" }; } }
    if (chip !== "foryou") return;
    $("#why").textContent = forYou.why;
    return rowsInto(box, forYou.tracks, "Подборка появится, когда послушаешь пару треков");
  }
  rowsInto($("#home-list"), homeData?.[name] || []);
}
$("#chips").onclick = (e) => { const b = e.target.closest("button"); if (b) { haptic(); showChip(b.dataset.list); } };

/* ---------- sub-screens (Бонусы / Недавние / Мои авторы): slide in, then the content rises in one after another ---------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function stagger(box, from = 0) {   // every direct child fades up with a small step
  [...box.children].forEach((c, i) => { c.classList.remove("stg"); void c.offsetWidth; c.style.animationDelay = `${(from + i) * 55}ms`; c.classList.add("stg"); });
}
function openSub(id) {
  haptic();
  document.querySelectorAll(".screen").forEach((sc) => { sc.classList.remove("enter-r", "enter-l"); sc.classList.toggle("on", sc.id === id); });
  const scr = $(`#${id}`); window.scrollTo({ top: 0, behavior: "instant" }); void scr.offsetWidth; scr.classList.add("enter-r");
  return scr;
}
/* ---------- search ---------- */
let lastQ = "";
$("#search-form").onsubmit = async (e) => {
  e.preventDefault();
  const q = $("#q").value.trim(); if (!q) return;
  $("#q").blur(); lastQ = q;
  $("#home-main").classList.add("hidden"); $("#results").classList.remove("hidden"); $("#q-clear").classList.remove("hidden");
  $("#res-title").textContent = `По запросу «${q.slice(0, 40)}»`; $("#res-more").classList.add("hidden");
  skeleton($("#res-list"));
  try { const r = await api(`/api/search?q=${encodeURIComponent(q)}`); rowsInto($("#res-list"), r.tracks, "Ничего не нашлось — попробуй написать иначе"); }
  catch (err) { rowsInto($("#res-list"), [], "Нет связи с ботом"); }
};
$("#res-more").onclick = async () => {
  haptic(); $("#res-more").classList.add("hidden"); skeleton($("#res-list"), 3);
  try { const r = await api(`/api/search?where=sc&q=${encodeURIComponent(lastQ)}`); rowsInto($("#res-list"), r.tracks, "И на SoundCloud ничего"); }
  catch (err) { rowsInto($("#res-list"), [], "Нет связи с ботом"); }
};
$("#q").oninput = () => $("#q-clear").classList.toggle("hidden", !$("#q").value);
$("#q-clear").onclick = () => { $("#q").value = ""; $("#q-clear").classList.add("hidden"); $("#results").classList.add("hidden"); $("#home-main").classList.remove("hidden"); };

/* ---------- favourites ---------- */
async function loadLib() {
  try { const lib = await api("/api/library"); favSet = new Set(lib.favs.map((t) => t.key)); return lib; }
  catch (e) { return { favs: [], recent: [] }; }
}
async function showFavs() {
  skeleton($("#fav-list"), 3);
  const lib = await loadLib();
  rowsInto($("#fav-list"), lib.favs, "Нажми ☆ в плеере — трек появится здесь");
}
async function openRecent() {
  openSub("s-recent");
  skeleton($("#recent-list"), 3);
  const [lib] = await Promise.all([loadLib(), sleep(300)]);   // the rows come after the slide ends
  rowsInto($("#recent-list"), lib.recent, "Здесь появятся треки, которые ты скачал");
}
function closeRecent() { tab("profile", true); }

/* ---------- authors: follow from the player + «Мои авторы» (the server keeps the list) ---------- */
let followed = new Map(), authorsOpening = false;   // name -> notify
const AVA = ["#0ea5e9", "#16a34a", "#7c3aed", "#db2777", "#ea580c", "#0891b2"];
const avaColor = (n) => AVA[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % AVA.length];
function setFollowed(list) { followed = new Map(list.map((a) => [a.name, a.notify])); syncFollowBtn(); if (!authorsOpening && $("#s-authors").classList.contains("on")) renderAuthors(); }
async function loadArtists() { try { setFollowed((await api("/api/artists")).artists); } catch (e) {} }
async function artistAct(name, act) { try { const r = await api("/api/artist", { name, act }); if (r.artists) { setFollowed(r.artists); refreshMe(); } else if (r.text) toast(r.text); } catch (e) { toast("Ошибка, попробуй позже"); } }
const FOL_ICON = '<svg viewBox="0 0 24 24"><circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 14 0M19 8v6M16 11h6"/></svg>', FOL_ON = '<svg viewBox="0 0 24 24"><circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 14 0M16 11.5l2 2 4-4"/></svg>';
function syncFollowBtn() {
  const b = $("#pl-follow"), a = (cur?.artist || "").trim();
  if (!a || cur?.src === "shazam") return b.classList.add("hidden");
  b.classList.remove("hidden"); const on = followed.has(a);
  b.classList.toggle("on", on); b.innerHTML = on ? FOL_ON : FOL_ICON;
}
$("#pl-follow").onclick = async () => {
  const a = (cur?.artist || "").trim(); if (!a) return; haptic();
  const was = followed.has(a); await artistAct(a, was ? "unfollow" : "follow");
  toast(was ? "Больше не слежу" : "Слежу — напишу, когда выйдет новое");
};
const BELL = '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/></svg>';
const BELL_OFF = '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 1.5-4M18 13v3l1.5 2h-15L6 16M10 21h4M3 3l18 18"/></svg>';
const XI = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
function renderAuthors() {
  const box = $("#au-list"); box.textContent = "";
  $("#au-empty").classList.toggle("hidden", followed.size > 0); $("#au-note").classList.toggle("hidden", followed.size === 0); box.classList.toggle("hidden", followed.size === 0);
  followed.forEach((notify, name) => {
    const r = el("div", "au"), ava = el("div", "au-ava", [...name][0].toUpperCase()), info = el("div", "au-in"), bell = el("button", "ib bell" + (notify ? " on" : "")), x = el("button", "ib");
    ava.style.background = avaColor(name); info.append(el("b", "", name), el("span", notify ? "on" : "", notify ? "Уведомления включены" : "Без уведомлений"));
    bell.innerHTML = notify ? BELL : BELL_OFF; bell.setAttribute("aria-label", "Уведомления"); x.innerHTML = XI; x.setAttribute("aria-label", "Отписаться");
    info.onclick = ava.onclick = () => { haptic(); tab("home", true); $("#q").value = name; $("#search-form").requestSubmit(); };
    bell.onclick = () => { haptic(); artistAct(name, "notify"); };
    x.onclick = () => { haptic(); artistAct(name, "unfollow"); };
    r.append(ava, info, bell, x); box.append(r);
  });
}
async function openAuthors() {
  authorsOpening = true; openSub("s-authors"); $("#au-list").classList.add("hidden"); $("#au-empty").classList.add("hidden");
  await Promise.all([loadArtists(), sleep(260)]);
  authorsOpening = false; renderAuthors(); stagger($("#au-list"));
}
function closeAuthors() { tab("profile", true); }
$("#authors-btn").onclick = openAuthors; $("#authors-back").onclick = closeAuthors;

$("#recent-btn").onclick = openRecent; $("#recent-back").onclick = closeRecent;
$("#pl-star").onclick = async () => {
  if (!cur || cur.src === "shazam") return; haptic();
  try { const r = await api("/api/fav", { key: cur.key }); r.fav ? favSet.add(cur.key) : favSet.delete(cur.key); fillPlayer(); const st = $("#pl-star"); st.classList.remove("pop"); void st.offsetWidth; st.classList.add("pop"); toast(r.fav ? "Добавлено в избранное" : "Убрано из избранного"); }
  catch (e) { toast("Нет связи с ботом"); }
};

/* ---------- profile + PRO ---------- */
let me = null;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;   // recognition is counted in seconds
function countUp(el, to, of, fmt = (x) => x) {
  const from = Number(el.dataset.v || 0); el.dataset.v = to; const t0 = performance.now();
  const f = (now) => { const k = Math.min(1, (now - t0) / 600), e = 1 - Math.pow(1 - k, 3); el.textContent = `${fmt(Math.round(from + (to - from) * e))} из ${fmt(of)}`; if (k < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
async function refreshMe() {
  try { me = await api("/api/me"); } catch (e) { return; }
  const letter = (me.name || tg?.initDataUnsafe?.user?.first_name || "?").trim().charAt(0).toUpperCase() || "?";
  for (const el of [$("#ava"), $("#tab-ava")]) {
    el.textContent = letter; el.classList.toggle("pro", me.pro);

  }
  $("#pf-name").textContent = me.name || "Ты";
  if (me.pro) { const m = document.createElement("em"); m.className = "pro-mark"; m.textContent = "PRO"; $("#pf-name").append(m); }
  const plan = $("#pf-plan"); plan.textContent = "";
  if (me.owner && !me.as_free) { const g = document.createElement("span"); g.className = "gold"; g.textContent = "Владелец · PRO навсегда"; plan.append(g); }
  else if (me.pro) { const g = document.createElement("span"); g.className = "gold"; g.textContent = me.until ? `PRO до ${new Date(me.until * 1000).toLocaleDateString("ru-RU")}` : "PRO"; plan.append(g); }
  else { const f = document.createElement("span"); f.className = "free"; f.textContent = "Free"; plan.append(f, " бесплатный план"); }
  $("#use").classList.toggle("hidden", me.pro);
  countUp($("#u-dl"), me.dl, me.free_dl); countUp($("#u-rec"), me.rec, me.free_rec, mmss); countUp($("#u-vid"), me.vid, me.free_vid);
  requestAnimationFrame(() => { $("#u-dl-bar").style.width = `${Math.min(100, (me.dl / me.free_dl) * 100)}%`; $("#u-rec-bar").style.width = `${Math.min(100, (me.rec / me.free_rec) * 100)}%`; $("#u-vid-bar").style.width = `${Math.min(100, (me.vid / me.free_vid) * 100)}%`; });
  const first = !me.paid_before, price = first ? me.prices.first : me.prices.month;
  $("#prow").classList.toggle("is-pro", me.pro); $("#prow").classList.toggle("hidden", me.owner && !me.as_free);
  $("#omode").classList.toggle("hidden", !me.owner); if (me.owner) requestAnimationFrame(() => paintMode(me.as_free ? "free" : "pro"));
  const sale = $("#mysale"); sale.classList.toggle("hidden", !me.disc || me.pro);
  if (me.disc) sale.textContent = `🏷 Твоя скидка −${me.disc.pct}% ${PLAN_WORD[me.disc.plan]} до ${fullDate(me.disc.until)}`;
  $("#pro-sub").textContent = me.pro ? "Активен — спасибо!" : `Без ограничений · от ${Math.min(me.now?.first ?? me.prices.first, me.now?.month ?? me.prices.month)} ⭐`;
  priceBtn($("#buy-main"), me.pro ? "Продлить на месяц · " : first ? "Попробовать PRO · " : "PRO на месяц · ", me.pro ? "month" : first ? "first" : "month");
  $("#buy-main").dataset.plan = first && !me.pro ? "first" : "month";
  priceBtn($("#buy-year"), "Год сразу · ", "year");
  $("#buy-sub").textContent = first ? `Дальше ${me.prices.month} ⭐ в месяц · без автосписаний` : "Без автосписаний";
  $("#pf-artists").textContent = me.artists; $("#pf-recent").textContent = me.recent;
  $("#ms-plays").textContent = me.stats.plays; $("#ms-dls").textContent = me.stats.dls;
  $("#ms-fav").textContent = [me.stats.artist && `Любимый исполнитель: ${me.stats.artist}`, me.stats.genre && `жанр: ${me.stats.genre}`].filter(Boolean).join(" · ");
  $("#owner-btn").classList.toggle("hidden", !me.owner || me.as_free);   // in «Смотреть как Free» the owner sees exactly what people see
  $("#lim-n").textContent = `${me.dl}/${me.free_dl}`;
  $("#lim-t").textContent = `Ты скачал ${me.free_dl} треков. Хочешь дальше без паузы?`;
  priceBtn($("#lim-buy"), first ? "Продолжить с PRO · " : "PRO на месяц · ", first ? "first" : "month");
  $("#lim-buy").dataset.plan = first ? "first" : "month";
  $("#lim-sub").textContent = first ? `Дальше ${me.prices.month} ⭐ в месяц · без автосписаний` : "";
}
/* promo code in the profile: the server checks it and turns PRO on */
$("#promo-q").oninput = (e) => { e.target.value = e.target.value.replace(/[^A-Za-z0-9_-]/g, ""); $("#promo-msg").textContent = ""; };
$("#promo-form").onsubmit = async (e) => {
  e.preventDefault(); const q = $("#promo-q"), msg = $("#promo-msg"), go = $("#promo-go");
  if (q.value.length < 3) { msg.className = "promo-msg bad"; msg.textContent = "Введи код целиком"; return; }
  q.blur(); haptic("medium"); go.disabled = true; go.classList.add("wait");
  try {
    const r = await api("/api/promo", { code: q.value });
    msg.className = `promo-msg ${r.ok ? "good" : "bad"}`; msg.textContent = (r.text || "").replace("купить — /pro", "жми «Попробовать PRO» выше");
    if (r.ok) { okHaptic(); q.value = ""; refreshMe(); } else haptic("heavy");
  } catch (err) { msg.className = "promo-msg bad"; msg.textContent = "Нет связи с ботом, попробуй ещё раз"; }
  go.disabled = false; go.classList.remove("wait");
};
/* a price with the discount: old price crossed out, new one next to it */
function priceBtn(btn, text, plan) {
  btn.textContent = text; const now = me.now?.[plan] ?? me.prices[plan], old = me.prices[plan];
  if (now < old) { btn.append(el("s", "old", `${old}`), ` ${now} ⭐`); } else btn.append(`${old} ⭐`);
}
const PLAN_WORD = { month: "на месяц", year: "на год", all: "на месяц и год" };
/* the owner looks at the app as Free or as PRO; the server switches it (limits, 30 s, buy buttons are real) */
function paintMode(m) {
  document.querySelectorAll("#om-seg button").forEach((b) => b.classList.toggle("on", b.dataset.m === m));
  const on = $(`#om-seg button[data-m="${m}"]`), ink = $("#om-seg .seg-ink"); ink.style.width = `${on.offsetWidth}px`; ink.style.transform = `translateX(${on.offsetLeft}px)`;
}
$("#om-seg").onclick = async (e) => {
  const b = e.target.closest("button"); if (!b || b.classList.contains("on")) return;
  haptic("medium"); paintMode(b.dataset.m);
  try { await api("/api/owner/mode", { free: b.dataset.m === "free" }); okHaptic(); toast(b.dataset.m === "free" ? "Ты сейчас как обычный пользователь" : "PRO снова включён"); refreshMe(); }
  catch (err) { toast("Нет связи с ботом"); refreshMe(); }
};
$("#prow .prow-h").onclick = () => { haptic(); $("#prow").classList.toggle("open"); };
async function buy(plan) {
  haptic("medium");
  try {
    const { link } = await api("/api/pro", { plan });
    if (tg?.openInvoice) tg.openInvoice(link, (status) => { if (status === "paid") { okHaptic(); toast("PRO включён 👑"); hideLimit(); $("#promo-msg").textContent = ""; refreshMe(); } });
    else location.href = link;
  } catch (e) { toast("Оплата сейчас недоступна"); }
}
$("#buy-main").onclick = (e) => buy(e.currentTarget.dataset.plan);
$("#buy-year").onclick = () => buy("year");
$("#lim-buy").onclick = (e) => buy(e.currentTarget.dataset.plan);
function showLimit(kind) {
  if (me && kind === "rec") { $("#lim-n").textContent = `${mmss(me.rec)}/${mmss(me.free_rec)}`; $("#lim-t").textContent = `Ты использовал ${me.free_rec / 60} минуты распознавания. Хочешь дальше без паузы?`; }
  else if (me) { $("#lim-n").textContent = `${me.dl}/${me.free_dl}`; $("#lim-t").textContent = `Ты скачал ${me.free_dl} треков. Хочешь дальше без паузы?`; }
  $("#shade").classList.remove("hidden"); $("#limit").classList.add("open"); haptic("heavy"); }
function hideLimit() { $("#shade").classList.add("hidden"); $("#limit").classList.remove("open"); }
$("#shade").onclick = () => { hideLimit(); closePerson(); }; $("#lim-later").onclick = hideLimit;

/* ---------- recognise: record 8 s from the microphone ---------- */
let rec = null;
let mic = null, micTimer = 0;
async function micStream() {   // Telegram asks for the microphone once per opening, not on every tap
  clearTimeout(micTimer);
  if (mic && mic.getTracks().some((t) => t.readyState === "live")) { mic.getTracks().forEach((t) => (t.enabled = true)); return mic; }
  mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  return mic;
}
function micIdle() {   // keep the permission for the whole opening: Telegram would ask again for a new microphone stream
  if (!mic) return; mic.getTracks().forEach((t) => (t.enabled = false));
}
addEventListener("pagehide", () => { mic?.getTracks().forEach((t) => t.stop()); mic = null; });
async function openRec() {
  haptic("medium");
  const box = $("#rec"); box.classList.remove("hidden"); box.classList.add("listening");
  $("#found").classList.add("hidden"); $("#ring").classList.remove("hidden"); $("#live").classList.remove("hidden");
  $("#rec-h").textContent = "Слушаю…"; $("#rec-p").textContent = "Поднеси телефон к музыке";
  $("#core").innerHTML = ICON.wave;
  tg?.BackButton?.show();
  let stream;
  try { stream = await micStream(); }
  catch (e) { box.classList.remove("listening"); $("#rec-h").textContent = "Нет доступа к микрофону"; $("#rec-p").textContent = "Разреши микрофон или отправь боту голосовое — узнаю так же"; return; }
  const ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 64; ctx.createMediaStreamSource(stream).connect(an);
  const bars = $("#live"); bars.textContent = ""; for (let i = 0; i < 28; i++) bars.append(document.createElement("b"));
  const buf = new Uint8Array(an.frequencyBinCount);
  let raf; const draw = () => { an.getByteFrequencyData(buf); [...bars.children].forEach((b, i) => (b.style.height = `${6 + (buf[i % buf.length] / 255) * 38}px`)); raf = requestAnimationFrame(draw); }; draw();
  const chunks = []; rec = new MediaRecorder(stream);
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.onstop = async () => {
    cancelAnimationFrame(raf); micIdle(); ctx.close();
    if (rec?.cancelled) return;
    $("#rec-h").textContent = "Ищу…";
    try { showFound(await api("/api/recognize", new Blob(chunks, { type: rec.mimeType || "audio/webm" }))); }
    catch (e) { $("#rec-h").textContent = "Не получилось"; $("#rec-p").textContent = "Нет связи с ботом, попробуй ещё раз"; box.classList.remove("listening"); }
  };
  rec.start(); setTimeout(() => rec && rec.state === "recording" && rec.stop(), 8000);
}
function showFound(r) {
  const box = $("#rec"); box.classList.remove("listening");
  if (r.limit) { closeRec(); return showLimit("rec"); }
  if (!r.found) { $("#rec-h").textContent = "Не узнал трек"; $("#rec-p").textContent = "Попробуй, где музыка громче и без разговоров"; return; }
  okHaptic();
  $("#ring").classList.add("hidden"); $("#live").classList.add("hidden");
  $("#rec-h").textContent = "Нашёл!"; $("#rec-p").textContent = "";
  const f = $("#found"); f.textContent = ""; f.classList.remove("hidden");
  const ok = document.createElement("span"); ok.className = "ok"; ok.textContent = "✓ Трек найден";
  const b = document.createElement("b"); b.textContent = r.title;
  const s = document.createElement("span"); s.textContent = r.artist;
  const two = document.createElement("div"); two.className = "two";
  const t = r.tracks[0];
  const lis = document.createElement("button"); lis.className = "lis"; lis.innerHTML = ICON.play; lis.append("Слушать");
  const gt = document.createElement("button"); gt.className = "gt"; gt.innerHTML = ICON.dl; gt.append(t ? "Скачать" : "Найти");
  const shz = r.preview ? { key: `shz:${r.title}`, title: r.title, artist: r.artist, img: r.cover, src: "shazam", dur: 30,
    preview: `/api/shz?u=${encodeURIComponent(r.preview)}&init=${encodeURIComponent(INIT)}` } : null;
  const listenTo = shz || t;
  if (listenTo) lis.onclick = () => { closeRec(); play(listenTo, shz ? [shz, ...r.tracks] : r.tracks); openPlayer(); };
  else { lis.disabled = true; lis.style.opacity = ".4"; }
  gt.onclick = () => {
    if (t) return download(t, null);
    closeRec(); tab("home"); $("#q").value = `${r.artist} ${r.title}`; $("#search-form").requestSubmit();
  };
  if (r.cover) { const cv = document.createElement("div"); cv.className = "fcov"; cv.style.backgroundImage = `url("${encodeURI(r.cover)}")`; f.append(cv); }  two.append(lis, gt); f.append(ok, b, s, two);
}
function closeRec() { if (rec && rec.state === "recording") { rec.cancelled = true; rec.stop(); } rec = null; $("#rec").classList.add("hidden"); if (!$("#player").classList.contains("open")) tg?.BackButton?.hide(); }
$("#rec-x").onclick = closeRec;

/* ---------- owner cabinet ---------- */
const fmtDate = (t) => t ? new Date(t * 1000).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) : "—";
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
const segInk = $("#adm-seg .seg-ink");
function admPane(p) {
  document.querySelectorAll("#adm-seg button").forEach((b) => b.classList.toggle("on", b.dataset.p === p));
  const on = $(`#adm-seg button[data-p="${p}"]`); segInk.style.width = `${on.offsetWidth}px`; segInk.style.transform = `translateX(${on.offsetLeft}px)`;
  document.querySelectorAll("#s-admin .pane").forEach((x) => x.classList.toggle("hidden", x.id !== `p-${p}`));
  if (p === "promo") { loadPromos(); requestAnimationFrame(() => { setKind(pnKind); setGift(pnGift); }); }
  if (p === "people") loadPeople($("#ppl-q").value);
  if (p === "bc") { requestAnimationFrame(() => segTo("#bc-to", "t", bcTo)); bcStatus(); }
}
$("#adm-seg").onclick = (e) => { const b = e.target.closest("button"); if (b) { haptic(); admPane(b.dataset.p); } };
async function openAdmin() {
  haptic();
  document.querySelectorAll(".screen").forEach((sc) => { sc.classList.remove("enter-r", "enter-l"); sc.classList.toggle("on", sc.id === "s-admin"); });
  $("#s-admin").classList.add("enter-r"); window.scrollTo({ top: 0 });
  requestAnimationFrame(() => admPane("ov"));
  let d; try { d = await api("/api/admin"); } catch (e) { return toast("Нет доступа"); }
  const kpi = $("#kpi"); kpi.textContent = "";
  [["Пользователей", d.users, ""], ["Активных сегодня", d.active_day, "sky"], ["Скачиваний сегодня", d.dl_day, "sky"], ["⭐ за 30 дней", d.stars_month, "gold"]]
    .forEach(([k, v, c], i) => { const t = el("div", c); t.style.animationDelay = `${i * 40}ms`; t.append(el("b", "", v), el("span", "", k)); kpi.append(t); });
  const mk = $("#mini-kpi"); mk.textContent = "";
  [["новых за сутки", d.new_day], ["за неделю", d.new_week], ["узнано сегодня", d.rec_day], ["PRO", d.pro_now], ["продаж", d.sales], ["⭐ всего", d.stars_total], ["в бане", d.banned]]
    .forEach(([k, v]) => { const s = el("span", "", k); s.append(el("b", "", v)); mk.append(s); });
  const ch = $("#chart"); ch.textContent = ""; const max = Math.max(1, ...d.days.map((x) => x.dl));
  d.days.forEach((x, i) => { const bar = el("i"); bar.style.height = `${(x.dl / max) * 100}%`; bar.style.animationDelay = `${i * 30}ms`; ch.append(bar); });
  const ax = $("#axis"); ax.textContent = ""; if (d.days.length) { ax.append(el("span", "", d.days[0].day), el("span", "", d.days[d.days.length - 1].day)); }
  const fill = (ol, items, txt) => { ol.textContent = ""; if (!items.length) ol.append(el("li", "", "пока пусто"));
    items.forEach((x) => { const li = el("li", "", txt(x)); li.append(el("span", "", x.n)); ol.append(li); }); };
  fill($("#top-q"), d.top_queries, (x) => x.q); fill($("#top-t"), d.top_tracks, (x) => x.t);
}
function avaOf(p, node) { node.textContent = (p.name || p.uname || "?").charAt(0).toUpperCase(); node.classList.toggle("ban", p.banned); }
function tagsOf(p) { const f = document.createDocumentFragment();
  if (p.owner) f.append(el("span", "tag own", "ВЛАДЕЛЕЦ")); else if (p.pro) f.append(el("span", "tag pro", "PRO")); if (p.banned) f.append(el("span", "tag ban", "BAN")); return f; }
async function loadPeople(q) {
  const box = $("#ppl-list"); box.textContent = ""; skeleton(box, 4);
  let r; try { r = await api(`/api/admin/people?q=${encodeURIComponent(q || "")}`); } catch (e) { box.textContent = ""; return toast("Нет доступа"); }
  box.textContent = "";
  if (!r.people.length) return box.append(el("p", "empty", "Никого не нашёл"));
  r.people.forEach((p, i) => {
    const row = el("div", "prow2"); row.style.animationDelay = `${Math.min(i, 10) * 30}ms`;
    const av = el("div", "pava"); avaOf(p, av);
    const tx = el("div", "tx"); tx.append(el("b", "", p.name || "Без имени"), el("span", "", [p.uname && `@${p.uname}`, `ID ${p.id}`, `был ${fmtDate(p.seen || p.joined)}`].filter(Boolean).join(" · ")));
    row.append(av, tx, tagsOf(p)); row.onclick = () => openPerson(p); box.append(row);
  });
}
let pplT = 0; $("#ppl-q").oninput = () => { clearTimeout(pplT); pplT = setTimeout(() => loadPeople($("#ppl-q").value), 350); };
$("#ppl-form").onsubmit = (e) => { e.preventDefault(); $("#ppl-q").blur(); loadPeople($("#ppl-q").value); };
/* person card */
let person = null, proDays = 30;
function fillPerson(p) {
  person = p; avaOf(p, $("#pp-ava"));
  $("#pp-name").textContent = p.name || "Без имени";
  $("#pp-sub").textContent = [p.uname && `@${p.uname}`, `ID ${p.id}`].filter(Boolean).join(" · ");
  const tg2 = $("#pp-tags"); tg2.textContent = ""; tg2.append(tagsOf(p));
  const st = $("#pp-stats"); st.textContent = "";
  [["с нами с", fmtDate(p.joined)], ["скачал", p.dls], ["заплатил ⭐", p.paid], ["прослушал", p.plays], ["был", fmtDate(p.seen)], ["PRO до", p.owner ? "∞" : p.pro_until > Date.now() / 1000 ? fmtDate(p.pro_until) : "—"]]
    .forEach(([k, v]) => { const d = el("div"); d.append(el("b", "", v), el("span", "", k)); st.append(d); });
  $("#pp-unpro").disabled = p.owner || !p.pro; $("#pp-ban").disabled = p.owner;
  $("#pp-ban").textContent = p.banned ? "Разбанить" : "Забанить"; $("#pp-ban").classList.toggle("unban", p.banned);
  $("#pp-pro").textContent = p.pro && !p.owner ? `Продлить PRO на ${proDays === 365 ? "год" : proDays + " дн"}` : `Выдать PRO на ${proDays === 365 ? "год" : proDays + " дн"}`;
  $("#pp-pro").disabled = p.owner;
}
function openPerson(p) { haptic(); fillPerson(p); $("#shade").classList.remove("hidden"); $("#psheet").classList.add("open"); }
function closePerson() { $("#psheet").classList.remove("open"); $("#shade").classList.add("hidden"); }
document.querySelectorAll(".pro-days button").forEach((b) => (b.onclick = () => { haptic(); proDays = Number(b.dataset.d);
  document.querySelectorAll(".pro-days button").forEach((x) => x.classList.toggle("on", x === b)); fillPerson(person); }));
async function act(action) {
  if (!person) return;
  if (action === "ban" && !confirm(`Забанить ${person.name || person.id}? Бот перестанет ему отвечать.`)) return;
  haptic("medium");
  try {
    const r = await api("/api/admin/action", { uid: person.id, action, days: proDays });
    if (!r.ok) return toast(r.error);
    okHaptic(); fillPerson(r.person);
    toast({ pro: "PRO выдан", unpro: "PRO забран", ban: "Забанен", unban: "Разбанен" }[action]);
    loadPeople($("#ppl-q").value);
  } catch (e) { toast("Нет доступа"); }
}
$("#pp-pro").onclick = () => act("pro"); $("#pp-unpro").onclick = () => act("unpro");
$("#pp-ban").onclick = () => act(person?.banned ? "unban" : "ban");
/* promo codes: create, copy a post for the channel, switch off; who took each code */
let botName = "";
function copyText(text) {
  const done = () => { okHaptic(); toast("Скопировано ✓"); };
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(done, () => copyOld(text, done));
  copyOld(text, done);
}
function copyOld(text, done) { const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select();
  try { document.execCommand("copy"); done(); } catch (e) { toast("Не получилось скопировать"); } t.remove(); }
const fullDate = (t) => new Date(t * 1000).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
function promoPost(p) {
  const link = botName ? `https://t.me/${botName}?start=promo_${p.code}` : "";
  const gift = p.pct ? `скидка −${p.pct}% на FlashMuz PRO ${PLAN_WORD[p.plan]}` : `${p.days} дн FlashMuz PRO бесплатно`;
  if (p.pct && p.kind !== "link") return [`🏷 Промокод для подписчиков: ${p.code}`, `${gift[0].toUpperCase()}${gift.slice(1)} — музыка без лимитов и рекламы.`, "",
    link && `Активируй в один тап: ${link}`, `или напиши боту: /promo ${p.code}`, "", `Всего ${p.max} активаций, действует до ${fullDate(p.expires)}.`].join("\n").replace(/\n{3,}/g, "\n\n");
  if (p.kind === "link") return [`🎁 Подарок подписчикам: ${gift} — музыка без лимитов и рекламы.`, "",
    `Жми ссылку, потом «Запустить»: ${link}`, "", `Всего ${p.max} мест, действует до ${fullDate(p.expires)}.`].join("\n");
  return [`🎁 Промокод для подписчиков: ${p.code}`, `${p.days} дн FlashMuz PRO бесплатно — музыка без лимитов и рекламы.`, "",
    link && `Активируй в один тап: ${link}`, `или напиши боту: /promo ${p.code}`, "", `Всего ${p.max} активаций, действует до ${fullDate(p.expires)}.`].filter((x) => x !== false && x !== null).join("\n").replace(/\n{3,}/g, "\n\n");
}
const STATE = { on: ["работает", "on"], off: ["выключен", "off"], ended: ["срок вышел", "off"], full: ["разобрали", "full"] };
function promoCard(p, i) {
  const c = el("div", "pc"); c.style.animationDelay = `${Math.min(i, 8) * 40}ms`; c.dataset.code = p.code;
  const head = el("div", "pc-h"); head.append(el("b", "pc-code", p.kind === "link" ? "🔗 По ссылке" : p.code), el("span", `pc-st ${STATE[p.state][1]}`, STATE[p.state][0]));
  const meta = el("p", "pc-meta", `${p.pct ? `−${p.pct}% ${PLAN_WORD[p.plan]}` : `${p.days} дн PRO`} · до ${fullDate(p.expires)}${p.bought ? ` · купили PRO после: ${p.bought}` : ""}`);
  const bar = el("div", "pc-bar"); const fill = el("i"); bar.append(fill);
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = `${Math.min(100, (p.used / p.max) * 100)}%`; }));
  const cnt = el("p", "pc-cnt"); cnt.append(el("b", "", p.used), ` из ${p.max} активаций`);
  const acts = el("div", "pc-act");
  const bPost = el("button", "", "Текст для поста"); bPost.onclick = () => copyText(promoPost(p));
  const bLink = el("button", p.kind === "link" ? "main" : "", p.kind === "link" ? "Скопировать ссылку" : "Ссылка"); bLink.disabled = !botName; bLink.onclick = () => copyText(`https://t.me/${botName}?start=promo_${p.code}`);
  const bOff = el("button", p.state === "off" ? "on" : "off", p.state === "off" ? "Включить" : "Выключить"); bOff.onclick = () => promoAct(p.code, p.state === "off" ? "on" : "off");
  acts.append(...(p.kind === "link" ? [bLink, bPost, bOff] : [bPost, bLink, bOff])); if (p.kind === "link") acts.classList.add("lk");
  c.append(head, meta, bar, cnt, acts);
  if (p.who.length) {
    const more = el("button", "pc-who-b", `Кто активировал · ${p.used}`); const list = el("div", "pc-who"); const inner = el("div");
    p.who.forEach((w) => inner.append(el("p", "", `${w.name || "Без имени"}${w.uname ? ` @${w.uname}` : ""} · ${fmtDate(w.ts)}`)));
    list.append(inner); more.onclick = () => { haptic(); c.classList.toggle("open"); }; c.append(more, list);
  }
  return c;
}
async function loadPromos() {
  const box = $("#promo-list"); if (!box.childElementCount) skeleton(box, 2);
  let r; try { r = await api("/api/admin/promos"); } catch (e) { box.textContent = ""; return toast("Нет доступа"); }
  botName = r.bot || ""; box.textContent = "";
  if (!r.promos.length) return box.append(el("p", "empty", "Промокодов пока нет — создай первый"));
  r.promos.forEach((p, i) => box.append(promoCard(p, i)));
}
async function promoAct(code, action) {
  haptic("medium");
  try { const r = await api("/api/admin/promo", { action, code }); if (!r.ok) return toast(r.error);
    okHaptic(); toast(action === "off" ? "Выключен" : "Включён"); loadPromos(); } catch (e) { toast("Нет доступа"); }
}
$("#pn-code").oninput = (e) => { e.target.value = e.target.value.replace(/[^A-Za-z0-9_-]/g, ""); };
let pnGift = "pro", pnPlan = "all";
function segTo(nav, attr, val) {
  document.querySelectorAll(`${nav} button`).forEach((b) => b.classList.toggle("on", b.dataset[attr] === val));
  const on = $(`${nav} button[data-${attr}="${val}"]`), ink = $(`${nav} .seg-ink`); ink.style.width = `${on.offsetWidth}px`; ink.style.transform = `translateX(${on.offsetLeft}px)`;
}
function setGift(g) {
  pnGift = g; segTo("#pn-gift", "g", g);
  $("#pn-daysbox").classList.toggle("hidden", g === "disc"); $("#pn-pctbox").classList.toggle("hidden", g !== "disc"); $("#pn-plan").classList.toggle("hidden", g !== "disc");
}
$("#pn-gift").onclick = (e) => { const b = e.target.closest("button"); if (b) { haptic(); setGift(b.dataset.g); } };
$("#pn-plan").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; haptic(); pnPlan = b.dataset.p;
  document.querySelectorAll("#pn-plan button").forEach((x) => x.classList.toggle("on", x === b)); };
let pnKind = "code"; const kindInk = $("#pn-kind .seg-ink");
function setKind(k) {
  pnKind = k; document.querySelectorAll("#pn-kind button").forEach((b) => b.classList.toggle("on", b.dataset.k === k));
  const on = $(`#pn-kind button[data-k="${k}"]`); kindInk.style.width = `${on.offsetWidth}px`; kindInk.style.transform = `translateX(${on.offsetLeft}px)`;
  $("#pn-codebox").classList.toggle("hidden", k === "link"); $("#pn-hint").classList.toggle("hidden", k !== "link");
  $("#pn-go").textContent = k === "link" ? "Создать ссылку" : "Создать промокод";
}
$("#pn-kind").onclick = (e) => { const b = e.target.closest("button"); if (b) { haptic(); setKind(b.dataset.k); } };
$("#pn-dice").onclick = () => { haptic(); const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = "FM";
  for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; $("#pn-code").value = s; };
$("#pnew").onsubmit = async (e) => {
  e.preventDefault(); document.activeElement?.blur(); const go = $("#pn-go"); go.disabled = true; haptic("medium");
  try {
    const r = await api("/api/admin/promo", { action: "create", kind: pnKind, gift: pnGift, pct: Number($("#pn-pct").value), plan: pnPlan, code: $("#pn-code").value, days: Number($("#pn-days").value), uses: Number($("#pn-uses").value), until: $("#pn-until").value });
    if (!r.ok) { haptic("heavy"); toast(r.error); } else { okHaptic(); toast(r.promo.kind === "link" ? "Ссылка создана — нажми «Скопировать ссылку»" : `Промокод ${r.promo.code} создан`); await loadPromos();
      $(`.pc[data-code="${r.promo.code}"]`)?.classList.add("fresh"); }
  } catch (err) { toast("Нет доступа"); }
  go.disabled = false;
};
function closeAdmin() { tab("profile", true); }

/* ---------- bonuses: friends + quick tasks (all numbers come from the server) ---------- */
let bnData = null;
function bnTab(p) {
  document.querySelectorAll("#bn-seg button").forEach((b) => b.classList.toggle("on", b.dataset.p === p));
  const on = $(`#bn-seg button[data-p="${p}"]`), ink = $("#bn-seg .seg-ink"); ink.style.width = `${on.offsetWidth}px`; ink.style.transform = `translateX(${on.offsetLeft}px)`;
  $("#bn-fr").classList.toggle("hidden", p !== "fr"); $("#bn-tk").classList.toggle("hidden", p !== "tk");
}
function bnRender(d) {
  bnData = d;
  $("#bn-came").textContent = d.came; $("#bn-days").textContent = d.days; $("#bn-link").value = d.link;
  const next = d.tiers.find((t) => !t.got);
  $("#bn-hint").textContent = next ? `Ещё ${Math.max(0, next.n - d.done)} — и получишь PRO на ${next.days} дн.` : "Все награды получены, ты легенда";
  $("#bn-bar").style.width = `${Math.min(100, Math.round(d.done / d.tiers[d.tiers.length - 1].n * 100))}%`;
  const box = $("#bn-tiers"); box.textContent = "";
  d.tiers.forEach((t) => { const r = el("div", "bn-t" + (t.got ? " got" : "")); r.append(el("span", "n", t.got ? "✓" : t.n), el("span", "", `${t.n} ${t.n === 1 ? "друг" : t.n < 5 ? "друга" : "друзей"}`), el("span", "r", `PRO ${t.days} дн`)); box.append(r); });
  const tk = $("#bn-tasks"); tk.textContent = "";
  d.tasks.forEach((t) => {
    const r = el("div", "bn-k"), info = el("div"), b = el("button", "", t.state === "done" ? "Готово" : t.state === "off" ? "Скоро" : "Забрать");
    info.append(el("b", "", t.title), el("span", "", t.sub)); b.disabled = t.state !== "ready";
    b.onclick = async () => {
      haptic(); b.disabled = true;
      try { const r2 = await api("/api/bonus/claim", { id: t.id }); toast(r2.text); bnRender(r2.state); refreshMe(); } catch (e) { toast("Ошибка, попробуй позже"); b.disabled = false; }
    };
    r.append(info, b); tk.append(r);
  });
}
async function openBonus() {
  openSub("s-bonus"); bnTab("fr");
  $("#bn-fr").classList.add("loading");
  let d; try { [d] = await Promise.all([api("/api/bonus"), sleep(300)]); } catch (e) { return toast("Не загрузилось"); }
  bnRender(d); $("#bn-fr").classList.remove("loading"); stagger($("#bn-fr")); stagger($("#bn-tasks"), 1);
}
function closeBonus() { tab("profile", true); }
$("#bonus-btn").onclick = openBonus; $("#bonus-back").onclick = closeBonus;
$("#bn-seg").onclick = (e) => { const b = e.target.closest("button"); if (b) { haptic(); bnTab(b.dataset.p); } };
$("#bn-copy").onclick = async () => { haptic(); try { await navigator.clipboard.writeText($("#bn-link").value); toast("Ссылка скопирована"); } catch (e) { $("#bn-link").select(); toast("Выдели и скопируй"); } };
$("#bn-share").onclick = () => { haptic(); const l = $("#bn-link").value; const u = `https://t.me/share/url?url=${encodeURIComponent(l)}&text=${encodeURIComponent("Качай музыку и видео из TikTok без водяного знака 🎵")}`; tg?.openTelegramLink ? tg.openTelegramLink(u) : window.open(u, "_blank"); };

$("#owner-btn").onclick = openAdmin; $("#admin-back").onclick = closeAdmin;

/* ---------- tabs ---------- */
const ORDER = ["home", "favs", "profile"]; let curTab = "home";
const pill = document.createElement("i"); pill.className = "pill"; $("#tabbar").prepend(pill);
function movePill() { const a = $(".tb a.on"); if (!a) return; pill.style.width = `${a.offsetWidth}px`; pill.style.transform = `translateX(${a.offsetLeft}px)`; }
function tab(name, force) {
  if (name === "rec") return openRec();
  if (name === curTab && !force) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  haptic();
  const dir = ORDER.indexOf(name) > ORDER.indexOf(curTab) ? "enter-r" : "enter-l"; curTab = name;
  document.querySelectorAll(".tb a").forEach((a) => a.classList.toggle("on", a.dataset.tab === name));
  movePill();
  document.querySelectorAll(".screen").forEach((sc) => { sc.classList.remove("enter-r", "enter-l"); sc.classList.toggle("on", sc.id === `s-${name}`); });
  const scr = $(`#s-${name}`); void scr.offsetWidth; scr.classList.add(dir);
  window.scrollTo({ top: 0, behavior: "instant" });
  if (name === "favs") showFavs();
  if (name === "home") forYou = null;   // the taste may have changed: rebuilt when «Для тебя» opens again
  if (name === "profile") refreshMe();
}
$("#tabbar").onclick = (e) => { const a = e.target.closest("a"); if (a) tab(a.dataset.tab); };

/* ---------- buttons with icons ---------- */
$("#mini-pp").innerHTML = ICON.play; $("#pl-pp").innerHTML = ICON.play; $("#mini-dl").innerHTML = ICON.dl;
$("#pl-prev").innerHTML = ICON.prev; $("#pl-next").innerHTML = ICON.next; $("#pl-star").innerHTML = ICON.star;
$("#pl-dl").innerHTML = ICON.dl; $("#pl-dl").append("Скачать в чат");
$("#mini-pp").onclick = (e) => { e.stopPropagation(); cur && toggle(cur, list); };
$("#pl-pp").onclick = () => cur && toggle(cur, list);
$("#pl-prev").onclick = () => step(-1); $("#pl-next").onclick = () => step(1);
$("#mini-dl").onclick = (e) => { e.stopPropagation(); if (cur?.src === "shazam") return $("#pl-dl").click(); cur && download(cur, $("#mini-dl")); };
$("#pl-dl").onclick = () => { if (!cur) return; if (cur.src === "shazam") { const real = list.find((x) => x.src !== "shazam"); return real ? download(real, null) : toast("Скачиваемой версии не нашёл, попробуй поиск"); } download(cur, null); };
$("#mini").onclick = openPlayer;

/* ---------- the Telegram «<» button: shown only while something can be closed ---------- */
function syncBack() {
  const open = $("#psheet").classList.contains("open") || !$("#rec").classList.contains("hidden") || $("#player").classList.contains("open") || $("#s-admin").classList.contains("on") || $("#s-bonus").classList.contains("on") || $("#s-recent").classList.contains("on") || $("#s-authors").classList.contains("on");
  try { open ? tg?.BackButton?.show() : tg?.BackButton?.hide(); } catch (e) {}
}
new MutationObserver(syncBack).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });

/* ---------- start ---------- */
if (tg) {
  tg.ready(); tg.expand();
  try { tg.disableVerticalSwipes?.(); } catch (e) {}   // a scroll down must not collapse the app
  try { tg.setHeaderColor("#050607"); tg.setBackgroundColor("#050607"); tg.setBottomBarColor?.("#050607"); } catch (e) {}
  tg.BackButton?.onClick(() => {
    if ($("#psheet").classList.contains("open")) closePerson();
    else if (!$("#rec").classList.contains("hidden")) closeRec();
    else if ($("#player").classList.contains("open")) closePlayer();
    else if ($("#s-admin").classList.contains("on")) closeAdmin();
    else if ($("#s-bonus").classList.contains("on")) closeBonus();
    else if ($("#s-recent").classList.contains("on")) closeRecent();
    else if ($("#s-authors").classList.contains("on")) closeAuthors();
    else tg.close();
    syncBack();
  });
}
document.addEventListener("touchstart", () => {}, { passive: true });   // :active press effect on every phone

/* ---------- broadcast (owner cabinet) ---------- */
const bcFile = $("#bc-file"); let bcTo = "all", bcMedia = null, bcAll = 0, bcPoll = 0; const bcPicked = new Map();
$("#bc-text").oninput = () => { $("#bc-cnt").textContent = `${$("#bc-text").value.length} / 4000`; };
function bcGoLabel() {
  const n = bcTo === "all" ? bcAll : bcPicked.size;
  $("#bc-go").textContent = n ? `Отправить ${n} ${n % 10 === 1 && n % 100 !== 11 ? "человеку" : "людям"}` : "Отправить";
}
$("#bc-to").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; haptic(); bcTo = b.dataset.t; segTo("#bc-to", "t", bcTo);
  $("#bc-pick").classList.toggle("hidden", bcTo !== "some"); if (bcTo === "some" && !$("#bc-found").children.length) bcFind(""); bcGoLabel(); };
function bcChips() {
  const box = $("#bc-chips"); box.textContent = "";
  bcPicked.forEach((p, id) => { const c = el("span"); c.append(el("b", "", p.name || p.uname || `ID ${id}`)); const x = el("button", "", "✕"); x.type = "button";
    x.onclick = () => { haptic(); bcPicked.delete(id); bcChips(); bcMark(); }; c.append(x); box.append(c); });
  bcGoLabel();
}
function bcMark() { document.querySelectorAll("#bc-found .prow2").forEach((r) => r.classList.toggle("sel", bcPicked.has(Number(r.dataset.id)))); }
async function bcFind(q) {
  const box = $("#bc-found"); skeleton(box, 3);
  let r; try { r = await api(`/api/admin/people?q=${encodeURIComponent(q || "")}`); } catch (e) { box.textContent = ""; return; }
  box.textContent = "";
  if (!r.people.length) return box.append(el("p", "empty", "Никого не нашёл"));
  r.people.slice(0, 20).forEach((p) => {
    const row = el("div", "prow2"); row.dataset.id = p.id; const av = el("div", "pava"); avaOf(p, av);
    const tx = el("div", "tx"); tx.append(el("b", "", p.name || "Без имени"), el("span", "", [p.uname && `@${p.uname}`, `ID ${p.id}`].filter(Boolean).join(" · ")));
    row.append(av, tx, tagsOf(p));
    row.onclick = () => { haptic(); if (bcPicked.has(p.id)) bcPicked.delete(p.id); else bcPicked.set(p.id, p); bcChips(); bcMark(); };
    box.append(row);
  });
  bcMark();
}
let bcT = 0; $("#bc-q").oninput = () => { clearTimeout(bcT); bcT = setTimeout(() => bcFind($("#bc-q").value), 350); };
$("#bc-add").onclick = () => { haptic(); bcFile.click(); };
function bcMediaBox(file) {
  const box = $("#bc-media"); box.textContent = "";
  if (!file) { const a = el("button", "bc-add", "📎 Фото или видео"); a.type = "button"; a.onclick = () => { haptic(); bcFile.click(); }; box.append(a, bcFile); return null; }
  const pv = el("div", "bc-prev"), url = URL.createObjectURL(file);
  const m = file.type.startsWith("video/") ? Object.assign(document.createElement("video"), { src: url, muted: true, playsInline: true, autoplay: true, loop: true }) : Object.assign(document.createElement("img"), { src: url, alt: "" });
  const up = el("div", "up", "Загружаю…"), x = el("button", "x", "✕"); x.type = "button";
  x.onclick = () => { haptic(); bcMedia = null; URL.revokeObjectURL(url); bcMediaBox(null); };
  pv.append(m, up, x); box.append(pv, bcFile); return up;
}
bcFile.onchange = async () => {
  const f = bcFile.files[0]; bcFile.value = ""; if (!f) return;
  const mb = f.size / 1048576, vid = f.type.startsWith("video/");
  if (!vid && !f.type.startsWith("image/")) return toast("Нужно фото или видео");
  if (mb > (vid ? 50 : 10)) return toast(vid ? "Видео больше 50 МБ" : "Фото больше 10 МБ");
  bcMedia = "loading"; const up = bcMediaBox(f);
  try { const r = await api("/api/admin/media", f, 0); if (!r.ok) throw new Error(r.error); bcMedia = r.media; up.remove(); }
  catch (e) { bcMedia = null; bcMediaBox(null); toast(e.message && isNaN(e.message) ? e.message : "Не загрузилось"); }
};
function bcBody(extra) { return { text: $("#bc-text").value.trim(), media: bcMedia && bcMedia !== "loading" ? bcMedia : null, btn: $("#bc-btn").value.trim(), url: $("#bc-url").value.trim(), ...extra }; }
function bcReady() {
  if (bcMedia === "loading") { toast("Подожди, файл ещё загружается"); return false; }
  const b = bcBody({}); if (!b.text && !b.media) { toast("Напиши текст или добавь фото/видео"); return false; }
  if (!!b.btn !== !!b.url) { toast("Для кнопки нужны и текст, и ссылка"); return false; }
  return true;
}
$("#bc-test").onclick = async () => {
  if (!bcReady()) return; haptic(); const b = $("#bc-test"); b.disabled = true; b.textContent = "Отправляю…";
  try { const r = await api("/api/admin/broadcast", bcBody({ test: true })); toast(r.ok ? "Отправил тебе в чат с ботом" : r.error); }
  catch (e) { toast("Не отправилось"); }
  b.disabled = false; b.textContent = "Прислать сначала мне";
};
$("#bc-go").onclick = async () => {
  if (!bcReady()) return;
  const ids = [...bcPicked.keys()], n = bcTo === "all" ? bcAll : ids.length;
  if (bcTo === "some" && !ids.length) return toast("Выбери хотя бы одного человека");
  if (!confirm(`Отправить ${n} ${n % 10 === 1 && n % 100 !== 11 ? "человеку" : "людям"}? Отменить потом нельзя.`)) return;
  haptic("medium"); const b = $("#bc-go"); b.disabled = true;
  try {
    const r = await api("/api/admin/broadcast", bcBody({ to: bcTo === "all" ? "all" : ids, news: $("#bc-asnews").checked }));
    if (!r.ok) { toast(r.error); b.disabled = false; return; }
    $("#bc-text").value = ""; $("#bc-text").oninput(); $("#bc-btn").value = ""; $("#bc-url").value = ""; $("#bc-asnews").checked = false;
    bcMedia = null; bcMediaBox(null); bcPicked.clear(); bcChips(); bcMark();
    toast("Рассылка пошла"); bcStatus();
  } catch (e) { toast("Не отправилось"); }
  b.disabled = false;
};
async function bcStatus() {
  clearTimeout(bcPoll);
  let s; try { s = await api("/api/admin/bstatus"); } catch (e) { return; }
  bcAll = s.all; bcGoLabel();
  $("#bc-cur").classList.toggle("hidden", !s.news); if (s.news) $("#bc-cur-t").textContent = `В приложении сейчас: «${s.news.text}»`;
  const run = $("#bc-run"); run.classList.toggle("hidden", s.state === "idle");
  if (s.state !== "idle") {
    const done = s.sent + s.failed; $("#bc-bar").style.width = `${s.total ? (done / s.total) * 100 : 0}%`;
    $("#bc-run-t").textContent = s.state === "running" ? "Рассылка идёт" : "Рассылка готова";
    $("#bc-run-s").textContent = `Дошло ${s.sent} из ${s.total}` + (s.failed ? ` · ${s.failed} заблокировали бота` : "");
    if (s.state === "running" && $("#s-admin").classList.contains("on") && !$("#p-bc").classList.contains("hidden")) bcPoll = setTimeout(bcStatus, 1500);
  }
}
$("#bc-cur-off").onclick = async () => { haptic(); try { await api("/api/admin/news_off", {}); toast("Новость убрана"); } catch (e) { toast("Не вышло"); } bcStatus(); };

/* ---------- news banner on the home screen (text only via textContent) ---------- */
async function loadNews() {
  let r; try { r = await api("/api/news"); } catch (e) { return; }
  const n = r.news; let seen = null; try { seen = localStorage.getItem("fm-news-x"); } catch (e) {}
  if (!n || String(n.id) === seen) return;
  $("#news-t").textContent = n.text;
  const a = $("#news-b"); a.classList.toggle("hidden", !(n.btn && n.url));
  if (n.btn && n.url) { a.textContent = n.btn; a.href = n.url;
    a.onclick = (e) => { e.preventDefault(); haptic(); if (/^https:\/\/t\.me\//.test(n.url) && tg?.openTelegramLink) tg.openTelegramLink(n.url); else if (tg?.openLink) tg.openLink(n.url); else window.open(n.url, "_blank"); }; }
  $("#news").classList.remove("hidden");
  $("#news-x").onclick = () => { haptic(); try { localStorage.setItem("fm-news-x", String(n.id)); } catch (e) {}
    $("#news").classList.add("out"); setTimeout(() => $("#news").classList.add("hidden"), 200); };
}
loadHome(); refreshMe(); loadLib(); loadNews(); loadArtists();
if (location.hash === "#bonus") setTimeout(openBonus, 400);   // opened from the «Открыть бонусы» button
requestAnimationFrame(() => { movePill(); moveInk(); });
document.fonts?.ready.then(() => { movePill(); moveInk(); });
addEventListener("resize", () => { movePill(); moveInk(); });
