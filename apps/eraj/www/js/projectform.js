/* Project format form (inspired by Alight Motion, our style): a row of frame shapes with a ✏ for own
   resolution, then three dropdown rows — resolution, frame rate, background. Used by "New project" and
   by the resolution button in the editor. */

const FORM_ASPECTS = [
  { id: "16:9", w: 16, h: 9 },
  { id: "9:16", w: 9, h: 16 },
  { id: "4:5", w: 4, h: 5 },
  { id: "1:1", w: 1, h: 1 },
  { id: "4:3", w: 4, h: 3 },
];
const QUALITIES = [
  { v: 480, label: "480p (SD)" }, { v: 720, label: "720p (HD)" }, { v: 1080, label: "1080p (FHD)" },
  { v: 1440, label: "1440p (2K)" }, { v: 2160, label: "2160p (4K)" },
];
const FPS = [24, 25, 30, 50, 60];
export const BACKGROUNDS = [
  { c: "#000000", name: "Чёрный" }, { c: "#0b0b0f", name: "Графит" }, { c: "#ffffff", name: "Белый" },
  { c: "#d9d9d9", name: "Светло-серый" }, { c: "#7a7a86", name: "Серый" }, { c: "#ff1f3d", name: "Красный" },
  { c: "#00ff00", name: "Хромакей зелёный" }, { c: "#0047ff", name: "Хромакей синий" },
];
const bgName = (c) => BACKGROUNDS.find((b) => b.c === c.toLowerCase())?.name || c.toUpperCase();

/**
 * Mounts the form into `root`. `get()` returns { aspect, quality, fps, background }, `set(patch)` applies a change,
 * `frameSize(aspect, quality)` gives pixel size, `buzz()` gives haptic feedback.
 */
export function mountProjectForm(root, { get, set, frameSize, buzz }) {
  let customOpen = false;
  const isCustom = (a) => !FORM_ASPECTS.some((x) => x.id === a);

  let lastOn = null;
  function paint() {
    const keepX = root.querySelector(".pf-frames")?.scrollLeft || 0;   // the row jumped back to 16:9 after every tap (owner)
    const s = get();
    const { width, height } = frameSize(s.aspect, s.quality);
    const custom = isCustom(s.aspect);
    const showCustom = custom || customOpen;
    const frames = FORM_ASPECTS.map((a) => {
      const k = 44 / Math.max(a.w, a.h);   // each tile shows the frame shape (owner: like Alight Motion)
      return `<button class="pf-frame ${a.id === s.aspect && !customOpen ? "on" : ""}" data-aspect="${a.id}"><i style="width:${a.w * k}px;height:${a.h * k}px"><span>${a.id}</span></i></button>`;
    }).join("") + `<button class="pf-frame ${showCustom ? "on" : ""}" data-aspect="custom" aria-label="Своё разрешение"><i style="width:34px;height:34px"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg></i></button>`;
    const q = QUALITIES.find((x) => x.v === s.quality);
    root.innerHTML = `
      <div class="pf-frames">${frames}</div>
      <div class="pf-custom ${showCustom ? "" : "hidden"}">
        <input id="pf-w" type="number" inputmode="numeric" value="${width}" aria-label="Ширина"><b>×</b>
        <input id="pf-h" type="number" inputmode="numeric" value="${height}" aria-label="Высота">
        <button class="pf-apply" data-pf="apply">OK</button>
      </div>
      <div class="pf-row">
        <div><b>Разрешение</b><small>Размер кадра ${width} × ${height}</small></div>
        <button class="pf-dd" data-dd="quality">${custom ? `${width}×${height}` : q?.label || `${s.quality}p`}<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
      </div>
      <div class="pf-row">
        <div><b>Частота кадров</b></div>
        <button class="pf-dd" data-dd="fps">${s.fps} fps<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
      </div>
      <div class="pf-row">
        <div><b>Фон</b></div>
        <button class="pf-dd" data-dd="bg"><i class="pf-sw" style="background:${s.background}"></i>${bgName(s.background)}<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
      </div>
      <div class="pf-menu hidden" id="pf-menu"></div>`;
    const row = root.querySelector(".pf-frames");
    row.scrollLeft = keepX;
    const on = row.querySelector(".pf-frame.on");
    if (on) {
      const id = on.dataset.aspect;
      if (lastOn !== null && lastOn !== id) {   // the newly chosen tile pops in, the row glides to show it fully
        on.animate([{ transform: "scale(.88)", filter: "brightness(1.35)" }, { transform: "scale(1)", filter: "none" }], { duration: 320, easing: "cubic-bezier(.2,1.3,.4,1)" });
        const l = on.offsetLeft - 18, rgt = on.offsetLeft + on.offsetWidth + 18 - row.clientWidth;
        if (row.scrollLeft > l) row.scrollTo({ left: l, behavior: "smooth" });
        else if (row.scrollLeft < rgt) row.scrollTo({ left: rgt, behavior: "smooth" });
      }
      lastOn = id;
    }
  }

  function openMenu(kind, anchor) {
    const s = get();
    const menu = root.querySelector("#pf-menu");
    let items = "";
    if (kind === "quality") items = QUALITIES.map((x) => `<button data-pick-q="${x.v}" class="${x.v === s.quality && !isCustom(s.aspect) ? "on" : ""}">${x.label}${x.v >= 1440 ? "<small>тянет не каждый телефон</small>" : ""}</button>`).join("");
    if (kind === "fps") items = FPS.map((f) => `<button data-pick-f="${f}" class="${f === s.fps ? "on" : ""}">${f} fps</button>`).join("");
    if (kind === "bg") items = BACKGROUNDS.map((b) => `<button data-pick-bg="${b.c}" class="${b.c === s.background ? "on" : ""}"><i class="pf-sw" style="background:${b.c}"></i>${b.name}</button>`).join("")
      + `<label class="pf-own"><i class="pf-sw rainbow"></i>Свой цвет…<input type="color" value="${s.background}"></label>`;
    menu.innerHTML = items;
    [...menu.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 10)));
    const r = anchor.getBoundingClientRect(), rr = root.getBoundingClientRect();
    menu.style.right = `${rr.right - r.right}px`;
    menu.style.top = "0px"; menu.style.visibility = "hidden"; menu.classList.remove("hidden");
    const mh = menu.offsetHeight, below = innerHeight - r.bottom - 8;
    // open upward when it would not fit below (it used to scroll the whole sheet to make room)
    const box = (root.closest(".sheet") || root).getBoundingClientRect();
    const up = mh > below && r.top - box.top - 8 > mh;
    menu.style.top = `${up ? r.top - rr.top - mh - 4 : r.bottom - rr.top + 4}px`;
    menu.style.transformOrigin = up ? "bottom right" : "top right";
    menu.style.visibility = "";
    const on = menu.querySelector(".on");   // scroll only the list itself: scrollIntoView also moved the whole sheet (owner's video, 125 s)
    if (on) menu.scrollTop = on.offsetTop - menu.clientHeight / 2 + on.offsetHeight / 2;
    const own = menu.querySelector('input[type="color"]');
    if (own) {
      own.oninput = (e) => set({ background: e.target.value }, true);
      own.onchange = (e) => { set({ background: e.target.value }); menu.classList.add("hidden"); paint(); };   // commit, so undo works (bug hunt #7)
    }
  }

  root.onclick = (e) => {
    const t = e.target;
    const menu = root.querySelector("#pf-menu");
    const frame = t.closest("[data-aspect]");
    if (frame) {
      buzz();
      if (frame.dataset.aspect === "custom") { customOpen = true; paint(); root.querySelector("#pf-w").focus(); return; }
      customOpen = false;
      const s = get();
      set({ aspect: frame.dataset.aspect, quality: QUALITIES.some((x) => x.v === s.quality) ? s.quality : 1080 });
      return paint();
    }
    if (t.closest('[data-pf="apply"]')) {
      buzz();
      const even = (n) => Math.round(Math.max(128, Math.min(3840, Number(n) || 0)) / 2) * 2;
      const w = even(root.querySelector("#pf-w").value), h = even(root.querySelector("#pf-h").value);
      customOpen = false;
      set({ aspect: `${w}:${h}`, quality: Math.min(w, h) });
      return paint();
    }
    const dd = t.closest("[data-dd]");
    if (dd) { buzz(); if (!menu.classList.contains("hidden") && menu._kind === dd.dataset.dd) return menu.classList.add("hidden"); menu._kind = dd.dataset.dd; return openMenu(dd.dataset.dd, dd); }
    const q = t.closest("[data-pick-q]"), f = t.closest("[data-pick-f]"), bg = t.closest("[data-pick-bg]");
    if (q) {
      buzz();
      const s = get(), v = Number(q.dataset.pickQ);
      if (isCustom(s.aspect)) {
        const { width, height } = frameSize(s.aspect, s.quality), k = v / Math.min(width, height);
        set({ aspect: `${Math.round((width * k) / 2) * 2}:${Math.round((height * k) / 2) * 2}`, quality: v });
      } else set({ quality: v });
      return paint();
    }
    if (f) { buzz(); set({ fps: Number(f.dataset.pickF) }); return paint(); }
    if (bg) { buzz(); set({ background: bg.dataset.pickBg }); return paint(); }
    if (!t.closest("#pf-menu")) menu?.classList.add("hidden");
  };

  paint();
  // first appearance: rows fade in one after another
  root.classList.add("stagger");
  [...root.children].forEach((c, i) => c.style.setProperty("--i", i));
  setTimeout(() => root.classList.remove("stagger"), 700);
  return { paint };
}
