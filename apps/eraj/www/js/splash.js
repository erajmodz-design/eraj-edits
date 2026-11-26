/* Eframe launch splash, built on the owner's 7 logo rules (brand/eframe/logo-rules.md): one simple idea, calm,
   icon and name kept apart, nothing that needs explaining. Timeline, 1.5 s on the brand slate background:
   the orange E rises out of a soft bottom-up reveal (the same ease-out the editor's curves use), the word
   Eframe follows a beat later, one shine runs over the word, then the home screen fades in. */
const out3 = (t) => 1 - Math.pow(1 - t, 3);
const inOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
export const SPLASH_SECONDS = 1.5;

export function playSplash(host) {
  const mark = host.querySelector(".splash-mark"), word = host.querySelector(".splash-word");
  return new Promise((done) => {
    const t0 = performance.now();
    (function frame() {
      const t = (performance.now() - t0) / 1000;
      const m = out3(seg(t, 0, .55));
      mark.style.opacity = String(Math.min(1, m * 1.4));
      mark.style.clipPath = `inset(${(1 - m) * 100}% 0 0 0)`;
      mark.style.transform = `translateY(${(1 - m) * 10}px)`;
      const w = out3(seg(t, .3, .8));
      word.style.opacity = String(w);
      word.style.transform = `translateX(${(1 - w) * -10}px)`;
      word.style.backgroundPosition = `${130 - 160 * inOut(seg(t, .6, 1.15))}% 0`;
      host.style.opacity = String(1 - inOut(seg(t, 1.2, 1.5)));
      if (t < SPLASH_SECONDS) requestAnimationFrame(frame); else done();
    })();
  });
}
