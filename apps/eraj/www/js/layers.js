/* Layers drawn over the main track: overlay media, text/subtitles and 3D objects. Shared by preview and export. */
import { render3D } from "./three3d.js";
import { drawShape } from "./shapes.js";
import { animState, loopState } from "./anim.js";
import { drawFit } from "./timeline.js";
import { transformAt, layerAt, maskList, magicList, getProp, scaleKey, srcTime } from "./keyframes.js";
import { applyCut } from "./segment.js";
import { drawMagic } from "./magic.js";
import { drawRigged } from "./rig.js";
import { renderModel } from "./model3d.js";
import { applyGL, needsGL } from "./glfx.js";
import { squareTo, homApply } from "./track.js";

let objCv = null;
function objPaint(c, l, W, box, t, st) {
  if (l.type === "text") drawText(c, l, W, box);
  else if (l.type === "shape") drawShape(c, l, box.w, box.h);
  else if (l.type === "shape3d") c.drawImage(render3D(l, t - l.start, box.w * st.scale), -box.w / 2, -box.h / 2, box.w, box.h);
  else if (l.type === "model3d") { const cv = renderModel(l, t - l.start, box.w * st.scale); if (cv) c.drawImage(cv, -box.w / 2, -box.h / 2, box.w, box.h); }
}
export const TEXT_STYLES = [
  { id: "classic", name: "Классика" },
  { id: "neon", name: "Неон" },
  { id: "chrome", name: "Хром" },
  { id: "yellow", name: "Жёлтый" },
  { id: "block", name: "Плашка" },
  /* Эдит-стили (owner 2026-12-05). "@" = the text's own colour. st = stroke, so = outer stroke, sh = hard shadow,
     gl = glow, ext = 3D depth, rgb = red/cyan split; sizes are parts of the letter height. */
  { id: "outline", name: "Обводка", font: "Russo One", w: 400, sp: { fill: "@", st: { c: "#000", w: 0.14 }, so: { c: "#ff1f3d", w: 0.12 } } },
  { id: "shadow", name: "Тень", font: "Oswald", w: 600, sp: { fill: "@", st: { c: "#000", w: 0.06 }, sh: { c: "#000", x: 0.07, y: 0.08 } } },
  { id: "grad", name: "Градиент", font: "Unbounded", w: 800, sp: { fill: ["#ff1f3d", "#b84dff"], st: { c: "#0e0f12", w: 0.06 } } },
  { id: "fire", name: "Огонь", font: "Russo One", w: 400, sp: { fill: ["#fff6a0", "#ffb020", "#ff3b1f"], st: { c: "#5a0a00", w: 0.05 }, gl: { c: "#ff5a1f", b: 0.45 } } },
  { id: "ice", name: "Лёд", font: "Unbounded", w: 800, sp: { fill: ["#ffffff", "#a8f0ff", "#3dbcff"], st: { c: "#0b3a6b", w: 0.05 }, gl: { c: "#3df5ff", b: 0.4 } } },
  { id: "gold", name: "Золото", font: "Playfair Display", w: 700, sp: { fill: ["#fff3b0", "#e8b931", "#a8741a", "#ffe28a"], st: { c: "#3a2400", w: 0.06 }, gl: { c: "#ffcc33", b: 0.15 } } },
  { id: "3d", name: "3D", font: "Russo One", w: 400, sp: { fill: "@", st: { c: "#000", w: 0.04 }, ext: { c: "#ff1f3d", d: 0.09 } } },
  { id: "anime", name: "Аниме", font: "Dela Gothic One", w: 400, sp: { fill: "#fff", st: { c: "#000", w: 0.16 }, so: { c: "#ff1f3d", w: 0.1 }, sh: { c: "#000", x: 0.05, y: 0.08 } } },
  { id: "glitch", name: "Глитч", font: "Unbounded", w: 800, sp: { fill: "#fff", rgb: 0.045 } },
  { id: "hollow", name: "Контур", font: "Unbounded", w: 800, sp: { st: { c: "@", w: 0.045 }, gl: { c: "#ff1f3d", b: 0.3 } } },
  { id: "comic", name: "Комикс", font: "Rubik Mono One", w: 400, sp: { fill: "#ffe600", st: { c: "#000", w: 0.14 }, sh: { c: "#000", x: 0.08, y: 0.1 } } },
  { id: "violet", name: "Фиолет", font: "Unbounded", w: 800, sp: { fill: "#fff", st: { c: "#b84dff", w: 0.03 }, gl: { c: "#b84dff", b: 0.6 } } },
  { id: "custom", name: "Свой", font: "Russo One", w: 400 },
];
/** «Свой стиль» (owner 2026-12-05): l.ts = { f, f2, sc, sw, shc, sh, gc, gl, ec, ed } (sizes in % of the letter height) */
export const TS_DEFAULT = { f: "#ffffff", f2: "", sc: "#000000", sw: 10, shc: "#000000", sh: 0, gc: "#ff1f3d", gl: 0, ec: "#ff1f3d", ed: 0 };
export function specOfTs(ts) {
  const t = { ...TS_DEFAULT, ...(ts || {}) };
  return { fill: t.f2 ? [t.f, t.f2] : t.f, st: t.sw ? { c: t.sc, w: t.sw / 100 } : null, sh: t.sh ? { c: t.shc, x: t.sh / 100, y: (t.sh / 100) * 1.15 } : null,
    gl: t.gl ? { c: t.gc, b: t.gl / 100 } : null, ext: t.ed ? { c: t.ec, d: t.ed / 100 } : null };
}
const styleOf = (id) => TEXT_STYLES.find((x) => x.id === id);
const FONTS = { classic: "Oswald", neon: "Unbounded", chrome: "Unbounded", yellow: "Russo One", block: "Russo One" };
const WEIGHT = { classic: 600, neon: 800, chrome: 800, yellow: 400, block: 400 };
/* Шрифт (owner 2026-12-03): l.font overrides the style's own font; serif ones are free Google fonts with Cyrillic. */
export const TEXT_FONTS = [
  { id: "", name: "Как в стиле" },
  { id: "oswald", family: "Oswald", w: 600, name: "Oswald" }, { id: "unbounded", family: "Unbounded", w: 800, name: "Unbounded" },
  { id: "russo", family: "Russo One", w: 400, name: "Russo" },
  { id: "playfair", family: "Playfair Display", w: 700, name: "Playfair", serif: 1 },
  { id: "playfair-i", family: "Playfair Display", w: 700, it: 1, name: "Playfair курсив", serif: 1 },
  { id: "cormorant", family: "Cormorant Garamond", w: 600, name: "Cormorant", serif: 1 },
  { id: "lora", family: "Lora", w: 600, name: "Lora", serif: 1 },
  { id: "ptserif", family: "PT Serif", w: 700, name: "PT Serif", serif: 1 },
  /* Эдит-шрифты (owner 2026-12-05): free Google fonts with Cyrillic */
  { id: "dela", family: "Dela Gothic One", w: 400, name: "Dela Gothic" }, { id: "rubikmono", family: "Rubik Mono One", w: 400, name: "Rubik Mono" },
  { id: "glitch", family: "Rubik Glitch", w: 400, name: "Глитч" }, { id: "wetpaint", family: "Rubik Wet Paint", w: 400, name: "Краска" },
  { id: "beastly", family: "Rubik Beastly", w: 400, name: "Монстр" }, { id: "pixel", family: "Press Start 2P", w: 400, name: "Пиксель" },
  { id: "mont", family: "Montserrat", w: 900, name: "Montserrat" }, { id: "mont-i", family: "Montserrat", w: 900, it: 1, name: "Montserrat курсив" },
  { id: "stalin", family: "Stalinist One", w: 400, name: "Плакат" }, { id: "lobster", family: "Lobster", w: 400, name: "Lobster" },
  { id: "pacifico", family: "Pacifico", w: 400, name: "Pacifico" }, { id: "caveat", family: "Caveat", w: 700, name: "Рукопись" },
  { id: "amatic", family: "Amatic SC", w: 700, name: "Amatic" }, { id: "comfortaa", family: "Comfortaa", w: 700, name: "Comfortaa" },
  { id: "yeseva", family: "Yeseva One", w: 400, name: "Yeseva", serif: 1 },
];
export const fontCss = (f, px) => `${f.it ? "italic " : ""}${f.w} ${px}px "${f.family}"`;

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
    if (Math.abs(l.arc || 0) >= 1) { const g = arcGeom(ctx, l, W), px = l.size * W; return { w: g.bw + px * 0.6, h: g.bh + px * 1.3 }; }
    const lines = l.text.split("\n");
    const lh = l.size * W * 1.15;
    const w = Math.max(...lines.map((s) => ctx.measureText(s).width)) + l.size * W * 0.6;
    return { w, h: lines.length * lh + l.size * W * 0.3 };
  }
  if (l.type === "shape3d" || l.type === "shape" || l.type === "model3d") return { w: l.scale * W, h: l.scale * W };
  const w = l.scale * W;
  return { w, h: w * (l.h / l.w) };
}

function setFont(ctx, l, W) {
  const own = l.font && TEXT_FONTS.find((f) => f.id === l.font && f.family);
  const so = styleOf(l.style);
  ctx.font = own ? fontCss(own, Math.round(l.size * W)) : `${WEIGHT[l.style] || so?.w || 600} ${Math.round(l.size * W)}px "${FONTS[l.style] || so?.font || "Oswald"}"`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
}

/* Текст по кругу (owner 2026-12-04, reference reel: words around a spinning planet). l.arc = bend in degrees
   (+ = arch, - = smile, ±360 = full circle), l.arcSpin = turn in degrees per second. */
function arcGeom(ctx, l, W) {
  const text = l.text.replace(/\n+/g, " "), chars = [...text].map((ch) => ({ ch, w: ctx.measureText(ch).width }));
  const total = chars.reduce((a, c) => a + c.w, 0) || 1;
  const a = Math.min(2 * Math.PI, Math.abs(l.arc) * Math.PI / 180), R = total / a;
  const sag = R * (1 - Math.cos(a / 2));
  const bw = a >= Math.PI ? 2 * R : 2 * R * Math.sin(a / 2);
  return { chars, total, a, R, sag, bw, bh: a >= Math.PI ? Math.min(2 * R, sag) : sag };
}
let textLocal = 0;   // seconds into the text layer, for the spin
let textForce = null;   // RGB copies: draw only the fill, in this colour
/** One line (or glyph) in the layer's style; F(op) does fillText/strokeText at the right place. */
function paintStyled(ctx, l, F, y, px) {
  ctx.lineJoin = "round";
  if (textForce) { ctx.fillStyle = textForce; F("fillText"); return; }
  if (l.style === "classic") {
    ctx.lineWidth = px * 0.16; ctx.strokeStyle = "#000"; F("strokeText");
    ctx.fillStyle = l.color || "#fff"; F("fillText");
  } else if (l.style === "neon") {
    ctx.shadowColor = "#ff1f3d"; ctx.shadowBlur = px * 0.6; ctx.fillStyle = "#fff";
    F("fillText"); F("fillText");
    ctx.shadowBlur = 0;
  } else if (l.style === "chrome") {
    const g = ctx.createLinearGradient(0, y - px / 2, 0, y + px / 2);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.45, "#a9a9b6"); g.addColorStop(0.52, "#ffffff"); g.addColorStop(1, "#5d5d6a");
    ctx.lineWidth = px * 0.08; ctx.strokeStyle = "#ff1f3d"; F("strokeText");
    ctx.fillStyle = g; F("fillText");
  } else if (l.style === "yellow") {
    ctx.lineWidth = px * 0.18; ctx.strokeStyle = "#000"; F("strokeText");
    ctx.fillStyle = "#ffe600"; F("fillText");
  } else if (l.style === "custom" || styleOf(l.style)?.sp) {
    paintSpec(ctx, l, F, y, px, l.style === "custom" ? specOfTs(l.ts) : styleOf(l.style).sp);
  } else {
    ctx.fillStyle = "#fff"; F("fillText");
  }
}
function paintSpec(ctx, l, F, y, px, sp) {
  const col = (c) => (c === "@" ? l.color || "#ffffff" : c);
  const fill = () => { if (!Array.isArray(sp.fill)) return col(sp.fill);
    const g = ctx.createLinearGradient(0, y - px * 0.5, 0, y + px * 0.5); sp.fill.forEach((c, i) => g.addColorStop(i / (sp.fill.length - 1), col(c))); return g; };
  const sw = ((sp.st?.w || 0) + (sp.so?.w || 0)) * px;
  if (sp.ext) {   // 3D: copies stepping down-right, the deepest first
    const n = Math.max(2, Math.round(px * sp.ext.d)); ctx.fillStyle = ctx.strokeStyle = col(sp.ext.c);
    for (let i = n; i >= 1; i--) { ctx.save(); ctx.translate(i * 0.55, i); if (sw) { ctx.lineWidth = sw; F("strokeText"); } F("fillText"); ctx.restore(); }
  }
  if (sp.sh) { ctx.save(); ctx.translate(sp.sh.x * px, sp.sh.y * px); ctx.fillStyle = ctx.strokeStyle = col(sp.sh.c); if (sw) { ctx.lineWidth = sw; F("strokeText"); } F("fillText"); ctx.restore(); }
  if (sp.rgb) { const d = sp.rgb * px; ctx.save(); ctx.globalAlpha *= 0.85; ctx.translate(-d, 0); ctx.fillStyle = "#00e5ff"; F("fillText"); ctx.translate(2 * d, 0); ctx.fillStyle = "#ff1f3d"; F("fillText"); ctx.restore(); }
  if (sp.so) { ctx.lineWidth = sw; ctx.strokeStyle = col(sp.so.c); F("strokeText"); }
  if (sp.st) {
    ctx.lineWidth = sp.st.w * px; ctx.strokeStyle = col(sp.st.c);
    if (sp.gl && !sp.fill) { ctx.shadowColor = col(sp.gl.c); ctx.shadowBlur = sp.gl.b * px; F("strokeText"); }
    F("strokeText"); ctx.shadowBlur = 0;
  }
  if (sp.fill) {
    ctx.fillStyle = fill();
    if (sp.gl) { ctx.shadowColor = col(sp.gl.c); ctx.shadowBlur = sp.gl.b * px * (textGlowK || 1); F("fillText"); ctx.shadowBlur = 0; }
    F("fillText");
  }
}
function paintGlyph(ctx, l, line, x, y, px) { paintStyled(ctx, l, (op) => ctx[op](line, x, y), y, px); }
function drawArcText(ctx, l, W) {
  const px = l.size * W, g = arcGeom(ctx, l, W), up = l.arc > 0;
  const cy = (up ? 1 : -1) * (g.R - g.bh / 2);
  const spin = Math.abs(l.arc) >= 360 ? ((l.arcSpin || 0) * textLocal) * Math.PI / 180 : 0;   // only a full circle turns
  let s = 0;
  for (const c of g.chars) {
    const th = -g.a / 2 + (s + c.w / 2) / g.R + spin;
    s += c.w;
    if (c.ch === " ") continue;
    ctx.save();
    if (up) { ctx.translate(g.R * Math.sin(th), cy - g.R * Math.cos(th)); ctx.rotate(th); }
    else { ctx.translate(g.R * Math.sin(th), cy + g.R * Math.cos(th)); ctx.rotate(-th); }
    paintGlyph(ctx, l, c.ch, 0, 0, px);
    ctx.restore();
  }
}

let textChars = null;   // text animations: letter i -> alpha, or { a, dx, dy, s, r, ch } (dx/dy in letter heights, r radians, ch = another letter)
let textWordOf = [], textN = 0, textNW = 0, textPx = 0, textGlowK = 1;
/** fillText / strokeText of one centred line, letter by letter when the animation asks for it (letters keep their places). */
function lineOp(ctx, op, line, y, idx) {
  if (!textChars) return ctx[op](line, 0, y);
  const w = ctx.measureText(line).width, al = ctx.textAlign, ga = ctx.globalAlpha;
  ctx.textAlign = "left";
  let pre = "", k = 0;
  for (const ch of line) {   // x of each letter = width of everything before it (kerning kept)
    const i = idx + k++, v = textChars(i, textWordOf[i] || 0, textN, textNW), o = typeof v === "number" ? { a: v } : v || {};
    const x0 = -w / 2 + ctx.measureText(pre).width; pre += ch;
    const a = o.a ?? 1;
    if (a <= 0.01 || ch === " ") continue;
    ctx.globalAlpha = ga * Math.min(1, a);
    const c = o.ch || ch, sc = o.s ?? 1;
    if (o.dx || o.dy || o.r || sc !== 1) {
      const cw = ctx.measureText(ch).width;
      ctx.save(); ctx.translate(x0 + cw / 2 + (o.dx || 0) * textPx, y + (o.dy || 0) * textPx);
      if (o.r) ctx.rotate(o.r); if (sc !== 1) ctx.scale(sc, sc);
      ctx[op](c, -cw / 2, 0); ctx.restore();
    } else ctx[op](c, x0, y);
  }
  ctx.globalAlpha = ga; ctx.textAlign = al;
}
let textBlur = 0, textRgb = 0;   // «Из размытия»: blur of the text at this moment, part of the frame width
const rr = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Text with its extras (owner's reference reel VID_20261203): blur-in, echo rows above/below, mirror reflection. */
function drawText(ctx, l, W, box) {
  if (textBlur > 0.0005) ctx.filter = `${ctx.filter && ctx.filter !== "none" ? ctx.filter + " " : ""}blur(${(textBlur * W).toFixed(1)}px)`;
  const lh = l.size * W * 1.15 * Math.max(1, l.text.split("\n").length);
  if (l.echo3) {   // two dim copies above and below, jumping sideways a little (glitch rows: «I TOLD HIM TO»)
    const f = Math.floor(textLocal * 12);
    for (const k of [-1, 1]) {
      ctx.save(); ctx.globalAlpha *= 0.38; ctx.translate((rr(f * 3 + k) - 0.5) * l.size * W * 0.5, k * lh * 1.02);
      drawTextBody(ctx, l, W, box); ctx.restore();
    }
  }
  if (textRgb > 0.0005) {   // RGB-глитч / RGB-дрожь: red and cyan copies apart
    const d = textRgb * l.size * W;
    ctx.save(); ctx.globalAlpha *= 0.8;
    ctx.translate(-d, 0); textForce = "#00e5ff"; drawTextBody(ctx, l, W, box);
    ctx.translate(2 * d, 0); textForce = "#ff1f3d"; drawTextBody(ctx, l, W, box);
    textForce = null; ctx.restore();
  }
  drawTextBody(ctx, l, W, box);
  if (l.refl) {   // mirrored copy under the text, faded
    ctx.save(); ctx.globalAlpha *= 0.28; ctx.translate(0, lh * 0.98); ctx.scale(1, -0.8);
    drawTextBody(ctx, l, W, box); ctx.restore();
  }
}
function drawTextBody(ctx, l, W, box) {
  setFont(ctx, l, W);
  if (Math.abs(l.arc || 0) >= 1) return drawArcText(ctx, l, W);
  const px = l.size * W;
  const lines = l.text.split("\n");
  const lh = px * 1.15;
  const y0 = -((lines.length - 1) * lh) / 2;
  if (l.style === "block" && !textForce) {
    ctx.fillStyle = "#ff1f3d";
    ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
  }
  if (textChars) {   // word of every letter (for word animations)
    textWordOf = []; let wi = 0, prevSp = true, n = 0;
    for (const ch of l.text) { const sp = ch === " " || ch === "\n"; if (!sp && prevSp && n) wi++; textWordOf.push(sp ? wi : wi); prevSp = sp; n++; }
    textN = n; textNW = wi + 1; textPx = px;
  }
  let idx = 0;
  lines.forEach((line, i) => {
    const y = y0 + i * lh, n0 = idx; idx += [...line].length + 1;
    paintStyled(ctx, l, (op) => lineOp(ctx, op, line, y, n0), y, px);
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
  { const fx = t.fx ?? (t.flipX ? -1 : 1), fy = t.fy ?? (t.flipY ? -1 : 1);   // fx/fy: a flip that is turning over (card animation)
    if (fx !== 1 || fy !== 1) ctx.scale(Math.abs(fx) < 0.01 ? 0.01 : fx, Math.abs(fy) < 0.01 ? 0.01 : fy); }
  const inner = paint;
  paint = (c) => {   // border and rounded corners around the item (owner: "границы")
    const b = t.border;
    if (b && b.r) { const r = Math.min(w, h) * b.r / 100; c.save(); c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, r); c.clip(); inner(c); c.restore(); }
    else inner(c);
    if (b && b.w) { const lw = b.w * W / 720; c.save(); c.lineWidth = lw; c.strokeStyle = b.c || "#fff"; c.beginPath(); c.roundRect(-w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw, b.r ? Math.min(w, h) * b.r / 100 : 0); c.stroke(); c.restore(); }
  };
  if (t.quad) {   // Захват объекта, Плоскость: the flat layer is pinned into the tracked 4 corners with perspective
    const a0 = ctx.globalAlpha; ctx.restore(); ctx.save(); ctx.globalAlpha = a0; if (t.blend) ctx.globalCompositeOperation = t.blend;
    const cw = Math.max(2, Math.min(2048, Math.ceil(w))), ch = Math.max(2, Math.min(2048, Math.ceil(h)));
    tmp3d ??= document.createElement("canvas");
    if (tmp3d.width !== cw || tmp3d.height !== ch) { tmp3d.width = cw; tmp3d.height = ch; }
    const tc = tmp3d.getContext("2d");
    tc.setTransform(1, 0, 0, 1, 0, 0); tc.clearRect(0, 0, cw, ch); tc.translate(cw / 2, ch / 2); tc.scale(cw / w, ch / h);
    paint(tc);
    const Hm = squareTo(t.quad);
    if (Hm) {
      const N = 10, P = (i, j) => homApply(Hm, i / N, j / N);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const s00 = [(i * cw) / N, (j * ch) / N], s10 = [((i + 1) * cw) / N, (j * ch) / N], s01 = [(i * cw) / N, ((j + 1) * ch) / N], s11 = [((i + 1) * cw) / N, ((j + 1) * ch) / N];
        drawTri(ctx, tmp3d, s00, s10, s11, P(i, j), P(i + 1, j), P(i + 1, j + 1));
        drawTri(ctx, tmp3d, s00, s11, s01, P(i, j), P(i + 1, j + 1), P(i, j + 1));
      }
    }
    ctx.restore(); return;
  }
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
const look = (it) => ({ flipX: it.flipX, flipY: it.flipY, fx: it._fx, fy: it._fy, blend: it.blend, border: it.border });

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
  if (l.type === "audio" || l.type === "fx" || l.hidden) return null;   // eye off: not drawn, not exported
  l = layerAt(l, t - l.start);
  textLocal = t - l.start;
  const box = layerBox(ctx, l, W, H);
  const st = animState(l.anim, t - l.start);
  textBlur = st.blur || 0;
  if (l.type === "text" && l.tloop) loopState(l.tloop, t - l.start, st);   // постоянная анимация текста
  textChars = l.type === "text" ? st.chars || null : null;
  textRgb = l.type === "text" ? st.rgb || 0 : 0; textGlowK = st.glowK || 1;
  if (l.type === "media" && !source?.img) return box;
  drawTransformed(ctx, box.w, box.h, {
    x: l.x * W + st.dx * W, y: l.y * H + st.dy * H, rotation: (l.rotation || 0) + st.rot, scale: st.scale,
    skewX: l.skewX, skewY: l.skewY, rotX: l.rotX, rotY: l.rotY, z: l.z, sx: l.sx, sy: l.sy, alpha: (l.opacity ?? 1) * st.alpha * fadeK(l, t - l.start, l.duration), ...look(l),
    quad: l._quad && l._quad.map((v, i) => v * (i % 2 ? H : W)),
  }, W, (c0) => {
   const paint = (c) => {
    if (l.type === "text" || l.type === "shape") c.filter = filterOf(l.adjust, W);   // Фильтры / Настроить on text and shapes too (owner)
    if ((l.type === "text" || l.type === "shape") && needsGL(l.adjust, l.id)) {   // drawn apart (with room for glow), graded, then placed
      const pw = Math.ceil(box.w * 1.6 + 40), ph = Math.ceil(box.h * 1.6 + 40);
      const tc = scratch(pw, ph), x = tc.getContext("2d");
      x.save(); x.translate(pw / 2, ph / 2);
      if (l.type === "text") drawText(x, l, W, box); else drawShape(x, l, box.w, box.h);
      x.restore();
      c.drawImage(graded(tc, pw, ph, l.adjust, seedOf(t), l.id), -pw / 2, -ph / 2, pw, ph);
    }
    else if (l.type !== "media") objPaint(c, l, W, box, t, st);
    if (l.type !== "media") {   // Колдовать on text/shapes/3D (owner 2026-12-05 «свечения не только глазу»): the object itself is the zone
      const og = magicList(l).filter((mg) => mg.n && mg.obj && !mg.off);
      if (og.length) {
        const pw = Math.ceil(box.w * 1.6 + 40), ph = Math.ceil(box.h * 1.6 + 40), k = Math.min(1, 1024 / Math.max(pw, ph));
        objCv ??= document.createElement("canvas"); objCv.width = Math.ceil(pw * k); objCv.height = Math.ceil(ph * k);
        const x = objCv.getContext("2d"); x.save(); x.translate(objCv.width / 2, objCv.height / 2); x.scale(k, k); objPaint(x, l, W, box, t, st); x.restore();
        for (const mg of og) { c.filter = "none"; drawMagic(c, mg, 0, t - l.start, pw, ph, objCv); }
      }
    }
    else {
      c.filter = filterOf(l.adjust, W);
      let pic = graded(source.img, Math.min(box.w, W * 1.5), Math.min(box.h, H * 1.5), l.adjust, seedOf(t), l.id);
      if (l.cut?.on && l.cut.n) pic = applyCut(pic, l.cut, l.cut.fps ? srcTime(l, t - l.start) : 0, Math.min(box.w, W * 1.5), Math.min(box.h, H * 1.5));   // Вырезать героя
      if (!pic) { /* mask still loading */ }
      else if (l.rig) drawRigged(c, pic, box.w, box.h, l, t - l.start);   // Кости: the picture bends with its skeleton
      else c.drawImage(pic, -box.w / 2, -box.h / 2, box.w, box.h);
      for (const mg of magicList(l)) if (mg.n && !mg.off && (!mg.obj || pic)) { c.filter = "none"; drawMagic(c, mg, mg.fps ? srcTime(l, t - l.start) : 0, t - l.start, box.w, box.h, mg.obj ? pic : null); }   // Колдовать (several glows)
    }
    c.filter = "none";
   };
    const masks = maskList(l).filter(hasMask);
    if (!masks.length) return paint(c0);
    // Маска: the layer is drawn apart (room for glow), the mask cuts its shape with a soft edge, then it is placed
    const pad = l.type === "media" ? 1 : 1.6, pw = Math.ceil(box.w * pad + (pad > 1 ? 40 : 0)), ph = Math.ceil(box.h * pad + (pad > 1 ? 40 : 0));
    const k = Math.min(1, 2048 / Math.max(pw, ph));
    const tc = maskScratch(0, Math.ceil(pw * k), Math.ceil(ph * k)), x = tc.getContext("2d");
    x.save(); x.translate(tc.width / 2, tc.height / 2); x.scale(k, k); paint(x); x.restore();
    applyMasks(tc, masks, box.w * k, box.h * k);
    c0.drawImage(tc, -pw / 2, -ph / 2, pw, ph);
  });
  flashOver(ctx, st, W, H);
  return box;
}

/* ---------- Маска (owner 2026-12-01): CapCut shapes + own shape by finger; x/y/w/h are parts of the layer box ---------- */
export const MASK_TYPES = ["line", "mirror", "circle", "rect", "heart", "star", "pen", "text"];
/* Маска-текст (owner 2026-12-03, «маски прямо из клавиатуры»): any word, symbol or emoji typed on the keyboard is the
   shape. h = letter height (part of the box's short side), w = sideways stretch (1 = as the font draws it). */
export const MASK_FONTS = [["Russo One", "Russo"], ["Unbounded", "Unbounded"], ["Oswald", "Oswald"], ["Roboto", "Roboto"],
  ["Playfair Display", "Playfair"], ["Cormorant Garamond", "Cormorant"], ["Lora", "Lora"], ["PT Serif", "PT Serif"]];
const MASK_W = { Oswald: 700, Roboto: 700, "Playfair Display": 700, "Cormorant Garamond": 600, Lora: 600, "PT Serif": 700 };
let measureCtx = null;
export function textMaskBox(m, bw, bh) {
  const base = Math.min(bw, bh), ek = Math.max(0.02, 1 + (m.exp || 0) / 100);
  const size = Math.max(4, (m.h ?? 0.3) * base * ek), font = `${MASK_W[m.font] || 400} ${size}px "${m.font || "Russo One"}", sans-serif`;
  measureCtx ??= (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(4, 4) : document.createElement("canvas")).getContext("2d");
  measureCtx.font = font;
  const lines = String(m.text || "").split("\n").filter((x, i, a) => x || a.length === 1);
  const tw = Math.max(...lines.map((ln) => measureCtx.measureText(ln).width), 1);
  return { font, size, lines, sx: Math.max(0.05, m.w ?? 1), tw, th: size * 1.05 * lines.length };
}
export const hasMask = (m) => !!m && MASK_TYPES.includes(m.type) && (m.type !== "pen" || (m.pts?.length || 0) >= 3);
const mScr = [null, null];
function maskScratch(i, w, h) {
  if (!mScr[i]) mScr[i] = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : document.createElement("canvas");
  const c = mScr[i];
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else c.getContext("2d").clearRect(0, 0, w, h);
  return c;
}
/** The mask outline around (0,0) in box pixels (bw × bh = the layer box); used for drawing and for the on-picture frame. */
export function maskPath(x, m, bw, bh) {
  const base = Math.min(bw, bh);   // a circle stays a circle on a tall picture (owner: like CapCut)
  const ek = Math.max(0.02, 1 + (m.exp || 0) / 100);   // Расширение: -100..100 shrinks/grows the shape
  const w = (m.w ?? 0.6) * base * ek, h = (m.h ?? 0.6) * (m.type === "mirror" ? bh : base) * ek, BIG = 8 * Math.max(bw, bh);
  if (m.type === "text") { const b = textMaskBox(m, bw, bh); x.rect((-b.tw * b.sx) / 2, -b.th / 2, b.tw * b.sx, b.th); return; }   // the frame around the letters
  if (m.type === "line") { x.rect(-BIG, -((m.exp || 0) / 100) * 0.25 * bh, 2 * BIG, BIG); return; }   // everything below the line stays
  if (m.type === "mirror") { x.rect(-BIG, -h / 2, 2 * BIG, h); return; }   // a band through the centre
  if (m.type === "circle") { x.ellipse(0, 0, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2); return; }
  if (m.type === "rect") { const r = ((m.round || 0) / 100) * Math.min(w, h) / 2; x.roundRect(-w / 2, -h / 2, w, h, r); return; }
  if (m.type === "heart") {
    x.moveTo(0, h * 0.35);
    x.bezierCurveTo(-w * 0.55, -h * 0.05, -w * 0.45, -h * 0.55, 0, -h * 0.25);
    x.bezierCurveTo(w * 0.45, -h * 0.55, w * 0.55, -h * 0.05, 0, h * 0.35);
    x.closePath(); return;
  }
  if (m.type === "star") {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.4 : 1;
      const px = Math.cos(a) * r * w / 2, py = Math.sin(a) * r * h / 2;
      i ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.closePath(); return;
  }
  if (m.type === "pen" && m.bz) {   // pen with Bezier handles: [x, y, ox, oy] = point + its out handle (in = mirrored)
    const P = (m.pts || []).map(([a, b, c = 0, d = 0]) => [a * bw * ek, b * bh * ek, c * bw * ek, d * bh * ek]);
    if (P.length < 3) return;
    x.moveTo(P[0][0], P[0][1]);
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      x.bezierCurveTo(a[0] + a[2], a[1] + a[3], b[0] - b[2], b[1] - b[3], b[0], b[1]);
    }
    x.closePath(); return;
  }
  if (m.type === "pen") {   // old projects: points in box parts around the mask centre, smooth corners
    const P = (m.pts || []).map(([a, b]) => [a * bw * ek, b * bh * ek]);
    if (P.length < 3) return;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let s = mid(P[P.length - 1], P[0]); x.moveTo(s[0], s[1]);
    for (let i = 0; i < P.length; i++) { const n = mid(P[i], P[(i + 1) % P.length]); x.quadraticCurveTo(P[i][0], P[i][1], n[0], n[1]); }
    x.closePath();
  }
}
/** Old pen points [x, y] (smoothed through midpoints) as Bezier points [x, y, ox, oy] that draw the very same outline. */
export function penToBezier(pts) {
  const n = pts.length;
  return pts.map((p, i) => { const q = pts[(i + 1) % n]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (q[0] - p[0]) / 3, (q[1] - p[1]) / 3]; });
}
/** Several masks (owner 2026-12-01): each one makes its own soft alpha, then they are added, subtracted or crossed
    top to bottom (mode add | sub | isect); the content of `tc` keeps only what the result lets through. */
export function applyMasks(tc, list, bw, bh) {
  if (list.length === 1) return applyMask(tc, list[0], bw, bh);
  const acc = maskScratch(2, tc.width, tc.height), a = acc.getContext("2d");
  list.forEach((m, i) => {
    const one = maskAlpha(m, tc.width, tc.height, bw, bh);
    a.save();
    if (i === 0 && m.mode === "sub") { a.fillStyle = "#fff"; a.fillRect(0, 0, acc.width, acc.height); }
    a.globalCompositeOperation = i === 0 ? (m.mode === "sub" ? "destination-out" : "source-over")
      : { sub: "destination-out", isect: "destination-in" }[m.mode] || "source-over";
    a.drawImage(one, 0, 0); a.restore();
  });
  const t = tc.getContext("2d");
  t.save(); t.globalCompositeOperation = "destination-in"; t.drawImage(acc, 0, 0); t.restore();
}
/** Cuts the content of `tc` (its centre = the layer centre) to the mask, with a soft edge (feather) and inversion. */
export function applyMask(tc, m, bw, bh) {
  const mc = maskAlpha(m, tc.width, tc.height, bw, bh);
  const t = tc.getContext("2d");
  t.save(); t.globalCompositeOperation = "destination-in"; t.drawImage(mc, 0, 0); t.restore();
}
function maskAlpha(m, W, H, bw, bh) {
  const mc = maskScratch(1, W, H), x = mc.getContext("2d");
  const fr = ((m.feather || 0) / 100) * 0.25 * Math.min(bw, bh);
  const op = Math.max(0, Math.min(1, (m.op ?? 100) / 100));   // Прозрачность: how strongly the mask hides
  x.save();
  if (m.invert) { x.fillStyle = "#fff"; x.fillRect(0, 0, mc.width, mc.height); x.globalCompositeOperation = "destination-out"; x.globalAlpha = op; }
  else if (op < 1) { x.fillStyle = `rgba(255,255,255,${1 - op})`; x.fillRect(0, 0, mc.width, mc.height); }
  if (fr > 0.5) x.filter = `blur(${fr}px)`;
  x.translate(W / 2 + (m.x || 0) * bw, H / 2 + (m.y || 0) * bh);
  x.rotate((m.rot || 0) * DEG);
  x.fillStyle = "#fff";
  if (m.type === "text") {   // the letters themselves (emoji too: their shape, colour does not matter)
    const b = textMaskBox(m, bw, bh);
    x.scale(b.sx, 1); x.font = b.font; x.textAlign = "center"; x.textBaseline = "middle";
    b.lines.forEach((ln, i) => x.fillText(ln, 0, (i - (b.lines.length - 1) / 2) * b.size * 1.05));
  } else { x.beginPath(); maskPath(x, m, bw, bh); x.fill(); }
  x.restore();
  return mc;
}

/* ---------- Маска слоем (owner 2026-12-01, track matte): the object shows only where another layer is, e.g. a video
   inside the letters of a text. l.matte = { id, by: "alpha" | "luma", invert }. The matte layer itself is not drawn. ---------- */
const fScr = [null, null];
function frameScratch(i, w, h) {
  if (!fScr[i]) fScr[i] = document.createElement("canvas");
  const c = fScr[i];
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else c.getContext("2d").clearRect(0, 0, w, h);
  return c;
}
/** Ids of layers used as a matte by another layer (they are hidden themselves). */
export const matteIds = (layers) => new Set(layers.filter((l) => l.matte?.id && l.matte.id !== l.id && layers.some((x) => x.id === l.matte.id)).map((l) => l.matte.id));
/** Draws layer `l` cut by layer `m` (its matte). `src`/`msrc` = their pictures for media layers. */
export function drawMatted(ctx, l, m, W, H, t, src, msrc) {
  const a = frameScratch(0, W, H), b = frameScratch(1, W, H), ax = a.getContext("2d"), bx = b.getContext("2d");
  drawLayer(ax, l, W, H, t, src);
  if (layerActive(m, t) && m.type !== "audio") drawLayer(bx, { ...m, hidden: false }, W, H, t, msrc);
  if (l.matte.by === "luma") {   // brightness becomes see-through: white = shows, black = hides
    const d = bx.getImageData(0, 0, W, H), p = d.data;
    for (let i = 0; i < p.length; i += 4) { p[i + 3] = (p[i + 3] * (p[i] * 0.2126 + p[i + 1] * 0.7152 + p[i + 2] * 0.0722)) / 255; }
    bx.putImageData(d, 0, 0);
  }
  ax.save(); ax.globalCompositeOperation = l.matte.invert ? "destination-out" : "destination-in"; ax.drawImage(b, 0, 0); ax.restore();
  ctx.drawImage(a, 0, 0);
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


/* ---------- Моушн-блюр (owner 2026-12-03, after Blurrr): l.mblur = { on, keys, vel, amt 0-100 (keyable "mb.amt"),
   shutter 0-360 (default 120: smooth but sharp enough for fast edits), phase "center" | "back" | "fwd", q "auto" | n }.
   keys: the layer is drawn at several moments inside the shutter window and averaged (additive blend of premultiplied
   pixels / n = an exact average), so the smear follows the real key path, curves and animations included.
   vel: in export several source frames are averaged too (speed-up = long smear); in the preview while playing
   a trail of the last frames stands in for it (no neighbouring frames there). ---------- */
const mbScr = [null, null];
function mbScratch(i, w, h) {
  if (!mbScr[i]) mbScr[i] = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : document.createElement("canvas");
  const c = mbScr[i];
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else c.getContext("2d").clearRect(0, 0, w, h);
  return c;
}
export const mbOn = (l) => !!(l.mblur?.on && (l.mblur.keys !== false || l.mblur.vel || l.mblur.inner));
/** Shutter window [a, b] in seconds around t (0 length = no blur). */
/** «Внутри»: the shutter as a part of one frame's motion (amount × angle / 360). */
export const mbK = (l, t) => (Math.max(0, Math.min(100, getProp(l, "mb.amt", t - l.start))) / 100) * (Math.max(0, Math.min(360, l.mblur.shutter ?? 120)) / 360);
export function mbWindow(l, t, fps) {
  const mb = l.mblur, amt = Math.max(0, Math.min(100, getProp(l, "mb.amt", t - l.start))) / 100;
  const T = (amt * Math.max(0, Math.min(360, mb.shutter ?? 120))) / 360 / fps;
  return mb.phase === "back" ? [t - T, t] : mb.phase === "fwd" ? [t, t + T] : [t - T / 2, t + T / 2];
}
/** How far (in frame pixels) the layer's box moves across the window: decides how many copies are worth drawing. */
function mbTravel(ctx, l, W, H, a, b) {
  const A = layerAt(l, a - l.start), B = layerAt(l, b - l.start), sa = animState(l.anim, a - l.start), sb = animState(l.anim, b - l.start);
  const box = layerBox(ctx, A, W, H), r = Math.hypot(box.w, box.h) / 2;
  const sk = scaleKey(l), s0 = (A[sk] ?? 1) * sa.scale, s1 = (B[sk] ?? 1) * sb.scale;
  return Math.hypot((B.x - A.x + sb.dx - sa.dx) * W, (B.y - A.y + sb.dy - sa.dy) * H)
    + Math.abs(((B.rotation || 0) + sb.rot - (A.rotation || 0) - sa.rot) * DEG) * r + Math.abs(s1 / (s0 || 1) - 1) * r;
}
/**
 * Draws layer l with motion blur. `sources` = one picture or a list of pictures spread over the window (velocity, export).
 * opts: { fps, max (copies cap), playing }. Falls back to one sharp draw when nothing moves.
 */
export function drawLayerMB(ctx, l, W, H, t, sources, { fps = 30, max = 12, draw = drawLayer } = {}) {
  const [a, b] = mbWindow(l, t, fps);
  const list = Array.isArray(sources) ? sources.filter(Boolean) : null;
  const travel = b - a > 1e-5 && l.mblur.keys !== false ? mbTravel(ctx, l, W, H, a, b) : 0;
  const q = l.mblur.q && l.mblur.q !== "auto" ? Number(l.mblur.q) : null;
  const perFrame = travel / Math.max(1e-6, (b - a) * fps), thr = ((l.mblur.thr || 0) / 100) * 0.03 * W;   // Порог: px per frame
  let n = travel < 1.5 || perFrame < thr ? 1 : q || Math.max(3, Math.min(max, Math.ceil(travel / 4)));
  if (list && list.length > 1) n = Math.max(n, list.length);
  if (n <= 1) return draw(ctx, l, W, H, t, list ? list[Math.floor(list.length / 2)] : sources);
  const acc = mbScratch(0, ctx.canvas.width, ctx.canvas.height), ax = acc.getContext("2d");
  const one = mbScratch(1, ctx.canvas.width, ctx.canvas.height), ox = one.getContext("2d");
  ax.globalCompositeOperation = "lighter"; ax.globalAlpha = 1 / n;
  for (let i = 0; i < n; i++) {
    const ts = a + ((b - a) * (i + 0.5)) / n;
    const src = list ? list[Math.min(list.length - 1, Math.floor(((i + 0.5) / n) * list.length))] : sources;
    ox.clearRect(0, 0, one.width, one.height);
    draw(ox, l, W, H, l.mblur.keys === false ? t : ts, src);
    ax.drawImage(one, 0, 0);
  }
  ax.globalAlpha = 1; ax.globalCompositeOperation = "source-over";
  const rgb = ((l.mblur.rgb || 0) / 100) * 0.5;
  if (rgb > 0.005) {   // RGB-смаз: red ahead, blue behind along the way the layer moves
    const A = layerAt(l, a - l.start), B = layerAt(l, b - l.start);
    const dx = (B.x - A.x) * W * rgb, dy = (B.y - A.y) * H * rgb;
    if (Math.hypot(dx, dy) > 0.5) return ctx.drawImage(rgbSplit(acc, dx, dy), 0, 0);
  }
  ctx.drawImage(acc, 0, 0);
}
let rgbScr = null, chScr = null;
function rgbSplit(src, dx, dy) {
  const w = src.width, h = src.height, mk = () => typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  if (!rgbScr || rgbScr.width !== w || rgbScr.height !== h) { rgbScr = mk(); chScr = mk(); }
  const o = rgbScr.getContext("2d"), c = chScr.getContext("2d");
  o.clearRect(0, 0, w, h); o.globalCompositeOperation = "lighter";
  for (const [col, k] of [["#f00", 1], ["#0f0", 0], ["#00f", -1]]) {
    c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, w, h); c.drawImage(src, 0, 0);
    c.globalCompositeOperation = "multiply"; c.fillStyle = col; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = "destination-in"; c.drawImage(src, 0, 0);
    o.drawImage(chScr, dx * k, dy * k);
  }
  o.globalCompositeOperation = "source-over";
  return rgbScr;
}
/* preview trail for the velocity smear: the layer's own picture fades over the last frames while playing */
const trails = new Map();
export function mbTrail(ctx, l, W, H, t, src, playing, speed, fps = 30) {
  const k = playing && l.mblur.vel ? Math.max(0, Math.min(0.85, (getProp(l, "mb.amt", t - l.start) / 100) * ((l.mblur.shutter ?? 120) / 360) * (Math.abs(speed) - 0.6) * 0.55)) : 0;
  if (k < 0.02) { trails.delete(l.id); return false; }
  let tr = trails.get(l.id);
  const w = ctx.canvas.width, h = ctx.canvas.height;
  if (!tr || tr.c.width !== w || tr.c.height !== h || Math.abs(t - tr.t) > 0.5) {
    const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
    tr = { c, t }; trails.set(l.id, tr);
  }
  const x = tr.c.getContext("2d"), cur = mbScratch(1, w, h), cx = cur.getContext("2d");
  cx.clearRect(0, 0, w, h);
  drawLayerMB(cx, l, W, H, t, src, { fps, max: 4 });
  x.save(); x.globalCompositeOperation = "destination-out"; x.globalAlpha = 1 - k; x.fillRect(0, 0, w, h); x.restore();   // old frames fade
  x.save(); x.globalAlpha = 1 - k; x.drawImage(cur, 0, 0); x.restore();
  tr.t = t;
  ctx.drawImage(tr.c, 0, 0);
  return true;
}
