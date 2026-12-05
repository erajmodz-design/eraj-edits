/* «Колдовать» (owner's design, approved 2026-12-03; built 2026-12-05): glowing eyes / any tapped zone. The zone is a mask per
   frame (MobileSAM taps, followed like «Вырезать героя», stored the same way); here it lights up: Ровное, Шлейф, Лучи,
   Контур, Дымка, plus Заливка (the zone takes the colour) and how it appears (Сразу / Вспышка / Разгорается, Мерцание, Пульс). */
import { cutMaskAt } from "./segment.js";

export const MAGIC_TYPES = [["even", "Ровное"], ["trail", "Шлейф"], ["rays", "Лучи"], ["beam", "Столб"], ["spikes", "Веер"], ["cross", "Крест"], ["eyes", "Глаза"], ["torch", "Фонарик"], ["edge", "Контур"], ["stroke", "Обводка"], ["haze", "Дымка"]];
export const MAGIC_COLORS = ["#ff1f3d", "#ff7a1a", "#ffd23f", "#3df5ff", "#3d7bff", "#b84dff", "#ffffff", "#3dff7a"];
export const MAGIC_APPEAR = [["now", "Сразу"], ["flash", "Вспышка"], ["grow", "Разгорается"]];
/* Готовые шаблоны (owner 2026-12-05) from the reference reels watched with Gemini (docs: REFERENCE REELS 6, 8, 9):
   Akaza's red eyes with a trail and flicker, the red->neon-blue technique glow, the white flash on the drop, a demon haze. */
export const MAGIC_PRESETS = [
  ["speed", "Спидфорс", { type: "trail", color: "#3d7bff", amt: 130, size: 10, fill: 25, tlen: 7, tgap: 3, bolt: 4, appear: "now", flicker: false, pulse: false }],
  ["akaza", "Красный демон", { type: "trail", color: "#ff1f3d", amt: 110, size: 12, fill: 75, appear: "flash", flicker: true, pulse: false }],
  ["neon", "Неон-синий", { type: "even", color: "#3df5ff", amt: 120, size: 16, fill: 85, appear: "grow", flicker: false, pulse: true }],
  ["flash", "Белый удар", { type: "rays", color: "#ffffff", amt: 150, size: 12, fill: 40, appear: "flash", flicker: false, pulse: false }],
  ["haze", "Тёмная дымка", { type: "haze", color: "#b84dff", amt: 100, size: 14, fill: 70, appear: "grow", flicker: true, pulse: false }],
  ["gold", "Золотой контур", { type: "edge", color: "#ffd23f", amt: 120, size: 10, fill: 30, appear: "flash", flicker: false, pulse: true }],
  ["glowe", "Светящиеся глаза", { type: "eyes", color: "#3df5ff", amt: 100, size: 12, fill: 100, rpow: 0, appear: "now", flicker: false, pulse: false }],
  ["glowr", "Глаза + лучи", { type: "eyes", color: "#3df5ff", amt: 100, size: 12, fill: 100, rpow: 120, rlen: 90, rn: 8, rang: -90, appear: "grow", flicker: false, pulse: false }],
  ["torch", "Фонарик из глаз", { type: "torch", color: "#fff3c4", amt: 100, size: 10, fill: 80, rlen: 90, rang: 0, rw: 24, both: false, appear: "grow", flicker: false, pulse: false }],
  ["eyebeam", "Луч из глаз", { type: "beam", color: "#ffd23f", amt: 140, size: 10, fill: 40, rlen: 90, rang: 0, both: false, appear: "grow", flicker: false, pulse: false }],
  ["pillar", "Столб света", { type: "beam", color: "#ffd23f", amt: 130, size: 12, fill: 40, rlen: 90, rang: -90, appear: "grow", flicker: false, pulse: false }],
  ["sparkle", "Блеск в глазах", { type: "cross", color: "#ffffff", amt: 120, size: 8, fill: 30, rlen: 70, rang: 0, rn: 4, appear: "flash", flicker: false, pulse: true }],
  ["fan", "Веер лучей", { type: "spikes", color: "#3df5ff", amt: 110, size: 10, fill: 40, rlen: 70, rang: -90, rn: 12, appear: "grow", flicker: false, pulse: false }],
  ["ice", "Ледяные лучи", { type: "rays", color: "#3df5ff", amt: 130, size: 14, fill: 60, appear: "grow", flicker: false, pulse: false }],
  ["fire", "Огненный шлейф", { type: "trail", color: "#ff7a1a", amt: 120, size: 14, fill: 70, appear: "flash", flicker: true, pulse: false }],
  ["toxic", "Ядовитый", { type: "haze", color: "#3dff7a", amt: 110, size: 16, fill: 65, appear: "grow", flicker: false, pulse: true }],
  ["void", "Фиолетовая обводка", { type: "stroke", color: "#b84dff", amt: 130, size: 8, fill: 20, appear: "flash", flicker: false, pulse: false }],
  ["white", "Белое сияние", { type: "even", color: "#ffffff", amt: 140, size: 20, fill: 90, appear: "now", flicker: false, pulse: true }],
];
export const SYM_MODES = [["", "Нет"], ["on", "Светится на зоне"], ["shape", "Зона = символ"]];
export const magicDefaults = () => ({ type: "even", color: "#ff1f3d", amt: 90, size: 14, fill: 60, appear: "flash", t0: 0, flicker: false, pulse: false });

const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** how bright the magic is at `local` seconds into the layer (0 = off) */
export function magicLevel(mg, local) {
  const d = local - (mg.t0 || 0);
  if (d < 0) return 0;
  let k = 1;
  if (mg.appear === "flash") k = 1 + 2.2 * Math.exp(-d * 7);
  else if (mg.appear === "grow") k = 0.2 + 0.8 * Math.min(1, d / 0.7) ** 1.5;   // starts at 20 %: the line on the start still shows it
  if (mg.flicker) { const f = rnd(Math.floor(local * 20)); k *= f < 0.12 ? 0.25 : 0.8 + 0.2 * f; }
  if (mg.pulse) k *= 0.75 + 0.25 * Math.sin(local * Math.PI * 3);
  return k;
}

const pool = [];
const cv = (i, w, h) => { let c = pool[i]; if (!c) c = pool[i] = document.createElement("canvas"); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const x = c.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "source-over"; x.globalAlpha = 1; x.filter = "none"; x.clearRect(0, 0, w, h); return [c, x]; };
function tint(m, color, i = 1) { const [c, x] = cv(i, m.width, m.height); x.drawImage(m, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c; }
/** where the zone is at source second s: [u0, v0, u1, v1] in parts of the picture, or null while the mask loads */
export function magicZoneBox(mg, s) {
  if (mg.obj) return [0, 0, 1, 1];
  const m = cutMaskAt(mg, s); if (!m) return null;
  const [, x] = cv(9, 64, 36); x.drawImage(m, 0, 0, 64, 36);
  const d = x.getImageData(0, 0, 64, 36).data; let a = 64, b = 36, c = -1, e = -1;
  for (let i = 0; i < 64 * 36; i++) if (d[i * 4 + 3] > 60) { const px = i % 64, py = Math.floor(i / 64); if (px < a) a = px; if (px > c) c = px; if (py < b) b = py; if (py > e) e = py; }
  return c < 0 ? [0.4, 0.4, 0.6, 0.6] : [a / 64, b / 36, (c + 1) / 64, (e + 1) / 36];
}
const centres = new WeakMap();
function centre(m) {   // where the zone is (for rays): mean of the mask on a 48x27 grid
  let r = m instanceof HTMLCanvasElement ? null : centres.get(m); if (r) return r;
  const [c, x] = cv(9, 48, 27); x.drawImage(m, 0, 0, 48, 27);
  const d = x.getImageData(0, 0, 48, 27).data; let sx = 0, sy = 0, s = 0;
  for (let i = 0; i < 48 * 27; i++) { const a = d[i * 4 + 3]; sx += (i % 48) * a; sy += Math.floor(i / 48) * a; s += a; }
  r = s ? [((sx / s + 0.5) / 48) * m.width, ((sy / s + 0.5) / 27) * m.height] : [m.width / 2, m.height / 2];
  if (typeof ImageBitmap !== "undefined" && m instanceof ImageBitmap) centres.set(m, r); return r;
}

/* Молнии по контуру (owner 2026-12-05, runner reel «+ молнии по контуру героя»): short jagged bolts jump out of the
   zone's edge, a new set every 2 frames; coloured body + white core, branches. */
const edgeCache = typeof WeakMap !== "undefined" ? new WeakMap() : null;
function edgePts(m) {
  let r = edgeCache && typeof m === "object" && !(m instanceof HTMLCanvasElement) ? edgeCache.get(m) : null; if (r) return r;
  const gw = 96, gh = Math.max(8, Math.round((96 * m.height) / m.width)), [, x] = cv(10, gw, gh); x.drawImage(m, 0, 0, gw, gh);
  const d = x.getImageData(0, 0, gw, gh).data, on = (i, j) => i >= 0 && j >= 0 && i < gw && j < gh && d[(j * gw + i) * 4 + 3] > 110;
  const pts = []; let sx = 0, sy = 0, n = 0;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (on(i, j)) { sx += i; sy += j; n++; if (!on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1)) pts.push([(i + 0.5) / gw, (j + 0.5) / gh]); }
  r = { pts, c: n ? [(sx / n + 0.5) / gw, (sy / n + 0.5) / gh] : [0.5, 0.5] };
  if (edgeCache && typeof ImageBitmap !== "undefined" && m instanceof ImageBitmap) edgeCache.set(m, r);
  return r;
}
function bolts(m, count, col, sz, local) {
  const W = m.width, H = m.height, [R, r] = cv(11, W, H), E = edgePts(m);
  if (!E.pts.length) return [R];
  let seed = Math.floor((local || 0) * 15) * 9301 + 49297;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  r.lineCap = r.lineJoin = "round";
  const bolt = (x, y, ang, L, depth) => {
    const segs = 7, P = [[x, y]];
    for (let k = 1; k <= segs; k++) { const t = k / segs, j = (rnd() - 0.5) * L * 0.32 * (k < segs ? 1 : 0.3); P.push([x + Math.cos(ang) * L * t - Math.sin(ang) * j, y + Math.sin(ang) * L * t + Math.cos(ang) * j]); }
    for (const [w, c] of [[Math.max(2, sz * 0.42), col], [Math.max(1, sz * 0.13), "#ffffff"]]) {
      r.strokeStyle = c; r.lineWidth = w * (depth ? 0.6 : 1); r.beginPath(); P.forEach(([a, b], i) => (i ? r.lineTo(a, b) : r.moveTo(a, b))); r.stroke();
    }
    if (depth < 1 && rnd() < 0.55) { const q = P[2 + Math.floor(rnd() * 3)]; bolt(q[0], q[1], ang + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5), L * 0.5, depth + 1); }
  };
  for (let i = 0; i < count; i++) {
    const [u, v] = E.pts[Math.floor(rnd() * E.pts.length)], x = u * W, y = v * H;
    const out = Math.atan2(v - E.c[1], (u - E.c[0]) * (W / H) || 1e-6);
    bolt(x, y, out + (rnd() - 0.5) * 1.2, (0.05 + rnd() * 0.07) * Math.max(W, H) + sz * 2, 0);
  }
  return [R];
}

/** Draws the magic of layer `mg` for source second `s` into ctx `c`, centred on 0,0 over a bw x bh picture box. */
export function drawMagic(c, mg, s, local, bw, bh, over = null) {
  const lvl = magicLevel(mg, local);
  if (lvl <= 0.001) return;
  let m = over || (mg.obj ? null : cutMaskAt(mg, s));   // obj = the object's own shape is the zone (text, shape, 3D, PNG)
  if (!m) return;
  if (mg.sym?.mode && mg.sym.text) m = symbolMask(m, mg.sym, local);
  const W = m.width, H = m.height, amt = (mg.amt ?? 70) / 100, sz = Math.max(1, mg.size ?? 10), col = mg.color || "#ff1f3d";
  const A = tint(m, col, 1);
  const [G, g] = cv(2, W, H);
  let solid = null;
  g.globalCompositeOperation = "lighter";
  const blurred = (src, px, alpha, dx = 0, dy = 0, k = 1) => {
    g.filter = px > 0.3 ? `blur(${px.toFixed(1)}px)` : "none"; g.globalAlpha = Math.min(1, alpha);
    if (k === 1) g.drawImage(src, dx, dy); else { const [cx, cy] = centre(m); g.drawImage(src, cx - cx * k + dx, cy - cy * k + dy, W * k, H * k); }
    g.filter = "none"; g.globalAlpha = 1;
  };
  switch (mg.type) {
    case "trail": {   // the last few frames of the zone stay behind, fading
      // owner 2026-12-05 (runner reel, speedforce): Длина = copies (2-16), Шаг = frames between them; each copy = a crisp
      // coloured silhouette + its own glow, the far ones fade and blur more
      const n = Math.round(Math.max(2, Math.min(16, mg.tlen ?? 6))), gap = Math.max(1, Math.min(6, Math.round(mg.tgap ?? 2)));
      for (let i = n; i >= 1; i--) {
        const p = mg.fps && !mg.obj ? cutMaskAt(mg, s - (i * gap) / mg.fps) : null;
        if (!p || p === m) continue;
        const f = 1 - (i - 0.5) / (n + 0.5), T = tint(p, col, 3);
        blurred(T, sz * (0.4 + (i / n) * 0.9), 0.35 * f); blurred(T, 0, 0.7 * f);   // crisp copy on top of its glow: copies read apart
      }
      blurred(A, sz, 0.9); blurred(A, sz * 0.3, 0.8);
      const nb = Math.round(Math.max(0, Math.min(12, mg.bolt ?? 0)));
      if (nb) { const [R] = bolts(m, nb, col, sz, local); blurred(R, sz * 0.7, 0.9); blurred(R, 0, 1); }
      break;
    }
    case "rays": {   // streaks flying out from the zone's middle
      const rk = mg.obj ? 0.025 : 0.09; for (let i = 1; i <= 14; i++) blurred(A, sz * 0.3, (mg.obj ? 0.3 : 0.5) * (1 - i / 15), 0, 0, 1 + i * rk * (sz / 10));
      blurred(A, sz * 0.6, 0.9); blurred(A, sz * 0.2, 0.7); break;
    }
    // straight rays (owner 2026-12-05: «прямые, а не по бокам <>»): Столб = the zone stretched into a column of light,
    // Веер = thin straight lines out of every part of the zone (each eye), Крест = anime sparkle (+ / ×) on every part
    case "beam": {   // a straight beam out of each eye; mg.both = both ways (owner 2026-12-05: «этот, но прямой»)
      // owner 2026-12-05 «прям в глаз»: a narrow ray starting INSIDE the eye (white-hot core + coloured body), not copies of the whole blob
      const L = ((mg.rlen ?? 80) / 100) * Math.max(W, H) * 0.5, an = ((mg.rang ?? -90) * Math.PI) / 180;
      const [R, r] = cv(5, W, H); r.lineCap = "round";
      for (const b of steadyBlobs(mg, m)) for (const dir of mg.both ? [1, -1] : [1]) {
        const ex = b.x + dir * Math.cos(an) * L, ey = b.y + dir * Math.sin(an) * L;
        for (const [wk, c0] of [[0.55, col], [0.12, "#ffffff"]]) {
          const g = r.createLinearGradient(b.x, b.y, ex, ey); g.addColorStop(0, c0); g.addColorStop(0.6, c0 + "99"); g.addColorStop(1, c0 + "00");
          r.strokeStyle = g; r.lineWidth = Math.max(1, b.s * wk); r.beginPath(); r.moveTo(b.x, b.y); r.lineTo(ex, ey); r.stroke();
        }
      }
      blurred(R, sz * 0.9, 0.6); blurred(R, sz * 0.2, 0.9); blurred(A, sz * 0.8, 0.35); break;
    }
    case "torch": {   // owner 2026-12-05 «как фонарик»: a cone of light out of every eye, widening and fading forward
      const an = ((mg.rang ?? 0) * Math.PI) / 180, L = ((mg.rlen ?? 80) / 100) * Math.max(W, H) * 0.6, half = (Math.max(3, Math.min(70, mg.rw ?? 22)) * Math.PI) / 360;
      const [R, r] = cv(5, W, H);
      for (const b of steadyBlobs(mg, m)) {
        for (const dir of mg.both ? [0, Math.PI] : [0]) {
          const a = an + dir, x0 = b.x, y0 = b.y, w0 = b.s * 0.35;
          const ex = x0 + Math.cos(a) * L, ey = y0 + Math.sin(a) * L, wl = w0 + Math.tan(half) * L, nx = -Math.sin(a), ny = Math.cos(a);
          const g = r.createLinearGradient(x0, y0, ex, ey); g.addColorStop(0, col); g.addColorStop(0.35, col + "aa"); g.addColorStop(1, col + "00");
          r.fillStyle = g; r.beginPath();
          r.moveTo(x0 + nx * w0, y0 + ny * w0); r.lineTo(ex + nx * wl, ey + ny * wl); r.lineTo(ex - nx * wl, ey - ny * wl); r.lineTo(x0 - nx * w0, y0 - ny * w0); r.closePath(); r.fill();
        }
      }
      blurred(R, sz * 1.2, 0.55); blurred(R, sz * 0.3, 0.6);
      blurred(A, sz * 0.8, 0.35); blurred(A, sz * 0.3, 0.35); break;
    }
    case "eyes": {   // owner 2026-12-05 (Alight glowing-eye tutorial): the iris filled with flat colour, a white-hot core, a wide glow,
      // and optional straight rays («Лучи» 0-200 %) out of every eye
      // owner 2026-12-05 «прям в глаз, а не отдельный шар»: no flat disc on top any more - the colour goes INTO the eye
      // (Заливка below keeps the pupil and the lines), only a thin halo hugs it outside
      blurred(A, sz * 1.2, 0.2); blurred(A, sz * 0.45, 0.3);
      const pw = (mg.rpow ?? 0) / 100;
      if (pw > 0.01) {
        const n = Math.round(Math.max(2, Math.min(24, mg.rn ?? 8))), base = ((mg.rang ?? -90) * Math.PI) / 180, k = (mg.rlen ?? 80) / 100, M0 = Math.max(W, H);
        const [R, r] = cv(5, W, H); r.lineCap = "round"; const all = steadyBlobs(mg, m);
        for (const b of all) {
          const gap = b.s * 0.45, len = M0 * 0.25 * k, wd = Math.max(0.8, b.s * 0.07);
          for (let i = 0; i < n; i++) {
            const a = base + (i / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a), ln = i % 2 ? len * 0.6 : len;
            if (towardOther(b, all, dx, dy)) continue;
            const g = r.createLinearGradient(b.x + dx * gap, b.y + dy * gap, b.x + dx * (gap + ln), b.y + dy * (gap + ln));
            g.addColorStop(0, col); g.addColorStop(1, col + "00");
            r.strokeStyle = g; r.lineWidth = wd; r.beginPath(); r.moveTo(b.x + dx * gap, b.y + dy * gap); r.lineTo(b.x + dx * (gap + ln), b.y + dy * (gap + ln)); r.stroke();
          }
        }
        blurred(R, sz * 0.4, 0.45 * pw); blurred(R, 0, Math.min(1, 0.8 * pw));
      }
      break;
    }
    case "spikes": case "cross": {
      const cross = mg.type === "cross", n = Math.round(Math.max(2, Math.min(24, mg.rn ?? (cross ? 4 : 8))));
      const base = ((mg.rang ?? (cross ? 0 : -90)) * Math.PI) / 180, k = (mg.rlen ?? 80) / 100, M0 = Math.max(W, H);
      const [R, r] = cv(5, W, H);
      r.fillStyle = col; r.lineCap = "round"; const all = steadyBlobs(mg, m);
      for (const b of all) {
        if (cross) {   // anime sparkle: thin needles out of each eye, long/short in turn
          const L = Math.max(b.s * 1.2, M0 * 0.09 * k), wd = Math.max(0.8, b.s * 0.07);
          for (let i = 0; i < n; i++) {
            const a = base + (i / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a), len = i % 2 ? L * 0.55 : L;
            r.beginPath(); r.moveTo(b.x - dy * wd, b.y + dx * wd); r.lineTo(b.x + dx * len, b.y + dy * len); r.lineTo(b.x + dy * wd, b.y - dx * wd); r.closePath(); r.fill();
          }
        } else {   // Веер: lines start just outside the eye (no white pile-up on the face) and fade out
          const gap = b.s * 0.45, len = M0 * 0.35 * k, wd = Math.max(0.8, sz * 0.12);
          for (let i = 0; i < n; i++) {
            const a = base + (i / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
            if (towardOther(b, all, dx, dy)) continue;
            const g = r.createLinearGradient(b.x + dx * gap, b.y + dy * gap, b.x + dx * (gap + len), b.y + dy * (gap + len));
            g.addColorStop(0, col); g.addColorStop(1, col + "00");
            r.strokeStyle = g; r.lineWidth = wd; r.beginPath(); r.moveTo(b.x + dx * gap, b.y + dy * gap); r.lineTo(b.x + dx * (gap + len), b.y + dy * (gap + len)); r.stroke();
          }
        }
      }
      blurred(R, sz * 0.35, 0.6); blurred(R, 0, 0.9); blurred(A, sz * 0.8, 0.9); blurred(A, sz * 0.25, 0.8); break;
    }
    case "edge": {   // only the outline glows
      const [E, e] = cv(4, W, H);
      e.filter = `blur(${Math.max(1, sz * 0.25).toFixed(1)}px)`; e.drawImage(A, 0, 0); e.drawImage(A, 0, 0); e.filter = "none";
      e.globalCompositeOperation = "destination-out"; e.drawImage(m, 0, 0);
      blurred(E, sz * 0.5, 1); blurred(E, 0, 1); break;
    }
    case "stroke": {   // a clean line around the zone (owner 2026-12-05: «обводку» around the hero), plus a little glow
      const [E, e] = cv(4, W, H), r = Math.max(1, sz * 0.3);
      for (let k = 0; k < 16; k++) { const an = (k / 16) * Math.PI * 2; e.drawImage(A, Math.cos(an) * r, Math.sin(an) * r); }
      e.globalCompositeOperation = "destination-out"; e.drawImage(m, 0, 0);
      solid = E; blurred(E, sz * 0.6, 0.6); break;
    }
    case "haze": {   // smoke rising from the zone
      for (let i = 5; i >= 0; i--) {
        const rise = ((local * 0.6 + i / 6) % 1), dy = -rise * sz * 6, dx = Math.sin(local * 2.1 + i * 1.7) * sz * 0.8;
        blurred(A, sz * (0.8 + rise * 2.2), 0.5 * (1 - rise), dx, dy);
      }
      blurred(A, sz * 0.8, 0.8); break;
    }
    default: blurred(A, sz * 1.6, 0.7); blurred(A, sz * 0.7, 0.9); blurred(A, sz * 0.2, 0.7);
  }
  c.save();
  c.filter = "none";
  const fill = (mg.fill ?? 60) / 100;
  if (fill > 0) {   // Заливка: the zone takes the colour INSIDE itself (keeps its pupil, lines, light and shade), then lights up from within
    c.globalCompositeOperation = "color"; c.globalAlpha = Math.min(1, fill); c.drawImage(A, -bw / 2, -bh / 2, bw, bh);
    c.globalCompositeOperation = "overlay"; c.globalAlpha = Math.min(1, fill * 0.7); c.drawImage(A, -bw / 2, -bh / 2, bw, bh);
    const [I, ix] = cv(6, W, H);   // inner light: a blurred copy cut back to the zone's own shape (no ball spilling out)
    ix.filter = `blur(${Math.max(1, sz * 0.5).toFixed(1)}px)`; ix.drawImage(A, 0, 0); ix.drawImage(A, 0, 0); ix.filter = "none";
    ix.globalCompositeOperation = "destination-in"; ix.drawImage(m, 0, 0);
    c.globalCompositeOperation = "lighter"; c.globalAlpha = Math.min(1, fill * 0.45 * lvl); c.drawImage(I, -bw / 2, -bh / 2, bw, bh);
  }
  if (solid) { c.globalCompositeOperation = "source-over"; c.globalAlpha = Math.min(1, amt * Math.min(1, lvl)); c.drawImage(solid, -bw / 2, -bh / 2, bw, bh); }
  c.globalCompositeOperation = "lighter"; c.globalAlpha = Math.min(1, amt * lvl);
  c.drawImage(G, -bw / 2, -bh / 2, bw, bh);
  if (amt * lvl > 1) { c.globalAlpha = Math.min(1, amt * lvl - 1); c.drawImage(G, -bw / 2, -bh / 2, bw, bh); }
  c.restore();
}

/* ---------- Символ (owner 2026-12-05, «клавиатуру»): a typed symbol/word/emoji rides each blob of the zone (each eye).
   «Светится на зоне» = zone + symbol glow together; «Зона = символ» = only the symbol's shape glows (like Маска-текст). ---------- */
const blobsOf = new WeakMap();
function blobs(m) {   // separate parts of the zone (two eyes = two blobs): centre and size, on a 64x36 grid
  let r = blobsOf.get(m); if (r) return r;
  const GW = m.width >= m.height ? 96 : Math.max(24, Math.round(96 * m.width / m.height)), GH = m.width >= m.height ? Math.max(24, Math.round(96 * m.height / m.width)) : 96;   // keeps the aspect: a portrait mask lost small eyes on 64x36
  const [, x] = cv(10, GW, GH); x.drawImage(m, 0, 0, GW, GH);
  const d = x.getImageData(0, 0, GW, GH).data, seen = new Uint8Array(GW * GH); r = [];
  for (let i = 0; i < GW * GH; i++) {
    if (seen[i] || d[i * 4 + 3] < 60) continue;
    const st = [i]; seen[i] = 1; let n = 0, sx = 0, sy = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    while (st.length) { const j = st.pop(), px = j % GW, py = (j / GW) | 0; n++; sx += px; sy += py; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      for (const k of [j - 1, j + 1, j - GW, j + GW]) if (k >= 0 && k < GW * GH && !seen[k] && Math.abs((k % GW) - px) <= 1 && d[k * 4 + 3] >= 60) { seen[k] = 1; st.push(k); } }
    if (n >= 1) r.push({ x: ((sx / n + 0.5) / GW) * m.width, y: ((sy / n + 0.5) / GH) * m.height, s: Math.max((x1 - x0 + 1) / GW * m.width, (y1 - y0 + 1) / GH * m.height), n });
  }
  r.sort((a, b) => b.n - a.n);
  const big = r[0]?.n || 0; r = r.filter((q) => q.n >= Math.max(2, big * 0.2)).slice(0, 4);   // specks of the mask are not eyes (rays jumped all over, owner 2026-12-05)
  blobsOf.set(m, r); return r;
}
/* a ray from eye b pointing towards another eye (within 60°) would cross the face: skipped */
function towardOther(b, all, dx, dy) {
  for (const o of all) { if (o === b) continue; const vx = o.x - b.x, vy = o.y - b.y, d = Math.hypot(vx, vy) || 1; if ((vx * dx + vy * dy) / d > 0.5) return true; }
  return false;
}
/* rays hold on to their eye: each blob is matched to the nearest one of the last frame and eased towards it */
const anchors = new Map();
function steadyBlobs(mg, m) {
  const now = blobs(m), key = mg.id || "obj", prev = anchors.get(key);
  if (!prev || prev.list.length !== now.length) { const list = now.map((b) => ({ ...b })); anchors.set(key, { list, m }); return list; }
  if (prev.m === m) return prev.list;
  const used = new Set();
  const list = now.map((b) => {
    let best = null, bd = Infinity;
    prev.list.forEach((q, i) => { if (used.has(i)) return; const d = Math.hypot(q.x - b.x, q.y - b.y); if (d < bd) { bd = d; best = i; } });
    if (best == null || bd > Math.max(m.width, m.height) * 0.15) return { ...b };   // far = a new place (scene cut): jump
    used.add(best); const q = prev.list[best];
    return { ...b, x: q.x + (b.x - q.x) * 0.55, y: q.y + (b.y - q.y) * 0.55, s: q.s + (b.s - q.s) * 0.4 };
  });
  anchors.set(key, { list, m }); if (anchors.size > 24) anchors.delete(anchors.keys().next().value);
  return list;
}
function symbolMask(m, sym, local) {
  const W = m.width, H = m.height, [c, x] = cv(11, W, H);
  if (sym.mode === "on") x.drawImage(m, 0, 0);
  x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
  const k = (sym.size ?? 100) / 100;
  for (const b of blobs(m)) {
    const px = Math.max(6, b.s * 1.6 * k);
    x.save(); x.translate(b.x, b.y); if (sym.spin) x.rotate(local * 2.4);
    x.font = `900 ${px.toFixed(1)}px "Russo One", "Noto Sans JP", sans-serif`; x.fillText(String(sym.text).slice(0, 8), 0, px * 0.04);
    x.restore();
  }
  return c;
}
