/* Кадры-вспышки на стыках (owner 2026-12-04, from 4 reference reels: Sukuna/JJK edits): for 1-3 frames around a cut
   the picture becomes manga ink (black/white, no greys), glowing line art on white, comic halftone dots, or a negative.
   One WebGL pass, its own small context (the blur one keeps its program). Returns a canvas the size of the input.
   mode: 1 manga, 2 manga inverted, 3 contour on white, 4 halftone, 5 negative, 6 cyan negative with thin white strokes,
   7 white edges on black (Find Edges + threshold). amt 0-1 = mix with the original. */

const VS = `attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 uv; uniform sampler2D img; uniform float mode, amt, cell, seed; uniform vec2 px;
float h1(float n) { return fract(sin(n * 12.9898 + seed * 78.233) * 43758.5453); }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec4 tap(vec2 p) { return texture2D(img, clamp(p, 0.0, 1.0)); }
float edge(float r) {
  vec2 d = px * r;
  float tl = lum(tap(uv + vec2(-d.x, -d.y)).rgb), t = lum(tap(uv + vec2(0.0, -d.y)).rgb), tr = lum(tap(uv + vec2(d.x, -d.y)).rgb);
  float l = lum(tap(uv + vec2(-d.x, 0.0)).rgb), r2 = lum(tap(uv + vec2(d.x, 0.0)).rgb);
  float bl = lum(tap(uv + vec2(-d.x, d.y)).rgb), b = lum(tap(uv + vec2(0.0, d.y)).rgb), br = lum(tap(uv + vec2(d.x, d.y)).rgb);
  float gx = -tl - 2.0 * l - bl + tr + 2.0 * r2 + br, gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
  return length(vec2(gx, gy));
}
void main() {
  vec4 src = tap(uv);
  vec3 c = src.rgb, o = c;
  float L = lum(c);
  if (mode < 1.5) o = vec3(step(0.42, L));                                     // manga: ink or paper
  else if (mode < 2.5) o = vec3(1.0 - step(0.42, L));                          // manga, inverted
  else if (mode < 3.5) {                                                       // line art on white, glowing in the frame's colour
    float e1 = smoothstep(0.18, 0.55, edge(1.0)), e2 = smoothstep(0.12, 0.6, edge(3.0));
    vec3 vivid = clamp((c - L) * 1.8 + L * 1.1, 0.0, 1.0);
    o = mix(vec3(1.0), vivid, e2 * 0.55);
    o = mix(o, vec3(0.05), e1);
  } else if (mode < 4.5) {                                                     // print screentone (reels: fine black dots over a muted frame)
    vec2 g = gl_FragCoord.xy / cell; g = vec2(g.x + g.y, g.y - g.x) * 0.7071;
    vec2 f = fract(g) - 0.5;
    vec3 m = mix(vec3(L), c, 0.5) * 0.95 + 0.08;                               // colour kept but muted, like newsprint
    float r = 0.18 + 0.42 * (1.0 - L);                                          // dots everywhere, bigger in the shadows
    float dot1 = 1.0 - smoothstep(r - 0.08, r + 0.08, length(f));
    o = m * (1.0 - 0.7 * dot1);
  } else if (mode < 5.5) o = 1.0 - c;                                          // negative
  else if (mode < 6.5) {                                                       // Циан-удар: 1-RGB pushed to cyan + thin white strokes
    vec3 n = 1.0 - c; float nl = lum(n);
    o = clamp(vec3(nl * 0.25, nl * 1.05 + 0.04, nl * 1.15 + 0.08) * 1.1 + (n - nl) * 0.35, 0.0, 1.0);
    float row = floor(gl_FragCoord.y / max(1.0, cell * 0.22));                 // 1-2 px rows
    float on = step(0.955, h1(row)), x0 = h1(row + 7.1), len = 0.15 + 0.6 * h1(row + 3.3);
    float xu = gl_FragCoord.x * px.x, inside = step(x0 - len * 0.5, xu) * step(xu, x0 + len * 0.5);
    o = mix(o, vec3(1.0), on * inside);
  } else {                                                                     // Контур-удар: white lines on black
    float e = smoothstep(0.22, 0.5, edge(1.0)) + 0.6 * smoothstep(0.3, 0.7, edge(2.5));
    o = vec3(clamp(e, 0.0, 1.0));
  }
  gl_FragColor = vec4(mix(c, o, amt) * src.a, src.a);
}`;

let gl = null, cv = null, U = {}, broken = false;
function init() {
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  gl = cv.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { broken = true; return; }
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.uniform1i(gl.getUniformLocation(prog, "img"), 0);
  for (const n of ["mode", "amt", "cell", "seed", "px"]) U[n] = gl.getUniformLocation(prog, n);
}

export const isStyleCanvas = (c) => !!cv && c === cv;

/** pic: a canvas/image. Returns the styled canvas (shared, same size as pic) or pic when off/unsupported. */
export function styleRender(pic, mode, amt = 1, seed = 0) {
  if (broken || !mode || amt < 0.01) return pic;
  try {
    if (!gl) init();
    if (broken) return pic;
    const w = Math.max(2, pic.width), h = Math.max(2, pic.height);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
    gl.uniform1f(U.mode, mode); gl.uniform1f(U.amt, Math.min(1, amt));
    gl.uniform1f(U.cell, Math.max(3, Math.round(Math.min(w, h) / 110)));   // ~110 fine dots across the short side, any size
    gl.uniform2f(U.px, 1 / w, 1 / h); gl.uniform1f(U.seed, seed % 97);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return cv;
  } catch (err) { console.error(err); broken = true; return pic; }
}
