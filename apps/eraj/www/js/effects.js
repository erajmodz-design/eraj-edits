/* Эффекты как в Alight Motion (owner 2026-12-04: «создай эффекты как у Alight Motion», all 4 groups, both ways:
   a STACK on any clip/layer, and the same effects on the effect bar). One WebGL context, the layer picture goes up
   once, every effect of the stack is a pass between two framebuffers, one copy comes back. Programs compile on first
   use (efxWarm compiles the ones a project uses ahead of time). Params are keyable as "e.<uid>.<key>".
   Param: [key, name, min, max, default, unit, main]; unit "col" = colour (hex string, not keyable). */

const H = `precision highp float;
varying vec2 uv; uniform sampler2D img; uniform vec2 res; uniform float t, edge; uniform float p[10]; uniform vec3 c0, c1, c2;
const float PI = 3.14159265;
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec2 asp() { return vec2(res.x / res.y, 1.0); }
vec4 tex(vec2 q) {                       // edge 1 = mirrored edges (no empty corners), 0 = transparent outside
  if (edge > 0.5) { q = abs(mod(q + 1.0, 2.0) - 1.0); return texture2D(img, q); }
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec4(0.0);
  return texture2D(img, q);
}
vec3 hsv2rgb(vec3 c) { vec3 q = clamp(abs(mod(c.x * 6.0 + vec3(0, 4, 2), 6.0) - 3.0) - 1.0, 0.0, 1.0); return c.z * mix(vec3(1.0), q, c.y); }
vec3 rgb2hsv(vec3 c) { vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0); vec4 q = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 r = mix(vec4(q.xyw, c.r), vec4(c.r, q.yzx), step(q.x, c.r)); float d = r.x - min(r.w, r.y);
  return vec3(abs(r.z + (r.w - r.y) / (6.0 * d + 1e-10)), d / (r.x + 1e-10), r.x); }
vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
`;
const VS = `attribute vec2 a; varying vec2 uv; void main() { uv = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;

/* Each effect: body = GLSL that sets vec4 o (premultiplied colour); p[0..] = params in order. */
const C = (x) => x;   // readability
export const EFFECTS = {
  /* ---------- Искажение ---------- */
  wave: { cat: "dist", name: "Волна", ic: "wave", params: [["amt", "Сила", 0, 100, 30, "", 1], ["len", "Длина", 2, 100, 25, "%", 1], ["spd", "Скорость", -10, 10, 2, "", 1], ["ang", "Угол", -180, 180, 0, "°"], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 d = rot2(vec2(1.0, 0.0), p[3] * PI / 180.0), q = (uv - 0.5) * asp();
      float s = sin(dot(q, d) / (p[1] / 100.0) * 2.0 * PI - t * p[2] * 2.0);
      o = tex(uv + vec2(-d.y, d.x) * s * p[0] / 100.0 * 0.06 / asp());`) },
  twirl: { cat: "dist", name: "Скручивание", ic: "spin", params: [["amt", "Угол", -720, 720, 180, "°", 1], ["rad", "Радиус", 5, 100, 50, "%", 1], ["cx", "Центр X", 0, 100, 50, "%"], ["cy", "Центр Y", 0, 100, 50, "%"], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 c = vec2(p[2], p[3]) / 100.0, q = (uv - c) * asp(); float r = length(q), R = p[1] / 100.0;
      float k = max(0.0, 1.0 - r / R); q = rot2(q, p[0] * PI / 180.0 * k * k); o = tex(c + q / asp());`) },
  bulge: { cat: "dist", name: "Выпуклость", ic: "bulge", params: [["amt", "Сила", -100, 100, 60, "", 1], ["rad", "Радиус", 5, 100, 40, "%", 1], ["cx", "Центр X", 0, 100, 50, "%"], ["cy", "Центр Y", 0, 100, 50, "%"], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 c = vec2(p[2], p[3]) / 100.0, q = (uv - c) * asp(); float r = length(q), R = p[1] / 100.0;
      if (r < R) { float x = r / R; q *= mix(1.0, pow(x, p[0] / 100.0 * 0.8 + 0.000), smoothstep(1.0, 0.6, x)) ; }
      o = tex(c + q / asp());`) },
  ripple: { cat: "dist", name: "Рябь", ic: "ripple", params: [["amt", "Сила", 0, 100, 35, "", 1], ["freq", "Частота", 1, 60, 18, "", 1], ["spd", "Скорость", -20, 20, 6, "", 1], ["cx", "Центр X", 0, 100, 50, "%"], ["cy", "Центр Y", 0, 100, 50, "%"], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 c = vec2(p[3], p[4]) / 100.0, q = (uv - c) * asp(); float r = length(q);
      q += normalize(q + 1e-5) * sin(r * p[1] * 2.0 * PI / 1.5 - t * p[2]) * p[0] / 100.0 * 0.025; o = tex(c + q / asp());`) },
  fisheye: { cat: "dist", name: "Рыбий глаз", ic: "lens", params: [["amt", "Сила", -100, 100, 50, "", 1], ["zoom", "Зум", 50, 200, 100, "%"], ["edge", "Края", 0, 1, 0, "sw"]],
    body: C(`vec2 q = (uv - 0.5) * asp(); float r = length(q), k = p[0] / 100.0;
      q *= (1.0 + k * r * r * 1.6) / (1.0 + max(0.0, k) * 0.35) * 100.0 / p[1]; o = tex(0.5 + q / asp());`) },
  pixel: { cat: "dist", name: "Пиксели", ic: "pixel", params: [["size", "Размер", 1, 100, 18, "", 1]],
    body: C(`vec2 n = res / max(1.0, p[0] * res.y / 720.0); o = texture2D(img, (floor(uv * n) + 0.5) / n);`) },
  mirror: { cat: "r3d", name: "Зеркало", ic: "mirror", params: [["mode", "Вид", 0, 3, 0, "list:Слева|Справа|Сверху|Четыре", 1], ["pos", "Линия", 0, 100, 50, "%", 1]],
    body: C(`vec2 q = uv; float m = floor(p[0] + 0.5), l = p[1] / 100.0;
      if (m < 0.5 || m > 2.5) q.x = q.x > l ? 2.0 * l - q.x : q.x;
      if (m > 0.5 && m < 1.5) q.x = q.x < l ? 2.0 * l - q.x : q.x;
      if (m > 1.5) q.y = q.y > l ? 2.0 * l - q.y : q.y;
      o = texture2D(img, clamp(q, 0.0, 1.0));`) },
  kaleido: { cat: "r3d", name: "Калейдоскоп", ic: "kaleido", params: [["seg", "Грани", 2, 16, 6, "", 1], ["rot", "Поворот", -180, 180, 0, "°", 1], ["zoom", "Зум", 30, 300, 100, "%"], ["cx", "Центр X", 0, 100, 50, "%"], ["cy", "Центр Y", 0, 100, 50, "%"]],
    body: C(`vec2 c = vec2(p[3], p[4]) / 100.0, q = (uv - 0.5) * asp(); float a = atan(q.y, q.x) + p[1] * PI / 180.0, r = length(q) * 100.0 / p[2];
      float s = 2.0 * PI / floor(p[0] + 0.5); a = mod(a, s); a = abs(a - s * 0.5);
      vec2 w = c + vec2(cos(a), sin(a)) * r / asp(); o = texture2D(img, abs(mod(w + 1.0, 2.0) - 1.0));`) },
  // Жидкость (owner 2026-12-04, Audi reel DZck3eAIkFV): the frame melts like liquid chrome - a flowing height field
  // refracts the picture (displacement along its slope), splits colour a little and catches a glossy highlight
  liquid: { cat: "dist", name: "Жидкость", ic: "wave", params: [["amt", "Сила", 0, 100, 45, "", 1], ["size", "Размер", 1, 100, 45, "", 1], ["spd", "Скорость", 0, 10, 2, "", 1], ["gloss", "Блик", 0, 100, 60, "", 1], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 q = uv * asp() * (101.0 - p[1]) * 0.035; float tt = t * p[2] * 0.6;
      #define HF(z) (noise(z + vec2(tt, -tt * 0.7)) + 0.5 * noise(z * 2.07 + vec2(-tt * 1.3, tt)) + 0.25 * noise(z * 4.3 + tt * 1.7))
      float e = 0.035, h0 = HF(q);
      vec2 g = vec2(HF(q + vec2(e, 0.0)) - HF(q - vec2(e, 0.0)), HF(q + vec2(0.0, e)) - HF(q - vec2(0.0, e))) / (2.0 * e);
      float k = p[0] / 100.0; vec2 d = g * k * 0.14 / asp();
      vec4 cr = tex(uv + d * 1.12), cg = tex(uv + d), cb = tex(uv + d * 0.88);
      o = vec4(cr.r, cg.g, cb.b, cg.a);
      vec3 n = normalize(vec3(-g * 1.1 * k, 1.0)); float sp = pow(max(0.0, dot(n, normalize(vec3(0.45, 0.55, 1.0)))), 40.0);
      float rim = smoothstep(0.3, 1.4, length(g)) * k;
      o.rgb = mix(o.rgb, vec3(dot(o.rgb, vec3(0.3, 0.59, 0.11))), 0.35 * k * rim);
      o.rgb += (sp * rim * 0.9 + rim * 0.12) * p[3] / 100.0 * o.a;`) },
  turb: { cat: "dist", name: "Турбулентность", ic: "turb", params: [["amt", "Сила", 0, 100, 35, "", 1], ["size", "Размер", 1, 100, 30, "", 1], ["spd", "Скорость", 0, 10, 1.5, "", 1], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 q = uv * asp() * (101.0 - p[1]) * 0.12; float tt = t * p[2];
      vec2 d = vec2(noise(q + tt), noise(q + 7.3 - tt)) - 0.5; o = tex(uv + d * p[0] / 100.0 * 0.08);`) },
  tile: { cat: "r3d", name: "Плитка", ic: "grid", params: [["n", "Повторы", 1, 8, 2, "", 1], ["mir", "Зеркально", 0, 1, 1, "sw", 1]],
    body: C(`vec2 q = uv * floor(p[0] + 0.5); o = texture2D(img, p[1] > 0.5 ? abs(mod(q + 1.0, 2.0) - 1.0) : fract(q));`) },

  /* ---------- Свет и цвет ---------- */
  glow: { cat: "color", name: "Свечение", ic: "spark", multi: "glow", params: [["amt", "Сила", 0, 200, 80, "", 1], ["rad", "Радиус", 1, 100, 30, "", 1], ["thr", "Порог", 0, 100, 55, "", 1], ["sat", "Цвет", 0, 200, 120, "%"], ["tint", "Окраска", 0, 100, 0, "", 1], ["col", "Цвет свечения", 0, 0, "#ff1f3d", "col"]] },
  // Огненное кольцо (owner 2026-12-05, reference breakdown: «Energy Shockwave Ring» around the round avatar at the end):
  // a ring with turbulent noise on its edge, glowing, added over the picture; «Волна» > 0 sends rings outward and fades them.
  ring: { cat: "color", name: "Огненное кольцо", ic: "ring", params: [["amt", "Сила", 0, 200, 100, "", 1], ["rad", "Радиус", 5, 100, 36, "%", 1], ["w", "Толщина", 1, 100, 25, "", 1], ["turb", "Огонь", 0, 100, 60, "", 1], ["wave", "Волна", 0, 4, 0, "/с", 1], ["cx", "Центр X", 0, 100, 50, "%"], ["cy", "Центр Y", 0, 100, 50, "%"], ["spd", "Скорость", 0, 10, 3, ""], ["col", "Цвет", 0, 0, "#ff1f3d", "col"]],
    body: C(`vec4 b = texture2D(img, uv); vec2 c = vec2(p[5], p[6]) / 100.0, q = (uv - c) * asp(); float r = length(q);
      float ph = p[4] > 0.0 ? fract(t * p[4]) : 0.0, R = p[1] / 200.0 * (1.0 + ph * 1.2), fade = 1.0 - ph * ph;
      float s = t * p[7];
      vec2 dr = q / max(r, 1e-4);   // noise on the circle itself (atan has a seam on the left)
      float n = noise(dr * 2.2 + vec2(s * 0.6, r * 9.0 - s * 1.3)) * 0.65 + noise(dr * 5.5 + vec2(r * 22.0 - s * 2.0, s * 1.1)) * 0.35;
      float d = abs(r - R - (n - 0.5) * p[3] / 100.0 * 0.09);
      float w = (p[2] / 100.0 * 0.025 + 0.002) * (0.6 + 0.8 * n);
      float core = smoothstep(w, 0.0, d), glow = exp(-d / (w * 3.0 + 0.004)) * (0.5 + 0.8 * n);
      vec3 add = (c0 * glow * 1.1 + mix(c0, vec3(1.0, 0.95, 0.85), 0.75) * core) * p[0] / 100.0 * fade;
      float a = clamp(max(core, glow * 0.9) * p[0] / 100.0 * fade, 0.0, 1.0);
      o = vec4(b.rgb + add, max(b.a, a));`) },
  flare: { cat: "color", name: "Блик", ic: "flare", params: [["amt", "Сила", 0, 150, 80, "", 1], ["cx", "X", 0, 100, 25, "%", 1], ["cy", "Y", 0, 100, 25, "%", 1], ["size", "Размер", 10, 200, 100, "%"], ["col", "Цвет", 0, 0, "#ffd9a0", "col"]],
    body: C(`vec2 L = vec2(p[1], p[2]) / 100.0, q = (uv - L) * asp(); float s = p[3] / 100.0, r = length(q) / s;
      vec3 f = c0 * (0.08 / (r + 0.02)) * 0.35;                                         // core
      f += c0 * pow(max(0.0, 1.0 - abs(q.y) * 30.0 / s), 6.0) * max(0.0, 1.0 - abs(q.x) / s) * 0.8;   // horizontal streak
      vec2 axis = (vec2(0.5) - L) * asp();
      for (int i = 1; i <= 4; i++) { float k = float(i) * 0.55; vec2 g = (uv - (L + (0.5 - L) * 2.0 * k / 2.2)) * asp();
        f += mix(c0, vec3(0.4, 0.7, 1.0), float(i) / 4.0) * smoothstep(0.05 * s * k, 0.0, length(g)) * 0.18; }
      vec4 b = texture2D(img, uv); o = vec4(b.rgb + f * p[0] / 100.0 * max(b.a, 0.0), b.a);`) },
  shadow: { cat: "color", name: "Тень", ic: "shadow", multi: "shadow", params: [["dist", "Отступ", 0, 100, 18, "", 1], ["ang", "Угол", -180, 180, 135, "°", 1], ["soft", "Мягкость", 0, 100, 30, "", 1], ["op", "Прозрачность", 0, 100, 70, "%"], ["col", "Цвет", 0, 0, "#000000", "col"]] },
  stroke: { cat: "color", name: "Обводка", ic: "stroke", params: [["w", "Толщина", 1, 40, 6, "", 1], ["soft", "Мягкость", 0, 100, 0, ""], ["col", "Цвет", 0, 0, "#ffffff", "col"]],
    body: C(`vec4 b = texture2D(img, uv); float a = 0.0, w = p[0] * res.y / 720.0;
      for (int i = 0; i < 24; i++) { float an = float(i) / 24.0 * 2.0 * PI;
        for (int j = 1; j <= 3; j++) a = max(a, texture2D(img, uv + vec2(cos(an), sin(an)) * w * float(j) / 3.0 / res).a); }
      a = mix(step(0.4, a), a, p[1] / 100.0); o = b + vec4(c0, 1.0) * a * (1.0 - b.a);`) },
  tint: { cat: "color", name: "Оттенок", ic: "drop", params: [["amt", "Сила", 0, 100, 70, "", 1], ["col", "Цвет", 0, 0, "#ff1f3d", "col"]],
    body: C(`vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4); vec3 g = c0 * lum(c) * 1.6;
      o = vec4(mix(c, clamp(g, 0.0, 1.0), p[0] / 100.0) * b.a, b.a);`) },
  gmap: { cat: "color", name: "Градиент-карта", ic: "gradient", params: [["amt", "Сила", 0, 100, 100, "", 1], ["c1", "Тени", 0, 0, "#12021c", "col"], ["c2", "Середина", 0, 0, "#ff1f3d", "col"], ["c3", "Свет", 0, 0, "#ffe9c4", "col"]],
    body: C(`vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4); float L = lum(c);
      vec3 g = L < 0.5 ? mix(c0, c1, L * 2.0) : mix(c1, c2, L * 2.0 - 1.0); o = vec4(mix(c, g, p[0] / 100.0) * b.a, b.a);`) },
  thresh: { cat: "color", name: "Порог", ic: "contrast", params: [["lvl", "Уровень", 0, 100, 50, "", 1], ["soft", "Мягкость", 0, 50, 3, ""]],
    body: C(`vec4 b = texture2D(img, uv); float L = lum(b.rgb / max(b.a, 1e-4)), l = p[0] / 100.0, s = p[1] / 100.0 + 0.001;
      o = vec4(vec3(smoothstep(l - s, l + s, L)) * b.a, b.a);`) },
  poster: { cat: "color", name: "Постеризация", ic: "poster", params: [["n", "Уровни", 2, 16, 4, "", 1]],
    body: C(`vec4 b = texture2D(img, uv); float n = floor(p[0] + 0.5) - 1.0; vec3 c = floor(b.rgb / max(b.a, 1e-4) * n + 0.5) / n; o = vec4(c * b.a, b.a);`) },
  invert: { cat: "color", name: "Инверсия", ic: "invert", params: [["amt", "Сила", 0, 100, 100, "", 1]],
    body: C(`vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4); o = vec4(mix(c, 1.0 - c, p[0] / 100.0) * b.a, b.a);`) },
  bw: { cat: "color", name: "Ч/Б", ic: "bw", params: [["amt", "Сила", 0, 100, 100, "", 1], ["con", "Контраст", 0, 200, 115, "%", 1]],
    body: C(`vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4); float L = clamp((lum(c) - 0.5) * p[1] / 100.0 + 0.5, 0.0, 1.0);
      o = vec4(mix(c, vec3(L), p[0] / 100.0) * b.a, b.a);`) },
  accent: { cat: "color", name: "Цветовой акцент", ic: "accent", params: [["hue", "Цвет", 0, 360, 0, "°", 1], ["range", "Ширина", 2, 90, 25, "°", 1], ["amt", "Сила", 0, 100, 100, ""]],
    body: C(`vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4), h = rgb2hsv(c);
      float d = abs(fract(h.x - p[0] / 360.0 + 0.5) - 0.5) * 360.0, k = smoothstep(p[1], p[1] * 0.6, d) * smoothstep(0.08, 0.2, h.y);
      o = vec4(mix(c, mix(vec3(lum(c)), c, k), p[2] / 100.0) * b.a, b.a);`) },
  huesh: { cat: "color", name: "Сдвиг тона", ic: "hue", params: [["deg", "Тон", -180, 180, 60, "°", 1], ["sat", "Насыщенность", 0, 200, 100, "%", 1], ["spd", "Перелив", 0, 360, 0, "°/с"]],
    body: C(`vec4 b = texture2D(img, uv); vec3 h = rgb2hsv(b.rgb / max(b.a, 1e-4)); h.x = fract(h.x + (p[0] + t * p[2]) / 360.0); h.y = clamp(h.y * p[1] / 100.0, 0.0, 1.0);
      o = vec4(hsv2rgb(h) * b.a, b.a);`) },
  vignette: { cat: "color", name: "Виньетка", ic: "vignette", params: [["amt", "Сила", 0, 100, 60, "", 1], ["size", "Размер", 0, 100, 45, "", 1], ["soft", "Мягкость", 1, 100, 50, ""], ["col", "Цвет", 0, 0, "#000000", "col"]],
    body: C(`vec4 b = texture2D(img, uv); vec2 q = (uv - 0.5) * vec2(1.0, res.y / res.x) * 1.4; float r = length(q) * 1.414;
      float k = smoothstep(p[1] / 100.0, p[1] / 100.0 + p[2] / 100.0 + 0.01, r) * p[0] / 100.0; o = vec4(mix(b.rgb, c0 * b.a, k), b.a);`) },

  /* ---------- Стиль ---------- */
  halftone: { cat: "style", name: "Полутон", ic: "halftone", params: [["size", "Размер точек", 2, 40, 7, "", 1], ["amt", "Сила", 0, 100, 100, "", 1], ["col", "Цвет", 0, 100, 50, "%"], ["ang", "Угол", 0, 90, 45, "°"]],
    body: C(`vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4); float L = lum(c), cs = p[0] * res.y / 720.0;
      vec2 g = rot2(uv * res, p[3] * PI / 180.0) / cs, f = fract(g) - 0.5; float r = 0.18 + 0.42 * (1.0 - L);
      float d = 1.0 - smoothstep(r - 0.08, r + 0.08, length(f)); vec3 m = mix(vec3(L), c, p[2] / 100.0) * 0.95 + 0.08;
      o = vec4(mix(c, m * (1.0 - 0.75 * d), p[1] / 100.0) * b.a, b.a);`) },
  manga: { cat: "style", name: "Манга", ic: "manga", params: [["lvl", "Порог", 0, 100, 42, "", 1], ["ink", "Линии", 0, 100, 60, "", 1], ["inv", "Негатив", 0, 1, 0, "sw"]],
    body: C(`vec4 b = texture2D(img, uv); float L = lum(b.rgb / max(b.a, 1e-4)); vec2 px = 1.0 / res;
      float e = abs(lum(texture2D(img, uv + vec2(px.x, 0)).rgb) - lum(texture2D(img, uv - vec2(px.x, 0)).rgb)) + abs(lum(texture2D(img, uv + vec2(0, px.y)).rgb) - lum(texture2D(img, uv - vec2(0, px.y)).rgb));
      float v = step(p[0] / 100.0, L) * (1.0 - smoothstep(0.1, 0.3, e * p[1] / 50.0)); if (p[2] > 0.5) v = 1.0 - v; o = vec4(vec3(v) * b.a, b.a);`) },
  contour: { cat: "style", name: "Контур", ic: "contour", params: [["amt", "Линии", 0, 100, 70, "", 1], ["glow", "Цвет", 0, 100, 55, "", 1], ["bg", "Фон", 0, 100, 100, "%"]],
    body: C(`vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4); vec2 px = 1.5 / res; float L = lum(c);
      float gx = lum(texture2D(img, uv + vec2(px.x, 0)).rgb) - lum(texture2D(img, uv - vec2(px.x, 0)).rgb), gy = lum(texture2D(img, uv + vec2(0, px.y)).rgb) - lum(texture2D(img, uv - vec2(0, px.y)).rgb);
      float e = smoothstep(0.04, 0.25, length(vec2(gx, gy)) * p[0] / 50.0); vec3 vivid = clamp((c - L) * 1.8 + L * 1.1, 0.0, 1.0);
      vec3 paper = mix(c, vec3(1.0), p[2] / 100.0); vec3 r = mix(paper, vivid, e * p[1] / 100.0 * 0.6); r = mix(r, vec3(0.05), e * (1.0 - p[1] / 200.0));
      o = vec4(r * b.a, b.a);`) },
  grain: { cat: "style", name: "Зерно", ic: "grain", params: [["amt", "Сила", 0, 100, 35, "", 1], ["size", "Размер", 1, 10, 2, "", 1], ["col", "Цветное", 0, 1, 0, "sw"]],
    body: C(`vec4 b = texture2D(img, uv); vec2 q = floor(uv * res / p[1]) + floor(t * 24.0) * 13.1; float n = hash(q) - 0.5;
      vec3 nc = p[2] > 0.5 ? vec3(hash(q + 1.7), hash(q + 3.1), hash(q + 5.3)) - 0.5 : vec3(n); o = vec4(b.rgb + nc * p[0] / 100.0 * 0.45 * b.a, b.a);`) },
  vhs: { cat: "style", name: "VHS", ic: "vhs", params: [["amt", "Сила", 0, 100, 60, "", 1], ["lines", "Помехи", 0, 100, 40, "", 1]],
    body: C(`float k = p[0] / 100.0, tt = floor(t * 30.0); float j = (noise(vec2(uv.y * 40.0, tt)) - 0.5) * 0.012 * k;
      float band = step(0.985 - p[1] / 2000.0, hash(vec2(floor(uv.y * 90.0), tt))); j += band * 0.04 * k;
      vec2 q = uv + vec2(j, 0.0); float cr = 0.004 * k;
      vec4 b = texture2D(img, q); vec3 c = vec3(texture2D(img, q + vec2(cr, 0)).r, b.g, texture2D(img, q - vec2(cr, 0)).b);
      c += (hash(uv * res + tt) - 0.5) * 0.12 * k + band * 0.25 * k; c *= 1.0 - 0.12 * k * step(0.5, fract(uv.y * res.y / 4.0));
      o = vec4(c * b.a, b.a);`) },
  chroma: { cat: "style", name: "Хроматика", ic: "rgb", params: [["amt", "Сила", 0, 100, 40, "", 1], ["rad", "От центра", 0, 1, 1, "sw", 1], ["ang", "Угол", -180, 180, 0, "°"]],
    body: C(`vec2 d = p[1] > 0.5 ? (uv - 0.5) * 0.03 : rot2(vec2(0.006, 0.0), p[2] * PI / 180.0); d *= p[0] / 50.0;
      vec4 g = texture2D(img, uv), r = texture2D(img, uv + d), bb = texture2D(img, uv - d); o = vec4(r.r, g.g, bb.b, max(g.a, max(r.a, bb.a)));`) },
  scan: { cat: "style", name: "Сканлайны", ic: "scan", params: [["amt", "Сила", 0, 100, 40, "", 1], ["n", "Частота", 50, 800, 240, "", 1], ["spd", "Бег", 0, 10, 1, ""]],
    body: C(`vec4 b = texture2D(img, uv); float s = 0.5 + 0.5 * sin((uv.y + t * p[2] * 0.05) * p[1] * PI); o = vec4(b.rgb * (1.0 - p[0] / 100.0 * 0.6 * s), b.a);`) },
  glitch: { cat: "style", name: "Глитч", ic: "glitch", params: [["amt", "Сила", 0, 100, 50, "", 1], ["spd", "Частота", 1, 30, 10, "", 1], ["blocks", "Полосы", 2, 40, 12, ""]],
    body: C(`float tt = floor(t * p[1]), k = p[0] / 100.0; float row = floor(uv.y * p[2]); float r = hash(vec2(row, tt));
      float on = step(1.0 - k * 0.6, r); vec2 q = uv + vec2((hash(vec2(row, tt + 3.0)) - 0.5) * 0.25 * k * on, 0.0);
      float cr = 0.01 * k * on + 0.003 * k; vec2 m1 = abs(mod(q + 1.0, 2.0) - 1.0); o = texture2D(img, m1); o.r = texture2D(img, abs(mod(q + vec2(cr, 0) + 1.0, 2.0) - 1.0)).r; o.b = texture2D(img, abs(mod(q - vec2(cr, 0) + 1.0, 2.0) - 1.0)).b;`) },
  oldtv: { cat: "style", name: "Старый ТВ", ic: "tv", params: [["amt", "Сила", 0, 100, 60, "", 1], ["curve", "Изгиб", 0, 100, 40, "", 1]],
    body: C(`vec2 q = uv * 2.0 - 1.0; q *= 1.0 + dot(q, q) * p[1] / 100.0 * 0.12; q = q * 0.5 + 0.5; float k = p[0] / 100.0;
      vec4 b = (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) ? vec4(0.0, 0.0, 0.0, 1.0) : texture2D(img, q);
      vec3 c = b.rgb * (1.0 - 0.3 * k * step(0.5, fract(q.y * res.y / 3.0))); c += (hash(uv * res + floor(t * 30.0)) - 0.5) * 0.15 * k;
      c *= 1.0 - k * 0.7 * smoothstep(0.4, 1.1, length(uv - 0.5) * 1.6); o = vec4(c, b.a);`) },

  /* ---------- Движение ---------- */
  wiggle: { cat: "motion", name: "Покачивание", ic: "wiggle", params: [["amt", "Сдвиг", 0, 100, 25, "", 1], ["rot", "Поворот", 0, 30, 3, "°", 1], ["freq", "Частота", 0.1, 20, 2, "", 1], ["zoom", "Зум", 0, 30, 4, "%"], ["seed", "Случай", 1, 99, 7, ""], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`float tt = t * p[2]; vec2 d = (vec2(noise(vec2(tt, p[4])), noise(vec2(tt, p[4] + 17.0))) - 0.5) * p[0] / 100.0 * 0.12;
      float a = (noise(vec2(tt, p[4] + 31.0)) - 0.5) * 2.0 * p[1] * PI / 180.0, z = 1.0 + p[3] / 100.0 * (0.5 + noise(vec2(tt * 0.8, p[4] + 47.0)) * 0.5);
      vec2 q = rot2((uv - 0.5 - d) * asp(), -a) / z / asp() + 0.5; o = tex(q);`) },
  autorot: { cat: "motion", name: "Автоповорот", ic: "rotate", params: [["spd", "Скорость", -720, 720, 90, "°/с", 1], ["zoom", "Зум", 50, 300, 100, "%"], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 q = rot2((uv - 0.5) * asp(), -t * p[0] * PI / 180.0) * 100.0 / p[1] / asp() + 0.5; o = tex(q);`) },
  pulse: { cat: "motion", name: "Пульс", ic: "pulse", params: [["amt", "Сила", 0, 50, 8, "%", 1], ["bpm", "Темп", 20, 240, 120, " bpm", 1], ["sharp", "Резкость", 0, 100, 70, ""], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`float ph = fract(t * p[1] / 60.0); float k = mix(0.5 - 0.5 * cos(ph * 2.0 * PI), exp(-ph * 9.0), p[2] / 100.0);
      o = tex((uv - 0.5) / (1.0 + p[0] / 100.0 * k) + 0.5);`) },
  shake: { cat: "motion", name: "Тряска", ic: "shake", params: [["amt", "Сила", 0, 100, 50, "", 1], ["freq", "Частота", 1, 40, 14, "", 1], ["rot", "Поворот", 0, 20, 2, "°"], ["seed", "Случай", 1, 99, 3, ""], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`float tt = t * p[1]; vec2 d = (vec2(noise(vec2(tt, p[3])), noise(vec2(tt, p[3] + 9.0))) - 0.5) * p[0] / 100.0 * 0.1;
      float a = (noise(vec2(tt, p[3] + 21.0)) - 0.5) * 2.0 * p[2] * PI / 180.0; o = tex(rot2((uv - 0.5 - d) * asp(), -a) / asp() + 0.5);`) },
  echo: { cat: "motion", name: "Эхо", ic: "echo", params: [["amt", "Сила", 0, 100, 55, "", 1], ["n", "Копии", 1, 8, 4, "", 1], ["step", "Размер", -30, 30, 8, "%", 1], ["freq", "Пульс", 0, 10, 0, ""]],
    body: C(`o = texture2D(img, uv); float s = p[2] / 100.0 * (1.0 + 0.5 * sin(t * p[3] * 2.0 * PI));
      for (int i = 1; i <= 8; i++) { if (float(i) > p[1]) break; float z = 1.0 + s * float(i); vec2 q = (uv - 0.5) / z + 0.5;
        if (q.x >= 0.0 && q.y >= 0.0 && q.x <= 1.0 && q.y <= 1.0) { vec4 e = texture2D(img, q) * p[0] / 100.0 * (1.0 - float(i) / (p[1] + 1.0)); o = o + e * (1.0 - o.a * 0.5); } }`) },
  strobe: { cat: "motion", name: "Строб", ic: "strobe", params: [["freq", "Частота", 0.5, 30, 6, " Гц", 1], ["duty", "Видно", 5, 95, 50, "%", 1], ["min", "Тень", 0, 100, 0, "%"]],
    body: C(`vec4 b = texture2D(img, uv); float on = step(fract(t * p[0]), p[1] / 100.0); o = b * mix(p[2] / 100.0, 1.0, on);`) },
  stutter: { cat: "motion", name: "Повтор кадров", ic: "stutter", hold: 1, params: [["fps", "Кадров/с", 1, 30, 8, "", 1]],
    body: C(`o = texture2D(img, uv);`) },
  /* ---- 0.21.19 (owner 2026-12-05, Alight's effect browser as the model): Размытие, Маска и ключ, Процедурные, Повтор и 3D ---- */
  gblur: { cat: "blur", name: "Размытие", ic: "blur", d: "Мягко размывает весь кадр", params: [["amt", "Сила", 0, 100, 35, "", 1], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`float R = p[0] / 100.0 * 0.06; vec4 s = vec4(0.0);
      for (int i = 0; i < 48; i++) { float fi = float(i); float r = sqrt((fi + 0.5) / 48.0) * R, a = fi * 2.39996; s += tex(uv + vec2(cos(a), sin(a)) * r / asp()); }
      o = s / 48.0;`) },
  dblur: { cat: "blur", name: "Направленное размытие", ic: "blur", d: "Смаз в одну сторону, как от быстрого движения", params: [["amt", "Сила", 0, 100, 40, "", 1], ["ang", "Угол", -180, 180, 0, "°", 1], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 d = rot2(vec2(p[0] / 100.0 * 0.15, 0.0), p[1] * PI / 180.0) / asp(); vec4 s = vec4(0.0);
      for (int i = 0; i < 32; i++) { float k = (float(i) + 0.5) / 32.0 - 0.5; s += tex(uv + d * k); }
      o = s / 32.0;`) },
  rblur: { cat: "blur", name: "Радиальное размытие", ic: "zoomblur", d: "Смаз к центру, как рывок камеры вперёд", params: [["amt", "Сила", 0, 100, 40, "", 1], ["cx", "Центр X", 0, 100, 50, "%", 1], ["cy", "Центр Y", 0, 100, 50, "%", 1], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 c = vec2(p[1], p[2]) / 100.0; vec4 s = vec4(0.0); float k = p[0] / 100.0 * 0.4;
      for (int i = 0; i < 32; i++) { float f = 1.0 - k * float(i) / 31.0; s += tex(c + (uv - c) * f); }
      o = s / 32.0;`) },
  sblur: { cat: "blur", name: "Размытие вращением", ic: "spin", d: "Смаз по кругу вокруг точки", params: [["amt", "Угол", 0, 90, 15, "°", 1], ["cx", "Центр X", 0, 100, 50, "%", 1], ["cy", "Центр Y", 0, 100, 50, "%", 1], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`vec2 c = vec2(p[1], p[2]) / 100.0, q = (uv - c) * asp(); vec4 s = vec4(0.0);
      for (int i = 0; i < 32; i++) { float a = ((float(i) + 0.5) / 32.0 - 0.5) * p[0] * PI / 180.0; s += tex(c + rot2(q, a) / asp()); }
      o = s / 32.0;`) },
  tilt: { cat: "blur", name: "Тилт-шифт", ic: "blur", d: "Резкая полоса, сверху и снизу размыто: «игрушечный» вид", params: [["amt", "Сила", 0, 100, 50, "", 1], ["pos", "Полоса", 0, 100, 50, "%", 1], ["w", "Ширина", 0, 100, 20, "%", 1], ["soft", "Мягкость", 1, 100, 30, "%"], ["edge", "Края", 0, 1, 1, "sw"]],
    body: C(`float d = abs(uv.y - p[1] / 100.0) - p[2] / 200.0; float R = smoothstep(0.0, p[3] / 100.0, d) * p[0] / 100.0 * 0.07; vec4 s = vec4(0.0);
      for (int i = 0; i < 32; i++) { float fi = float(i); float r = sqrt((fi + 0.5) / 32.0) * R, a = fi * 2.39996; s += tex(uv + vec2(cos(a), sin(a)) * r / asp()); }
      o = s / 32.0;`) },
  ckey: { cat: "key", name: "Хромакей", ic: "key", d: "Убирает зелёный (или любой) фон", params: [["tol", "Допуск", 0, 100, 22, "", 1], ["soft", "Мягкость", 0, 100, 12, "", 1], ["spill", "Без каймы", 0, 100, 60, ""], ["col", "Цвет фона", 0, 0, "#00ff00", "col"]],
    body: C(`vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4);
      vec2 kc = vec2(dot(c, vec3(-0.169, -0.331, 0.5)), dot(c, vec3(0.5, -0.419, -0.081)));
      vec2 kk = vec2(dot(c0, vec3(-0.169, -0.331, 0.5)), dot(c0, vec3(0.5, -0.419, -0.081)));
      float d = distance(kc, kk), t0 = p[0] / 100.0 * 0.5, a = smoothstep(t0, t0 + p[1] / 100.0 * 0.3 + 0.001, d);
      c = mix(c, vec3(lum(c)), p[2] / 100.0 * (1.0 - smoothstep(t0, t0 + 0.25, d)));
      o = vec4(c * b.a * a, b.a * a);`) },
  lkey: { cat: "key", name: "Яркостный ключ", ic: "key", d: "Убирает тёмное (или светлое): чёрный фон огня и вспышек", params: [["lvl", "Порог", 0, 100, 20, "", 1], ["soft", "Мягкость", 0, 100, 15, "", 1], ["inv", "Убрать светлое", 0, 1, 0, "sw", 1]],
    body: C(`vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4); float L = lum(c); if (p[2] > 0.5) L = 1.0 - L;
      float a = smoothstep(p[0] / 100.0, p[0] / 100.0 + p[1] / 100.0 + 0.001, L); o = b * a;`) },
  emask: { cat: "key", name: "Маска-овал", ic: "vignette", d: "Оставляет только овал, края мягко исчезают", params: [["w", "Ширина", 1, 150, 60, "%", 1], ["h", "Высота", 1, 150, 60, "%", 1], ["soft", "Мягкость", 0, 100, 25, "", 1], ["cx", "Центр X", 0, 100, 50, "%"], ["cy", "Центр Y", 0, 100, 50, "%"], ["inv", "Наоборот", 0, 1, 0, "sw"]],
    body: C(`vec2 q = (uv - vec2(p[3], p[4]) / 100.0) / (vec2(p[0], p[1]) / 200.0); float r = length(q);
      float a = 1.0 - smoothstep(1.0 - p[2] / 100.0, 1.0 + 0.001, r); if (p[5] > 0.5) a = 1.0 - a; o = texture2D(img, uv) * a;`) },
  lmask: { cat: "key", name: "Маска-линия", ic: "contrast", d: "Срезает кадр по линии с мягким краем: шторки, проявление", params: [["pos", "Линия", 0, 100, 50, "%", 1], ["ang", "Угол", -180, 180, 0, "°", 1], ["soft", "Мягкость", 0, 100, 10, "", 1], ["inv", "Наоборот", 0, 1, 0, "sw"]],
    body: C(`vec2 q = (uv - 0.5) * asp(); float x = rot2(q, -p[1] * PI / 180.0).x / max(asp().x, 1.0) + 0.5;
      float s = p[2] / 200.0 + 0.001, a = smoothstep(p[0] / 100.0 - s, p[0] / 100.0 + s, x); if (p[3] > 0.5) a = 1.0 - a; o = texture2D(img, uv) * a;`) },
  pnoise: { cat: "proc", name: "Дым-облака", ic: "turb", d: "Плывущие облака или дым поверх кадра", params: [["amt", "Сила", 0, 100, 50, "", 1], ["size", "Размер", 1, 100, 40, "", 1], ["spd", "Скорость", 0, 10, 1, "", 1], ["col", "Цвет", 0, 0, "#ffffff", "col"]],
    body: C(`vec4 b = texture2D(img, uv); vec2 q = uv * asp() * (12.0 - p[1] / 10.0) + vec2(t * p[2] * 0.3, -t * p[2] * 0.15); float n = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++) { n += a * noise(q); q = q * 2.03 + 17.1; a *= 0.5; }
      n = smoothstep(0.35, 0.9, n) * p[0] / 100.0; o = vec4(b.rgb * (1.0 - n) + c0 * n, b.a + (1.0 - b.a) * n);`) },
  pgrad: { cat: "proc", name: "Градиент", ic: "gradient", d: "Плавный переход двух цветов поверх кадра", params: [["amt", "Сила", 0, 100, 50, "", 1], ["ang", "Угол", -180, 180, 90, "°", 1], ["mode", "Смешение", 0, 2, 0, "list:Обычное|Экран|Умножение", 1], ["col", "Цвет 1", 0, 0, "#ff1f3d", "col"], ["col2", "Цвет 2", 0, 0, "#12021c", "col"]],
    body: C(`vec4 b = texture2D(img, uv); float x = clamp(dot((uv - 0.5) * asp(), rot2(vec2(1.0, 0.0), p[1] * PI / 180.0)) / max(asp().x, 1.0) + 0.5, 0.0, 1.0);
      vec3 g = mix(c0, c1, x), c = b.rgb / max(b.a, 1e-4), m = p[2] < 0.5 ? g : p[2] < 1.5 ? 1.0 - (1.0 - c) * (1.0 - g) : c * g;
      float k = p[0] / 100.0; o = p[2] < 0.5 ? vec4(mix(b.rgb, g, k), mix(b.a, 1.0, k)) : vec4(mix(c, m, k) * b.a, b.a);`) },
  pcheck: { cat: "proc", name: "Клетка", ic: "grid", d: "Шахматная клетка: фон, переходы, ретро", params: [["amt", "Сила", 0, 100, 35, "", 1], ["n", "Клеток", 2, 40, 8, "", 1], ["spd", "Бег", -5, 5, 0, ""], ["col", "Цвет 1", 0, 0, "#ffffff", "col"], ["col2", "Цвет 2", 0, 0, "#111111", "col"]],
    body: C(`vec4 b = texture2D(img, uv); vec2 q = uv * asp() * p[1] / asp().x + t * p[2] * 0.3; float k = mod(floor(q.x) + floor(q.y), 2.0);
      vec3 g = mix(c0, c1, k); float a = p[0] / 100.0; o = vec4(mix(b.rgb, g, a), mix(b.a, 1.0, a));`) },
  pstripe: { cat: "proc", name: "Полосы", ic: "scan", d: "Бегущие полосы поверх кадра", params: [["amt", "Сила", 0, 100, 40, "", 1], ["n", "Полос", 2, 80, 12, "", 1], ["ang", "Угол", -180, 180, 45, "°", 1], ["spd", "Бег", -10, 10, 1, "", 1], ["w", "Толщина", 5, 95, 50, "%"], ["col", "Цвет", 0, 0, "#ffffff", "col"]],
    body: C(`vec4 b = texture2D(img, uv); float x = dot((uv - 0.5) * asp(), rot2(vec2(1.0, 0.0), p[2] * PI / 180.0)) * p[1] + t * p[3];
      float k = smoothstep(0.02, 0.0, fract(x) - p[4] / 100.0) * p[0] / 100.0; o = vec4(b.rgb * (1.0 - k) + c0 * k, b.a + (1.0 - b.a) * k);`) },
  prays: { cat: "proc", name: "Лучи света", ic: "flare", d: "Лучи расходятся из точки: сияние, сила, магия", params: [["amt", "Сила", 0, 150, 70, "", 1], ["n", "Лучей", 3, 60, 18, "", 1], ["cx", "Центр X", 0, 100, 50, "%", 1], ["cy", "Центр Y", 0, 100, 40, "%", 1], ["spd", "Вращение", -5, 5, 0.5, ""], ["col", "Цвет", 0, 0, "#ffe9c4", "col"]],
    body: C(`vec4 b = texture2D(img, uv); vec2 q = (uv - vec2(p[2], p[3]) / 100.0) * asp(); float r = length(q); vec2 dr = q / max(r, 1e-4);
      float a = atan(dr.y, dr.x) + t * p[4] * 0.3, k = pow(0.5 + 0.5 * cos(a * floor(p[1] + 0.5)), 6.0) * (0.6 + 0.4 * noise(vec2(a * 3.0, t)));
      k *= exp(-r * 1.6) * p[0] / 100.0; o = vec4(b.rgb + c0 * k, b.a + (1.0 - b.a) * clamp(k, 0.0, 1.0));`) },
  psparks: { cat: "proc", name: "Искры", ic: "spark", d: "Мерцающие искры-звёздочки по кадру", params: [["amt", "Сила", 0, 150, 80, "", 1], ["n", "Плотность", 2, 60, 18, "", 1], ["size", "Размер", 1, 100, 30, "", 1], ["spd", "Мерцание", 0, 10, 3, "", 1], ["col", "Цвет", 0, 0, "#ffffff", "col"]],
    body: C(`vec4 b = texture2D(img, uv); vec2 g = uv * asp() * p[1], id = floor(g), f = fract(g) - 0.5; float h = hash(id);
      vec2 off = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.6; vec2 d = f - off; float sz = p[2] / 100.0 * 0.45 + 0.04;
      float tw = (0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * p[3] * (1.0 + h * 2.0) + h * 40.0), 2.0)) * step(0.45, h);
      float k = (sz / (length(d) + sz * 0.3) * 0.25 + max(0.0, 1.0 - abs(d.x) / sz * 6.0) * max(0.0, 1.0 - abs(d.y) / sz) * 0.6 + max(0.0, 1.0 - abs(d.y) / sz * 6.0) * max(0.0, 1.0 - abs(d.x) / sz) * 0.6);
      k = clamp(k - 0.12, 0.0, 2.0) * 2.0 * tw * p[0] / 100.0; o = vec4(b.rgb + c0 * k, b.a + (1.0 - b.a) * clamp(k, 0.0, 1.0));`) },
  prepeat: { cat: "r3d", name: "Повтор по кругу", ic: "kaleido", d: "Копии объекта по кругу, можно вращать", params: [["n", "Копий", 2, 12, 6, "", 1], ["rad", "Радиус", 0, 100, 30, "%", 1], ["sc", "Размер", 5, 100, 35, "%", 1], ["rot", "Поворот", -360, 360, 0, "°", 1], ["spd", "Вращение", -180, 180, 0, "°/с"], ["self", "Повернуть копии", 0, 1, 1, "sw"]],
    body: C(`o = vec4(0.0); float n = floor(p[0] + 0.5), R = p[1] / 100.0 * 0.5, s = p[2] / 100.0, r0 = (p[3] + t * p[4]) * PI / 180.0;
      for (int i = 0; i < 12; i++) { if (float(i) >= n) break; float a = r0 + float(i) * 2.0 * PI / n; vec2 ci = vec2(cos(a), sin(a)) * R;
        vec2 q = (uv - 0.5) * asp() - ci; if (p[5] > 0.5) q = rot2(q, -(a + PI * 0.5)); vec2 w = q / s / asp() + 0.5;
        if (w.x >= 0.0 && w.y >= 0.0 && w.x <= 1.0 && w.y <= 1.0) { vec4 e = texture2D(img, w); o = e + o * (1.0 - e.a); } }`) },
  planet: { cat: "r3d", name: "360° планета", ic: "lens", d: "Кадр сворачивается в маленькую планету", params: [["amt", "Сила", 0, 100, 100, "", 1], ["zoom", "Зум", 10, 300, 100, "%", 1], ["rot", "Поворот", -180, 180, 0, "°", 1], ["spd", "Вращение", -180, 180, 0, "°/с"]],
    body: C(`vec2 q = (uv - 0.5) * asp(); float r = length(q); vec2 dr = q / max(r, 1e-4); float a = atan(dr.x, -dr.y) + (p[2] + t * p[3]) * PI / 180.0;
      vec2 w = vec2(abs(fract(a / (2.0 * PI) + 0.5) * 2.0 - 1.0), clamp(1.0 - atan(r * 3.0 * 100.0 / p[1]) / (PI * 0.5), 0.0, 1.0));
      o = mix(texture2D(img, uv), texture2D(img, vec2(w.x, w.y)), p[0] / 100.0);`) },
  tilt3d: { cat: "r3d", name: "Наклон 3D", ic: "cube", d: "Кадр наклоняется в перспективе, как карточка", params: [["rx", "Наклон X", -80, 80, 25, "°", 1], ["ry", "Наклон Y", -80, 80, 0, "°", 1], ["zoom", "Зум", 30, 200, 100, "%"], ["edge", "Края", 0, 1, 0, "sw"]],
    body: C(`vec2 q = (uv - 0.5) * asp() * 100.0 / p[2]; float f = 1.8, ax = -p[0] * PI / 180.0, ay = -p[1] * PI / 180.0;
      vec3 C = vec3(0.0, 0.0, -f), D = vec3(q, f);   // camera and ray in the card's own space (rotated back)
      C = vec3(C.x * cos(ay) + C.z * sin(ay), C.y, -C.x * sin(ay) + C.z * cos(ay)); D = vec3(D.x * cos(ay) + D.z * sin(ay), D.y, -D.x * sin(ay) + D.z * cos(ay));
      C = vec3(C.x, C.y * cos(ax) - C.z * sin(ax), C.y * sin(ax) + C.z * cos(ax)); D = vec3(D.x, D.y * cos(ax) - D.z * sin(ax), D.y * sin(ax) + D.z * cos(ax));
      float k = -C.z / D.z; if (D.z * sign(-C.z) <= 0.0 || k <= 0.0) o = vec4(0.0); else { vec2 w = (C.xy + D.xy * k) / asp() + 0.5; o = tex(w); }`) },
  reflect: { cat: "r3d", name: "Отражение", ic: "mirror", d: "Отражение текста или объекта снизу, как на глянцевом полу", params: [["pos", "Линия", 10, 100, 75, "%", 1], ["fade", "Затухание", 1, 100, 45, "", 1], ["op", "Сила", 0, 100, 55, "", 1]],
    body: C(`float l = p[0] / 100.0; vec4 b = texture2D(img, uv);
      if (uv.y > l) { float y = 2.0 * l - uv.y; vec4 r = y >= 0.0 ? texture2D(img, vec2(uv.x, y)) : vec4(0.0); float k = p[2] / 100.0 * (1.0 - smoothstep(0.0, p[1] / 100.0, uv.y - l)); o = b + r * k * (1.0 - b.a); }
      else o = b;`) },

};
// one line «what it does» under each effect in the browser (owner: «сделай понятнее, как у Motion»)
const EFX_DESC = {"wave": "Кадр волнуется, как флаг или вода", "twirl": "Закручивает кадр воронкой вокруг точки", "bulge": "Раздувает или втягивает середину кадра", "ripple": "Круги расходятся, как по воде", "fisheye": "Кадр выгибается, как в линзе", "pixel": "Кадр распадается на крупные пиксели", "mirror": "Половина кадра отражается зеркально", "kaleido": "Узор из повторяющихся граней", "turb": "Марево и дрожь, как от жара", "tile": "Кадр повторяется плиткой", "liquid": "Кадр плавится, как жидкий хром", "glow": "Светлые места светятся ореолом", "ring": "Огненное кольцо вокруг аватара", "flare": "Блик света, как от солнца в объективе", "shadow": "Тень под объектом или текстом", "stroke": "Обводка вокруг объекта или текста", "tint": "Окрашивает кадр в один цвет", "gmap": "Тени, середина и свет в свои цвета", "thresh": "Только чёрное и белое, без серого", "poster": "Мало цветов, как на плакате", "invert": "Цвета наоборот, негатив", "bw": "Чёрно-белый кадр", "accent": "Всё серое, один цвет остаётся", "huesh": "Меняет оттенки, может переливаться", "vignette": "Края кадра темнеют", "halftone": "Точки, как в печатном комиксе", "manga": "Кадр как страница манги", "contour": "Только линии героя на белом", "grain": "Зерно плёнки", "vhs": "Старая кассета: помехи и цвет", "chroma": "Цвет расходится на краях", "scan": "Полоски экрана", "glitch": "Кадр рвётся полосами и цветом", "oldtv": "Выпуклый экран старого телевизора", "wiggle": "Кадр плавно покачивается", "autorot": "Кадр сам вращается", "pulse": "Кадр толкается в такт", "shake": "Тряска кадра", "echo": "Копии кадра расходятся от центра", "strobe": "Кадр мигает", "stutter": "Рваное движение, меньше кадров в секунду"};
for (const [k, v] of Object.entries(EFX_DESC)) if (EFFECTS[k] && !EFFECTS[k].d) EFFECTS[k].d = v;
export const EFX_CATS = [["all", "Все"], ["color", "Цвет и свет"], ["style", "Рисунок и край"], ["blur", "Размытие"], ["dist", "Искажение"], ["proc", "Процедурные"], ["r3d", "Повтор и 3D"], ["motion", "Движение"], ["key", "Маска и ключ"]];
// category cards (Alight-style browser): the effect whose preview is the card's picture
export const EFX_CAT_ART = { color: "glow", style: "halftone", blur: "rblur", dist: "twirl", proc: "prays", r3d: "prepeat", motion: "echo", key: "emask" };
export const EFX_ORDER = Object.keys(EFFECTS);

let uidN = 0;
export const efxDefaults = (id) => Object.fromEntries(EFFECTS[id].params.map((x) => [x[0], x[4]]));
export function newEfx(id) { return { uid: `${Date.now().toString(36)}${(uidN++).toString(36)}`, id, on: true, p: efxDefaults(id) }; }

/* ---------- GL ---------- */
let gl = null, cv = null, broken = false, quad = null, liteC = null;
const progs = {}, fbs = [];
function initGl() {
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  gl = cv.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, alpha: true });
  if (!gl) { broken = true; return; }
  quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
}
function texNew() {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
function target(i, w, h) {   // framebuffer i of size w x h
  let f = fbs[i];
  if (!f) { f = fbs[i] = { tex: texNew(), fb: gl.createFramebuffer(), w: 0, h: 0 }; }
  if (f.w !== w || f.h !== h) {
    gl.bindTexture(gl.TEXTURE_2D, f.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.tex, 0);
    f.w = w; f.h = h;
  }
  return f;
}
const EXTRA = {   // helper programs for the multi-pass effects
  bright: `vec4 b = texture2D(img, uv); vec3 c = b.rgb / max(b.a, 1e-4); float L = lum(c), k = smoothstep(p[0], p[0] + 0.15, L);
    vec3 s = mix(vec3(L), c, p[1]); o = vec4(mix(s, c0 * max(L, 0.4) * 1.4, p[2]) * k * b.a, b.a * k);`,
  blur: `vec2 d = vec2(p[0], p[1]) / res; o = texture2D(img, uv) * 0.2270;
    o += (texture2D(img, uv + d * 1.3846) + texture2D(img, uv - d * 1.3846)) * 0.3162; o += (texture2D(img, uv + d * 3.2308) + texture2D(img, uv - d * 3.2308)) * 0.0703;`,
  add: `vec4 b = texture2D(img, uv); vec4 g = texture2D(img2, uv); o = vec4(b.rgb + g.rgb * p[0], max(b.a, min(1.0, g.a * p[0])));`,
  under: `vec4 b = texture2D(img, uv); vec4 s = texture2D(img2, uv - vec2(p[1], p[2])); s = vec4(c0, 1.0) * s.a * p[0]; o = b + s * (1.0 - b.a);`,
  copy: `o = texture2D(img, uv);`,
  out: `o = texture2D(img, vec2(uv.x, 1.0 - uv.y));`,
};
function prog(key, body) {
  if (progs[key]) return progs[key];
  const sh = (ty, s) => { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(key + ": " + gl.getShaderInfoLog(o)); return o; };
  const fs = H + "uniform sampler2D img2;\nvoid main() { vec4 o = vec4(0.0);\n" + body + "\ngl_FragColor = o; }";
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(key + ": " + gl.getProgramInfoLog(pr));
  const U = {}; for (const n of ["img", "img2", "res", "t", "edge", "p", "c0", "c1", "c2"]) U[n] = gl.getUniformLocation(pr, n);
  return (progs[key] = { pr, U, a: gl.getAttribLocation(pr, "a") });
}
const hex = (s) => { const m = /^#?([0-9a-f]{6})$/i.exec(s || ""); const n = m ? parseInt(m[1], 16) : 0xffffff; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
function pass(P, src, dst, w, h, { p = [], t = 0, edge = 0, cols = [], src2 = null } = {}) {
  gl.useProgram(P.pr);
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null); gl.viewport(0, 0, w, h);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(P.U.img, 0);
  if (src2) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src2); gl.uniform1i(P.U.img2, 1); gl.activeTexture(gl.TEXTURE0); }
  gl.uniform2f(P.U.res, w, h); gl.uniform1f(P.U.t, t); gl.uniform1f(P.U.edge, edge);
  const pa = new Float32Array(10); p.forEach((v, i) => { pa[i] = +v || 0; }); gl.uniform1fv(P.U.p, pa);
  for (let i = 0; i < 3; i++) gl.uniform3fv(P.U["c" + i], cols[i] || [1, 1, 1]);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(P.a); gl.vertexAttribPointer(P.a, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
const holdCache = new Map();   // Повтор кадров: last output per effect instance

/**
 * Runs the stack `list` ([{uid,id,on,p}]) over `pic` (a canvas/image). get(e, key) = param value now (keys applied).
 * local = seconds into the clip (animated effects). lite = while playing (glow blurs at a lower size).
 * Returns a canvas of pic's size (shared: draw it before the next call) or pic when nothing is on.
 */
export function efxRender(pic, list, local, get, lite = false) {
  const on = (list || []).filter((e) => e.on !== false && EFFECTS[e.id]);
  if (broken || !on.length) return pic;
  try {
    if (!gl) initGl(); if (broken) return pic;
    if (lite && pic.width * pic.height > 700 * 400) {   // while playing: half size (4x fewer pixels per pass); the caller scales it back
      liteC ??= document.createElement("canvas");
      const w2 = Math.max(2, pic.width >> 1), h2 = Math.max(2, pic.height >> 1);
      if (liteC.width !== w2 || liteC.height !== h2) { liteC.width = w2; liteC.height = h2; }
      const x = liteC.getContext("2d"); x.globalCompositeOperation = "copy"; x.drawImage(pic, 0, 0, w2, h2); pic = liteC;
    }
    const w = Math.max(2, pic.width), h = Math.max(2, pic.height);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    // Повтор кадров: hold the whole result between ticks
    const st = on.find((e) => EFFECTS[e.id].hold);
    if (st) {
      const fps = Math.max(1, get(st, "fps")), tick = Math.floor(local * fps), key = st.uid, c = holdCache.get(key);
      if (c && c.tick === tick && c.cv.width === w && c.cv.height === h) return c.cv;
    }
    const src = target(0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
    let cur = 0;
    const next = () => (cur === 0 ? 1 : cur === 1 ? 0 : 0);
    for (const e of on) {
      const D = EFFECTS[e.id], vals = D.params.filter((x) => x[5] !== "col").map((x) => get(e, x[0]));
      const cols = D.params.filter((x) => x[5] === "col").map((x) => hex(e.p?.[x[0]] ?? x[4]));
      const edge = D.params.some((x) => x[0] === "edge") ? get(e, "edge") : 0;
      const A = fbs[cur], B = target(next(), w, h);
      if (D.multi === "glow") {
        const [amt, rad, thr, sat, tint] = vals, q = lite ? 4 : 2, gw = Math.max(2, w / q | 0), gh = Math.max(2, h / q | 0);
        const g1 = target(2, gw, gh), g2 = target(3, gw, gh);
        pass(prog("bright", EXTRA.bright), A.tex, g1, gw, gh, { p: [thr / 100, sat / 100, tint / 100], cols });
        const r = Math.max(0.5, rad / 20 * (2 / q) * (h / 720) * 2);
        for (let i = 0; i < 3; i++) {
          pass(prog("blur", EXTRA.blur), g1.tex, g2, gw, gh, { p: [r * (i + 1), 0] });
          pass(prog("blur", EXTRA.blur), g2.tex, g1, gw, gh, { p: [0, r * (i + 1)] });
        }
        pass(prog("add", EXTRA.add), A.tex, B, w, h, { p: [amt / 160], src2: g1.tex });
      } else if (D.multi === "shadow") {
        const [dist, ang, soft, op] = vals, q = 2, gw = Math.max(2, w / q | 0), gh = Math.max(2, h / q | 0);
        const g1 = target(2, gw, gh), g2 = target(3, gw, gh);
        pass(prog("copy", EXTRA.copy), A.tex, g1, gw, gh);
        const r = soft / 25 * (h / 720);
        if (r > 0.05) for (let i = 0; i < 2; i++) {
          pass(prog("blur", EXTRA.blur), g1.tex, g2, gw, gh, { p: [r * (i + 1), 0] });
          pass(prog("blur", EXTRA.blur), g2.tex, g1, gw, gh, { p: [0, r * (i + 1)] });
        }
        const a = ang * Math.PI / 180, d = dist / 100 * 0.08;
        pass(prog("under", EXTRA.under), A.tex, B, w, h, { p: [op / 100, Math.cos(a) * d * h / w, -Math.sin(a) * d], cols, src2: g1.tex });
      } else {
        pass(prog(e.id, D.body), A.tex, B, w, h, { p: vals, t: local, edge, cols });
      }
      cur = next();
    }
    pass(prog("out", EXTRA.out), fbs[cur].tex, null, w, h);   // to the canvas: GL rows go bottom-up, the picture was uploaded top-down
    if (st) {
      let c = holdCache.get(st.uid);
      if (!c || c.cv.width !== w || c.cv.height !== h) { const k = document.createElement("canvas"); k.width = w; k.height = h; c = { cv: k }; holdCache.set(st.uid, c); }
      const x = c.cv.getContext("2d"); x.clearRect(0, 0, w, h); x.drawImage(cv, 0, 0); c.tick = Math.floor(local * Math.max(1, get(st, "fps")));
      return c.cv;
    }
    return cv;
  } catch (err) { console.error(err); broken = true; return pic; }
}
export const isEfxCanvas = (c) => !!cv && c === cv;

/** Compiles the programs of these effect ids now (first use of a shader froze a frame on the phone). */
export function efxWarm(ids) {
  if (broken) return;
  try {
    if (!gl) initGl(); if (broken) return;
    for (const id of ids) {
      const D = EFFECTS[id]; if (!D) continue;
      if (D.multi === "glow") { prog("bright", EXTRA.bright); prog("blur", EXTRA.blur); prog("add", EXTRA.add); }
      else if (D.multi === "shadow") { prog("copy", EXTRA.copy); prog("blur", EXTRA.blur); prog("under", EXTRA.under); }
      else prog(id, D.body);
    }
    prog("copy", EXTRA.copy); prog("out", EXTRA.out);
  } catch (err) { console.error(err); }
}

/* ---------- shared by the editor and the export ---------- */
export const efxActive = (l) => !!l.efx?.some((e) => e.on !== false && EFFECTS[e.id]);
export const efxGetter = (l, local, getProp) => (e, k) => getProp(l, `e.${e.uid}.${k}`, local);
/** Эффект-полоска with the new effects (l.fx.kind "efx"): everything drawn so far goes through the stack. */
export function applyEfxLayer(ctx, l, local, getProp, bg, lite) {
  if (!efxActive(l)) return;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const o = efxRender(ctx.canvas, l.efx, local, efxGetter(l, local, getProp), lite);
  if (o === ctx.canvas) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = "none";
  ctx.globalCompositeOperation = "copy"; ctx.fillStyle = bg || "#000"; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "source-over"; ctx.drawImage(o, 0, 0, W, H); ctx.restore();
}
