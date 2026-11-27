/* Eframe launch splash (owner, 2026-11-27): black screen, the owner's figure with the gold wand is there the moment
   the app is tapped (native Android splash, res/drawable-*dpi/splash_lockup.png, same 180 dp box), then the wand
   conjures the star: it bursts in where the wand points, settles, the word Eframe rises in, and home fades up. */
const out3 = (t) => 1 - Math.pow(1 - t, 3);
const back = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const inOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const SPLASH_SECONDS = 1.8;

export function playSplash(host, { haptic } = {}) {
  const star = host.querySelector(".wz-star"), word = host.querySelector(".wz-word");
  let buzzed = false;
  return new Promise((done) => {
    const t0 = performance.now();
    (function frame() {
      const t = (performance.now() - t0) / 1000;
      const s = seg(t, .15, .6);
      if (s > 0 && !buzzed) { buzzed = true; haptic?.(); }
      star.style.opacity = String(Math.min(1, s * 3));
      star.style.transform = `scale(${s ? back(s) : 0}) rotate(${(1 - out3(s)) * -40}deg)`;
      star.style.filter = `brightness(${1 + .7 * Math.exp(-((t - .35) ** 2) / .01)})`;
      const w = out3(seg(t, .6, 1.0));
      word.style.opacity = String(w);
      word.style.transform = `translateY(${(1 - w) * 10}px)`;
      host.style.opacity = String(1 - inOut(seg(t, 1.45, 1.8)));
      if (t < SPLASH_SECONDS) requestAnimationFrame(frame); else done();
    })();
  });
}
