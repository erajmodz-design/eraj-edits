/* Own colour engine (WebGL) for Настроить: the settings a canvas CSS filter cannot do (CapCut-like list).
 * One shared GL canvas; applyGL() runs the shader on a picture and returns that canvas to drawImage() at once.
 * Works the same in the preview and in the export (OffscreenCanvas). Values are -100..100 (or 0..100). */

export const GL_KEYS = ["vibrance", "sharpen", "clarity", "highlights", "shadows", "whites", "blacks", "temp", "tint", "fade", "vignette", "grain"];
export const needsGL = (a) => !!a && GL_KEYS.some((k) => a[k]);

const VS = `attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 uv; uniform sampler2D tx; uniform vec2 px;
uniform float vib, shp, clr, hi, sh, wh, bl, tmp, tnt, fad, vig, grn, seed;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  vec4 s = texture2D(tx, uv);
  vec3 c = s.rgb;
  if (shp != 0.0) {
    vec3 b = (texture2D(tx, uv + vec2(px.x, 0.0)).rgb + texture2D(tx, uv - vec2(px.x, 0.0)).rgb
            + texture2D(tx, uv + vec2(0.0, px.y)).rgb + texture2D(tx, uv - vec2(0.0, px.y)).rgb) * 0.25;
    c += (c - b) * shp * 2.0;
  }
  if (clr != 0.0) {
    vec2 r = px * 7.0;
    vec3 b = (texture2D(tx, uv + vec2(r.x, 0.0)).rgb + texture2D(tx, uv - vec2(r.x, 0.0)).rgb + texture2D(tx, uv + vec2(0.0, r.y)).rgb
            + texture2D(tx, uv - vec2(0.0, r.y)).rgb + texture2D(tx, uv + r).rgb + texture2D(tx, uv - r).rgb
            + texture2D(tx, uv + vec2(r.x, -r.y)).rgb + texture2D(tx, uv + vec2(-r.x, r.y)).rgb) * 0.125;
    float L = lum(c);
    c += (c - b) * clr * (1.0 - abs(L - 0.5) * 1.6);
  }
  float L = lum(c);
  float wHi = smoothstep(0.45, 1.0, L), wSh = 1.0 - smoothstep(0.0, 0.55, L);
  c += hi * 0.28 * wHi;
  c += sh * 0.28 * wSh;
  c = mix(c, c * (1.0 + wh * 0.35), smoothstep(0.55, 1.0, L));
  c += bl * 0.14 * (1.0 - smoothstep(0.0, 0.4, L));
  c.r += tmp * 0.10; c.b -= tmp * 0.10;
  c.g -= tnt * 0.08; c.r += tnt * 0.03; c.b += tnt * 0.03;
  if (vib != 0.0) {
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float k = vib * (1.0 - (mx - mn)) * 1.2;
    c = mix(vec3(lum(c)), c, 1.0 + k);
  }
  if (fad != 0.0) c = c * (1.0 - fad * 0.32) + fad * 0.13;
  if (vig != 0.0) { float d = distance(uv, vec2(0.5)) * 1.414; c *= 1.0 - vig * 0.8 * smoothstep(0.5, 1.15, d); }
  if (grn != 0.0) { float n = fract(sin(dot(uv * 1000.0 + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; c += n * grn * 0.22; }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), s.a);
}`;

let gl = null, cv = null, prog = null, U = {}, broken = false;

function init() {
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  gl = cv.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { broken = true; return; }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  for (const n of ["px", "vib", "shp", "clr", "hi", "sh", "wh", "bl", "tmp", "tnt", "fad", "vig", "grn", "seed"]) U[n] = gl.getUniformLocation(prog, n);
}

/** Runs the colour shader on `src` (image, video, canvas) at w×h; returns the GL canvas, or null if WebGL is missing. */
export function applyGL(src, w, h, a, seed = 0) {
  if (broken) return null;
  try {
    if (!gl) init();
    if (broken) return null;
    w = Math.max(1, Math.min(2048, Math.round(w))); h = Math.max(1, Math.min(2048, Math.round(h)));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const v = (k) => (a[k] || 0) / 100;
    gl.uniform2f(U.px, 1 / w, 1 / h);
    gl.uniform1f(U.vib, v("vibrance")); gl.uniform1f(U.shp, v("sharpen")); gl.uniform1f(U.clr, v("clarity"));
    gl.uniform1f(U.hi, v("highlights")); gl.uniform1f(U.sh, v("shadows")); gl.uniform1f(U.wh, v("whites")); gl.uniform1f(U.bl, v("blacks"));
    gl.uniform1f(U.tmp, v("temp")); gl.uniform1f(U.tnt, v("tint")); gl.uniform1f(U.fad, v("fade"));
    gl.uniform1f(U.vig, v("vignette")); gl.uniform1f(U.grn, v("grain")); gl.uniform1f(U.seed, seed % 97);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return cv;
  } catch (err) { console.error(err); broken = true; return null; }
}
