/* Eframe launch splash (owner's choice 2026-11-26): calm and professional, like the big editors.
   The E mark (owner's icon art) sits beside the word EFRAME at the same height; one soft shine runs over the word,
   and the moment it reaches the end the app opens on the home screen. */
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const SPLASH_SECONDS = 1.3;

export function playSplash(host) {
  host.innerHTML = `<div class="splash-row"><img class="splash-mark" src="img/splash/mark.webp" alt=""><span class="splash-word">EFRAME</span></div>`;
  const row = host.firstElementChild, word = row.querySelector(".splash-word");
  return new Promise((done) => {
    const t0 = performance.now();
    (function frame() {
      const t = (performance.now() - t0) / 1000;
      row.style.opacity = String(ease(seg(t, 0, .2)));
      word.style.backgroundPosition = `${130 - 160 * ease(seg(t, .15, 1.05))}% 0`;   // the shine travels left to right
      host.style.opacity = String(1 - ease(seg(t, 1.05, 1.3)));                     // home is already underneath
      if (t < SPLASH_SECONDS) requestAnimationFrame(frame); else done();
    })();
  });
}
