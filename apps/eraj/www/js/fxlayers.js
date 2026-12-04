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
};
export const FX_ORDER = ["shake", "glow", "rgb", "zoomblur", "spin", "echo"];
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
