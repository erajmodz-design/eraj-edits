/* Ready-made "appear" animations (templates) and colour filter presets. */

export const ANIMS = [
  { id: "none", name: "Нет" },
  { id: "fade", name: "Проявление" },
  { id: "zoompunch", name: "Зум-удар" },
  { id: "zoomin", name: "Наезд" },
  { id: "shake", name: "Тряска" },
  { id: "flash", name: "Вспышка" },
  { id: "flashred", name: "Красная вспышка" },
  { id: "left", name: "Выезд слева" },
  { id: "right", name: "Выезд справа" },
  { id: "up", name: "Выезд снизу" },
  { id: "spin", name: "Вращение" },
  { id: "pop", name: "Пружина" },
  { id: "glitch", name: "Глитч" },
  { id: "blurin", name: "Из размытия" },
  { id: "slidefade", name: "Наплыв" },
  // owner's JJK edit «NO YOU WON'T» (2026-12-05): letters show up one by one in random order, flickering on the way
  { id: "letters", name: "Буквы вразброс", text: 1 },
  { id: "flick", name: "Мигание букв", text: 1 },
  // owner 2026-12-05: text animations by letters, by words and edit-style
  { id: "type", name: "Печатная машинка", text: 1, g: "Буквы", dur: 1 },
  { id: "fall", name: "Буквы падают", text: 1, g: "Буквы", dur: 0.9 },
  { id: "lpop", name: "Буквы-пружина", text: 1, g: "Буквы", dur: 0.8 },
  { id: "wavein", name: "Волна букв", text: 1, g: "Буквы", dur: 0.9 },
  { id: "scramble", name: "Подбор букв", text: 1, g: "Буквы", dur: 1 },
  { id: "words", name: "Слово за словом", text: 1, g: "Слова", dur: 1 },
  { id: "wslide", name: "Слова выезжают", text: 1, g: "Слова", dur: 0.9 },
  { id: "wzoom", name: "Слова-удар", text: 1, g: "Слова", dur: 0.9 },
  { id: "slam", name: "Удар", text: 1, g: "Эдит", dur: 0.35 },
  { id: "rgbglitch", name: "RGB-глитч", text: 1, g: "Эдит", dur: 0.6 },
  { id: "tshake", name: "Тряска букв", text: 1, g: "Эдит", dur: 0.6 },
  { id: "blink", name: "Мигание", text: 1, g: "Эдит", dur: 0.6 },
];
/** Постоянные (owner 2026-12-05): play the whole time the text is on screen, together with the appear animation. */
export const TEXT_LOOPS = [
  { id: "", name: "Нет" }, { id: "pulse", name: "Пульс" }, { id: "sway", name: "Качание" }, { id: "lwave", name: "Волна" },
  { id: "breath", name: "Дыхание" }, { id: "jitter", name: "Дрожь" }, { id: "rgb", name: "RGB-дрожь" }, { id: "flickl", name: "Мерцание" },
];
const GLYPHS = "АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ0123456789#$%&@!?";
const clamp01 = (x) => Math.max(0, Math.min(1, x));
/* two per-letter functions into one: alphas multiply, moves add, sizes multiply */
function joinChars(f, g) {
  if (!f) return g; if (!g) return f;
  return (i, w, n, nw) => {
    const a = f(i, w, n, nw), b = g(i, w, n, nw), A = typeof a === "number" ? { a } : a || {}, B = typeof b === "number" ? { a: b } : b || {};
    return { a: (A.a ?? 1) * (B.a ?? 1), dx: (A.dx || 0) + (B.dx || 0), dy: (A.dy || 0) + (B.dy || 0), r: (A.r || 0) + (B.r || 0), s: (A.s ?? 1) * (B.s ?? 1), ch: A.ch || B.ch };
  };
}
export function loopState(id, local, st) {
  const T = local;
  switch (id) {
    case "pulse": st.scale *= 1 + 0.06 * Math.sin(T * Math.PI * 3.2); break;
    case "sway": st.rot += 6 * Math.sin(T * Math.PI * 1.6); break;
    case "lwave": st.chars = joinChars(st.chars, (i) => ({ dy: 0.16 * Math.sin(T * 6 - i * 0.55) })); break;
    case "breath": st.glowK = 1 + 0.8 * Math.sin(T * Math.PI * 1.4); st.scale *= 1 + 0.02 * Math.sin(T * Math.PI * 1.4); break;
    case "jitter": { const f = Math.floor(T * 24); st.chars = joinChars(st.chars, (i) => ({ dx: (rnd(f * 3.1 + i * 7.7) - 0.5) * 0.05, dy: (rnd(f * 5.3 + i * 2.9) - 0.5) * 0.05 })); break; }
    case "rgb": { const f = Math.floor(T * 12); st.rgb = Math.max(st.rgb || 0, 0.012 + rnd(f * 1.7) * 0.03); break; }
    case "flickl": { const f = Math.floor(T * 20); st.chars = joinChars(st.chars, (i) => (rnd(f * 4.3 + i * 8.1) < 0.07 ? 0.25 : 1)); break; }
  }
  return st;
}

const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const backOut = (x) => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);
// deterministic pseudo-random, so preview and export shake the same way
const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * State of an item's appear animation at `local` seconds after it starts.
 * dx/dy are fractions of the frame, scale multiplies, rot is degrees, alpha multiplies, flash is a 0..1 overlay.
 */
export function animState(anim, local) {
  const st = { dx: 0, dy: 0, scale: 1, rot: 0, alpha: 1, flash: 0, flashColor: "#fff", blur: 0 };
  if (!anim || anim.id === "none") return st;
  const dur = anim.dur || 0.4;
  if (local < 0 || local > dur) return st;
  const p = Math.min(1, local / dur), e = easeOut(p);
  switch (anim.id) {
    case "fade": st.alpha = e; break;
    case "zoompunch": st.scale = 1.35 - 0.35 * e; break;
    case "zoomin": st.scale = 0.6 + 0.4 * e; st.alpha = Math.min(1, p * 2); break;
    case "shake": {
      const k = (1 - p) * 0.04;
      st.dx = (rnd(local * 60) - 0.5) * 2 * k; st.dy = (rnd(local * 60 + 9) - 0.5) * 2 * k; st.rot = (rnd(local * 60 + 3) - 0.5) * 6 * (1 - p);
      break;
    }
    case "flash": st.flash = 1 - p; break;
    case "flashred": st.flash = 1 - p; st.flashColor = "#ff1f3d"; break;
    case "left": st.dx = -(1 - e); break;
    case "right": st.dx = 1 - e; break;
    case "up": st.dy = 1 - e; break;
    case "spin": st.rot = -180 * (1 - e); st.scale = 0.3 + 0.7 * e; break;
    case "pop": st.scale = Math.max(0, backOut(p)); break;
    case "blurin": st.alpha = Math.min(1, p * 1.6); st.blur = 0.035 * (1 - e); st.scale = 1.12 - 0.12 * e; break;   // reference reel: «WASN'T BROKEN»
    case "letters": {   // each letter has its own moment inside the first 70 %, fades in over 30 %, may blink once or twice
      const fr = Math.floor(local * 24);
      st.chars = (i) => {
        const a = Math.max(0, Math.min(1, (p - rnd(i * 7.31 + 1) * 0.7) / 0.3));
        return a > 0 && a < 1 && rnd(fr * 3.7 + i * 11.3) < 0.35 ? a * 0.25 : a;
      };
      break;
    }
    case "flick": {     // all letters there, random ones switch off on random frames, calming down to the end
      const fr = Math.floor(local * 24);
      st.chars = (i) => (rnd(fr * 5.1 + i * 9.7) < 0.55 * (1 - e) ? 0.12 : 1);
      break;
    }
    case "slidefade": st.alpha = e; st.dx = -0.06 * (1 - e); st.blur = 0.012 * (1 - e); break;
    case "type": st.chars = (i, w, n) => ((i + 1) / Math.max(1, n) <= p * 1.02 ? 1 : 0); break;
    case "fall": st.chars = (i, w, n) => { const q = clamp01((p - (i / Math.max(1, n)) * 0.6) / 0.4); return { a: Math.min(1, q * 3), dy: -1.3 * (1 - easeOut(q)), r: (1 - q) * (rnd(i) - 0.5) * 0.8 }; }; break;
    case "lpop": st.chars = (i, w, n) => { const q = clamp01((p - (i / Math.max(1, n)) * 0.6) / 0.4); return { a: q > 0 ? 1 : 0, s: Math.max(0, backOut(q)) }; }; break;
    case "wavein": st.chars = (i, w, n) => { const q = clamp01((p - (i / Math.max(1, n)) * 0.6) / 0.4); return { a: q, dy: 0.6 * (1 - easeOut(q)) }; }; break;
    case "scramble": { const fr = Math.floor(local * 24);
      st.chars = (i, w, n) => { const q = (p - (i / Math.max(1, n)) * 0.7) / 0.3; return q >= 1 ? 1 : { a: 1, ch: GLYPHS[Math.floor(rnd(fr * 7.7 + i * 3.3) * GLYPHS.length)] }; }; break; }
    case "words": st.chars = (i, w, n, nw) => { const q = clamp01((p - (w / Math.max(1, nw)) * 0.7) / 0.3); return { a: q > 0 ? 1 : 0, s: Math.max(0, backOut(q)) }; }; break;
    case "wslide": st.chars = (i, w, n, nw) => { const q = clamp01((p - (w / Math.max(1, nw)) * 0.6) / 0.4); return { a: easeOut(q), dy: 0.9 * (1 - easeOut(q)) }; }; break;
    case "wzoom": st.chars = (i, w, n, nw) => { const q = clamp01((p - (w / Math.max(1, nw)) * 0.7) / 0.3); return { a: Math.min(1, q * 2.5), s: 1 + 1.6 * (1 - easeOut(q)) }; }; break;
    case "slam": st.scale = 1 + 1.3 * (1 - e) * (1 - e); st.alpha = Math.min(1, p * 4); st.blur = 0.02 * (1 - e); break;
    case "rgbglitch": { const fr = Math.floor(local * 24), on = rnd(fr * 1.3) > 0.35;
      st.rgb = (1 - p) * 0.08 * (on ? 1 : 0.3); st.chars = (i) => ({ dx: on && rnd(fr * 2.1 + i) > 0.8 ? (rnd(fr + i * 5) - 0.5) * 0.4 * (1 - p) : 0 }); break; }
    case "tshake": { const fr = Math.floor(local * 30), k = 1 - e;
      st.chars = (i) => ({ dx: (rnd(fr * 3.1 + i * 7.7) - 0.5) * 0.25 * k, dy: (rnd(fr * 5.3 + i * 2.9) - 0.5) * 0.25 * k, r: (rnd(fr + i * 4.4) - 0.5) * 0.5 * k }); break; }
    case "blink": st.alpha = p >= 1 ? 1 : Math.floor(local * 16) % 2 ? 0.15 : 1; break;
    case "glitch": {
      const on = rnd(Math.floor(local * 30)) > 0.4;
      st.dx = on ? (rnd(local * 30 + 1) - 0.5) * 0.08 * (1 - p) : 0;
      st.alpha = on && rnd(local * 30 + 2) > 0.7 ? 0.4 : 1;
      break;
    }
  }
  return st;
}

export const FILTERS = [
  { id: "none", name: "Оригинал", a: {} },
  { id: "bw", name: "Ч/Б", a: { bw: 100, contrast: 15 } },
  { id: "noir", name: "Нуар", a: { bw: 100, contrast: 45, brightness: -10 } },
  { id: "vivid", name: "Ярко", a: { saturation: 45, contrast: 12 } },
  { id: "warm", name: "Тёплый", a: { sepia: 30, saturation: 15, hue: -8 } },
  { id: "cold", name: "Холодный", a: { hue: 18, saturation: -10, brightness: 4 } },
  { id: "fade", name: "Выцвет", a: { contrast: -25, saturation: -30, brightness: 8 } },
  { id: "vintage", name: "Винтаж", a: { sepia: 55, contrast: -10, saturation: -15 } },
  { id: "night", name: "Ночь", a: { brightness: -25, hue: 25, saturation: -20, contrast: 10 } },
  { id: "blood", name: "Кровь", a: { hue: -20, saturation: 60, contrast: 25, brightness: -8 } },
  { id: "anime", name: "Аниме", a: { saturation: 30, contrast: 18, brightness: 6 } },
];
