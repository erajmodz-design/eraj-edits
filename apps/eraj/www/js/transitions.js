/* Переходы на стыке (owner 2026-12-04: tap the joint mark between two pieces on one row, like CapCut).
   The transition lives on the SECOND piece: B.tr = { id, dur }. Pieces never overlap, so each transition is two
   halves, like the in/out transitions of AMV editors (Alight, Xenoz lessons): the piece before the cut leaves
   (A, side "out", s goes 0 -> 1 up to the cut) and the next one arrives (B, side "in", s goes 1 -> 0 after it).
   Hard ease: slow at the ends, fastest at the cut, and the blur follows that speed, so the cut hides in the motion. */
import { bfxRender, isBfxCanvas } from "./blurfx.js";
import { styleRender } from "./stylefx.js";
import { efxRender, efxWarm, EFFECTS } from "./effects.js";
import { GLTR } from "./gltr-lib.js";

/* PRO recipe (owner 2026-12-04: «переходы на детском уровне», measured on the Blurrr AMV frame by frame):
   - short: the piece before the cut moves only ~4 frames, the next one lands in ~8;
   - A accelerates into the cut (u³), B arrives fast and settles (expo decay), lands with a small shake;
   - blur is never keyed by hand: it follows the real speed of the move between two frames (zoom / sideways / spin);
   - the flash is an exposure burst in the colours of the frame (additive), not a white rectangle.
   f(u, side) -> look. A side: u 0 -> 1 up to the cut. B side: u 0 at the cut -> 1 when settled.
   look: sc, tx, ty (parts of the frame, wraps), rot (deg), exp (exposure 0-2), white, dark (0-1), rgbK (colour split
   from speed), rgb, glitch, burn, sh (shake size). */
const sideK = (side) => (side === "out" ? 1 : -1);
const acc = (u) => u * u * u;                         // A: slow, then explosive at the cut
const dec = (u) => Math.pow(1 - u, 3);                // B: from full to nothing, fast first
const land = (u) => Math.exp(-5.5 * u) * Math.cos(u * 7.5);   // B: arrives, passes a little, settles
const pos = (x) => Math.max(0, x);
const smooth = (u) => u * u * (3 - 2 * u);
// by FRAMES, not by the length (the edits' joints are frame-exact): the last frame before the cut = 1, the one before 1/4, ...
const oF = (fr) => 1 / Math.max(1, Math.round(fr)) ** 2;
const o5 = (fr) => Math.max(0, 1 - (Math.round(fr) - 1) / 5);   // 5 frames rising to the cut
const iF = (fr, r) => r ** Math.max(0, Math.round(fr));          // after the cut: 1, r, r², ... a frame
const zoomIO = (ka, kb, extra = {}) => (u, side) => side === "out"
  ? { sc: 1 + ka * acc(u), exp: 0.7 * Math.pow(u, 4), ...extra }
  : { sc: 1 + kb * pos(land(u)), exp: 0.8 * dec(u), sh: 0.014, ...extra };
// whips (owner 2026-12-05, from the reference breakdown he sent: «делай по его инструкции»): 4 frames each side.
// A goes to ±0.4 of the width with t³ (slow, then explosive), B comes from ∓0.4 with 1-(1-t)³ (fast, then settles);
// mirrored edges; the smear = the move of that frame with a 180° shutter (half of it): ~0.12 of the width at the cut,
// ~0 three frames before and after.
const WN = 4;
const whipP = (side, fr) => {
  const f = Math.round(fr);
  if (side === "out") { const t = Math.max(0, (WN + 1 - Math.max(1, f)) / WN); return 0.4 * t * t * t; }
  const t = Math.min(1, Math.max(0, f) / WN); return 0.4 * (1 - t) ** 3;
};
const whip = (dx, dy) => (u, side, fr) => {
  const p = whipP(side, fr), k = side === "out" ? 1 : -1;
  return { tx: k * dx * p, ty: k * dy * p, shutter: 0.5, exp: side === "out" ? 0.15 * oF(fr) : 0.2 * iF(fr, 0.5) };
};
export const TR_CATS = [["all", "Все"], ["amv", "Эдиты"], ["frames", "Кадры"], ["zoom", "Зум"], ["whip", "Хлыст"], ["rot", "Вращение"], ["light", "Свет"], ["hit", "Удар"], ["glitch", "Глитч"], ["mask", "Маска"], ["3d", "3D"], ["shape", "Формы"], ["split", "Раскол"], ["warp", "Искажение"], ["retro", "Ретро"]];
export const TRANSITIONS = [
  // Кадры-вспышки (owner's 4 reference reels): 1-3 frames of another look right at the cut. fr = frames from the cut.
  { id: "manga", cat: "frames", name: "Манга", why: "На стыке кадр на миг становится чёрно-белой мангой", f: (u, side, fr) => side === "out"
    ? (fr < 2 ? { style: 1 } : {}) : fr < 1 ? { style: 2 } : fr < 2.5 ? { style: 1 } : { exp: 0.4 * dec(u), sh: 0.015 } },
  { id: "mstrobe", cat: "frames", name: "Манга-строб", why: "Белый кадр, негатив манги, манга: жёсткий удар на дроп", f: (u, side, fr) => side === "out"
    ? (fr < 1 ? { white: 1 } : { exp: 0.6 * u * u }) : fr < 1 ? { style: 2 } : fr < 2 ? { style: 1 } : fr < 3 ? { white: 0.85 } : { exp: 0.6 * dec(u), sh: 0.02 } },
  { id: "contour", cat: "frames", name: "Контур", why: "Только линии героя на белом, светятся цветом кадра, и кадр проявляется", f: (u, side, fr) => side === "out"
    ? (fr < 1 ? { style: 3 } : { exp: 0.5 * u * u }) : fr < 3 ? { style: 3 } : { style: 3, styleAmt: Math.max(0, 1 - (fr - 3) / 3), exp: 0.3 * dec(u) } },
  { id: "halftone", cat: "frames", name: "Полутон-смаз", why: "Смаз по диагонали, кадр как печать комикса: мелкие точки тают за 3-4 кадра", f: (u, side, fr) => side === "out"
    ? { tx: -0.35 * acc(u), ty: -0.2 * acc(u), rot: 6 * acc(u), sc: 1 + 0.25 * acc(u), ...(fr < 3 ? { style: 4, styleAmt: 1 - fr / 3 } : {}) }
    : { tx: 0.35 * land(u), ty: 0.2 * land(u), rot: -6 * land(u), sc: 1 + 0.2 * pos(land(u)), style: 4, styleAmt: Math.max(0, 1 - fr / 4), sh: 0.012 } },
  { id: "drop", cat: "frames", name: "Чёрный провал", why: "Пара чёрных кадров и резкое появление с толчком", f: (u, side, fr) => side === "out"
    ? (fr < 2 ? { dark: 1 } : {}) : fr < 1.5 ? { dark: 1 } : { sc: 1 + 0.3 * pos(land(u)), exp: 0.5 * dec(u), sh: 0.02 } },
  { id: "negative", cat: "frames", name: "Негатив", why: "Кадр на миг выворачивается в негатив: удар, сила", f: (u, side, fr) => side === "out"
    ? (fr < 1 ? { style: 5 } : {}) : fr < 1 ? { style: 5 } : fr < 2 ? { white: 0.7 } : { exp: 0.5 * dec(u), sh: 0.015 } },
  { id: "zhit", cat: "zoom", name: "Зум-удар", why: "Влетает в кадр и выходит из него со смазом по скорости и засветом", f: zoomIO(1.5, 1) },
  { id: "zrgb", cat: "zoom", name: "Зум RGB", why: "Зум-удар, цвет рвётся там, где движение быстрее всего", f: zoomIO(1.5, 1, { rgbK: 0.8 }) },
  { id: "zspin", cat: "zoom", name: "Зум-спин", why: "Зум с поворотом в одну сторону: новый кадр докручивается и встаёт", f: (u, side) => side === "out"
    ? { sc: 1 + 1.1 * acc(u), rot: 28 * acc(u), exp: 0.5 * Math.pow(u, 4) }
    : { sc: 1 + 0.8 * pos(land(u)), rot: -28 * land(u), exp: 0.6 * dec(u), sh: 0.012 } },
  { id: "zpunch", cat: "zoom", name: "Толчок", why: "Короткий толчок зума без ухода: акцент на бит внутри сцены", f: (u, side) => side === "out"
    ? { sc: 1 + 0.25 * acc(u) } : { sc: 1 + 0.35 * pos(land(u)), exp: 0.35 * dec(u), sh: 0.02 } },
  { id: "whl", cat: "whip", ap: 0.5, name: "Хлыст ←", why: "Камера резко уходит влево, новый кадр влетает смазанным и плавно встаёт", f: whip(-1, 0) },
  { id: "whr", cat: "whip", ap: 0.5, name: "Хлыст →", why: "Резкий свайп вправо: по движению в кадре", f: whip(1, 0) },
  { id: "whu", cat: "whip", ap: 0.5, name: "Хлыст ↑", why: "Взлёт, прыжок, взгляд вверх", f: whip(0, -1) },
  { id: "whd", cat: "whip", ap: 0.5, name: "Хлыст ↓", why: "Падение, удар сверху, приземление", f: whip(0, 1) },
  { id: "smear", cat: "whip", name: "Смаз", why: "Свайп по диагонали с зумом: самый динамичный", f: (u, side) => side === "out"
    ? { tx: -0.45 * acc(u), ty: -0.22 * acc(u), sc: 1 + 0.5 * acc(u), exp: 0.3 * Math.pow(u, 4) }
    : { tx: 0.45 * land(u), ty: 0.22 * land(u), sc: 1 + 0.4 * pos(land(u)), exp: 0.35 * dec(u), sh: 0.012 } },
  { id: "spin", cat: "rot", name: "Спин", why: "Кадр раскручивается в смаз, новый докручивается и встаёт", f: (u, side) => side === "out"
    ? { rot: 120 * acc(u), sc: 1 + 0.35 * acc(u) } : { rot: -120 * land(u), sc: 1 + 0.3 * pos(land(u)), exp: 0.3 * dec(u), sh: 0.01 } },
  { id: "spinr", cat: "rot", name: "Спин ←", why: "То же в другую сторону", f: (u, side) => side === "out"
    ? { rot: -120 * acc(u), sc: 1 + 0.35 * acc(u) } : { rot: 120 * land(u), sc: 1 + 0.3 * pos(land(u)), exp: 0.3 * dec(u), sh: 0.01 } },
  { id: "flash", cat: "light", name: "Вспышка", why: "Кадр пересвечивается в своих цветах и проявляется новый", f: (u, side) => side === "out"
    ? { exp: 1.7 * u * u, sc: 1 + 0.12 * acc(u) } : { exp: 1.7 * dec(u), sc: 1 + 0.12 * dec(u), sh: 0.008 } },
  { id: "strobe", cat: "light", name: "Строб", why: "Белый и чёрный кадр подряд: жёсткий удар на дроп", f: (u, side) => side === "out"
    ? (u > 0.7 ? { white: 1 } : { exp: u * 1.2 }) : (u < 0.12 ? { dark: 1 } : { exp: 1.2 * dec(u), sc: 1 + 0.2 * pos(land(u)), sh: 0.02 }) },
  { id: "burn", cat: "light", name: "Засвет", why: "Тёплый засвет плёнки поверх пересвета", f: (u, side) => side === "out"
    ? { burn: u * u, exp: 0.8 * u * u } : { burn: dec(u), exp: 0.8 * dec(u) } },
  { id: "dip", cat: "light", name: "Чёрный кадр", why: "Короткое затемнение: пауза перед сильной сценой", f: (u, side) => side === "out"
    ? { dark: Math.pow(u, 2) } : { dark: dec(u) } },
  { id: "impact", cat: "hit", name: "Удар", why: "Кадр сменяется на ударе: тряска, толчок, засвет", f: (u, side) => side === "out"
    ? { sc: 1 + 0.15 * acc(u) } : { sc: 1 + 0.4 * pos(land(u)), exp: 0.7 * dec(u), sh: 0.045, rgbK: 0.6 } },
  { id: "quake", cat: "hit", name: "Землетрясение", why: "Сильная тряска на стыке и после него", f: (u, side) => side === "out"
    ? { sh: 0.03 * u, sc: 1 + 0.1 * u } : { sh: 0.06, sc: 1 + 0.12 * dec(u), exp: 0.4 * dec(u) } },
  { id: "glitch", cat: "glitch", name: "Глитч", why: "Кадр рвётся на полосы и цвет: сбой", f: (u, side) => side === "out"
    ? { glitch: u * u, rgb: 90 * u * u } : { glitch: dec(u), rgb: 90 * dec(u), sh: 0.01 } },
  { id: "rgbtear", cat: "glitch", name: "RGB-разрыв", why: "Цвет разъезжается на стыке и собирается", f: (u, side) => side === "out"
    ? { rgb: 100 * u * u, sc: 1 + 0.08 * u } : { rgb: 100 * dec(u), sh: 0.012 } },
  // the earlier set, back by the owner's wish (2026-12-04), redone with the pro recipe: short, accelerating into the cut,
  // landing with a settle, blur from the real speed, exposure instead of white boxes, mirrored edges
  { id: "hyper", cat: "zoom", name: "Гиперпрыжок", why: "Очень сильный зум с копиями: прыжок в новую сцену", f: (u, side) => side === "out"
    ? { sc: 1 + 2.4 * acc(u), echo: u * u, exp: 0.8 * Math.pow(u, 4), rgbK: 0.4 } : { sc: 1 + 1.4 * pos(land(u)), echo: dec(u), exp: 0.8 * dec(u), sh: 0.014 } },
  { id: "zback", cat: "zoom", name: "Отдаление", why: "Камера отъезжает, новый кадр приезжает из глубины", f: (u, side) => side === "out"
    ? { sc: 1 + 0.3 * acc(u), exp: 0.3 * Math.pow(u, 4) } : { sc: 1 + 1.4 * pos(land(u)), exp: 0.5 * dec(u), sh: 0.01 } },
  { id: "dash", cat: "whip", name: "Рывок", why: "Короткий резкий сдвиг с толчком зума", f: (u, side) => side === "out"
    ? { tx: -0.35 * acc(u), sc: 1 + 0.2 * acc(u) } : { tx: 0.35 * land(u), sc: 1 + 0.15 * pos(land(u)), sh: 0.012 } },
  { id: "turn", cat: "rot", name: "Поворот", why: "Кадр поворачивается на четверть и встаёт", f: (u, side) => side === "out"
    ? { rot: 90 * acc(u), sc: 1 + 0.3 * acc(u) } : { rot: -90 * land(u), sc: 1 + 0.25 * pos(land(u)), exp: 0.25 * dec(u), sh: 0.01 } },
  { id: "whirl", cat: "rot", name: "Вихрь", why: "Сильный вихрь с цветом: магия, удар", f: (u, side) => side === "out"
    ? { rot: 180 * acc(u), sc: 1 + 0.5 * acc(u), rgbK: 0.4 } : { rot: -180 * land(u), sc: 1 + 0.4 * pos(land(u)), rgbK: 0.4, exp: 0.3 * dec(u), sh: 0.012 } },
  { id: "roll", cat: "rot", name: "Кувырок", why: "Полный оборот с зумом: переход на дроп", f: (u, side) => side === "out"
    ? { rot: 360 * acc(u), sc: 1 + 0.8 * acc(u) } : { rot: -360 * land(u), sc: 1 + 0.6 * pos(land(u)), exp: 0.3 * dec(u), sh: 0.012 } },
  { id: "flzoom", cat: "light", name: "Вспышка-зум", why: "Засвет и толчок зума: самый сильный акцент", f: (u, side) => side === "out"
    ? { exp: 1.5 * u * u, sc: 1 + 0.35 * acc(u) } : { exp: 1.5 * dec(u), sc: 1 + 0.3 * pos(land(u)), sh: 0.015 } },
  { id: "white", cat: "light", name: "В белое", why: "Уходит в белый и выходит из него", f: (u, side) => side === "out"
    ? { white: u * u, exp: 0.6 * u, pure: 1 } : { white: dec(u), exp: 0.6 * dec(u), pure: 1 } },
  // Жидкость (owner 2026-12-04, Audi reel): the frame melts like liquid chrome, pushed in; the next one is still liquid
  // and blurred by the zoom, and sets solid within ~8 frames
  { id: "liquid", cat: "zoom", name: "Жидкость", why: "Кадр плавится, как жидкий хром, и новый проявляется из жидкости", f: (u, side) => side === "out"
    ? { liquid: Math.min(1, u * 1.4) ** 1.5, sc: 1 + 0.35 * acc(u), exp: 0.25 * Math.pow(u, 4) }
    : { liquid: dec(u) * 0.9, sc: 1 + 0.45 * pos(land(u)), exp: 0.2 * dec(u) } },
  { id: "noise", cat: "glitch", name: "Помехи", why: "Помехи ТВ и дрожь: старый экран, крипота", f: (u, side) => side === "out"
    ? { glitch: 0.6 * u, rgb: 40 * u, tv: u, sh: 0.01 } : { glitch: 0.6 * dec(u), rgb: 40 * dec(u), tv: dec(u), sh: 0.01 } },
  { id: "iris", cat: "mask", name: "Круг", why: "Кадр быстро сжимается в круг, новый раскрывается из него", f: (u, side) => side === "out"
    ? { iris: 1 - acc(u), sc: 1 + 0.15 * acc(u) } : { iris: 1 - dec(u), sc: 1 + 0.2 * pos(land(u)), exp: 0.3 * dec(u) } },
  { id: "wipe", cat: "mask", name: "Шторка", why: "Чёрная шторка закрывает кадр и открывает новый", f: (u, side) => side === "out"
    ? { wipe: acc(u), wang: 0 } : { wipe: dec(u), wang: 180, sh: 0.008 } },
  { id: "wdiag", cat: "mask", name: "Разрез", why: "Шторка по диагонали: резче и современнее", f: (u, side) => side === "out"
    ? { wipe: acc(u), wang: 35 } : { wipe: dec(u), wang: 215, sh: 0.008 } },
  /* From the owner's reference reel VID_20261203 (watched frame by frame 2026-12-04): what we lacked. */
  { id: "dissolve", cat: "mask", name: "Растворение", dur: 0.6, why: "Кадр мягко перетекает в следующий", mix: 1, f: (u, side) => side === "out"
    ? {} : { mix: smooth(u) } },
  { id: "bdissolve", cat: "mask", name: "Размытое растворение", dur: 0.7, why: "Кадр размывается и перетекает в новый, тот проявляется из размытия", mix: 1, f: (u, side) => side === "out"
    ? { gauss: 45 * smooth(u), exp: 0.15 * u * u } : { mix: smooth(u), gauss: 45 * (1 - smooth(u)), prevGauss: 45, exp: 0.15 * dec(u) } },
  { id: "fadeblack", cat: "light", name: "Затемнение", dur: 0.8, why: "Плавно в чёрное и плавно из него: смена сцены, тишина", f: (u, side) => side === "out"
    ? { dark: smooth(u), gauss: 12 * u * u } : { dark: 1 - smooth(u), gauss: 12 * dec(u) } },
  { id: "band", cat: "mask", name: "Полоса", dur: 0.6, why: "Кадр раскрывается из тонкой полоски, как кино", f: (u, side) => side === "out"
    ? { band: 1 - smooth(u) * 0.98, sc: 1 + 0.12 * acc(u) } : { band: 0.02 + 0.98 * smooth(Math.min(1, u * 1.15)), sc: 1.18 - 0.18 * smooth(u) } },
  { id: "streaks", cat: "light", name: "Лучи", dur: 0.5, why: "Белые лучи света проносятся по кадру и смазывают его вбок", f: (u, side) => side === "out"
    ? { streak: u * u, tx: 0.12 * acc(u), exp: 0.5 * Math.pow(u, 3) } : { streak: dec(u), tx: -0.12 * land(u), exp: 0.6 * dec(u) } },
  { id: "leak", cat: "light", name: "Блик-засвет", dur: 0.7, why: "Оранжевый засвет плёнки проплывает по кадру с зумом", f: (u, side) => side === "out"
    ? { leak: u * u, leakX: 0.15 + 0.35 * u, sc: 1 + 0.2 * acc(u), exp: 0.5 * Math.pow(u, 3) } : { leak: dec(u), leakX: 0.5 + 0.4 * u, sc: 1 + 0.25 * pos(land(u)), exp: 0.6 * dec(u) } },
  /* From the owner's two AMV edits (JJK «ZYPER», Demon Slayer «GREAT AMV»), watched at ALL 30 frames a second 2026-12-05
     (owner: «ты видишь только 1-2 кадра перехода»): a pro joint is 4-6 frames - the piece before leaves in 1-2 frames, the
     next lands in 3-4 with NO spring (smooth settle), the blur at the cut is so strong the frame is unreadable for 1-2
     frames. ap = part of the length on the leaving side. */
  { id: "akick", cat: "amv", name: "Удар-блюр", dur: 0.3, ap: 0.3, why: "Зум в смаз за кадр, новый влетает размытым и встаёт за 3", f: (u, side, fr) => side === "out"
    ? { sc: 1 + 0.5 * oF(fr), exp: 0.1 * oF(fr), rgbK: 0.3 } : { sc: 1 + 0.6 * iF(fr, 0.6), exp: 0.15 * iF(fr, 0.6), rgbK: 0.35 } },
  { id: "aburst", cat: "amv", name: "Белый взрыв", dur: 0.3, ap: 0.3, why: "Кадр вспыхивает, новый 3-4 кадра проявляется из пересвета и размытия", f: (u, side, fr) => side === "out"
    ? { exp: 1.4 * oF(fr), sc: 1 + 0.3 * oF(fr) } : { exp: 2 * iF(fr, 0.7), gauss: 55 * iF(fr, 0.7), sc: 1 + 0.3 * iF(fr, 0.7) } },
  { id: "ainv", cat: "amv", name: "Инверт-рывок", dur: 0.3, ap: 0.3, why: "Два кадра негатива, новый падает сверху в вертикальном смазе", f: (u, side, fr) => side === "out"
    ? (Math.round(fr) <= 2 ? { style: 5 } : {}) : { ty: -0.4 * iF(fr, 0.6), sc: 1 + 0.2 * iF(fr, 0.6), exp: 0.2 * iF(fr, 0.6) } },
  { id: "adark", cat: "amv", name: "Хлыст в темноту", dur: 0.4, ap: 0.45, why: "Кадр 5 кадров уносится вбок и гаснет, новый влетает с другой стороны в блике", f: (u, side, fr) => side === "out"
    ? { tx: -0.6 * o5(fr) ** 1.3, dark: 0.95 * o5(fr) ** 1.5 } : { tx: 0.5 * iF(fr, 0.55), exp: 0.3 * iF(fr, 0.55), sc: 1 + 0.12 * iF(fr, 0.55) } },
  { id: "adrop", cat: "amv", name: "Рывок-провал", dur: 0.3, ap: 0.2, why: "Рывок вбок, кадр темноты, новый за 4 кадра проступает из тьмы и размытия", f: (u, side, fr) => side === "out"
    ? { tx: -0.5 * oF(fr) } : Math.round(fr) < 1 ? { dark: 1 } : { dark: 0.85 * iF(fr - 1, 0.7), gauss: 30 * iF(fr - 1, 0.7), sc: 1 + 0.12 * iF(fr - 1, 0.7) } },
  { id: "aspin", cat: "amv", name: "Спин-блюр", dur: 0.3, ap: 0.3, why: "Яркий зум-смаз, новый кадр довернётся на 16° и встанет за 4 кадра", f: (u, side, fr) => side === "out"
    ? { sc: 1 + 0.8 * oF(fr), exp: 0.9 * oF(fr) } : { rot: 16 * iF(fr, 0.62), sc: 1 + 0.35 * iF(fr, 0.62), exp: 0.5 * iF(fr, 0.62) } },
  // From the reference breakdown (owner 2026-12-05: 3 AMV refs, Demon Slayer / JJK / Bleach): impact frames, white
  // silhouette pop, smoke luma wipe, oval pinch. All by frames (fr = frames from the cut).
  { id: "acyan", cat: "amv", name: "Циан-удар", dur: 0.3, ap: 0.25, why: "2-3 кадра негатив в циан с тонкими белыми штрихами: импакт-кадр удара", f: (u, side, fr) => side === "out"
    ? (Math.round(fr) <= 1 ? { style: 6, sc: 1.08 } : {})
    : { style: 6, styleAmt: Math.round(fr) <= 1 ? 1 : 0, sc: 1 + 0.15 * iF(fr, 0.6), sh: 0.01 } },
  { id: "aedge", cat: "amv", name: "Контур-удар", dur: 0.3, ap: 0.25, why: "Белые линии героя на чёрном 2 кадра, потом кадр проявляется", f: (u, side, fr) => side === "out"
    ? (Math.round(fr) <= 1 ? { style: 7, sc: 1.06 } : {})
    : { style: 7, styleAmt: Math.round(fr) <= 1 ? 1 : Math.max(0, 1 - (Math.round(fr) - 1) / 3), sc: 1 + 0.12 * iF(fr, 0.6) } },
  { id: "ahalf", cat: "amv", name: "Растр-RGB", dur: 0.3, ap: 0.25, why: "3 кадра крупный растр как CRT и цвет разъезжается на 2-4 пикселя", f: (u, side, fr) => side === "out"
    ? (Math.round(fr) <= 1 ? { style: 4, rgb: 30, sc: 1.05 } : {})
    : { style: 4, styleAmt: Math.round(fr) <= 1 ? 1 : 0, rgb: Math.round(fr) <= 1 ? 30 : 0, sc: 1 + 0.1 * iF(fr, 0.6) } },
  { id: "abw", cat: "amv", name: "Ч/Б-зум", dur: 0.3, ap: 0.35, why: "Кадр рвётся в чёрно-белый порог и в радиальный смаз к центру", f: (u, side, fr) => side === "out"
    ? { style: Math.round(fr) <= 2 ? 1 : 0, sc: 1 + 0.6 * oF(fr), exp: 0.4 * oF(fr) }
    : { style: Math.round(fr) <= 1 ? 1 : 0, sc: 1 + 0.5 * iF(fr, 0.55), exp: 0.5 * iF(fr, 0.5) } },
  { id: "ahue", cat: "amv", name: "Радуга-строб", dur: 0.4, ap: 0.6, why: "6 кадров кадр переливается цветами, потом хлыст в новый", f: (u, side, fr) => {
    const f = Math.round(fr), w = whip(-1, 0)(u, side, fr);
    if (side === "out") return f <= 6 ? { ...(f <= 4 ? w : {}), fx: [["huesh", { deg: (f * 67) % 360 - 180, sat: 170, spd: 0 }]] } : {};
    return { ...w, fx: f <= 1 ? [["huesh", { deg: 120, sat: 160, spd: 0 }]] : null };
  } },
  { id: "asil", cat: "amv", name: "Белый силуэт", dur: 0.25, ap: 0.1, why: "Новый кадр 2 кадра белый по своей форме, белизна тает за 4. Для вырезанного слоя (маска, PNG); на обычном видео = белая вспышка", f: (u, side, fr) => side === "out"
    ? {}
    : { sil: Math.round(fr) <= 1 ? 1 : Math.max(0, 1 - (Math.round(fr) - 1) / 4), sc: 1 + 0.06 * iF(fr, 0.6) } },
  { id: "asmoke", cat: "amv", name: "Дымная шторка", dur: 0.6, ap: 0.5, why: "Тёмный дым с красными краями закрывает кадр и рвётся кусками, открывая новый", f: (u, side) => side === "out"
    ? { smoke: Math.pow(u, 0.8), sc: 1 + 0.05 * u }
    : { smoke: Math.pow(1 - u, 1.4), sc: 1 + 0.05 * (1 - u) } },
  { id: "aoval", cat: "amv", name: "Овал", dur: 0.3, ap: 0.4, why: "Кадр втягивается в размытый овал и новый раскрывается из него", f: (u, side, fr) => {
    const f = Math.round(fr);
    if (side === "out") { const k = f <= 3 ? (4 - Math.max(1, f)) / 3 : 0; return k ? { oval: 1 - 0.75 * k * k, sc: 1 + 0.3 * k * k, fx: [["bulge", { amt: -90 * k, rad: 70, cx: 50, cy: 50, edge: 1 }]] } : {}; }
    const k = Math.max(0, 1 - f / 4);
    return k ? { oval: 1 - 0.7 * k * k, fx: [["bulge", { amt: 70 * k, rad: 70, cx: 50, cy: 50, edge: 1 }]], sc: 1 + 0.3 * k * k } : {};
  } },
  { id: "flip", cat: "3d", name: "Переворот", why: "Кадр переворачивается как карточка", f: (u, side) => side === "out"
    ? { sx: Math.max(0.02, 1 - acc(u)), dark: 0.4 * acc(u) } : { sx: Math.max(0.02, 1 - dec(u)), dark: 0.4 * dec(u) } },
  { id: "cube", cat: "3d", name: "Куб", why: "Кадры поворачиваются гранями куба", f: (u, side) => side === "out"
    ? { sx: Math.max(0.02, 1 - 0.98 * acc(u)), tx: -0.5 * acc(u), dark: 0.5 * acc(u), noWrap: 1 }
    : { sx: Math.max(0.02, 1 - 0.98 * dec(u)), tx: 0.5 * dec(u), dark: 0.5 * dec(u), noWrap: 1 } },
  { id: "tunnel", cat: "3d", name: "Туннель", why: "Пролёт сквозь кадр: копии уходят в глубину", f: (u, side) => side === "out"
    ? { sc: 1 + 2.2 * acc(u), echo: u, exp: 0.5 * Math.pow(u, 4) } : { sc: 1 + 1.2 * pos(land(u)), echo: dec(u), exp: 0.5 * dec(u), sh: 0.01 } },
];
// old projects: the removed «детские» ones fall back to the closest pro one (owner: убрать нахрен)
/* GL-переходы (owner 2026-12-05: «сколько переходов существует во всем мире»): 66 shaders from gl-transitions (MIT).
   They need both pictures at once; our pieces never overlap, so the piece before leaves its last frame (snapPrev on a tiny
   «out» half) and the shader mixes that still frame into the arriving piece. */
const GL_WHY = { "3d": "3D: кадр поворачивается как предмет и открывает следующий", shape: "Новый кадр открывается фигурой", split: "Кадр раскалывается и уезжает", warp: "Кадр искажается и перетекает в новый", retro: "Пиксели, помехи, плёнка — и новый кадр" };
for (const g of GLTR) TRANSITIONS.push({ id: g.id, cat: g.cat, name: g.name, why: `${GL_WHY[g.cat] || g.name} · ${g.a ? "шейдер: " + g.a : "gl-transitions"}`, dur: 0.6, mix: 1, ap: 0.12, gl: g, f: () => ({}) });
let glC = null, glG = null, glBuf = null;
const glProgs = new Map(), glTex = [];
function glSetup() {
  glC = document.createElement("canvas"); glC.width = glC.height = 4;
  glG = glC.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!glG) return false;
  glBuf = glG.createBuffer(); glG.bindBuffer(glG.ARRAY_BUFFER, glBuf); glG.bufferData(glG.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), glG.STATIC_DRAW);
  for (let i = 0; i < 2; i++) { const t = glG.createTexture(); glG.bindTexture(glG.TEXTURE_2D, t);
    for (const [k, v] of [[glG.TEXTURE_MIN_FILTER, glG.LINEAR], [glG.TEXTURE_MAG_FILTER, glG.LINEAR], [glG.TEXTURE_WRAP_S, glG.CLAMP_TO_EDGE], [glG.TEXTURE_WRAP_T, glG.CLAMP_TO_EDGE]]) glG.texParameteri(glG.TEXTURE_2D, k, v);
    glTex.push(t); }
  return true;
}
function glProg(g) {
  if (glProgs.has(g.id)) return glProgs.get(g.id);
  const gl = glG, sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const fs = `precision highp float;\nvarying vec2 _uv;\nuniform sampler2D _from, _to;\nuniform float progress, ratio;\nvec4 getFromColor(vec2 uv) { return texture2D(_from, uv); }\nvec4 getToColor(vec2 uv) { return texture2D(_to, uv); }\n${g.glsl}\nvoid main() { gl_FragColor = transition(_uv); }`;
  let pr = null;
  try {
    pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 p; varying vec2 _uv; void main() { _uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }")); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  } catch (err) { console.warn("gl transition", g.id, err.message); pr = null; }
  glProgs.set(g.id, pr); return pr;
}
function glRender(g, from, to, progress, w, h) {
  if (!glG && !glSetup()) return null;
  const gl = glG, pr = glProg(g); if (!pr) return null;
  if (glC.width !== w || glC.height !== h) { glC.width = w; glC.height = h; }
  gl.viewport(0, 0, w, h); gl.useProgram(pr);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  [from, to].forEach((img, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, glTex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); });
  gl.uniform1i(gl.getUniformLocation(pr, "_from"), 0); gl.uniform1i(gl.getUniformLocation(pr, "_to"), 1);
  gl.uniform1f(gl.getUniformLocation(pr, "progress"), progress); gl.uniform1f(gl.getUniformLocation(pr, "ratio"), w / h);
  for (const [k, v] of Object.entries(g.def)) {
    const loc = gl.getUniformLocation(pr, k), ty = g.ty[k]; if (!loc) continue;
    if (ty === "int" || ty === "bool") gl.uniform1i(loc, Number(v)); else if (ty === "float") gl.uniform1f(loc, v);
    else if (ty === "ivec2") gl.uniform2iv(loc, v); else if (ty === "vec2") gl.uniform2fv(loc, v); else if (ty === "vec3") gl.uniform3fv(loc, v); else if (ty === "vec4") gl.uniform4fv(loc, v);
  }
  const at = gl.getAttribLocation(pr, "p"); gl.bindBuffer(gl.ARRAY_BUFFER, glBuf); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return glC;
}
function drawGl(ctx, pic, st, lite) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  if (st.side === "out") { if (st.key) snapPrev(st.key, pic); ctx.drawImage(pic, 0, 0, W, H); return; }
  // no last frame of the piece before yet (the line was put in the middle without playing): the window's grabbed frame,
  // else this piece's own frame (never black)
  const prev = st.prev || snaps.get(st.key)?.c || pic;
  const k = lite ? 0.5 : 1, w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k));
  const u = Math.max(0, Math.min(1, st.u)), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // ease in-out: calm ends, fast middle
  const r = glRender(st.tr.gl, prev, pic, e, w, h);
  if (r) ctx.drawImage(r, 0, 0, W, H); else ctx.drawImage(pic, 0, 0, W, H);
}
const OLD = { zrot: "zspin", swl: "whl", swr: "whr", swu: "whu", swd: "whd", diag: "smear", blocks: "glitch" };
export const trById = (id) => TRANSITIONS.find((x) => x.id === id) || TRANSITIONS.find((x) => x.id === OLD[id]);
/* Свой переход (owner 2026-12-05: «раздел где можно создать собственные переходы и сохранить в Мои»): built from parts,
   kept inside the joint itself (B.tr = { id: "my", dur, c }) so a project opens the same on any phone.
   c: mv (none|zoom|zout|slide|whip|spin), dir (l|r|u|d), amt 1-3, st (sharp|smooth) = Старт, en (spring|smooth|sharp) = Конец,
   li (none|flash|white|dark), fx (none|manga|neg|contour|half), sh 0|1 (тряска), rgb 0|1 */
export const MY_DEF = { mv: "zoom", dir: "l", amt: 2, st: "sharp", en: "spring", li: "flash", fx: "none", sh: 1, rgb: 0 };
const MY_OPT = { mv: ["none", "zoom", "zout", "slide", "whip", "spin"], dir: ["l", "r", "u", "d"], st: ["sharp", "smooth"], en: ["spring", "smooth", "sharp"], li: ["none", "flash", "white", "dark"], fx: ["none", "manga", "neg", "contour", "half"] };
/** strict copy of a custom transition's parts (data from storage or a file is never trusted) */
export function myClean(c) {
  const o = { ...MY_DEF };
  if (c && typeof c === "object") for (const k of Object.keys(MY_DEF)) {
    const v = c[k];
    if (MY_OPT[k]) { if (MY_OPT[k].includes(v)) o[k] = v; }
    else if (k === "amt") { if ([1, 2, 3].includes(v)) o[k] = v; }
    else if (v === 0 || v === 1) o[k] = v;
  }
  return o;
}
const myCache = new Map();
export function myTr(c0) {
  const c = myClean(c0), key = JSON.stringify(c);
  if (myCache.has(key)) return myCache.get(key);
  const A = [0.5, 1, 1.6][c.amt - 1], D = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[c.dir];
  const STY = { manga: 1, neg: 5, contour: 3, half: 4 }[c.fx];
  const move = (p, k) => c.mv === "zoom" ? { sc: 1 + 0.6 * A * p } : c.mv === "zout" ? { sc: Math.max(0.3, 1 - 0.35 * A * p) }
    : c.mv === "slide" || c.mv === "whip" ? { tx: k * D[0] * (c.mv === "whip" ? 0.45 : 0.3) * A * p, ty: k * D[1] * (c.mv === "whip" ? 0.45 : 0.3) * A * p }
    : c.mv === "spin" ? { rot: k * 70 * A * p } : {};
  const tr = { id: "my", cat: "my", name: "Свой", why: "Свой переход: поменяй части ниже, он сразу проиграется", ap: c.st === "sharp" ? 0.3 : 0.45, rgbK: c.rgb ? 0.7 : 0,
    f: (u, side, fr) => {
      if (side === "out") {
        const p = c.st === "sharp" ? acc(u) : smooth(u);
        const L = { ...move(p, 1) };
        if (c.li === "flash") L.exp = 0.7 * A * Math.pow(u, 4);
        if (c.li === "white" && fr < 1) L.white = 1;
        if (c.li === "dark" && fr < 2) L.dark = 1;
        if (STY && fr < 1) L.style = STY;
        if (c.rgb) L.rgbK = 0.7;
        return L;
      }
      const q = c.en === "spring" ? land(u) : c.en === "smooth" ? 1 - smooth(u) : dec(u);
      const L = { ...move(c.mv === "zoom" ? pos(q) * 0.85 : q, -1) };
      if (c.li === "flash") L.exp = 0.8 * A * dec(u);
      if (c.li === "white" && fr < 1) L.white = 0.9;
      if (c.li === "dark" && fr < 1) L.dark = 1;
      if (STY && fr < 2) { L.style = STY; if (fr >= 1) L.styleAmt = 2 - fr; }
      if (c.sh) L.sh = 0.012 * A;
      if (c.rgb) L.rgbK = 0.7;
      return L;
    } };
  myCache.set(key, tr); return tr;
}
/** the transition a joint uses: a built-in one by id, or its own parts */
export const trOf = (t) => (!t ? null : t.id === "my" ? myTr(t.c) : trById(t.id));
const A_PART = 0.35;   // of the length: 0.4 s = 0.14 s leaving + 0.26 s landing

/** Which half of which transition this layer is in at time t: { tr, side, u, du } or null. */
/* Схема на стыке (owner 2026-12-05 «да нужен»: «резкий старт, размытие середина, плавно конец»): tr.sch = { st, mid, en }.
   Старт = how long/soft the piece before leaves, Середина = how strong the speed blur at the cut, Конец = how the next lands. */
export const TRS_ST = [["sharp", "Резкий"], ["norm", "Обычный"], ["smooth", "Плавный"]];
export const TRS_MID = [["none", "Без блюра"], ["norm", "Блюр"], ["strong", "Сильный блюр"]];
export const TRS_EN = [["sharp", "Резко"], ["spring", "Пружина"], ["smooth", "Плавно"]];
const K_ST = { sharp: 0.6, norm: 1, smooth: 1.5 }, K_EN = { sharp: 0.6, spring: 1, smooth: 1.7 }, K_MID = { none: 0, norm: 1, strong: 1.9 };
const schOf = (tr) => ({ st: K_ST[tr?.sch?.st] ? tr.sch.st : "norm", mid: K_MID[tr?.sch?.mid] != null ? tr.sch.mid : "norm", en: K_EN[tr?.sch?.en] ? tr.sch.en : "spring" });
export function trStateOf(l, t, layers, fps) {
  const near = 1.5 / fps;
  if (l.tr && trOf(l.tr)) {   // B: arrives
    // tiny pieces (owner 2026-12-04, auto-cut on beats): a 0.4 s transition on a 0.12 s piece ran on EVERY frame and lagged;
    // each half may take at most 35 % of its piece, so 30 % of every piece is plain
    const S = schOf(l.tr), half = Math.min(l.tr.dur * (1 - (trOf(l.tr).ap ?? A_PART)) * K_EN[S.en], l.duration * 0.35);
    const k = t - l.start;
    if (k >= 0 && k < half) { const u = k / half; return { tr: trOf(l.tr), side: "in", u: S.en === "smooth" ? 1 - (1 - u) ** 1.6 * (1 + 0.6 * u) : u, du: 1 / (fps * half), key: l.id, blurK: K_MID[S.mid] }; }
  }
  const end = l.start + l.duration;
  if (t <= end && t > end - 3) {   // A: leaves, if the piece right after it on its row has a transition
    const lane = l.lane || l.id;
    const b = layers.find((x) => x !== l && x.tr && Math.abs(x.start - end) < near && (x.lane || x.id) === lane && trOf(x.tr));
    if (b) {
      const S = schOf(b.tr), half = Math.min(b.tr.dur * (trOf(b.tr).ap ?? A_PART) * K_ST[S.st], l.duration * 0.35);
      const k = end - t;
      if (k < half) { const u = 1 - k / half; return { tr: trOf(b.tr), side: "out", u: S.st === "smooth" ? smooth(u) : u, du: 1 / (fps * half), key: b.id, blurK: K_MID[S.mid] }; }
    }
  }
  return null;
}

/** Speed blur: how far the look moved since the previous frame -> blur type and strength (0-100). */
function speedBlur(L, P) {
  const z = Math.abs(Math.log(L.sc || 1) - Math.log(P.sc || 1)) * 260;
  const dx = (L.tx || 0) - (P.tx || 0), dy = (L.ty || 0) - (P.ty || 0), m = Math.hypot(dx, dy) * 420;
  const r = Math.abs((L.rot || 0) - (P.rot || 0)) * 5;
  const best = Math.max(z, m, r);
  if (best < 1) return null;
  const amt = Math.min(100, best);
  const rgb = Math.min(100, amt * (L.rgbK || 0));
  if (best === m) return { type: "dir", amt, ang: (Math.atan2(dy, dx) * 180) / Math.PI, rgb, dist: Math.hypot(dx, dy) };
  if (best === r) return { type: "spin", amt, rgb };
  return { type: "zoom", amt, rgb };
}
const shake = (u, size, k) => size ? size * Math.exp(-4 * u) * Math.sin(u * 61 + k * 2.1) : 0;

let tc = null, tc2 = null, tw = null, ts = null;
/** Compiles the frame-style shader before the first joint (its first use froze a frame, like the blur one did). */
export function trWarm(w = 4, h = 4) {
  const c = document.createElement("canvas"); c.width = Math.max(2, w >> 1); c.height = Math.max(2, h >> 1);
  const d = document.createElement("canvas"); d.width = d.height = 2; const dx = d.getContext("2d");
  const o = styleRender(c, 1, 1); dx.drawImage(o, 0, 0, 2, 2);
  dx.drawImage(bfxRender(o, { type: "dir", ang: 0 }, 50, true, true), 0, 0, 2, 2);   // style -> smear chain (Полутон-смаз) froze 40 ms once
  dx.drawImage(styleRender(bfxRender(c, { type: "zoom", ang: 0 }, 50, true, true), 4, 1), 0, 0, 2, 2);
  efxWarm(["liquid"]);   // smear -> dots (halftone is drawn after the blur)
}
// Flashes in the colour of the scene (all 4 reels + Blurrr, watched whole by Gemini 2026-12-04: orange, cyan, purple
// flashes, never a flat white box): the frame's average colour, saturated and lifted towards white.
let tintC = null, tintV = "#fff", tintT = 0;
function sceneTint(pic) {   // one 1-pixel read per 120 ms at most (a GPU read-back on every frame could stall the phone)
  const now = performance.now(); if (now - tintT < 120) return tintV; tintT = now;
  tintC = tintC || Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
  const x = tintC.getContext("2d", { willReadFrequently: true });
  x.clearRect(0, 0, 1, 1); x.drawImage(pic, 0, 0, 1, 1);
  const [r, g, b] = x.getImageData(0, 0, 1, 1).data, m = (r + g + b) / 3;
  const v = (c) => Math.round(255 - (255 - Math.max(0, Math.min(255, m + (c - m) * 2.2))) * 0.3);
  return (tintV = `rgb(${v(r)},${v(g)},${v(b)})`);
}
const snaps = new Map();   // dissolve: last frame of the piece before each joint, by the joint's id
function snapPrev(key, pic) {
  let o = snaps.get(key);
  if (!o) { if (snaps.size > 6) snaps.delete(snaps.keys().next().value); o = { c: document.createElement("canvas") }; snaps.set(key, o); }
  if (o.c.width !== pic.width || o.c.height !== pic.height) { o.c.width = pic.width; o.c.height = pic.height; }
  const x = o.c.getContext("2d"); x.globalCompositeOperation = "copy"; x.drawImage(pic, 0, 0); x.globalCompositeOperation = "source-over";
}
/** the window grabbed A's last frame anyway: keep it, so scrubbing into the joint shows it before any playback */
export function trSnap(key, pic) { if (key && pic) snapPrev(key, pic); }
const canv = (c, w, h) => { if (!c || c.width !== w || c.height !== h) { c = document.createElement("canvas"); c.width = w; c.height = h; } return c; };

/* Дымная шторка (reference breakdown: «Fluid/Smoke Luma Wipe», noise as a luma matte, red tint on the edges).
   A fixed tileable FBM field (made once) is read with two drifts per frame on a small canvas, cut at a level that
   rises 0 -> 1 (smoke covers) and falls back (it tears into pieces), and scaled up smoothly: soft edges for free. */
const NP = 128, NF = new Float32Array(NP * NP);
let nfReady = false, smC = null, smD = null;
function makeField() {
  const lat = (n, x, y) => { const v = Math.sin(((x % n) + 1) * 127.1 + ((y % n) + 1) * 311.7 + n * 17.3) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < NP; y++) for (let x = 0; x < NP; x++) {
    let v = 0, a = 0.5, n = 4;
    for (let o = 0; o < 5; o++, a *= 0.5, n *= 2) {   // periodic value noise: n cells across the tile
      const fx = (x * n) / NP, fy = (y * n) / NP, ix = Math.floor(fx), iy = Math.floor(fy);
      let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a0 = lat(n, ix, iy), a1 = lat(n, ix + 1, iy), b0 = lat(n, ix, iy + 1), b1 = lat(n, ix + 1, iy + 1);
      v += a * (a0 + (a1 - a0) * tx + (b0 - a0) * ty + (a0 - a1 - b0 + b1) * tx * ty);
    }
    NF[y * NP + x] = v;
  }
  let lo = 1, hi = 0; for (const v of NF) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < NF.length; i++) NF[i] = (NF[i] - lo) / (hi - lo);
  nfReady = true;
}
const nf = (x, y) => NF[((((y | 0) % NP) + NP) % NP) * NP + ((((x | 0) % NP) + NP) % NP)];
function drawSmoke(ctx, W, H, level, ph, lite) {
  if (!nfReady) makeField();
  const gw = lite ? 90 : 140, gh = Math.max(2, Math.round((gw * H) / W));
  smC = canv(smC, gw, gh); const x = smC.getContext("2d");
  if (!smD || smD.width !== gw || smD.height !== gh) smD = x.createImageData(gw, gh);
  const d = smD.data, thr = level * 1.12 - 0.05, e = 0.07;
  const ax = ph * 22, ay = -ph * 40, bx = -ph * 15, by = -ph * 25;   // two layers drifting up at different speeds
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const v = 0.62 * nf(i + ax, j + ay) + 0.38 * nf(i * 1.9 + bx + 40, j * 1.9 + by + 17);
    const k = (j * gw + i) * 4;
    if (v < thr - e) { d[k] = 14; d[k + 1] = 4; d[k + 2] = 7; d[k + 3] = 255; }                          // smoke: near-black, a bit red
    else if (v < thr) { const t = (v - (thr - e)) / e; d[k] = 14 + 241 * t; d[k + 1] = 4 + 27 * t; d[k + 2] = 7 + 54 * t; d[k + 3] = 255; }   // red rim
    else if (v < thr + e * 1.5) { const t = 1 - (v - thr) / (e * 1.5); d[k] = 255; d[k + 1] = 31; d[k + 2] = 61; d[k + 3] = 200 * t * t; }    // glow just outside
    else d[k + 3] = 0;
  }
  x.putImageData(smD, 0, 0);
  ctx.save(); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(smC, 0, 0, W, H); ctx.restore();
}

/** Draws `pic` (the layer drawn alone on a frame-size transparent canvas) into ctx with the transition's look. */
export function drawTr(ctx, pic, st, lite) {
  if (st.tr.gl) return drawGl(ctx, pic, st, lite);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const u = Math.max(0, Math.min(1, st.u)), du = st.du || 0.2;
  const frOf = (x) => (st.side === "out" ? 1 - x : x) / du;   // frames from the cut
  const uP = st.side === "out" ? Math.max(0, u - du) : Math.min(1, u + du);
  const L = st.tr.f(u, st.side, frOf(u)), P = st.tr.f(uP, st.side, frOf(uP));   // B: compare with the next frame (its first frame had no "before")
  L.blur = speedBlur(L, P);
  if (st.blurK != null && st.blurK !== 1) {   // Схема: Середина
    if (!st.blurK) { L.blur = null; L.shutter = 0; }
    else if (L.blur) { L.blur.amt = Math.min(100, L.blur.amt * st.blurK); L.blur.dist *= st.blurK; if (L.shutter) L.shutter *= st.blurK; }
  }
  if (L.sh) {   // shake: strongest at the cut, dies away from it
    const w = st.side === "out" ? 1 - u : u;
    L.tx = (L.tx || 0) + shake(w, L.sh, 1); L.ty = (L.ty || 0) + shake(w, L.sh, 2); L.rot = (L.rot || 0) + shake(w, L.sh * 60, 3);
  }
  const blur = L.blur && L.blur.amt > 0.5 ? L.blur : null;
  // Хлысты (owner 2026-12-05, phone video: «вообще не те»): a real whip pan smears the WHOLE moved picture as long as
  // the move of one frame (the edits: streaks 30-50 % of the width). The old way blurred the frame before moving it,
  // max 14 % of the width, so the mirrored copies showed their seams. Now: move first, then smear the composite.
  const post = !!blur && blur.type === "dir" && !(L.glitch > 0.02);
  // Lag at joints (owner 2026-12-04): every frame copied the whole picture and sent it to the GPU at full size.
  // While playing the copy is half size (4x less to upload; the GL pass is half size anyway); when nothing goes to the
  // GPU, or the picture is not the GL canvas itself, the layer picture is used as it is.
  const needGl = !!blur || L.rgb > 0.5 || !!L.style || !!L.fx;
  let img = pic, halfK = false;
  if (lite && needGl) {
    tc = canv(tc, Math.max(2, W >> 1), Math.max(2, H >> 1));
    const tx = tc.getContext("2d");
    tx.globalCompositeOperation = "copy"; tx.drawImage(pic, 0, 0, tc.width, tc.height); tx.globalCompositeOperation = "source-over";
    img = tc; halfK = true;
  } else if (needGl && isBfxCanvas(pic)) {
    tc = canv(tc, W, H);
    const tx = tc.getContext("2d");
    tx.globalCompositeOperation = "copy"; tx.drawImage(pic, 0, 0, W, H); tx.globalCompositeOperation = "source-over";
    img = tc;
  }
  if (st.tr.mix && st.side === "out" && st.key) snapPrev(st.key, pic);   // dissolves: keep the last look of the piece before
  const seed = Math.round(frOf(u)) * 7 + (st.side === "out" ? 3 : 0);   // impact strokes change every frame
  if (L.style && L.style !== 4) img = styleRender(img, L.style, L.styleAmt ?? 1, seed);   // manga / contour / negative: before the smear
  if (L.fx) {   // the effects engine (hue strobe, pinch/bulge): [[id, params]], defaults for the rest
    const list = L.fx.map(([id, p], i) => ({ uid: "_trfx" + i, id, on: true, p }));
    img = efxRender(img, list, u, (e, k) => e.p[k] ?? EFFECTS[e.id].params.find((x) => x[0] === k)?.[4] ?? 0, lite);
  }
  if (blur && !post) img = bfxRender(img, { type: blur.type, ang: blur.ang || 0, rgb: blur.rgb || 0, cx: 0.5, cy: 0.5 }, blur.amt, lite, halfK);
  else if (L.gauss > 0.5) img = bfxRender(img, { type: "gauss", ang: 0 }, L.gauss, lite, halfK);
  else if (L.rgb > 0.5) img = bfxRender(img, { type: "rgb", ang: 0 }, L.rgb, lite, halfK);
  if (L.style === 4) img = styleRender(img, 4, L.styleAmt ?? 1);
  if (L.liquid > 0.01) {   // Жидкость: the effects engine's liquid pass, strength from the curve, its flow from u (same in export)
    const lv = { amt: 100 * L.liquid, size: 50, spd: 2.5, gloss: 75 * L.liquid, edge: 1 };
    img = efxRender(img, [{ uid: "_trliq", id: "liquid", on: true, p: lv }], (st.side === "out" ? u : 1 + u) * 1.2, (e, k) => lv[k], lite);
  }   // halftone AFTER the smear: dots stay round (before, they smeared into stripes)
  if (blur && L.rgb > 0.5) { tc2 = canv(tc2, img.width, img.height); const t2 = tc2.getContext("2d"); t2.globalCompositeOperation = "copy"; t2.drawImage(img, 0, 0); img = bfxRender(tc2, { type: "rgb", ang: 0 }, L.rgb, lite, true); }
  const sc = Math.max(1, L.sc || 1), rot = ((L.rot || 0) * Math.PI) / 180, sx = L.sx ?? 1;
  const cover = Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)) * Math.max(W / H, H / W);
  ctx.save();
  if (L.mix != null) {   // dissolve: the piece before (its last frame) under, this one fading in over it
    const prev = st.prev || snaps.get(st.key)?.c;
    if (prev) {
      let pv = prev;
      if (L.prevGauss) {   // the blur canvas is shared: keep this piece's own result before blurring the one before
        if (isBfxCanvas(img)) { tc2 = canv(tc2, img.width, img.height); const t2 = tc2.getContext("2d"); t2.globalCompositeOperation = "copy"; t2.drawImage(img, 0, 0); t2.globalCompositeOperation = "source-over"; img = tc2; }
        pv = bfxRender(prev, { type: "gauss", ang: 0 }, L.prevGauss * (1 - L.mix * 0.6), lite);
      }
      ctx.drawImage(pv, 0, 0, W, H);
    }
    ctx.globalAlpha = Math.max(0, Math.min(1, L.mix));
  }
  const GA = ctx.globalAlpha;
  if (L.band != null && L.band < 1) {   // Полоса: only a horizontal band of the frame shows, black around
    ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); ctx.restore();
    const bh = Math.max(1, L.band * H);
    ctx.beginPath(); ctx.rect(0, (H - bh) / 2, W, bh); ctx.clip();
  }
  if (L.iris != null && L.iris < 1) {   // circle: outside is black
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.max(0.001, L.iris) * Math.hypot(W, H) / 2, 0, Math.PI * 2); ctx.clip();
  }
  const kx = sc * cover * sx, ky = sc * cover, C0 = ctx, IMG = img;
  const draw1 = (ox, oy, ctx = C0, img = IMG) => {   // the frame + mirrored copies around it, laid out in the frame's own (moved, turned, zoomed)
    ctx.save();                 // space: whatever the shift or turn, the screen is covered and the copies meet seamlessly
    ctx.translate(W / 2 + ox, H / 2 + oy); ctx.rotate(rot); ctx.scale(kx, ky);
    ctx.drawImage(img, -W / 2, -H / 2, W, H);
    if (!L.noWrap) {
      const c = Math.cos(rot), s = Math.sin(rot);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [px, py] of [[0, 0], [W, 0], [0, H], [W, H]]) {   // screen corners in the frame's space
        const dx = px - W / 2 - ox, dy = py - H / 2 - oy, lx = (c * dx + s * dy) / kx, ly = (-s * dx + c * dy) / ky;
        x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly);
      }
      const f = (v, S) => Math.max(-2, Math.min(2, Math.floor((v + S / 2) / S)));
      for (let j = f(y0, H); j <= f(y1, H); j++) for (let i = f(x0, W); i <= f(x1, W); i++) {
        if (!i && !j) continue;
        ctx.save(); ctx.translate(i * W, j * H); ctx.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1);
        ctx.drawImage(img, -W / 2, -H / 2, W, H); ctx.restore();
      }
    }
    ctx.restore();
  };
  const ox = (L.tx || 0) * W, oy = (L.ty || 0) * H;
  let drawAll = () => draw1(ox, oy);
  if (post) {
    const k = lite ? 0.5 : 1;
    tw = canv(tw, Math.max(2, Math.round(W * k)), Math.max(2, Math.round(H * k)));
    const wx = tw.getContext("2d");
    wx.setTransform(k, 0, 0, k, 0, 0); wx.clearRect(0, 0, W, H);
    draw1(ox, oy, wx);
    wx.setTransform(1, 0, 0, 1, 0, 0);
    // shader length = amt/100 * 0.14 of the width; the smear = the move of this frame (shutter 360°)
    const a = Math.min(450, L.shutter ? (blur.dist * L.shutter * 100) / 0.14 : Math.max(blur.amt, (blur.dist * 100) / 0.14));
    let r = bfxRender(tw, { type: "dir", ang: blur.ang || 0, rgb: blur.rgb || 0, cx: 0.5, cy: 0.5, big: 1 }, a, false, true);
    if (a > 120) {   // 12-16 taps over a long smear leave copies: a second short pass fills the gaps between them
      tc2 = canv(tc2, r.width, r.height); const t2 = tc2.getContext("2d"); t2.globalCompositeOperation = "copy"; t2.drawImage(r, 0, 0); t2.globalCompositeOperation = "source-over";
      r = bfxRender(tc2, { type: "dir", ang: blur.ang || 0, cx: 0.5, cy: 0.5, big: 1 }, a / 10, false, true);
    }
    drawAll = () => ctx.drawImage(r, 0, 0, W, H);
  }
  if (L.glitch > 0.02) {   // horizontal strips shifted sideways
    const n = 9, seed = Math.floor(performance.now() / 70);
    for (let i = 0; i < n; i++) {
      const y0 = (i / n) * H, hh = H / n + 1, r = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453, off = ((r - Math.floor(r)) - 0.5) * 0.35 * W * L.glitch;
      ctx.save(); ctx.beginPath(); ctx.rect(0, y0, W, hh); ctx.clip(); draw1(ox + off, oy); ctx.restore();
    }
  } else {
    drawAll();
  }
  if (L.exp > 0.01) {   // exposure: the frame added onto itself, burns to white in its own colours
    ctx.globalCompositeOperation = "lighter";
    for (let e = L.exp; e > 0.01; e -= 1) { ctx.globalAlpha = Math.min(1, e) * GA; drawAll(); }
    ctx.globalAlpha = GA; ctx.globalCompositeOperation = "source-over";
  }
  if (L.sil > 0.01) {   // Белый силуэт: the layer's own shape (its alpha) filled white, drawn with the same move
    ts = canv(ts, img.width, img.height); const sx2 = ts.getContext("2d");
    sx2.globalCompositeOperation = "copy"; sx2.drawImage(img, 0, 0);
    sx2.globalCompositeOperation = "source-in"; sx2.fillStyle = "#fff"; sx2.fillRect(0, 0, ts.width, ts.height); sx2.globalCompositeOperation = "source-over";
    ctx.globalAlpha = Math.min(1, L.sil) * GA; draw1(ox, oy, C0, ts); ctx.globalAlpha = GA;
  }
  if (L.white > 0) { ctx.globalAlpha = Math.min(1, L.white); ctx.fillStyle = L.pure ? "#fff" : sceneTint(pic); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if (L.echo > 0.02) {   // copies flying out of the frame
    ctx.globalCompositeOperation = "screen";
    for (let k = 1; k <= 3; k++) {
      const z = 1 + k * 0.18 * L.echo; ctx.globalAlpha = 0.35 * L.echo * (1 - k / 4);
      ctx.drawImage(img, W / 2 - (W * z * sc) / 2, H / 2 - (H * z * sc) / 2, W * z * sc, H * z * sc);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }
  if (L.wipe > 0) {   // black bar coming in from one side
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(((L.wang || 0) * Math.PI) / 180);
    const D = Math.hypot(W, H); ctx.fillStyle = "#000"; ctx.fillRect(-D / 2, -D / 2, D * L.wipe, D);
    ctx.restore();
  }
  if (L.dark > 0) { ctx.globalAlpha = Math.min(1, L.dark); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if (L.flash > 0) { ctx.globalAlpha = Math.min(1, L.flash); ctx.fillStyle = L.pure ? "#fff" : sceneTint(pic); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if (L.burn > 0) {
    ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = Math.min(1, L.burn);
    const g = ctx.createRadialGradient(W * 0.7, H * 0.3, 0, W * 0.7, H * 0.3, Math.max(W, H));
    g.addColorStop(0, "#fff3d6"); g.addColorStop(0.45, "#ff9a3c"); g.addColorStop(1, "#5a1a00");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }
  if (L.streak > 0.02) {   // Лучи: thin white light streaks racing sideways (additive, a soft glow under each)
    ctx.globalCompositeOperation = "lighter";
    const n = 7, k = L.streak, ph = st.side === "out" ? u : 1 + u;
    for (let i = 0; i < n; i++) {
      const r = (Math.sin((i + 1) * 91.7) * 43758.5) % 1, r2 = (Math.sin((i + 3) * 17.3) * 9137.1) % 1;
      const y = H * (0.15 + 0.7 * Math.abs(r)), th = H * (0.004 + 0.012 * Math.abs(r2)), len = W * (0.5 + Math.abs(r2));
      const x = -len + ((ph * (1.2 + Math.abs(r)) + Math.abs(r2)) % 1.6) * (W + len);
      const g = ctx.createLinearGradient(x, 0, x + len, 0);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.7, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.25 * k; ctx.fillRect(x, y - th * 4, len, th * 8);
      ctx.globalAlpha = Math.min(1, 1.2 * k); ctx.fillRect(x, y - th / 2, len, th);
    }
    ctx.globalAlpha = GA; ctx.globalCompositeOperation = "source-over";
  }
  if (L.leak > 0.02) {   // Блик-засвет: warm film leak blobs drifting across, screen-blended
    ctx.globalCompositeOperation = "screen";
    const cx = (L.leakX ?? 0.5) * W, R = Math.max(W, H) * 0.75;
    for (const [dx, dy, col, a] of [[0, -0.15, "255,150,50", 1], [0.25, 0.2, "255,90,30", 0.7], [-0.3, 0.1, "255,220,150", 0.6]]) {
      const x = cx + dx * W, y = H * (0.5 + dy), g = ctx.createRadialGradient(x, y, 0, x, y, R * (0.6 + a * 0.4));
      g.addColorStop(0, `rgba(${col},${0.95 * a})`); g.addColorStop(0.4, `rgba(${col},${0.45 * a})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.globalAlpha = Math.min(1, L.leak); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    ctx.globalAlpha = GA; ctx.globalCompositeOperation = "source-over";
  }
  if (L.oval != null && L.oval < 1) {   // Овал: black outside a soft ellipse that closes to the centre
    const r = Math.max(0.02, L.oval);
    ctx.save(); ctx.globalAlpha = 1; ctx.translate(W / 2, H / 2); ctx.scale(W * 0.62 * r, H * 0.62 * r);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.72, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = g; ctx.fillRect(-1 / (0.62 * r), -1 / (0.62 * r), 2 / (0.62 * r), 2 / (0.62 * r));
    ctx.restore();
  }
  if (L.smoke > 0.001) drawSmoke(ctx, W, H, L.smoke, st.side === "out" ? u - 1 : u, lite);
  if (L.tv > 0.02) {
    ctx.globalAlpha = 0.25 * L.tv; ctx.fillStyle = "#000";
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 2);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
