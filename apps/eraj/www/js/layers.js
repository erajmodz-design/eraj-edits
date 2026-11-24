/* Layers drawn over the main track: overlay media, text/subtitles and 3D objects. Shared by preview and export. */
import { render3D } from "./three3d.js";
import { drawShape } from "./shapes.js";
import { animState } from "./anim.js";
import { drawFit } from "./timeline.js";
import { transformAt, layerAt } from "./keyframes.js";

export const TEXT_STYLES = [
  { id: "classic", name: "Классика" },
  { id: "neon", name: "Неон" },
  { id: "chrome", name: "Хром" },
  { id: "yellow", name: "Жёлтый" },
  { id: "block", name: "Плашка" },
];
const FONTS = { classic: "Oswald", neon: "Unbounded", chrome: "Unbounded", yellow: "Russo One", block: "Russo One" };
const WEIGHT = { classic: 600, neon: 800, chrome: 800, yellow: 400, block: 400 };

export const ADJUST = [
  { key: "brightness", name: "Яркость", min: -100, max: 100 },
  { key: "contrast", name: "Контраст", min: -100, max: 100 },
  { key: "saturation", name: "Насыщенность", min: -100, max: 100 },
  { key: "hue", name: "Оттенок", min: -180, max: 180 },
  { key: "blur", name: "Размытие", min: 0, max: 100 },
  { key: "bw", name: "Ч/Б", min: 0, max: 100 },
  { key: "sepia", name: "Тепло (сепия)", min: 0, max: 100 },
];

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
export function layerBox(ctx, l, W) {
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

/** Draws a main-track clip (with its adjustments and appear animation) at `local` seconds into the clip. */
export function drawMain(ctx, clip, src, local, W, H) {
  const st = animState(clip.anim, local);
  const tf = transformAt(clip, local);
  ctx.save();
  ctx.globalAlpha = st.alpha * tf.opacity;
  ctx.translate(tf.x * W + st.dx * W, tf.y * H + st.dy * H);
  ctx.rotate(((st.rot + tf.rotation) * Math.PI) / 180);
  ctx.scale(st.scale * tf.scale, st.scale * tf.scale);
  ctx.translate(-W / 2, -H / 2);
  ctx.filter = filterOf(clip.adjust, W);
  drawFit(ctx, src.img, src.w, src.h, W, H, clip.fit);
  ctx.restore();
  flashOver(ctx, st, W, H);
}

/**
 * Draws one layer at timeline time t. `source` is the decoded picture for media layers
 * ({ img, w, h }), ignored for text, shapes and 3D.
 */
export function drawLayer(ctx, l, W, H, t, source) {
  if (l.type === "audio") return null;
  l = layerAt(l, t - l.start);
  const box = layerBox(ctx, l, W);
  const st = animState(l.anim, t - l.start);
  ctx.save();
  ctx.globalAlpha = (l.opacity ?? 1) * st.alpha;
  ctx.translate(l.x * W + st.dx * W, l.y * H + st.dy * H);
  ctx.rotate((((l.rotation || 0) + st.rot) * Math.PI) / 180);
  ctx.scale(st.scale, st.scale);
  if (l.type === "text") drawText(ctx, l, W, box);
  else if (l.type === "shape") drawShape(ctx, l, box.w, box.h);
  else if (l.type === "shape3d") ctx.drawImage(render3D(l, t - l.start, box.w * st.scale), -box.w / 2, -box.h / 2, box.w, box.h);
  else if (source?.img) {
    ctx.filter = filterOf(l.adjust, W);
    ctx.drawImage(source.img, -box.w / 2, -box.h / 2, box.w, box.h);
  }
  ctx.restore();
  flashOver(ctx, st, W, H);
  return box;
}

/** True if frame point (px, py) is inside the rotated layer box. */
export function hitLayer(ctx, l, W, H, px, py) {
  const box = layerBox(ctx, l, W);
  const a = (-(l.rotation || 0) * Math.PI) / 180;
  const dx = px - l.x * W, dy = py - l.y * H;
  const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(rx) <= box.w / 2 && Math.abs(ry) <= box.h / 2;
}
