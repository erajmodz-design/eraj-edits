/* Eframe launch splash (owner's choice 2026-11-26): calm, like the big apps.
   Android shows the same lockup natively the moment the app is tapped (res/drawable-*dpi/splash_lockup.png, rendered from
   this markup), then hands over to this page, which already shows it (static markup in index.html).
   Here one soft shine runs over Eframe and, as it reaches the end, the home screen fades in. */
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const SPLASH_SECONDS = 1.15;

export function playSplash(host) {
  const word = host.querySelector(".splash-word");
  return new Promise((done) => {
    const t0 = performance.now();
    (function frame() {
      const t = (performance.now() - t0) / 1000;
      word.style.backgroundPosition = `${130 - 160 * ease(seg(t, .1, .9))}% 0`;   // the shine travels left to right
      host.style.opacity = String(1 - ease(seg(t, .9, 1.15)));                    // home is already underneath
      if (t < SPLASH_SECONDS) requestAnimationFrame(frame); else done();
    })();
  });
}
