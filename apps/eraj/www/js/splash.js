/* Eframe launch splash (owner, 2026-11-26): like Claude, CapCut, Alight Motion - the logo is there the moment the
   app is tapped. Android shows the same lockup natively on black (res/drawable-*dpi/splash_lockup.png, rendered from
   this markup) until the page has loaded; here one soft shine runs over the word and the home screen fades in. */
const inOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const SPLASH_SECONDS = 1.1;

export function playSplash(host) {
  const word = host.querySelector(".splash-word");
  return new Promise((done) => {
    const t0 = performance.now();
    (function frame() {
      const t = (performance.now() - t0) / 1000;
      word.style.backgroundPosition = `${130 - 160 * inOut(seg(t, .1, .8))}% 0`;
      host.style.opacity = String(1 - inOut(seg(t, .8, 1.1)));
      if (t < SPLASH_SECONDS) requestAnimationFrame(frame); else done();
    })();
  });
}
