/* Eframe launch splash (v2, approved by the owner): a left-to-right pixel wave builds the lockup image
   (owner's own artwork, used as is) while the neon curve lights up the E and its glow wraps the word.
   playSplash(host, {haptic}) draws into a canvas inside host and resolves when the splash has faded out. */
import { pixelWipe } from "./pixelwipe.js";

const W = 1376, H = 768;
const UP = "M150 535 C145 470 175 420 230 392 S330 360 370 340 S415 280 432 230", RIGHT = "M150 537 L465 537";
const ARROW = [[418, 150], [545, 224], [450, 295], [400, 272]];

function bez(x1, y1, x2, y2) {
  const A = (a, b) => 1 - 3 * b + 3 * a, B = (a, b) => 3 * b - 6 * a, C = (a) => 3 * a;
  const f = (t, a, b) => ((A(a, b) * t + B(a, b)) * t + C(a)) * t, d = (t, a, b) => 3 * A(a, b) * t * t + 2 * B(a, b) * t + C(a);
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const e = f(t, x1, x2) - x; if (Math.abs(e) < 1e-5) return f(t, y1, y2); const s = d(t, x1, x2); if (Math.abs(s) < 1e-6) break; t -= e / s; }
    let lo = 0, hi = 1; t = x;
    for (let i = 0; i < 30; i++) { const v = f(t, x1, x2); if (Math.abs(v - x) < 1e-5) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return f(t, y1, y2);
  };
}
const wipeE = bez(.3, 0, .25, 1), velo = bez(.5, 0, .25, 1), pop = bez(.34, 1.56, .64, 1), soft = bez(.4, 0, .2, 1);
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const BAND = .2, edgeX = (p) => (-BAND + p * (1 + 2 * BAND)) * W;
export const SPLASH_SECONDS = 2.65;

const load = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
const pathLen = (d) => { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); return p.getTotalLength(); };

export async function playSplash(host, { haptic } = {}) {
  const [base, full] = await Promise.all([load("img/splash/base.webp"), load("img/splash/full.webp")]);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; cv.className = "splash-canvas"; host.append(cv);
  const ctx = cv.getContext("2d");
  const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  const comp = mk(), cc = comp.getContext("2d"), mask = mk(), mc = mask.getContext("2d");
  const pUp = new Path2D(UP), pRight = new Path2D(RIGHT), LU = pathLen(UP), LR = pathLen(RIGHT);
  let buzzed = false;

  function render(t) {
    const pw = wipeE(seg(t, 0, 1.6));
    cc.globalAlpha = 1; cc.clearRect(0, 0, W, H); cc.drawImage(base, 0, 0);
    const n = velo(seg(t, .2, 1.0));
    if (n > 0) {
      mc.clearRect(0, 0, W, H); mc.globalCompositeOperation = "source-over"; mc.lineCap = "round"; mc.strokeStyle = "#fff";
      mc.lineWidth = 58; mc.setLineDash([LU * n, LU + 1]); mc.stroke(pUp);
      mc.lineWidth = 48; mc.setLineDash([LR * Math.min(1, n * 1.15), LR + 1]); mc.stroke(pRight);
      mc.globalCompositeOperation = "source-in"; mc.drawImage(full, 0, 0); cc.drawImage(mask, 0, 0);
    }
    const ar = seg(t, .82, 1.18);
    if (ar > 0) {
      if (!buzzed) { buzzed = true; haptic?.(); }
      const s = pop(ar); cc.save(); cc.translate(470, 222); cc.scale(s, s); cc.translate(-470, -222);
      cc.beginPath(); ARROW.forEach(([x, y], i) => (i ? cc.lineTo(x, y) : cc.moveTo(x, y))); cc.closePath(); cc.clip(); cc.drawImage(full, 0, 0); cc.restore();
    }
    const tx = edgeX(wipeE(seg(t - .22, 0, 1.6)));       // the curve's light follows the wave over the word
    if (tx > 560) {
      mc.globalCompositeOperation = "source-over"; mc.setLineDash([]); mc.clearRect(0, 0, W, H);
      const g = mc.createLinearGradient(tx - 220, 0, tx, 0); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)");
      mc.fillStyle = g; mc.fillRect(560, 0, W - 560, H); mc.globalCompositeOperation = "source-in"; mc.drawImage(full, 0, 0); cc.drawImage(mask, 0, 0);
    }
    const fin = soft(seg(t, 1.55, 1.95)); if (fin > 0) { cc.globalAlpha = fin; cc.drawImage(full, 0, 0); cc.globalAlpha = 1; }
    ctx.clearRect(0, 0, W, H);
    pixelWipe(ctx, comp, pw, { dir: "right", cell: 12, band: BAND, fresh: true, frame: Math.floor(t * 20), minLum: 30 });
    const fl = seg(t, .86, 1.35);
    if (fl > 0 && fl < 1) {
      const a = Math.sin(Math.PI * fl) * .8, g = ctx.createRadialGradient(505, 220, 0, 505, 220, 150);
      g.addColorStop(0, `rgba(255,226,168,${a})`); g.addColorStop(.35, `rgba(255,159,10,${a * .6})`); g.addColorStop(1, "rgba(255,159,10,0)");
      ctx.globalCompositeOperation = "screen"; ctx.fillStyle = g; ctx.fillRect(320, 60, 380, 330); ctx.globalCompositeOperation = "source-over";
    }
    const out = soft(seg(t, 2.25, 2.65)); host.style.opacity = String(1 - out); cv.style.transform = `scale(${1 + out * .05})`;
  }

  return new Promise((done) => {
    const t0 = performance.now();
    (function frame() {
      const t = (performance.now() - t0) / 1000; render(t);
      if (t < SPLASH_SECONDS) requestAnimationFrame(frame); else done();
    })();
  });
}
