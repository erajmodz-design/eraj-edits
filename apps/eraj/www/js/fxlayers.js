/* Эффект-слой (owner 2026-12-04, like Blurrr's Fx clips): a bar on the timeline that changes everything drawn UNDER
   it for its length. l = { type: "fx", fx: { kind, ...params }, start, duration }. Every param is keyable as "fx.<p>".
   Drawing: the frame so far is copied to a scratch canvas, then drawn back changed (shake = moved/turned/zoomed
   with a smear along the shake; others go through the blurfx.js shader or 2D filters). */
import { bfxRender } from "./blurfx.js";

/** Params: [key, name, min, max, default, unit, main]. main = shown at once (owner: easy on top, full control under «Ещё»). */
export const FX_KINDS = {
  shake: { name: "Шейк", ic: "shake", params: [
    ["amt", "Сила", 0, 100, 60, "", 1], ["freq", "Частота", 1, 30, 12, "", 1], ["decay", "Затухание", 0, 2, 0.3, " с", 1],
    ["ax", "Сила X", 0, 200, 100, "%"], ["ay", "Сила Y", 0, 200, 100, "%"], ["rot", "Поворот", 0, 20, 3, "°"], ["zoom", "Зум", 0, 30, 3, "%"],
    ["smear", "Смаз", 0, 100, 40, ""], ["ang", "Угол", -180, 180, 0, "°"], ["smooth", "Плавность", 0, 100, 40, ""], ["seed", "Случай", 1, 99, 7, ""]],
    presets: [
      ["hit", "Удар", { amt: 70, freq: 14, decay: 0.35, rot: 3, zoom: 4, smear: 50, smooth: 30 }, "Сильно на ударе бита и быстро гаснет"],
      ["soft", "Мягкий", { amt: 22, freq: 2.5, decay: 0, rot: 1, zoom: 1, smear: 0, smooth: 100 }, "Плавное покачивание: спокойные сцены, панорамы"],
      ["random", "Случайный", { amt: 45, freq: 9, decay: 0, rot: 2, zoom: 2, smear: 25, smooth: 40 }, "Рваная тряска без ритма: драки, взрывы"],
      ["camera", "Камера", { amt: 14, freq: 1.3, decay: 0, rot: 0.6, zoom: 1.5, smear: 0, smooth: 100 }, "Как с рук: живой кадр без явной тряски"],
      ["quake", "Землетрясение", { amt: 90, freq: 22, decay: 0, rot: 2, zoom: 3, smear: 45, smooth: 10 }, "Мощная постоянная тряска: дроп, разрушения"],
      ["vert", "Вертикальный", { amt: 65, freq: 12, decay: 0.3, ax: 0, ay: 130, rot: 0, zoom: 2, smear: 50, smooth: 30 }, "Удар сверху вниз: приземление, бас"],
      ["pulse", "Пульс", { amt: 0, freq: 4, decay: 0.45, rot: 0, zoom: 10, smear: 30, smooth: 100 }, "Кадр толкается вперёд и назад, без сдвига"],
      ["jitter", "Дрожь", { amt: 10, freq: 26, decay: 0, rot: 0.4, zoom: 0, smear: 0, smooth: 0 }, "Мелкая нервная дрожь: напряжение, страх"],
      ["spin", "Кручение", { amt: 15, freq: 6, decay: 0.4, rot: 12, zoom: 6, smear: 40, smooth: 60 }, "Удар с поворотом кадра"],
      ["heavy", "Тяжёлый", { amt: 100, freq: 9, decay: 0.6, rot: 5, zoom: 6, smear: 70, smooth: 50 }, "Самый сильный удар со смазом"]] },
  glow: { name: "Свечение", ic: "spark", params: [["amt", "Сила", 0, 100, 60, "", 1], ["rad", "Радиус", 1, 60, 18, "", 1], ["thr", "Порог", 0, 100, 55, "", 1], ["sat", "Цвет", 0, 200, 120, "%"]],
    presets: [["soft", "Мягкое", { amt: 45, rad: 24, thr: 45 }, "Лёгкое сияние светлых мест"], ["bloom", "Блум", { amt: 80, rad: 34, thr: 60 }, "Яркий ореол вокруг света"],
      ["neon", "Неон", { amt: 90, rad: 12, thr: 70, sat: 180 }, "Сочный цветной контур света"], ["dream", "Мечта", { amt: 60, rad: 50, thr: 25 }, "Весь кадр в мягкой дымке"],
      ["flash", "Вспышка", { amt: 100, rad: 40, thr: 20 }, "Кадр вспыхивает: поставь ключи 0 → 100 → 0"]] },
  rgb: { name: "RGB-сдвиг", ic: "rgb", params: [["amt", "Сила", 0, 100, 40, "", 1], ["ang", "Угол", -180, 180, 0, "°", 1]],
    presets: [["light", "Лёгкий", { amt: 20 }, "Тонкий цветной край"], ["hit", "Удар", { amt: 70 }, "Сильный разрыв цвета на ударе"], ["vert", "Вертикальный", { amt: 45, ang: 90 }, "Сдвиг вверх-вниз"]] },
  zoomblur: { name: "Зум-блюр", ic: "zoomblur", params: [["amt", "Сила", 0, 100, 50, "", 1], ["rgb", "RGB", 0, 100, 0, "", 1], ["cx", "Центр X", 0, 100, 50, "%"], ["cy", "Центр Y", 0, 100, 50, "%"]],
    presets: [["light", "Лёгкий", { amt: 25 }, "Чуть смазанный зум"], ["burst", "Взрыв", { amt: 85, rgb: 40 }, "Зум-удар с цветом, как Zoom Burst"], ["tunnel", "Туннель", { amt: 100, rgb: 0 }, "Кадр улетает в центр"]] },
  spin: { name: "Вихрь", ic: "spin", params: [["amt", "Сила", 0, 100, 50, "", 1], ["rgb", "RGB", 0, 100, 0, "", 1], ["cx", "Центр X", 0, 100, 50, "%"], ["cy", "Центр Y", 0, 100, 50, "%"]],
    presets: [["light", "Лёгкий", { amt: 25 }, "Слегка закрученный кадр"], ["storm", "Буря", { amt: 85, rgb: 30 }, "Сильный вихрь для перехода"]] },
  echo: { name: "Эхо", ic: "echo", params: [["amt", "Сила", 0, 100, 55, "", 1], ["n", "Копии", 1, 6, 3, "", 1], ["step", "Размер", 0, 30, 8, "%", 1], ["freq", "Пульс", 0, 10, 2, ""]],
    presets: [["ghost", "Призрак", { amt: 55, n: 3, step: 8, freq: 2 }, "Полупрозрачные копии расходятся от кадра"], ["burst", "Удар", { amt: 90, n: 5, step: 14, freq: 0 }, "Резкий взрыв копий на ударе"],
      ["soft", "Тень", { amt: 35, n: 2, step: 4, freq: 1 }, "Лёгкий след"]] },
  /* Частицы (owner 2026-12-04, reference reel: dust/space behind the title): drawn ON TOP of what is under the bar.
     Every particle's place is a formula of time (no state), so scrubbing and export give the same frame. */
  particles: { name: "Частицы", ic: "dots", params: [
    ["n", "Количество", 10, 400, 120, "", 1], ["size", "Размер", 1, 40, 4, "", 1], ["spd", "Скорость", 0, 100, 10, "", 1],
    ["ang", "Направление", -180, 180, -90, "°"], ["rad", "Из центра", 0, 100, 0, "%"], ["tw", "Мерцание", 0, 100, 30, ""],
    ["glow", "Свечение", 0, 100, 50, ""], ["hue", "Цвет", 0, 360, 40, "°"], ["sat", "Насыщенность", 0, 100, 20, "%"],
    ["wob", "Колыхание", 0, 100, 40, ""], ["op", "Прозрачность", 0, 100, 100, "%"], ["seed", "Случай", 1, 99, 7, ""]],
    presets: [
      ["dust", "Пыль", { n: 120, size: 3, spd: 6, ang: -60, rad: 0, tw: 30, glow: 40, hue: 40, sat: 15, wob: 60 }, "Тёплая пыль медленно плывёт в свете"],
      ["space", "Космос", { n: 220, size: 2.5, spd: 3, ang: 0, rad: 0, tw: 90, glow: 60, hue: 220, sat: 30, wob: 0 }, "Мерцающие звёзды, как фон в начале ролика"],
      ["sparks", "Искры", { n: 90, size: 4, spd: 45, ang: -90, rad: 0, tw: 70, glow: 85, hue: 25, sat: 95, wob: 30 }, "Огненные искры летят вверх"],
      ["warp", "Гиперпрыжок", { n: 200, size: 3, spd: 60, rad: 100, tw: 0, glow: 70, hue: 200, sat: 40, wob: 0 }, "Звёзды летят на тебя из центра"],
      ["snow", "Снег", { n: 160, size: 4, spd: 12, ang: 95, rad: 0, tw: 0, glow: 20, hue: 200, sat: 10, wob: 70 }, "Снег падает и покачивается"],
      ["ash", "Пепел", { n: 100, size: 3, spd: 10, ang: -80, rad: 0, tw: 40, glow: 50, hue: 20, sat: 70, wob: 80 }, "Тлеющий пепел поднимается"]] },
  /* Панели (owner 2026-12-04, reference reel ending: the frame split into panels that slide in). fx.mode = v | h | grid | slant. */
  panels: { name: "Панели", ic: "grid", params: [
    ["n", "Панели", 2, 6, 3, "", 1], ["gap", "Зазор", 0, 40, 8, "", 1], ["anim", "Появление", 0, 1.5, 0.45, " с", 1],
    ["shift", "Разный кадр", 0, 100, 40, ""], ["tilt", "Наклон", -30, 30, 0, "°"], ["round", "Скругление", 0, 40, 6, ""], ["bgd", "Фон за панелями", 0, 100, 60, "%"]],
    presets: [
      ["v3", "3 столбца", { mode: "v", n: 3, gap: 8, tilt: 0 }, "Кадр режется на 3 столбца, они въезжают по очереди"],
      ["h3", "3 полосы", { mode: "h", n: 3, gap: 8, tilt: 0 }, "Три горизонтальные полосы"],
      ["grid", "Сетка 2×2", { mode: "grid", n: 2, gap: 8, tilt: 0 }, "Четыре окна, как коллаж"],
      ["slant", "Наклонные", { mode: "v", n: 3, gap: 10, tilt: 14 }, "Косые панели, как в манге"]] },
};
export const FX_ORDER = ["shake", "glow", "rgb", "zoomblur", "spin", "echo", "particles", "panels"];
export const FX_SOON = [["Молния", "zap"], ["Глитч", "glitch"], ["Волна", "wave"], ["Виньетка", "vignette"], ["Старый ТВ", "tv"], ["Тритон", "drop"]];

export const fxDefaults = (kind) => Object.fromEntries(FX_KINDS[kind].params.map((p) => [p[0], p[4]]));
export function newFxLayer(kind, start, duration = 1.5) {
  return { type: "fx", fx: { kind, preset: FX_KINDS[kind].presets[0][0], ...fxDefaults(kind), ...FX_KINDS[kind].presets[0][2] }, start, duration, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 };
}

/* ---------- smooth random (value noise): smooth 0 = jumps, 100 = soft waves ---------- */
const hash = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
function noise(t, s, smooth) {
  const i = Math.floor(t), f = t - i, a = hash(i, s), b = hash(i + 1, s);
  const k = smooth / 100, e = f * f * (3 - 2 * f);
  return a + (b - a) * (k * e + (1 - k) * (f > 0.5 ? 1 : 0));
}
/** Shake at `local` seconds into the bar: offsets as parts of W/H, angle in radians, zoom factor. */
export function shakeAt(p, local) {
  const env = p.decay > 0.001 ? Math.exp(-3 * local / p.decay) : 1;
  const q = local * p.freq, s = p.seed || 7, a = (p.amt / 100) * 0.06 * env;
  let dx = noise(q, s, p.smooth) * a * (p.ax ?? 100) / 100, dy = noise(q, s + 17, p.smooth) * a * (p.ay ?? 100) / 100;
  if (p.ang) { const r = p.ang * Math.PI / 180, c = Math.cos(r), n = Math.sin(r); [dx, dy] = [dx * c - dy * n, dx * n + dy * c]; }
  const rot = noise(q, s + 31, p.smooth) * (p.rot || 0) * env * Math.PI / 180;
  const zoom = 1 + Math.abs(noise(q * 0.9, s + 47, p.smooth)) * (p.zoom || 0) / 100 * env;
  return { dx, dy, rot, zoom };
}

let scr = null, scr2 = null;
const scratch = (w, h) => { if (!scr || scr.width !== w || scr.height !== h) { scr = document.createElement("canvas"); scr.width = w; scr.height = h; } return scr; };
const scratch2 = (w, h) => { if (!scr2 || scr2.width !== w || scr2.height !== h) { scr2 = document.createElement("canvas"); scr2.width = w; scr2.height = h; } return scr2; };

/**
 * Changes what `ctx` holds now (everything under the bar). get(p) = the param's value at this moment (keys applied).
 * lite = while playing: lighter blur passes.
 */
export function applyFx(ctx, l, local, get, fps, bg, lite) {
  const W = ctx.canvas.width, H = ctx.canvas.height, kind = l.fx?.kind;
  if (!FX_KINDS[kind]) return;
  const p = Object.fromEntries(FX_KINDS[kind].params.map(([k]) => [k, get(k)]));
  if (kind === "particles") return drawParticles(ctx, p, local, W, H, l.fx);
  const s = scratch(W, H), sx = s.getContext("2d");
  sx.globalCompositeOperation = "copy"; sx.filter = "none"; sx.globalAlpha = 1;
  sx.drawImage(ctx.canvas, 0, 0);
  sx.globalCompositeOperation = "source-over";
  if (kind === "shake") {
    const a = shakeAt(p, local);
    let pic = s;
    if (p.smear > 0) {   // smear along the shake's own movement between this frame and the one before
      const b = shakeAt(p, Math.max(0, local - 1 / fps));
      const vx = (a.dx - b.dx) * W, vy = (a.dy - b.dy) * H, len = Math.hypot(vx, vy) / Math.max(W, H) + Math.abs(a.rot - b.rot) * 0.3 + Math.abs(a.zoom - b.zoom);
      const amt = Math.min(100, len / 0.14 * 100 * (p.smear / 100) * 2.2);
      if (amt > 0.5) pic = bfxRender(s, { type: "dir", ang: Math.atan2(vy, vx) * 180 / Math.PI, rgb: 0 }, amt, lite);
    }
    const cover = Math.abs(Math.cos(a.rot)) + Math.abs(Math.sin(a.rot)) * Math.max(W / H, H / W) + 2 * Math.max(Math.abs(a.dx), Math.abs(a.dy));   // never show the edges
    ctx.save();
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2 + a.dx * W, H / 2 + a.dy * H); ctx.rotate(a.rot); ctx.scale(a.zoom * cover, a.zoom * cover);
    ctx.drawImage(pic, -W / 2, -H / 2, W, H);
    ctx.restore();
    return;
  }
  if (kind === "glow") {   // bright parts only (contrast pushes darks out), blurred and added on top
    if (p.amt <= 0) return;
    const g = scratch2(Math.max(1, W >> 1), Math.max(1, H >> 1)), gx = g.getContext("2d");
    const th = p.thr / 100;
    gx.globalCompositeOperation = "copy";
    gx.filter = `brightness(${(1 - th * 0.75).toFixed(3)}) contrast(${(1 + th * 5).toFixed(2)}) saturate(${(p.sat / 100).toFixed(2)}) blur(${(p.rad * Math.min(W, H) / 1400).toFixed(1)}px)`;
    gx.drawImage(s, 0, 0, g.width, g.height);
    gx.filter = "none";
    ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = Math.min(1, p.amt / 70);
    ctx.drawImage(g, 0, 0, W, H);
    if (p.amt > 70) { ctx.globalAlpha = (p.amt - 70) / 30; ctx.drawImage(g, 0, 0, W, H); }
    ctx.restore();
    return;
  }
  if (kind === "rgb" || kind === "zoomblur" || kind === "spin") {
    if (p.amt <= 0.5) return;
    const fx = kind === "rgb" ? { type: "rgb", ang: p.ang || 0 } : { type: kind === "spin" ? "spin" : "zoom", rgb: p.rgb || 0, cx: (p.cx ?? 50) / 100, cy: (p.cy ?? 50) / 100 };
    ctx.drawImage(bfxRender(s, fx, p.amt, lite), 0, 0, W, H);
    return;
  }
  if (kind === "panels") return drawPanels(ctx, s, p, local, W, H, l.fx.mode || "v", bg);
  if (kind === "echo") {   // copies grow out of the frame and fade; Пульс makes them breathe
    if (p.amt <= 0) return;
    const n = Math.round(p.n), pulse = p.freq > 0 ? 0.6 + 0.4 * Math.sin(local * p.freq * Math.PI * 2) : 1;
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (let k = 1; k <= n; k++) {
      const z = 1 + (p.step / 100) * k * pulse;
      ctx.globalAlpha = (p.amt / 100) * 0.55 * (1 - (k - 1) / (n + 0.5));
      ctx.drawImage(s, W / 2 - (W * z) / 2, H / 2 - (H * z) / 2, W * z, H * z);
    }
    ctx.restore();
  }
}

/* ---------- Частицы ---------- */
const prnd = (i, k, s) => { const x = Math.sin(i * 12.9898 + k * 78.233 + s * 37.719) * 43758.5453; return x - Math.floor(x); };
const sprites = new Map();
function sprite(hue, sat, glow) {
  const key = `${Math.round(hue)}|${Math.round(sat)}|${Math.round(glow / 10)}`;
  let c = sprites.get(key);
  if (c) return c;
  if (sprites.size > 40) sprites.clear();
  c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32), core = 0.18 + 0.3 * (1 - glow / 100);
  g.addColorStop(0, "#fff"); g.addColorStop(core, `hsla(${hue},${sat}%,${85 - sat * 0.25}%,1)`);
  g.addColorStop(Math.min(0.95, core + 0.12 + glow / 300), `hsla(${hue},${sat}%,60%,${0.25 + glow / 250})`); g.addColorStop(1, `hsla(${hue},${sat}%,50%,0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  sprites.set(key, c);
  return c;
}
function drawParticles(ctx, p, t, W, H) {
  const n = Math.round(p.n), sd = p.seed || 7, k = (p.rad || 0) / 100, v = (p.spd / 100) * 0.35;
  const a = (p.ang || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), u = Math.min(W, H) / 720;
  const img = sprite(p.hue, p.sat, p.glow), frac = (x) => x - Math.floor(x);
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const z = 0.35 + 0.65 * prnd(i, 3, sd);   // depth: near ones are bigger and faster
    const ph = prnd(i, 4, sd) * 6.283, wob = (p.wob / 100) * 0.03 * Math.sin(t * (0.6 + prnd(i, 5, sd)) * 2 + ph);
    let x = frac(prnd(i, 1, sd) + ca * v * z * t - sa * wob), y = frac(prnd(i, 2, sd) + sa * v * z * t * (W / H) + ca * wob);
    let size = p.size * z * u * 2.2, al = 1;
    if (k > 0) {   // flying out of the centre: each one on its own ray, speeding up and growing
      const d = frac(prnd(i, 2, sd) + v * 1.6 * t * (0.5 + z)), r = d * d * 0.8, ang = prnd(i, 1, sd) * 6.283;
      const wx = 0.5 + Math.cos(ang) * r * Math.max(1, H / W), wy = 0.5 + Math.sin(ang) * r * Math.max(1, W / H);
      x = x + (wx - x) * k; y = y + (wy - y) * k; size *= 1 - k + k * (0.3 + d * 2.2); al *= 1 - k + k * Math.min(1, d * 4);
    }
    if (p.tw > 0) al *= 1 - (p.tw / 100) * (0.5 + 0.5 * Math.sin(t * (2 + prnd(i, 6, sd) * 5) + ph));
    al *= (p.op ?? 100) / 100;
    if (al <= 0.01) continue;
    ctx.globalAlpha = Math.min(1, al);
    const s = size * (1 + p.glow / 60);
    ctx.drawImage(img, x * W - s, y * H - s, s * 2, s * 2);
  }
  ctx.restore();
}

/* ---------- Панели ---------- */
function drawPanels(ctx, s, p, t, W, H, mode, bg) {
  const n = Math.round(p.n), gap = (p.gap / 720) * Math.min(W, H) * 2, tilt = Math.tan((p.tilt || 0) * Math.PI / 180);
  const cells = [];
  if (mode === "grid") { for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cells.push([c / n, r / n, 1 / n, 1 / n]); }
  else for (let k = 0; k < n; k++) cells.push(mode === "h" ? [0, k / n, 1, 1 / n] : [k / n, 0, 1 / n, 1]);
  ctx.save(); ctx.fillStyle = bg || "#000"; ctx.fillRect(0, 0, W, H);
  if (p.bgd > 0) {   // behind the panels: the same frame, blurred and darkened (reference reel's card ending)
    ctx.filter = `blur(${Math.round(Math.min(W, H) / 60)}px) brightness(${(1 - p.bgd / 100 * 0.85).toFixed(2)})`;
    ctx.drawImage(s, -W * 0.04, -H * 0.04, W * 1.08, H * 1.08); ctx.filter = "none";
  }
  const step = p.anim > 0 ? p.anim * 0.35 : 0;
  cells.forEach(([cx, cy, cw, ch], k) => {
    const e0 = p.anim > 0 ? Math.max(0, Math.min(1, (t - k * step) / p.anim)) : 1;
    if (e0 <= 0) return;
    const e = 1 - Math.pow(1 - e0, 3);
    const x0 = cx * W + gap / 2, y0 = cy * H + gap / 2, w = cw * W - gap, h = ch * H - gap;
    const off = (1 - e) * (mode === "h" ? (k % 2 ? 1 : -1) * W : (k % 2 ? 1 : -1) * H);
    const dx = mode === "h" ? off : 0, dy = mode === "h" ? 0 : off, sk = tilt * h / 2;
    ctx.save(); ctx.globalAlpha = Math.min(1, e * 1.4); ctx.translate(dx, dy);
    ctx.beginPath();
    const r = Math.min(w, h) * (p.round / 100);
    if (sk) { ctx.moveTo(x0 + sk, y0); ctx.lineTo(x0 + w + sk, y0); ctx.lineTo(x0 + w - sk, y0 + h); ctx.lineTo(x0 - sk, y0 + h); ctx.closePath(); }
    else if (ctx.roundRect) ctx.roundRect(x0, y0, w, h, r); else ctx.rect(x0, y0, w, h);
    ctx.clip();
    const z = 1 + (p.shift / 100) * 0.25 * (k % 3), pxs = ((k * 0.37) % 1 - 0.5) * (p.shift / 100) * 0.3 * W;   // Разный кадр: every panel a different zoom/part
    const mx = x0 + w / 2, my = y0 + h / 2;
    ctx.translate(mx, my); ctx.scale(z, z); ctx.translate(-mx + pxs * (mode === "h" ? 1 : 0.4), -my);
    ctx.drawImage(s, 0, 0, W, H);
    ctx.restore();
  });
  ctx.restore();
}
