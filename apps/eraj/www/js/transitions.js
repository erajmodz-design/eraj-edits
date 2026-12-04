/* Переходы на стыке (owner 2026-12-04: tap the joint mark between two pieces on one row, like CapCut).
   The transition lives on the SECOND piece: B.tr = { id, dur }. Pieces never overlap, so each transition is two
   halves, like the in/out transitions of AMV editors (Alight, Xenoz lessons): the piece before the cut leaves
   (A, side "out", s goes 0 -> 1 up to the cut) and the next one arrives (B, side "in", s goes 1 -> 0 after it).
   Hard ease: slow at the ends, fastest at the cut, and the blur follows that speed, so the cut hides in the motion. */
import { bfxRender, isBfxCanvas } from "./blurfx.js";

/** Each preset: cat, name, why, f(s, side) -> look. s = 0 far from the cut, 1 at the cut (already eased).
 *  look: tx, ty (parts of the frame, wraps around), sc (scale), rot (deg), sx (horizontal squash for flips),
 *  blur {type, amt, ang, rgb}, rgb (split 0-100), flash (white 0-1), dark (black 0-1), iris (open part 0-1),
 *  wipe (covered part 0-1 + ang), glitch (0-1), echo (0-1). */
const dirB = (amt, ang) => ({ type: "dir", amt, ang });
const sideK = (side) => (side === "out" ? 1 : -1);
export const TR_CATS = [["all", "Все"], ["zoom", "Зум"], ["swipe", "Свайп"], ["rot", "Вращение"], ["light", "Свет"], ["glitch", "Глитч"], ["mask", "Маска"], ["3d", "3D"]];
export const TRANSITIONS = [
  // Зум
  { id: "zhit", cat: "zoom", name: "Зум-удар", why: "Кадр влетает в камеру и выходит из неё: самый частый переход в эдитах",
    f: (s, side) => ({ sc: side === "out" ? 1 + s * 0.9 : 1 + s * 0.6, blur: { type: "zoom", amt: s * 95 } }) },
  { id: "zrgb", cat: "zoom", name: "Зум + RGB", why: "Зум-удар с цветным разрывом на стыке",
    f: (s, side) => ({ sc: side === "out" ? 1 + s * 0.8 : 1 + s * 0.5, blur: { type: "zoom", amt: s * 90, rgb: 70 } }) },
  { id: "hyper", cat: "zoom", name: "Гиперпрыжок", why: "Очень сильный зум с копиями: прыжок в новую сцену",
    f: (s, side) => ({ sc: 1 + s * (side === "out" ? 1.6 : 1), blur: { type: "zoom", amt: s * 100, rgb: 40 }, echo: s }) },
  { id: "zrot", cat: "zoom", name: "Спин-зум", why: "Зум и поворот в одну сторону: по движению кадра",
    f: (s, side) => ({ sc: 1 + s * 0.7, rot: sideK(side) * s * 35, blur: { type: "spin", amt: s * 70 } }) },
  { id: "zback", cat: "zoom", name: "Отдаление", why: "Камера отъезжает назад, новый кадр приезжает из глубины",
    f: (s, side) => ({ sc: side === "out" ? 1 + s * 0.25 : 1 + s * 1.2, blur: { type: "zoom", amt: s * 80 } }) },
  // Свайп
  { id: "swl", cat: "swipe", name: "Свайп влево", why: "Кадр уезжает влево со смазом, новый въезжает справа",
    f: (s) => ({ tx: -s * 0.9, blur: dirB(s * 100, 0) }) },
  { id: "swr", cat: "swipe", name: "Свайп вправо", why: "То же в другую сторону: по направлению движения в кадре",
    f: (s) => ({ tx: s * 0.9, blur: dirB(s * 100, 0) }) },
  { id: "swu", cat: "swipe", name: "Свайп вверх", why: "Взлёт, прыжок, взгляд вверх",
    f: (s) => ({ ty: -s * 0.9, blur: dirB(s * 100, 90) }) },
  { id: "swd", cat: "swipe", name: "Свайп вниз", why: "Падение, удар сверху, приземление",
    f: (s) => ({ ty: s * 0.9, blur: dirB(s * 100, 90) }) },
  { id: "dash", cat: "swipe", name: "Рывок", why: "Короткий резкий сдвиг с сильным смазом и толчком зума",
    f: (s) => ({ tx: -s * 0.35, sc: 1 + s * 0.2, blur: dirB(s * 100, 0) }) },
  { id: "diag", cat: "swipe", name: "Диагональ", why: "Свайп по диагонали: динамичнее прямого",
    f: (s) => ({ tx: -s * 0.7, ty: -s * 0.5, blur: dirB(s * 100, 35) }) },
  // Вращение
  { id: "turn", cat: "rot", name: "Поворот", why: "Кадр поворачивается на стыке: ставь в сторону движения",
    f: (s, side) => ({ rot: sideK(side) * s * 90, sc: 1 + s * 0.3, blur: { type: "spin", amt: s * 90 } }) },
  { id: "whirl", cat: "rot", name: "Вихрь", why: "Сильный вихрь: смена сцены, магия, удар",
    f: (s, side) => ({ rot: sideK(side) * s * 180, sc: 1 + s * 0.5, blur: { type: "spin", amt: s * 100, rgb: 30 } }) },
  { id: "roll", cat: "rot", name: "Кувырок", why: "Полный оборот с зумом: эффектный переход на дроп",
    f: (s, side) => ({ rot: sideK(side) * s * 360, sc: 1 + s * 0.8, blur: { type: "spin", amt: s * 100 } }) },
  // Свет
  { id: "flash", cat: "light", name: "Вспышка", why: "Белая вспышка на стыке: на удар бита",
    f: (s) => ({ flash: Math.pow(s, 1.5) }) },
  { id: "flzoom", cat: "light", name: "Вспышка-зум", why: "Вспышка и толчок зума: самый сильный акцент",
    f: (s) => ({ flash: Math.pow(s, 1.3), sc: 1 + s * 0.35, blur: { type: "zoom", amt: s * 60 } }) },
  { id: "burn", cat: "light", name: "Засвет", why: "Тёплый засвет плёнки: мягкая смена сцены",
    f: (s) => ({ burn: Math.pow(s, 1.2) }) },
  { id: "dip", cat: "light", name: "Через чёрное", why: "Короткое затемнение: пауза, смена настроения",
    f: (s) => ({ dark: Math.pow(s, 0.8) }) },
  { id: "white", cat: "light", name: "В белое", why: "Мягко уходит в белый и выходит из него",
    f: (s) => ({ flash: Math.pow(s, 0.8) }) },
  // Глитч
  { id: "rgbtear", cat: "glitch", name: "RGB-разрыв", why: "Цвет разрывается на стыке",
    f: (s) => ({ rgb: s * 100, tx: (Math.random() - 0.5) * 0.04 * s }) },
  { id: "blocks", cat: "glitch", name: "Блоки", why: "Кадр рвётся на полосы: сбой, хакерская сцена",
    f: (s) => ({ glitch: s, rgb: s * 60 }) },
  { id: "noise", cat: "glitch", name: "Помехи", why: "Помехи ТВ и дрожь: старый экран, крипота",
    f: (s) => ({ glitch: s * 0.6, rgb: s * 40, tv: s, tx: (Math.random() - 0.5) * 0.03 * s }) },
  // Маска
  { id: "iris", cat: "mask", name: "Круг", why: "Кадр сжимается в круг, новый раскрывается из круга",
    f: (s) => ({ iris: 1 - s }) },
  { id: "wipe", cat: "mask", name: "Шторка", why: "Чёрная шторка закрывает кадр и открывает новый",
    f: (s, side) => ({ wipe: s, wang: side === "out" ? 0 : 180 }) },
  { id: "wdiag", cat: "mask", name: "Разрез", why: "Шторка по диагонали: резче и современнее",
    f: (s, side) => ({ wipe: s, wang: side === "out" ? 35 : 215 }) },
  // 3D
  { id: "flip", cat: "3d", name: "Переворот", why: "Кадр переворачивается как карточка",
    f: (s) => ({ sx: Math.max(0.02, 1 - s), dark: s * 0.4 }) },
  { id: "cube", cat: "3d", name: "Куб", why: "Кадры поворачиваются гранями куба",
    f: (s, side) => ({ sx: Math.max(0.02, 1 - s * 0.98), tx: sideK(side) * -s * 0.5, dark: s * 0.5, noWrap: 1 }) },
  { id: "tunnel", cat: "3d", name: "Туннель", why: "Пролёт сквозь кадр: копии уходят в глубину",
    f: (s, side) => ({ sc: 1 + s * (side === "out" ? 2.2 : 1.2), echo: s, blur: { type: "zoom", amt: s * 85 } }) },
];
export const trById = (id) => TRANSITIONS.find((x) => x.id === id);
const ease = (x) => x * x * x;   // hard graph: slow far from the cut, fastest at it

/** Which half of which transition this layer is in at time t: { tr, side, s } or null. */
export function trStateOf(l, t, layers, fps) {
  const near = 1.5 / fps;
  if (l.tr && trById(l.tr.id)) {   // B: arrives
    const half = Math.min(l.tr.dur / 2, l.duration);
    const k = t - l.start;
    if (k >= 0 && k < half) return { tr: trById(l.tr.id), side: "in", s: ease(1 - k / half) };
  }
  const end = l.start + l.duration;
  if (t <= end && t > end - 3) {   // A: leaves, if the piece right after it on its row has a transition
    const lane = l.lane || l.id;
    const b = layers.find((x) => x !== l && x.tr && Math.abs(x.start - end) < near && (x.lane || x.id) === lane && trById(x.tr.id));
    if (b) {
      const half = Math.min(b.tr.dur / 2, l.duration);
      const k = end - t;
      if (k < half) return { tr: trById(b.tr.id), side: "out", s: ease(1 - k / half) };
    }
  }
  return null;
}

let tc = null, tc2 = null;
const canv = (c, w, h) => { if (!c || c.width !== w || c.height !== h) { c = document.createElement("canvas"); c.width = w; c.height = h; } return c; };

/** Draws `pic` (the layer drawn alone on a frame-size transparent canvas) into ctx with the transition's look. */
export function drawTr(ctx, pic, st, lite) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const L = st.tr.f(st.s, st.side);
  const blur = L.blur && L.blur.amt > 0.5 ? L.blur : null;
  // Lag at joints (owner 2026-12-04): every frame copied the whole picture and sent it to the GPU at full size.
  // While playing the copy is half size (4x less to upload; the GL pass is half size anyway); when nothing goes to the
  // GPU, or the picture is not the GL canvas itself, the layer picture is used as it is.
  const needGl = !!blur || L.rgb > 0.5;
  let img = pic;
  if (lite && needGl) {
    tc = canv(tc, Math.max(2, W >> 1), Math.max(2, H >> 1));
    const tx = tc.getContext("2d");
    tx.globalCompositeOperation = "copy"; tx.drawImage(pic, 0, 0, tc.width, tc.height); tx.globalCompositeOperation = "source-over";
    img = tc;
  } else if (needGl && isBfxCanvas(pic)) {
    tc = canv(tc, W, H);
    const tx = tc.getContext("2d");
    tx.globalCompositeOperation = "copy"; tx.drawImage(pic, 0, 0, W, H); tx.globalCompositeOperation = "source-over";
    img = tc;
  }
  if (blur) img = bfxRender(img, { type: blur.type, ang: blur.ang || 0, rgb: blur.rgb || 0, cx: 0.5, cy: 0.5 }, blur.amt, lite, img === tc);
  else if (L.rgb > 0.5) img = bfxRender(img, { type: "rgb", ang: 0 }, L.rgb, lite, img === tc);
  if (blur && L.rgb > 0.5) { tc2 = canv(tc2, img.width, img.height); const t2 = tc2.getContext("2d"); t2.globalCompositeOperation = "copy"; t2.drawImage(img, 0, 0); img = bfxRender(tc2, { type: "rgb", ang: 0 }, L.rgb, lite, true); }
  const sc = L.sc || 1, rot = ((L.rot || 0) * Math.PI) / 180, sx = L.sx ?? 1;
  const cover = Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)) * Math.max(W / H, H / W);
  ctx.save();
  if (L.iris != null && L.iris < 1) {   // circle: outside is black
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.max(0.001, L.iris) * Math.hypot(W, H) / 2, 0, Math.PI * 2); ctx.clip();
  }
  const draw1 = (ox, oy) => {
    ctx.save();
    ctx.translate(W / 2 + ox, H / 2 + oy); ctx.rotate(rot); ctx.scale(sc * cover * sx, sc * cover);
    ctx.drawImage(img, -W / 2, -H / 2, W, H);
    ctx.restore();
  };
  const ox = (L.tx || 0) * W, oy = (L.ty || 0) * H;
  if (L.glitch > 0.02) {   // horizontal strips shifted sideways
    const n = 9, seed = Math.floor(performance.now() / 70);
    for (let i = 0; i < n; i++) {
      const y0 = (i / n) * H, hh = H / n + 1, r = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453, off = ((r - Math.floor(r)) - 0.5) * 0.35 * W * L.glitch;
      ctx.save(); ctx.beginPath(); ctx.rect(0, y0, W, hh); ctx.clip(); draw1(ox + off, oy); if (!L.noWrap) { draw1(ox + off - W, oy); draw1(ox + off + W, oy); } ctx.restore();
    }
  } else {
    draw1(ox, oy);
    if (!L.noWrap && (ox || oy)) {   // slides wrap around: the frame never shows an empty edge
      if (ox) draw1(ox - Math.sign(ox) * W, oy);
      if (oy) draw1(ox, oy - Math.sign(oy) * H);
      if (ox && oy) draw1(ox - Math.sign(ox) * W, oy - Math.sign(oy) * H);
    }
  }
  if (L.echo > 0.02) {   // copies flying out of the frame
    ctx.globalCompositeOperation = "screen";
    for (let k = 1; k <= 3; k++) {
      const z = 1 + k * 0.18 * L.echo; ctx.globalAlpha = 0.35 * L.echo * (1 - k / 4);
      ctx.drawImage(img, W / 2 - (W * z * sc) / 2, H / 2 - (H * z * sc) / 2, W * z * sc, H * z * sc);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }
  if (L.wipe > 0) {   // black bar coming in from one side
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(((L.wang || 0) * Math.PI) / 180);
    const D = Math.hypot(W, H); ctx.fillStyle = "#000"; ctx.fillRect(-D / 2, -D / 2, D * L.wipe, D);
    ctx.restore();
  }
  if (L.dark > 0) { ctx.globalAlpha = Math.min(1, L.dark); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if (L.flash > 0) { ctx.globalAlpha = Math.min(1, L.flash); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if (L.burn > 0) {
    ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = Math.min(1, L.burn);
    const g = ctx.createRadialGradient(W * 0.7, H * 0.3, 0, W * 0.7, H * 0.3, Math.max(W, H));
    g.addColorStop(0, "#fff3d6"); g.addColorStop(0.45, "#ff9a3c"); g.addColorStop(1, "#5a1a00");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }
  if (L.tv > 0.02) {
    ctx.globalAlpha = 0.25 * L.tv; ctx.fillStyle = "#000";
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 2);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
