/* «Колдовать» (owner's design, approved 2026-12-03; built 2026-12-05): glowing eyes / any tapped zone. The zone is a mask per
   frame (MobileSAM taps, followed like «Вырезать героя», stored the same way); here it lights up: Ровное, Шлейф, Лучи,
   Контур, Дымка, plus Заливка (the zone takes the colour) and how it appears (Сразу / Вспышка / Разгорается, Мерцание, Пульс). */
import { cutMaskAt } from "./segment.js";

export const MAGIC_TYPES = [["even", "Ровное"], ["trail", "Шлейф"], ["rays", "Лучи"], ["edge", "Контур"], ["stroke", "Обводка"], ["haze", "Дымка"]];
export const MAGIC_COLORS = ["#ff1f3d", "#ff7a1a", "#ffd23f", "#3df5ff", "#3d7bff", "#b84dff", "#ffffff", "#3dff7a"];
export const MAGIC_APPEAR = [["now", "Сразу"], ["flash", "Вспышка"], ["grow", "Разгорается"]];
export const magicDefaults = () => ({ type: "even", color: "#ff1f3d", amt: 90, size: 14, fill: 60, appear: "flash", t0: 0, flicker: false, pulse: false });

const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** how bright the magic is at `local` seconds into the layer (0 = off) */
export function magicLevel(mg, local) {
  const d = local - (mg.t0 || 0);
  if (d < 0) return 0;
  let k = 1;
  if (mg.appear === "flash") k = 1 + 2.2 * Math.exp(-d * 7);
  else if (mg.appear === "grow") k = Math.min(1, d / 0.7) ** 1.5;
  if (mg.flicker) { const f = rnd(Math.floor(local * 20)); k *= f < 0.12 ? 0.25 : 0.8 + 0.2 * f; }
  if (mg.pulse) k *= 0.75 + 0.25 * Math.sin(local * Math.PI * 3);
  return k;
}

const pool = [];
const cv = (i, w, h) => { let c = pool[i]; if (!c) c = pool[i] = document.createElement("canvas"); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const x = c.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "source-over"; x.globalAlpha = 1; x.filter = "none"; x.clearRect(0, 0, w, h); return [c, x]; };
function tint(m, color, i = 1) { const [c, x] = cv(i, m.width, m.height); x.drawImage(m, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c; }
const centres = new WeakMap();
function centre(m) {   // where the zone is (for rays): mean of the mask on a 48x27 grid
  let r = centres.get(m); if (r) return r;
  const [c, x] = cv(9, 48, 27); x.drawImage(m, 0, 0, 48, 27);
  const d = x.getImageData(0, 0, 48, 27).data; let sx = 0, sy = 0, s = 0;
  for (let i = 0; i < 48 * 27; i++) { const a = d[i * 4 + 3]; sx += (i % 48) * a; sy += Math.floor(i / 48) * a; s += a; }
  r = s ? [((sx / s + 0.5) / 48) * m.width, ((sy / s + 0.5) / 27) * m.height] : [m.width / 2, m.height / 2];
  centres.set(m, r); return r;
}

/** Draws the magic of layer `mg` for source second `s` into ctx `c`, centred on 0,0 over a bw x bh picture box. */
export function drawMagic(c, mg, s, local, bw, bh) {
  const lvl = magicLevel(mg, local);
  if (lvl <= 0.001) return;
  const m = cutMaskAt(mg, s);
  if (!m) return;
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
      for (let i = 5; i >= 1; i--) { const p = mg.fps ? cutMaskAt(mg, s - i / mg.fps) : null; if (p && p !== m) blurred(tint(p, col, 3), sz * (0.6 + i * 0.25), 0.5 * (1 - i / 6)); }
      blurred(A, sz, 0.9); blurred(A, sz * 0.3, 0.8); break;
    }
    case "rays": {   // streaks flying out from the zone's middle
      for (let i = 1; i <= 14; i++) blurred(A, sz * 0.3, 0.5 * (1 - i / 15), 0, 0, 1 + i * 0.09 * (sz / 10));
      blurred(A, sz * 0.6, 0.9); blurred(A, sz * 0.2, 0.7); break;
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
  if (fill > 0) {   // Заливка: the zone takes the colour (keeps its light and shade), then lights up a little
    c.globalCompositeOperation = "color"; c.globalAlpha = Math.min(1, fill); c.drawImage(A, -bw / 2, -bh / 2, bw, bh);
    c.globalCompositeOperation = "lighter"; c.globalAlpha = Math.min(1, fill * 0.35 * lvl); c.drawImage(A, -bw / 2, -bh / 2, bw, bh);
  }
  if (solid) { c.globalCompositeOperation = "source-over"; c.globalAlpha = Math.min(1, amt * Math.min(1, lvl)); c.drawImage(solid, -bw / 2, -bh / 2, bw, bh); }
  c.globalCompositeOperation = "lighter"; c.globalAlpha = Math.min(1, amt * lvl);
  c.drawImage(G, -bw / 2, -bh / 2, bw, bh);
  if (amt * lvl > 1) { c.globalAlpha = Math.min(1, amt * lvl - 1); c.drawImage(G, -bw / 2, -bh / 2, bw, bh); }
  c.restore();
}
