#!/usr/bin/env python3
"""Pro-style edit engine (rewrite of phonk_edit.py after the tutorials in notes/).

usage: pro_edit.py plan.json out.mp4 [--preview]

What the tutorials asked for and where it lives here:
- clips prepared smooth (dead frames dropped + RIFE, tools/smooth_slowmo.py) and time-remapped with a speed curve
  ("remap": speeds at equal steps, smooth between them; or "pingpong": span for a smooth reverse);
- eased in/out transitions; "push" slides BOTH shots (no mirrored borders); motion blur comes from the real
  per-frame velocity of the camera move, not from a fixed filter;
- shakes only on chosen hits, strong then decaying (angle/frequency/magnitude with a decay);
- compositing ("comp"): character cut out, background darkened, rim light from the scene light colour,
  fog + particles behind the character;
- colour: per-clip exposure fix first, then one grade for the whole edit (S-curve, vibrance, split tone).
Plan keys as in phonk_edit.py plus: grade, fog [[t0,t1,"#hex"]], text.from (seconds into the shot).
"""
import argparse, json, math, os, subprocess, sys, hashlib
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

FONT = "/home/user/montage/fonts/Unbounded-Black.ttf"
SEG = "/home/user/montage/models/isnetis.onnx"
RED = np.array([61, 31, 255], np.float32)

ap = argparse.ArgumentParser(); ap.add_argument("plan"); ap.add_argument("out"); ap.add_argument("--preview", action="store_true")
A = ap.parse_args()
P = json.load(open(A.plan)); FPS = P.get("fps", 60); OW, OH = P.get("w", 1080), P.get("h", 1080)
SC = 0.5 if A.preview else 1.0; W, H = int(OW * SC), int(OH * SC)
CACHE = os.path.join(os.path.dirname(os.path.abspath(A.plan)), "cache"); os.makedirs(CACHE, exist_ok=True)
TOTAL = P["t1"] - P["t0"]; shots = P["shots"]
for i, s in enumerate(shots):
    s["end"] = shots[i + 1]["at"] if i + 1 < len(shots) else TOTAL; s["dur"] = s["end"] - s["at"]
clamp = lambda x: min(max(x, 0.0), 1.0)
ease_out = lambda x: 1 - (1 - clamp(x)) ** 3
ease_in = lambda x: clamp(x) ** 3
ease_io = lambda x: 4 * clamp(x) ** 3 if x < 0.5 else 1 - (-2 * clamp(x) + 2) ** 3 / 2
smooth = lambda x: clamp(x) * clamp(x) * (3 - 2 * clamp(x))

# ---------------------------------------------------------------- sources
_seg = None
def seg_mask(bgr):
    global _seg
    if _seg is None:
        import onnxruntime as ort
        _seg = ort.InferenceSession(SEG, providers=["CPUExecutionProvider"])
    x = cv2.resize(bgr[:, :, ::-1], (1024, 1024)).astype(np.float32) / 255
    return cv2.resize(_seg.run(None, {"img": x.transpose(2, 0, 1)[None]})[0][0, 0], (bgr.shape[1], bgr.shape[0]))

def probe(path):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate",
                        "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip().split(",")
    a, b = o[2].split("/"); return int(o[0]), int(o[1]), float(a) / float(b)

def src_offset(s, u):
    """source seconds after u seconds on screen (speed curve integrated)."""
    if "pingpong" in s:
        x = clamp(u / max(s["dur"], 1e-3)); p = x * 2 if x < 0.5 else 2 - x * 2; return s["pingpong"] * smooth(p)
    if "remap" in s:
        k = s["remap"]; n = 48; xs = np.linspace(0, u, n + 1)
        def sp(t):
            x = clamp(t / s["dur"]) * (len(k) - 1); i = min(int(x), len(k) - 2); f = smooth(x - i); return k[i] + (k[i + 1] - k[i]) * f
        return float(np.trapezoid([sp(t) for t in xs], xs))
    return u * s.get("speed", 1.0)

def crop_box(s, path):
    sw, sh, _ = probe(path); ch = sh; cw = sh if OW == OH else int(sh * OW / OH)
    if sw == cw: return (0, 0, cw, ch)
    if "cx" not in s:
        f = os.path.join(CACHE, hashlib.md5(f"{path}{s.get('src',0)}cx".encode()).hexdigest()[:10] + ".txt")
        if os.path.exists(f): s["cx"] = float(open(f).read())
        else:
            raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{s.get('src', 0) + 0.2:.3f}", "-i", path, "-frames:v", "1",
                                  "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
            m = seg_mask(np.frombuffer(raw, np.uint8).reshape(sh, sw, 3)); col = m.sum(0)
            s["cx"] = float((col * np.arange(sw)).sum() / (col.sum() + 1e-6) / sw) if col.sum() > sw * 5 else 0.5
            open(f, "w").write(str(s["cx"]))
    return (int(min(max(s["cx"] * sw - cw / 2, 0), sw - cw)), 0, cw, ch)

def load_shot(s):
    path = s["clip"]; start = s.get("src", 0.0)
    need = (s["pingpong"] if "pingpong" in s else src_offset(s, s["dur"] + 0.3)) + 0.15
    x, y, cw, ch = crop_box(s, path); _, _, fps = probe(path)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{start:.3f}", "-t", f"{need:.3f}", "-i", path, "-vf",
                          f"crop={cw}:{ch}:{x}:{y},scale={W}:{H}:flags=lanczos", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                         capture_output=True).stdout
    s["_fr"] = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3); s["_fps"] = fps
    lum = cv2.cvtColor(s["_fr"][len(s["_fr"]) // 2], cv2.COLOR_BGR2GRAY).mean() / 255   # exposure fix first (Noelle)
    g = float(np.clip(math.log(s.get("target", 0.40)) / math.log(min(max(lum, 0.05), 0.95)), 0.75, 1.35))
    s["_lut"] = np.clip(((np.arange(256) / 255) ** g) * 255, 0, 255).astype(np.uint8); s["_masks"] = {}

def frame_at(s, u):
    t = src_offset(s, max(u, 0.0)); i = min(int(round(t * s["_fps"])), len(s["_fr"]) - 1); return s["_fr"][i], i

def mask_for(s, i, img):
    k = i - i % s.get("mask_every", 3)
    if k not in s["_masks"]:
        f = os.path.join(CACHE, hashlib.md5(f"{s['clip']}{s.get('src',0)}{k}{W}".encode()).hexdigest()[:12] + ".png")
        if os.path.exists(f): m = cv2.imread(f, 0).astype(np.float32) / 255
        else: m = seg_mask(img); cv2.imwrite(f, (m * 255).astype(np.uint8))
        s["_masks"] = {kk: v for kk, v in s["_masks"].items() if kk >= k - 12}; s["_masks"][k] = m
    return s["_masks"][k]

# ---------------------------------------------------------------- colour (one grade for the whole edit)
GR = P.get("grade", {})
_curve = np.clip(255 * (lambda x: x + GR.get("contrast", 0.18) * (x - 0.5) * (1 - abs(2 * x - 1)) * 2)(np.arange(256) / 255), 0, 255).astype(np.uint8)
SH_T = np.array(GR.get("shadows", [18, 6, -6]), np.float32)     # BGR push in the shadows (teal/blue)
HI_T = np.array(GR.get("highlights", [-8, 2, 10]), np.float32)  # BGR push in the highlights (warm)

def vibrance(img, k):
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32); s = hsv[..., 1] / 255
    hsv[..., 1] = np.clip((s + k * s * (1 - s)) * 255, 0, 255); return cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)

def grade(img, s, u):
    lk = s.get("look", "color"); img = cv2.LUT(img, s["_lut"])
    if lk == "bw":
        g = cv2.convertScaleAbs(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), alpha=1.3, beta=-30); return cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)
    if lk == "red":
        g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
        return np.clip(g[..., None] ** 1.15 * RED * 1.25 + (g[..., None] ** 4) * 160, 0, 255).astype(np.uint8)
    img = cv2.LUT(img, _curve); img = vibrance(img, GR.get("vibrance", 0.35))
    f = img.astype(np.float32); l = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)[..., None] / 255
    f += SH_T * (1 - l) ** 2 + HI_T * l ** 2
    return np.clip(f, 0, 255).astype(np.uint8)

# ---------------------------------------------------------------- atmosphere (fog + particles)
rng = np.random.default_rng(11)
def _noise(h, w, oct=5):
    acc = np.zeros((h, w), np.float32)
    for o in range(oct):
        n = rng.random((max(2, h >> (oct - o)), max(2, w >> (oct - o)))).astype(np.float32)
        acc += cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC) * (0.5 ** o)
    acc = (acc - acc.min()) / (acc.max() - acc.min()); return np.clip((acc - 0.35) * 1.8, 0, 1)
FOGTEX = _noise(H * 2, W * 2)
PART = [(rng.random(), rng.random(), rng.uniform(0.6, 2.2), rng.uniform(0.02, 0.08), rng.uniform(0, 6.28)) for _ in range(70)]
def hexbgr(h): h = h.lstrip("#"); return np.array([int(h[4:6], 16), int(h[2:4], 16), int(h[0:2], 16)], np.float32)

def atmosphere(T):
    for a, b, col in P.get("fog", []):
        if a <= T < b:
            ox = int((T * 40 * SC) % W); oy = int((T * 12 * SC) % H)
            fog = FOGTEX[oy:oy + H, ox:ox + W][..., None] * hexbgr(col) * 0.55
            part = np.zeros((H, W), np.float32)
            for px, py, sz, sp, ph in PART:
                x = int(((px + 0.02 * math.sin(T * 1.3 + ph)) % 1) * W); y = int(((py - T * sp) % 1) * H)
                cv2.circle(part, (x, y), max(1, int(sz * SC * 1.5)), 1.0, -1)
            part = cv2.GaussianBlur(part, (0, 0), 1.5 * SC)[..., None] * (hexbgr(col) * 0.6 + 120)
            return fog + part
    return None

# ---------------------------------------------------------------- layers
def comp(img, s, i, T, src):
    """cut-out compositing: dark background + fog behind, rim light on the character."""
    m = mask_for(s, i, src); mm = cv2.GaussianBlur(m, (0, 0), 1.0)[..., None]
    col = hexbgr(s.get("rim", "#9fd8ff"))
    bg = img.astype(np.float32) * 0.62
    at = atmosphere(T)
    if at is not None: bg = 255 - (255 - bg) * (255 - np.clip(at, 0, 255)) / 255
    rim = np.clip(cv2.GaussianBlur(m, (0, 0), 5 * SC) - m, 0, 1)[..., None] * 2.0
    inner = np.clip(m - cv2.GaussianBlur(m, (0, 0), 3 * SC), 0, 1)[..., None] * 1.6   # light wrap on the edge
    f = bg * (1 - mm) + img.astype(np.float32) * mm + rim * col + inner * col * 0.6
    return np.clip(f, 0, 255).astype(np.uint8), m

_txt = {}
def text_layer(t):
    key = json.dumps(t, sort_keys=True)
    if key not in _txt:
        size = int(t.get("size", 260) * SC); lines = t["s"].split("\n"); im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        while True:
            font = ImageFont.truetype(t.get("font", FONT), size)
            if max(d.textbbox((0, 0), l, font=font)[2] for l in lines) <= 0.86 * W or size < 20: break
            size = int(size * 0.95)
        y = H * t.get("y", 0.45) - len(lines) * size * 1.05 / 2
        for l in lines:
            bb = d.textbbox((0, 0), l, font=font); d.text(((W - bb[2]) / 2 - bb[0], y), l, font=font, fill=t.get("color", "#ffffff")); y += size * 1.05
        a = np.array(im).astype(np.float32); al = a[..., 3] / 255
        _txt[key] = (a[..., :3][..., ::-1], al, cv2.GaussianBlur(al, (0, 0), 16 * SC))
    return _txt[key]

def draw_text(img, t, u, m):
    u = u - t.get("from", 0.0)
    if u < 0: return img
    rgb, al, gl = text_layer(t); k = ease_out(u / 0.18); z = 1.35 - 0.35 * k
    M = cv2.getRotationMatrix2D((W / 2, H * t.get("y", 0.45)), 0, z)
    rgb = cv2.warpAffine(rgb, M, (W, H)); al = cv2.warpAffine(al, M, (W, H))[..., None] * k; gl = cv2.warpAffine(gl, M, (W, H))[..., None] * k
    f = img.astype(np.float32) + gl * hexbgr(t.get("glow", "#ff1f3d")) * 1.1; f = f * (1 - al) + rgb * al
    if m is not None and t.get("behind"): mm = m[..., None]; f = f * (1 - mm) + img.astype(np.float32) * mm
    return np.clip(f, 0, 255).astype(np.uint8)

_floor = {}
def floor_text(img, f, u):
    key = json.dumps(f, sort_keys=True)
    if key not in _floor:
        tw, th = 2000, 360; im = Image.new("RGBA", (tw, th), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        font = ImageFont.truetype(FONT, 250); bb = d.textbbox((0, 0), f["s"], font=font)
        d.text(((tw - bb[2]) / 2 - bb[0], (th - bb[3]) / 2 - bb[1]), f["s"], font=font, fill=f.get("color", "#ff6f80"))
        a = np.array(im).astype(np.float32); q = np.float32([[W * .2, H * .70], [W * .8, H * .70], [-W * .08, H * .97], [W * 1.08, H * .97]])
        M = cv2.getPerspectiveTransform(np.float32([[0, 0], [tw, 0], [0, th], [tw, th]]), q)
        wt = cv2.warpPerspective(a, M, (W, H)); _floor[key] = (wt[..., :3][..., ::-1], wt[..., 3] / 255)
    rgb, al = _floor[key]; k = ease_out(u / 0.35) * f.get("alpha", 0.9)
    glow = cv2.GaussianBlur(al, (0, 0), 12 * SC)[..., None]
    o = img.astype(np.float32) + glow * k * np.array([80, 60, 255], np.float32) * 0.8
    o = o * (1 - al[..., None] * k) + rgb * al[..., None] * k; return np.clip(o, 0, 255).astype(np.uint8)

_panels = None
def panels():
    global _panels
    if _panels is None: _panels = [cv2.resize(cv2.imread(f), (W, H)) for f in P.get("manga", [])]
    return _panels
def zoomed(img, z): return cv2.warpAffine(img, cv2.getRotationMatrix2D((W / 2, H / 2), 0, z), (W, H), borderMode=cv2.BORDER_REFLECT)

def manga_bg(img, m, T):
    ps = panels(); k = int(T / 0.1); bg = zoomed(ps[k % len(ps)], 1 + 0.30 * ease_out((T - k * 0.1) / 0.1)).astype(np.float32)
    mm = cv2.GaussianBlur(m, (0, 0), 1.0)[..., None]; rim = np.clip(cv2.GaussianBlur(m, (0, 0), 7 * SC) - m, 0, 1)[..., None] * 2.2
    return np.clip(bg * (1 - mm) + img.astype(np.float32) * mm + rim * 255, 0, 255).astype(np.uint8)

def eye_flicker(img, e, T):
    ps = panels(); p = zoomed(ps[(int(T / 0.1) * 5 + 3) % len(ps)], 1.6).astype(np.float32) * np.array([1.0, 0.95, 0.65], np.float32)
    cx, cy, r = int(e.get("cx", .5) * W), int(e.get("cy", .5) * H), int(e.get("r", .075) * W)
    mk = np.zeros((H, W), np.float32); cv2.circle(mk, (cx, cy), r, 1.0, -1); mk = cv2.GaussianBlur(mk, (0, 0), r * .15)[..., None]
    return np.clip(img * (1 - mk * .85) + p * mk * .85, 0, 255).astype(np.uint8)

def draw_counter(img, T):
    c = P["counter"]
    if not (c["t0"] <= T < c["t1"]): return img
    keys = c["keys"]; v = keys[-1][1]
    for (ta, va), (tb, vb) in zip(keys, keys[1:]):
        if ta <= T < tb: v = va + (vb - va) * ease_out((T - ta) / (tb - ta)); break
    v = int(min(max(v, 1), 99)); x0, y0, bw, bh = int(W * .64), int(H * .055), int(W * .31), max(4, int(H * .012))
    f = img.astype(np.float32); bar = np.zeros((H, W), np.float32)
    cv2.rectangle(bar, (x0, y0), (x0 + bw, y0 + bh), 0.35, -1); cv2.rectangle(bar, (x0, y0), (x0 + int(bw * v / 99), y0 + bh), 1.0, -1)
    glow = cv2.GaussianBlur(bar, (0, 0), 8 * SC)[..., None]
    f = f + glow * RED * 0.9; f = np.where(bar[..., None] > 0.9, RED + 40, np.where(bar[..., None] > 0.3, f * 0.6 + 90, f))
    im = Image.fromarray(cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2RGB)); d = ImageDraw.Draw(im)
    font = ImageFont.truetype(FONT, int(H * .045)); txt = f"{v:02d}"; bb = d.textbbox((0, 0), txt, font=font)
    d.text((x0 + bw - bb[2], y0 + bh + int(10 * SC)), txt, font=font, fill=(255, 255, 255))
    return cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)

# ---------------------------------------------------------------- camera
TIN, TOUT = 0.2, 0.14
SHK = [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)) for _ in range(4096)]

def cam(i, T, n):
    """camera of shot i at time T: zoom, rotation, offset (px at 1080), from eased keyframes + decaying shakes."""
    s = shots[i]; u = T - s["at"]; z = 1.04 + s.get("push", 0.06) * smooth(u / max(s["dur"], .01)); rot = dx = dy = 0.0
    tin = s.get("tin", "cut"); d = s.get("dir", 1)
    if u < TIN:
        e = 1 - ease_out(u / TIN)
        if tin == "punch": z *= 1 + 0.30 * e
        elif tin == "zoom": z *= 1 + 0.9 * e
        elif tin == "spin": rot = d * 40 * e; z *= 1 + 0.35 * e
    nx = shots[i + 1] if i + 1 < len(shots) else None
    if nx is not None and s["end"] - T < TOUT:
        e = ease_in(1 - (s["end"] - T) / TOUT); nt = nx.get("tin", "cut"); nd = nx.get("dir", 1)
        if nt == "zoom": z *= 1 + 0.8 * e
        elif nt == "spin": rot = -nd * 40 * e; z *= 1 + 0.3 * e
    for h in P.get("hits", []):          # strong on the hit, near zero ~0.3 s later (Wizzy)
        if 0 <= T - h < 0.4:
            a = math.exp(-(T - h) / 0.09); r = SHK[n % 4096]; dx += r[0] * 40 * a; dy += r[1] * 40 * a; rot += r[2] * 2.5 * a; z *= 1 + .06 * a
    for h in P.get("soft", []):
        if 0 <= T - h < 0.25:
            a = math.exp(-(T - h) / 0.06); r = SHK[(n * 7) % 4096]; dx += r[0] * 12 * a; dy += r[1] * 12 * a
    return z, rot, dx, dy

def place(img, z, rot, dx, dy, border=cv2.BORDER_REFLECT):
    z = max(z, 1.0 + abs(rot) / 55 + (abs(dx) + abs(dy)) / OW * 1.2)   # always cover the frame: no mirrored edges
    M = cv2.getRotationMatrix2D((W / 2, H / 2), rot, z); M[0, 2] += dx * SC; M[1, 2] += dy * SC
    return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=border)

def motion_blur(img, v):
    """blur from the real camera velocity between frames (zoom and pan), like the tutorials' motion blur."""
    dz, drot, ddx, ddy = v
    if abs(dz) > 0.004:
        k = min(abs(dz) * 6, 1.2); acc = img.astype(np.float32); n = 6
        for j in range(1, n):
            acc += cv2.warpAffine(img, cv2.getRotationMatrix2D((W / 2, H / 2), drot * j / n, 1 + 0.18 * k * j / n * np.sign(dz)), (W, H), borderMode=cv2.BORDER_REFLECT)
        img = (acc / n).astype(np.uint8)
    L = int(min(abs(ddx) * 0.9, 220) * SC); Lv = int(min(abs(ddy) * 0.9, 220) * SC)
    if L > 2: img = cv2.blur(img, (L, 1))
    if Lv > 2: img = cv2.blur(img, (1, Lv))
    return img

# ---------------------------------------------------------------- frame
def shot_image(i, T, n):
    s = shots[i]; u = T - s["at"]; src, fi = frame_at(s, u); img = grade(src, s, u); m = None
    if s.get("comp"): img, m = comp(img, s, fi, T, src)
    if s.get("mangabg"): m = mask_for(s, fi, src); img = manga_bg(img, m, T)
    if "eye" in s: img = eye_flicker(img, s["eye"], T)
    if "floor" in s: img = floor_text(img, s["floor"], u)
    if "text" in s:
        if s["text"].get("behind") and m is None: m = mask_for(s, fi, src)
        img = draw_text(img, s["text"], u, m)
    if s.get("glow"):
        small = cv2.resize(img, (W // 4, H // 4)); hi = np.clip(small.astype(np.float32) - 160, 0, 255) * 2.4
        img = np.clip(img.astype(np.float32) + cv2.resize(cv2.GaussianBlur(hi, (0, 0), 6), (W, H)) * s["glow"], 0, 255).astype(np.uint8)
    return img

def render(T, n):
    i = max(k for k in range(len(shots)) if shots[k]["at"] <= T + 1e-6); s = shots[i]
    z, rot, dx, dy = cam(i, T, n); z0, r0, x0, y0 = cam(i, max(T - 1 / FPS, s["at"]), n - 1)
    if "eye" in s: e = ease_in((T - s["at"]) / s["dur"]); z *= 1 + s["eye"].get("zoom", 9) * e; z0 *= 1 + s["eye"].get("zoom", 9) * ease_in((T - 1 / FPS - s["at"]) / s["dur"])
    # push transition: both shots slide together (dir 1 = new shot enters from the right)
    for j, sh in ((i, s), (i + 1, shots[i + 1] if i + 1 < len(shots) else None)):
        if sh is not None and sh.get("tin") == "push" and abs(T - sh["at"]) < TOUT:
            e = ease_io((T - sh["at"] + TOUT) / (2 * TOUT)); d = sh.get("dir", 1); a, b = j - 1, j
            ia = place(shot_image(a, min(T, shots[b]["at"] - 1e-3), n), 1.04, 0, -d * OW * e, 0, cv2.BORDER_CONSTANT)
            ib = place(shot_image(b, max(T, shots[b]["at"]), n), 1.04, 0, d * OW * (1 - e), 0, cv2.BORDER_CONSTANT)
            out = np.maximum(ia, ib); sp = abs(ease_io((T - sh["at"] + TOUT) / (2 * TOUT)) - ease_io((T - 1 / FPS - sh["at"] + TOUT) / (2 * TOUT))) * OW
            return post(motion_blur(out, (0, 0, sp, 0)), T, i)
    out = place(shot_image(i, T, n), z, rot, dx, dy)
    out = motion_blur(out, (z - z0, rot - r0, dx - x0, dy - y0))
    return post(out, T, i)

def post(out, T, i):
    s = shots[i]; fl = 0.0
    if s.get("tin") == "flash" and T - s["at"] < 0.25: fl = (1 - (T - s["at"]) / 0.25) ** 2
    if "eye" in s and s["end"] - T < 0.12: fl = max(fl, 1 - (s["end"] - T) / 0.12)
    for h in P.get("hits", []):
        if 0 <= T - h < 0.3: fl = max(fl, 0.75 * math.exp(-(T - h) / 0.05))
    if any(0 <= T - r < 2.0 / FPS for r in P.get("red", [])):
        g = cv2.cvtColor(out, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255; out = np.clip(g[..., None] * RED * 1.4, 0, 255).astype(np.uint8)
    if "counter" in P: out = draw_counter(out, T)
    if fl > 0.02: out = np.clip(out.astype(np.float32) + 255 * fl, 0, 255).astype(np.uint8)
    if T < 0.3: out = (out.astype(np.float32) * (T / 0.3)).astype(np.uint8)
    if TOTAL - T < 0.6: out = (out.astype(np.float32) * max((TOTAL - T) / 0.6, 0)).astype(np.uint8)
    return out

VIG = None
def finish(img):
    global VIG
    if VIG is None:
        yy, xx = np.mgrid[0:H, 0:W]; r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
        VIG = (1 - 0.3 * np.clip(r - 0.6, 0, 1) ** 1.5)[..., None].astype(np.float32)
    g = cv2.resize(rng.normal(0, 3.2, (H // 2, W // 2)).astype(np.float32), (W, H))[..., None]
    return np.clip(img.astype(np.float32) * VIG + g, 0, 255).astype(np.uint8)

tmpv = A.out + ".video.mp4"
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                        "-c:v", "libx264", "-crf", "24" if A.preview else "19", "-preset", "medium", "-pix_fmt", "yuv420p", tmpv], stdin=subprocess.PIPE)
N = int(round(TOTAL * FPS)); loaded = set()
for n in range(N):
    T = n / FPS; i = max(k for k in range(len(shots)) if shots[k]["at"] <= T + 1e-6)
    for k in (i - 1, i, i + 1):
        if 0 <= k < len(shots) and k not in loaded: load_shot(shots[k]); loaded.add(k)
    for k in list(loaded):
        if k < i - 1: shots[k].pop("_fr", None); shots[k]["_masks"] = {}; loaded.discard(k)
    enc.stdin.write(finish(render(T, n)).tobytes())
    if n % 120 == 0: print(f"\r{n}/{N}", end="", file=sys.stderr, flush=True)
enc.stdin.close(); enc.wait(); print(file=sys.stderr)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmpv, "-ss", str(P["t0"]), "-t", f"{TOTAL:.3f}", "-i", P["track"], "-map", "0:v", "-map", "1:a",
                "-c:v", "copy", "-af", f"afade=t=in:d=0.08,afade=t=out:st={TOTAL - 0.7:.3f}:d=0.7,loudnorm=I=-14:TP=-1:LRA=9",
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-shortest", A.out], check=True)
os.remove(tmpv); print("done", A.out)
