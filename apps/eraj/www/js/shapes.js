/* 2D shape library. Every shape is an SVG path in a 100×100 box, drawn with Path2D (fill, or outline). */

const poly = (n, r = 48, rot = -90, cx = 50, cy = 50) => {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = ((rot + (360 / n) * i) * Math.PI) / 180;
    d += `${i ? "L" : "M"}${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  }
  return d + "Z";
};

const star = (n, outer = 48, inner = 20, rot = -90) => {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : outer, a = ((rot + (180 / n) * i) * Math.PI) / 180;
    d += `${i ? "L" : "M"}${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  }
  return d + "Z";
};

/** Manga-style explosion: a star with uneven spikes. */
const burst = () => {
  const spikes = [48, 34, 46, 30, 49, 36, 44, 31, 48, 33, 45, 29, 47, 35, 43, 32];
  let d = "";
  spikes.forEach((r, i) => {
    const a = ((-90 + (360 / spikes.length) * i) * Math.PI) / 180;
    const rr = i % 2 ? r * 0.62 : r;
    d += `${i ? "L" : "M"}${(50 + rr * Math.cos(a)).toFixed(2)} ${(50 + rr * Math.sin(a)).toFixed(2)}`;
  });
  return d + "Z";
};

const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

const flower = () => {
  let d = "";
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 * Math.PI) / 180;
    d += circle(50 + 22 * Math.cos(a), 50 + 22 * Math.sin(a), 18);
  }
  return d + circle(50, 50, 22);
};

export const SHAPES_2D = [
  { id: "circle", name: "Круг", d: circle(50, 50, 48) },
  { id: "rsquare", name: "Скруглённый", d: "M18 4h64a14 14 0 0 1 14 14v64a14 14 0 0 1-14 14H18A14 14 0 0 1 4 82V18A14 14 0 0 1 18 4Z" },
  { id: "square", name: "Квадрат", d: "M4 4h92v92H4Z" },
  { id: "plus", name: "Плюс", d: "M36 4h28v32h32v28H64v32H36V64H4V36h32Z" },
  { id: "ring", name: "Кольцо", d: circle(50, 50, 48) + circle(50, 50, 34), evenodd: true },
  { id: "triangle", name: "Треугольник", d: "M50 4L96 92H4Z" },
  { id: "bubble", name: "Реплика", d: "M14 6h72a10 10 0 0 1 10 10v48a10 10 0 0 1-10 10H40L22 94V74h-8A10 10 0 0 1 4 64V16A10 10 0 0 1 14 6Z" },
  { id: "pie", name: "Сектор", d: "M50 50V2A48 48 0 1 1 2 50Z" },
  { id: "hexagon", name: "Шестиугольник", d: poly(6, 48, -90) },
  { id: "flower", name: "Цветок", d: flower() },
  { id: "arrow", name: "Стрелка", d: "M4 38h54V16l38 34-38 34V62H4Z" },
  { id: "trapezoid", name: "Трапеция", d: "M24 14h52l20 72H4Z" },
  { id: "moon", name: "Луна", d: "M62 4A46 46 0 1 0 96 70A38 38 0 1 1 62 4Z" },
  { id: "star5", name: "Звезда", d: star(5, 49, 20) },
  { id: "sparkle", name: "Блик", d: "M50 2C54 36 64 46 98 50C64 54 54 64 50 98C46 64 36 54 2 50C36 46 46 36 50 2Z" },
  { id: "burst", name: "Взрыв", d: burst() },
  { id: "star8", name: "Звезда 8", d: star(8, 49, 30) },
  { id: "badge", name: "Печать", d: star(16, 49, 42) },
  { id: "pentagon", name: "Пятиугольник", d: poly(5, 49) },
  { id: "octagon", name: "Восьмиугольник", d: poly(8, 49, -67.5) },
  { id: "diamond", name: "Ромб", d: "M50 2L84 50L50 98L16 50Z" },
  { id: "parallelogram", name: "Параллелограмм", d: "M28 20h68L72 80H4Z" },
  { id: "capsule", name: "Капсула", d: "M28 28h44a22 22 0 0 1 0 44H28a22 22 0 0 1 0-44Z" },
  { id: "frame", name: "Рамка", d: "M4 4h92v92H4ZM16 16v68h68V16Z", evenodd: true },
  { id: "heart", name: "Сердце", d: "M50 92C20 70 2 52 2 30A24 24 0 0 1 50 18A24 24 0 0 1 98 30C98 52 80 70 50 92Z" },
  { id: "drop", name: "Капля", d: "M50 2C50 2 16 42 16 64a34 34 0 0 0 68 0C84 42 50 2 50 2Z" },
  { id: "lightning", name: "Молния", d: "M58 2L14 56h30L36 98L86 40H54Z" },
  { id: "flame", name: "Огонь", d: "M50 2C58 22 80 34 80 62a30 30 0 0 1-60 0C20 46 30 38 34 26C40 40 46 42 48 44C52 32 48 16 50 2Z" },
  { id: "cloud", name: "Облако", d: "M26 80a20 20 0 0 1-2-40A26 26 0 0 1 74 34a22 22 0 0 1 2 46Z" },
  { id: "shield", name: "Щит", d: "M50 2L90 16V46C90 72 72 88 50 98C28 88 10 72 10 46V16Z" },
  { id: "check", name: "Галочка", d: "M4 52l14-14 20 20L82 14l14 14-58 58Z" },
  { id: "cross", name: "Крестик", d: "M18 4L50 36L82 4L96 18L64 50L96 82L82 96L50 64L18 96L4 82L36 50L4 18Z" },
  { id: "flag", name: "Флаг", d: "M12 2h8v6c20-8 36 8 64 0v46c-28 8-44-8-64 0v44h-8Z" },
  { id: "bookmark", name: "Закладка", d: "M18 2h64v96L50 72L18 98Z" },
  { id: "play", name: "Плей", d: "M14 4L94 50L14 96Z" },
  { id: "chevron", name: "Шеврон", d: "M10 4h34l46 46-46 46H10l46-46Z" },
  { id: "double", name: "Двойной", d: "M2 6h24l40 44-40 44H2l40-44ZM36 6h24l38 44-38 44H36l38-44Z" },
  { id: "crown", name: "Корона", d: "M4 26l24 22L50 10l22 38 24-22-10 62H14Z" },
  { id: "pin", name: "Метка", d: "M50 98C50 98 14 58 14 36a36 36 0 0 1 72 0C86 58 50 98 50 98ZM50 22a14 14 0 1 0 0 28a14 14 0 1 0 0-28Z", evenodd: true },
  { id: "note", name: "Нота", d: "M36 10L92 2v62a14 12 0 1 1-8-11V24L44 30v44a14 12 0 1 1-8-11Z" },
  { id: "eye", name: "Глаз", d: "M2 50C20 20 80 20 98 50C80 80 20 80 2 50ZM50 32a18 18 0 1 0 0 36a18 18 0 1 0 0-36Z", evenodd: true },
  { id: "banner", name: "Лента", d: "M2 30h20v-8h56v8h20L88 46l10 16H78v8H22v-8H2l10-16Z" },
  { id: "speed", name: "Скорость", d: "M4 20h60v8H4ZM20 40h76v8H20ZM8 60h66v8H8ZM28 80h56v8H28Z" },
  { id: "cross4", name: "Снежинка", d: "M46 2h8v34l24-24 6 6-24 24h34v8H60l24 24-6 6-24-24v34h-8V64L22 88l-6-6 24-24H6v-8h34L16 26l6-6 24 24Z" },
  { id: "key", name: "Ключ", d: "M30 26a24 24 0 1 1-2 46a24 24 0 0 1 2-46ZM30 40a10 10 0 1 0 0 18a10 10 0 0 0 0-18ZM52 44h44v12h-8v12H76V56H52Z", evenodd: true },
  { id: "home", name: "Дом", d: "M50 4L96 46H84v50H58V66H42v30H16V46H4Z" },
  { id: "rocket", name: "Ракета", d: "M50 2C66 16 72 36 70 60l14 14v20L66 82H34L16 94V74l14-14C28 36 34 16 50 2ZM50 30a8 8 0 1 0 0 16a8 8 0 0 0 0-16Z", evenodd: true },
  { id: "sun", name: "Солнце", d: star(12, 49, 36) + circle(50, 50, 26) },
];

const pathCache = new Map();
export function shapePath(id) {
  if (!pathCache.has(id)) pathCache.set(id, new Path2D(SHAPES_2D.find((s) => s.id === id)?.d || SHAPES_2D[0].d));
  return pathCache.get(id);
}

/** Draws shape `id` centred at (0,0) into a w×h box: filled, or outlined when `outline` is true. */
export function drawShape(ctx, l, w, h) {
  const def = SHAPES_2D.find((s) => s.id === l.shape) || SHAPES_2D[0];
  ctx.save();
  ctx.translate(-w / 2, -h / 2);
  ctx.scale(w / 100, h / 100);
  if (l.glow) { ctx.shadowColor = l.color; ctx.shadowBlur = 14; }
  if (l.outline) {
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.strokeStyle = l.color;
    ctx.stroke(shapePath(def.id));
  } else {
    ctx.fillStyle = l.color;
    ctx.fill(shapePath(def.id), def.evenodd ? "evenodd" : "nonzero");
  }
  ctx.restore();
}

export const shapeSvg = (s, color = "currentColor") =>
  `<svg viewBox="0 0 100 100" class="shape-ico"><path d="${s.d}" fill="${color}" fill-rule="${s.evenodd ? "evenodd" : "nonzero"}" stroke="none"/></svg>`;

/** Sections of the shape library in the + panel. */
export const SHAPE_CATS = [
  { id: "basic", name: "Базовые", ids: ["circle", "rsquare", "square", "triangle", "pentagon", "hexagon", "octagon", "diamond", "parallelogram", "trapezoid", "capsule", "frame", "ring", "pie", "moon", "plus", "cross"] },
  { id: "stars", name: "Звёзды и взрывы", ids: ["star5", "star8", "sparkle", "burst", "badge", "sun", "flower", "cross4", "lightning", "flame"] },
  { id: "arrows", name: "Стрелки", ids: ["arrow", "chevron", "double", "play", "check", "speed"] },
  { id: "symbols", name: "Символы", ids: ["heart", "drop", "cloud", "shield", "flag", "bookmark", "bubble", "crown", "pin", "note", "eye", "banner", "key", "home", "rocket"] },
];
