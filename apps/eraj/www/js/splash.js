/* Eframe launch splash (owner, 2026-11-27, "like Kimi"): the screen is black, then the figure draws itself
   line by line from the feet up (legs, body, arms, head), the gold wand slides out of the hand, and the star
   pops where the wand points (light haptic). The word Eframe draws its outlines at the same time and fills in.
   Then the home screen fades in. */
const out3 = (t) => 1 - Math.pow(1 - t, 3);
const back = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const inOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const SPLASH_SECONDS = 1.9;

export function playSplash(host, { haptic } = {}) {
  const q = (s) => [...host.querySelectorAll(s)];
  const legs = q(".wz-legs"), torso = q(".wz-torso"), arms = q(".wz-arms"), glyphs = q(".wz-g");
  const head = host.querySelector(".wz-head"), wand = host.querySelector(".wz-wand"), star = host.querySelector(".wz-star");
  const draw = (els, p) => els.forEach((e) => { e.style.strokeDashoffset = String(1 - p); });
  let buzzed = false;
  return new Promise((done) => {
    const t0 = performance.now();
    (function frame() {
      const t = (performance.now() - t0) / 1000;
      draw(legs, out3(seg(t, .05, .32)));
      draw(torso, out3(seg(t, .27, .45)));
      draw(arms, out3(seg(t, .4, .6)));
      head.style.transform = `scale(${back(seg(t, .45, .65)) * (t > .45 ? 1 : 0)})`;
      const w = out3(seg(t, .58, .78));
      wand.style.clipPath = `inset(${(1 - w) * 100}% ${(1 - w) * 100}% 0 0)`;
      const s = seg(t, .78, 1.05);
      if (s > 0 && !buzzed) { buzzed = true; haptic?.(); }
      star.style.opacity = String(Math.min(1, s * 4));
      star.style.transform = `scale(${s ? back(s) : 0})`;
      glyphs.forEach((g, i) => {
        const p = out3(seg(t, .08 + i * .06, .55 + i * .06));
        g.style.strokeDashoffset = String(1 - p);
        g.setAttribute("fill-opacity", String(out3(seg(t, .55 + i * .06, .85 + i * .06))));
      });
      host.style.opacity = String(1 - inOut(seg(t, 1.55, 1.9)));
      if (t < SPLASH_SECONDS) requestAnimationFrame(frame); else done();
    })();
  });
}
