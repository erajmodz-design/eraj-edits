/* Layers drawn over the main track: overlay media, text/subtitles and 3D objects. Shared by preview and export. */
import { render3D } from "./three3d.js";
import { drawShape } from "./shapes.js";
import { animState } from "./anim.js";
import { drawFit } from "./timeline.js";
import { transformAt, layerAt } from "./keyframes.js";
import { applyGL, needsGL } from "./glfx.js";

export const TEXT_STYLES = [
  { id: "classic", name: "Классика" },
  { id: "neon", name: "Неон" },
  { id: "chrome", name: "Хром" },
  { id: "yellow", name: "Жёлтый" },
  { id: "block", name: "Плашка" },
];
const FONTS = { classic: "Oswald", neon: "Unbounded", chrome: "Unbounded", yellow: "Russo One", block: "Russo One" };
const WEIGHT = { classic: 600, neon: 800, chrome: 800, yellow: 400, block: 400 };

/** Настроить, like CapCut (owner 2026-11-30). css = canvas filter, gl = own shader (glfx.js). Order = the icon row. */
export const ADJUST = [
  { key: "brightness", name: "Яркость", min: -100, max: 100, ic: "sun" },
  { key: "contrast", name: "Контраст", min: -100, max: 100, ic: "contrast" },
  { key: "saturation", name: "Насыщенность", min: -100, max: 100, ic: "drop" },
  { key: "vibrance", name: "Чистота цвета", short: "Чистота", min: -100, max: 100, ic: "vib" },
  { key: "sharpen", name: "Резкость", min: 0, max: 100, ic: "sharp" },
  { key: "clarity", name: "Чёткость", min: 0, max: 100, ic: "clarity" },
  { key: "highlights", name: "Света", min: -100, max: 100, ic: "hi" },
  { key: "shadows", name: "Тени", min: -100, max: 100, ic: "sh" },
  { key: "whites", name: "Белый", min: -100, max: 100, ic: "wh" },
  { key: "blacks", name: "Чёрный", min: -100, max: 100, ic: "bl" },
  { key: "temp", name: "Температура", min: -100, max: 100, ic: "temp" },
  { key: "tint", name: "Тон", min: -100, max: 100, ic: "tint" },
  { key: "fade", name: "Выцветание", min: 0, max: 100, ic: "fade" },
  { key: "vignette", name: "Виньетка", min: 0, max: 100, ic: "vig" },
  { key: "grain", name: "Зернистость", min: 0, max: 100, ic: "grain" },
  { key: "hue", name: "Оттенок", min: -180, max: 180, ic: "hue" },
  { key: "blur", name: "Размытие", min: 0, max: 100, ic: "blur" },
  { key: "bw", name: "Ч/Б", min: 0, max: 100, ic: "bw" },
  { key: "sepia", name: "Сепия", min: 0, max: 100, ic: "sepia" },
];

/** Picture through the colour shader when a GL setting is on; else the picture itself. */
function graded(img, w, h, a, seed, id) {
  if (!needsGL(a, id)) return img;
  return applyGL(img, w, h, a || {}, seed, id) || img;
}
const seedOf = (t) => Math.floor((t || 0) * 24);   // grain moves 24 times a second
let tmpCanvas = null;
function scratch(w, h) {
  if (!tmpCanvas) tmpCanvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : document.createElement("canvas");
  if (tmpCanvas.width !== w || tmpCanvas.height !== h) { tmpCanvas.width = w; tmpCanvas.height = h; } else tmpCanvas.getContext("2d").clearRect(0, 0, w, h);
  return tmpCanvas;
}

/** CSS/canvas filter string for a clip's adjustments; blur is scaled to the frame width. */
export function filterOf(a, frameW) {
  if (!a) return "none";
  const f = [];
  if (a.brightness) f.push(`brightness(${1 + a.brightness / 100})`);
  if (a.contrast) f.push(`contrast(${1 + a.contrast / 100})`);
  if (a.saturation) f.push(`saturate(${1 + a.saturation / 100})`);
  if (a.hue) f.push(`hue-rotate(${a.hue}deg)`);
  if (a.bw) f.push(`grayscale(${a.bw / 100})`);
  if (a.sepia) f.push(`sepia(${a.sepia / 100})`);
  if (a.blur) f.push(`blur(${((a.blur / 100) * 24 * frameW) / 1080}px)`);
  return f.length ? f.join(" ") : "none";
}

export const layerActive = (l, t) => t >= l.start && t < l.start + l.duration;

/** Size of the layer's box in frame pixels (before rotation). */
export function layerBox(ctx, l, W, H = W) {
  if (l.type === "media" && l.fit && l.w && l.h) {   // full-frame picture (old main track): fit, then scale
    const k = (l.fit === "cover" ? Math.max(W / l.w, H / l.h) : Math.min(W / l.w, H / l.h)) * (l.scale ?? 1);
    return { w: l.w * k, h: l.h * k };
  }
  if (l.type === "text") {
    setFont(ctx, l, W);
    const lines = l.text.split("\n");
    const lh = l.size * W * 1.15;
    const w = Math.max(...lines.map((s) => ctx.measureText(s).width)) + l.size * W * 0.6;
    return { w, h: lines.length * lh + l.size * W * 0.3 };
  }
  if (l.type === "shape3d" || l.type === "shape") return { w: l.scale * W, h: l.scale * W };
  const w = l.scale * W;
  return { w, h: w * (l.h / l.w) };
}

function setFont(ctx, l, W) {
  ctx.font = `${WEIGHT[l.style] || 600} ${Math.round(l.size * W)}px "${FONTS[l.style] || "Oswald"}"`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
}

function drawText(ctx, l, W, box) {
  setFont(ctx, l, W);
  const px = l.size * W;
  const lines = l.text.split("\n");
  const lh = px * 1.15;
  const y0 = -((lines.length - 1) * lh) / 2;
  if (l.style === "block") {
    ctx.fillStyle = "#ff1f3d";
    ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
  }
  lines.forEach((line, i) => {
    const y = y0 + i * lh;
    if (l.style === "classic") {
      ctx.lineJoin = "round"; ctx.lineWidth = px * 0.16; ctx.strokeStyle = "#000"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = l.color || "#fff"; ctx.fillText(line, 0, y);
    } else if (l.style === "neon") {
      ctx.shadowColor = "#ff1f3d"; ctx.shadowBlur = px * 0.6; ctx.fillStyle = "#fff";
      ctx.fillText(line, 0, y); ctx.fillText(line, 0, y);
      ctx.shadowBlur = 0;
    } else if (l.style === "chrome") {
      const g = ctx.createLinearGradient(0, y - px / 2, 0, y + px / 2);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.45, "#a9a9b6"); g.addColorStop(0.52, "#ffffff"); g.addColorStop(1, "#5d5d6a");
      ctx.lineWidth = px * 0.08; ctx.strokeStyle = "#ff1f3d"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = g; ctx.fillText(line, 0, y);
    } else if (l.style === "yellow") {
      ctx.lineJoin = "round"; ctx.lineWidth = px * 0.18; ctx.strokeStyle = "#000"; ctx.strokeText(line, 0, y);
      ctx.fillStyle = "#ffe600"; ctx.fillText(line, 0, y);
    } else {
      ctx.fillStyle = "#fff"; ctx.fillText(line, 0, y);
    }
  });
}

function flashOver(ctx, st, W, H) {
  if (!st.flash) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = st.flash * 0.9;
  ctx.fillStyle = st.flashColor;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/* ---------- transforms: position, rotation, scale, skew, 3D tilt with perspective ---------- */
const DEG = Math.PI / 180;
let tmp3d = null;

/** Draws a triangle of `img` (source points s) onto ctx at destination points d with an affine map. */
function drawTri(ctx, img, s0, s1, s2, d0, d1, d2) {
  const den = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]);
  if (!den) return;
  const a = ((d1[0] - d0[0]) * (s2[1] - s0[1]) - (d2[0] - d0[0]) * (s1[1] - s0[1])) / den;
  const b = ((d1[1] - d0[1]) * (s2[1] - s0[1]) - (d2[1] - d0[1]) * (s1[1] - s0[1])) / den;
  const c = ((d2[0] - d0[0]) * (s1[0] - s0[0]) - (d1[0] - d0[0]) * (s2[0] - s0[0])) / den;
  const d = ((d2[1] - d0[1]) * (s1[0] - s0[0]) - (d1[1] - d0[1]) * (s2[0] - s0[0])) / den;
  const e = d0[0] - a * s0[0] - c * s0[1], f = d0[1] - b * s0[0] - d * s0[1];
  // grow the clip triangle a little so neighbouring triangles leave no hairline gaps
  const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3;
  const g = (p) => [p[0] + Math.sign(p[0] - cx) * 0.6, p[1] + Math.sign(p[1] - cy) * 0.6];
  const [p0, p1, p2] = [g(d0), g(d1), g(d2)];
  ctx.save();
  ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.closePath(); ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

/**
 * Draws content of size w×h (painted by `paint(c)` around its centre) with transform `t` at frame width W.
 * t: { x, y (pixels), rotation, scale, skewX, skewY, rotX, rotY, z, alpha }.
 */
export function drawTransformed(ctx, w, h, t, W, paint) {
  const persp = W * 1.4;
  const zk = persp / Math.max(persp * 0.1, persp + (t.z || 0));
  const has3d = Math.abs(t.rotX || 0) > 0.05 || Math.abs(t.rotY || 0) > 0.05;
  ctx.save();
  ctx.globalAlpha *= t.alpha ?? 1;
  if (t.blend) ctx.globalCompositeOperation = t.blend;
  ctx.translate(t.x, t.y);
  ctx.rotate((t.rotation || 0) * DEG);
  ctx.scale(t.scale * zk * (t.sx ?? 1), t.scale * zk * (t.sy ?? 1));
  if (t.skewX || t.skewY) ctx.transform(1, Math.tan((t.skewY || 0) * DEG), Math.tan((t.skewX || 0) * DEG), 1, 0, 0);
  if (t.flipX || t.flipY) ctx.scale(t.flipX ? -1 : 1, t.flipY ? -1 : 1);
  const inner = paint;
  paint = (c) => {   // border and rounded corners around the item (owner: "границы")
    const b = t.border;
    if (b && b.r) { const r = Math.min(w, h) * b.r / 100; c.save(); c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, r); c.clip(); inner(c); c.restore(); }
    else inner(c);
    if (b && b.w) { const lw = b.w * W / 720; c.save(); c.lineWidth = lw; c.strokeStyle = b.c || "#fff"; c.beginPath(); c.roundRect(-w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw, b.r ? Math.min(w, h) * b.r / 100 : 0); c.stroke(); c.restore(); }
  };
  if (!has3d) { paint(ctx); ctx.restore(); return; }
  // 3D tilt: render flat, then map a mesh with perspective
  const cw = Math.max(2, Math.min(2048, Math.ceil(w))), ch = Math.max(2, Math.min(2048, Math.ceil(h)));
  tmp3d ??= document.createElement("canvas");
  if (tmp3d.width !== cw || tmp3d.height !== ch) { tmp3d.width = cw; tmp3d.height = ch; }
  const tc = tmp3d.getContext("2d");
  tc.setTransform(1, 0, 0, 1, 0, 0);
  tc.clearRect(0, 0, cw, ch);
  tc.translate(cw / 2, ch / 2);
  tc.scale(cw / w, ch / h);
  paint(tc);
  const rx = (t.rotX || 0) * DEG, ry = (t.rotY || 0) * DEG;
  const map = (u, v) => {
    let X = u - w / 2, Y = v - h / 2, Z = 0;
    let x1 = X * Math.cos(ry) + Z * Math.sin(ry), z1 = -X * Math.sin(ry) + Z * Math.cos(ry);
    let y2 = Y * Math.cos(rx) - z1 * Math.sin(rx), z2 = Y * Math.sin(rx) + z1 * Math.cos(rx);
    const k = persp / Math.max(persp * 0.1, persp + z2);
    return [x1 * k, y2 * k];
  };
  const N = 8, sx = cw / N, sy = ch / N, ux = w / N, uy = h / N;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const s00 = [i * sx, j * sy], s10 = [(i + 1) * sx, j * sy], s01 = [i * sx, (j + 1) * sy], s11 = [(i + 1) * sx, (j + 1) * sy];
    const d00 = map(i * ux, j * uy), d10 = map((i + 1) * ux, j * uy), d01 = map(i * ux, (j + 1) * uy), d11 = map((i + 1) * ux, (j + 1) * uy);
    drawTri(ctx, tmp3d, s00, s10, s11, d00, d10, d11);
    drawTri(ctx, tmp3d, s00, s11, s01, d00, d11, d01);
  }
  ctx.restore();
}

/** Draws a main-track clip (with its adjustments and appear animation) at `local` seconds into the clip. */
/** fade from/to black at the start and end of an item (owner: "Затемнение") */
function fadeK(it, local, len) {
  let k = 1;
  if (it.fadeIn > 0) k = Math.min(k, Math.max(0, local / it.fadeIn));
  if (it.fadeOut > 0) k = Math.min(k, Math.max(0, (len - local) / it.fadeOut));
  return k;
}
const look = (it) => ({ flipX: it.flipX, flipY: it.flipY, blend: it.blend, border: it.border });

export function drawMain(ctx, clip, src, local, W, H) {
  const st = animState(clip.anim, local);
  const tf = transformAt(clip, local);
  const k = clip.fit === "contain" ? Math.min(W / src.w, H / src.h) : Math.max(W / src.w, H / src.h);
  const dw = src.w * k, dh = src.h * k;
  const filter = filterOf(clip.adjust, W);
  drawTransformed(ctx, dw, dh, {
    x: tf.x * W + st.dx * W, y: tf.y * H + st.dy * H, rotation: tf.rotation + st.rot, scale: tf.scale * st.scale,
    skewX: tf.skewX, skewY: tf.skewY, rotX: tf.rotX, rotY: tf.rotY, z: tf.z, sx: tf.sx, sy: tf.sy,
    alpha: st.alpha * tf.opacity * fadeK(clip, local, clip.kind === "video" ? clip.out - clip.in : clip.duration), ...look(clip),
  }, W, (c) => { c.filter = filter; c.drawImage(graded(src.img, Math.min(dw, W * 1.5), Math.min(dh, H * 1.5), clip.adjust, seedOf(local), clip.id), -dw / 2, -dh / 2, dw, dh); c.filter = "none"; });
  flashOver(ctx, st, W, H);
}

/**
 * Draws one layer at timeline time t. `source` is the decoded picture for media layers
 * ({ img, w, h }), ignored for text, shapes and 3D.
 */
export function drawLayer(ctx, l, W, H, t, source) {
  if (l.type === "audio" || l.hidden) return null;   // eye off: not drawn, not exported
  l = layerAt(l, t - l.start);
  const box = layerBox(ctx, l, W, H);
  const st = animState(l.anim, t - l.start);
  if (l.type === "media" && !source?.img) return box;
  drawTransformed(ctx, box.w, box.h, {
    x: l.x * W + st.dx * W, y: l.y * H + st.dy * H, rotation: (l.rotation || 0) + st.rot, scale: st.scale,
    skewX: l.skewX, skewY: l.skewY, rotX: l.rotX, rotY: l.rotY, z: l.z, sx: l.sx, sy: l.sy, alpha: (l.opacity ?? 1) * st.alpha * fadeK(l, t - l.start, l.duration), ...look(l),
  }, W, (c) => {
    if (l.type === "text" || l.type === "shape") c.filter = filterOf(l.adjust, W);   // Фильтры / Настроить on text and shapes too (owner)
    if ((l.type === "text" || l.type === "shape") && needsGL(l.adjust, l.id)) {   // drawn apart (with room for glow), graded, then placed
      const pw = Math.ceil(box.w * 1.6 + 40), ph = Math.ceil(box.h * 1.6 + 40);
      const tc = scratch(pw, ph), x = tc.getContext("2d");
      x.save(); x.translate(pw / 2, ph / 2);
      if (l.type === "text") drawText(x, l, W, box); else drawShape(x, l, box.w, box.h);
      x.restore();
      c.drawImage(graded(tc, pw, ph, l.adjust, seedOf(t), l.id), -pw / 2, -ph / 2, pw, ph);
    }
    else if (l.type === "text") drawText(c, l, W, box);
    else if (l.type === "shape") drawShape(c, l, box.w, box.h);
    else if (l.type === "shape3d") c.drawImage(render3D(l, t - l.start, box.w * st.scale), -box.w / 2, -box.h / 2, box.w, box.h);
    else { c.filter = filterOf(l.adjust, W); c.drawImage(graded(source.img, Math.min(box.w, W * 1.5), Math.min(box.h, H * 1.5), l.adjust, seedOf(t), l.id), -box.w / 2, -box.h / 2, box.w, box.h); }
    c.filter = "none";
  });
  flashOver(ctx, st, W, H);
  return box;
}

/** True if frame point (px, py) is inside the rotated layer box. */
export function hitLayer(ctx, l, W, H, px, py) {
  if (l.hidden) return false;
  const box = layerBox(ctx, l, W, H);
  const a = (-(l.rotation || 0) * Math.PI) / 180;
  const dx = px - l.x * W, dy = py - l.y * H;
  const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(rx) <= (box.w * (l.sx ?? 1)) / 2 && Math.abs(ry) <= (box.h * (l.sy ?? 1)) / 2;
}
