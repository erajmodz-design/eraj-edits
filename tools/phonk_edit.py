#!/usr/bin/env python3
"""Frame-by-frame energetic edit engine (square or vertical) driven by a plan JSON.

usage: phonk_edit.py plan.json out.mp4 [--preview]   (--preview: 540px, fast, no masks cache rebuild)

plan = {
 "src": source video, "track": mp3, "t0": music start, "t1": music end, "fps": 30, "w": 1080, "h": 1080,
 "hits": [rel times]  -> white flash + decaying shake + RGB split,  "red": [rel times] -> 2 red mono frames,
 "shots": [{ "at": rel start, "src": source start (s) | "clip": prepared clip path (src = start in it),
             "speed": 1.0 | "ramp": [from, to],  "cx": 0..1 crop centre (auto from the character mask if absent),
             "tin": "cut|punch|zoom|whip|spin|flash", "dir": 1|-1, "look": "bw|color|red|flick", "glow": 0..1,
             "echo": true, "text": {"s": "GOJO", "size": 300, "y": 0.45, "behind": true, "color": "#ff1f3d"} }]
}
Shot i ends where shot i+1 starts. The outgoing half of a zoom/whip/spin transition is drawn on the end of the
previous shot. Ideas from notes/: eased in/out moves, decaying shakes, per-shot exposure fix, text behind subject.
"""
import argparse, json, math, os, subprocess, sys, hashlib
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

FONT = "/home/user/montage/fonts/Unbounded-Black.ttf"
SEG = "/home/user/montage/models/isnetis.onnx"
RED = np.array([61, 31, 255], np.float32)  # #ff1f3d in BGR

ap = argparse.ArgumentParser(); ap.add_argument("plan"); ap.add_argument("out"); ap.add_argument("--preview", action="store_true")
A = ap.parse_args()
P = json.load(open(A.plan)); FPS = P.get("fps", 30); OW, OH = P.get("w", 1080), P.get("h", 1080)
SC = 0.5 if A.preview else 1.0; W, H = int(OW * SC), int(OH * SC)
CACHE = os.path.join(os.path.dirname(os.path.abspath(A.plan)), "cache"); os.makedirs(CACHE, exist_ok=True)
TOTAL = P["t1"] - P["t0"]; shots = P["shots"]
for i, s in enumerate(shots):
    s["end"] = shots[i + 1]["at"] if i + 1 < len(shots) else TOTAL
    s["dur"] = s["end"] - s["at"]

ease_out = lambda x: 1 - (1 - min(max(x, 0), 1)) ** 3
ease_in = lambda x: min(max(x, 0), 1) ** 3

_seg = None
def seg_mask(bgr):
    global _seg
    if _seg is None:
        import onnxruntime as ort
        _seg = ort.InferenceSession(SEG, providers=["CPUExecutionProvider"])
    x = cv2.resize(bgr[:, :, ::-1], (1024, 1024)).astype(np.float32) / 255
    m = _seg.run(None, {"img": x.transpose(2, 0, 1)[None]})[0][0, 0]
    return cv2.resize(m, (bgr.shape[1], bgr.shape[0]))

def probe(path):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate",
                        "-of", "csv=p=0", path], capture_output=True, text=True).stdout.strip().split(",")
    a, b = o[2].split("/"); return int(o[0]), int(o[1]), float(a) / float(b)

def decode(path, start, dur, crop=None):
    sw, sh, fps = probe(path)
    vf = [f"crop={crop[2]}:{crop[3]}:{crop[0]}:{crop[1]}"] if crop else []
    vf.append(f"scale={W}:{H}:flags=lanczos")
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", path, "-vf", ",".join(vf),
                          "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3), fps

def src_offset(s, u):
    """seconds into the source after u seconds of screen time (speed ramp integrated)."""
    if "ramp" in s:
        a, b = s["ramp"]; n = 40; xs = np.linspace(0, u, n + 1)
        sp = a + (b - a) * np.array([ease_out(x / s["dur"]) for x in xs]); return float(np.trapezoid(sp, xs))
    if "pingpong" in s:  # forward then back over `span` source seconds, eased (smooth reverse)
        x = min(max(u / max(s["dur"], 1e-3), 0), 1); p = x * 2 if x < 0.5 else 2 - x * 2
        return s["pingpong"] * (3 * p * p - 2 * p * p * p)
    return u * s.get("speed", 1.0)

def crop_box(s, path):
    sw, sh, _ = probe(path)
    side = min(sw, sh) if OW == OH else None
    if OW == OH:
        cw, ch = sh, sh
    else:
        ch = sh; cw = int(sh * OW / OH)
    if "cx" not in s:
        key = hashlib.md5(f"{path}{s.get('src',0)}cx".encode()).hexdigest()[:10]; f = os.path.join(CACHE, key + ".txt")
        if os.path.exists(f):
            s["cx"] = float(open(f).read())
        else:
            raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{s.get('src', 0) + 0.3:.3f}", "-i", path, "-frames:v", "1",
                                  "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
            img = np.frombuffer(raw, np.uint8).reshape(sh, sw, 3); m = seg_mask(img)
            col = m.sum(0); s["cx"] = float((col * np.arange(sw)).sum() / (col.sum() + 1e-6) / sw) if col.sum() > sw * 5 else 0.5
            open(f, "w").write(str(s["cx"]))
    x = int(min(max(s["cx"] * sw - cw / 2, 0), sw - cw)); return (x, 0, cw, ch)

def load_shot(s):
    path = s.get("clip", P["src"]); start = s.get("src", 0.0)
    need = (s["pingpong"] if "pingpong" in s else src_offset(s, s["dur"] + 0.25)) + 0.2
    fr, fps = decode(path, start, need, crop_box(s, path)); s["_fr"], s["_fps"] = fr, fps
    # per-shot exposure fix (notes: correct each clip by its own needs): pull mean luma toward 0.42
    lum = cv2.cvtColor(fr[len(fr) // 2], cv2.COLOR_BGR2GRAY).mean() / 255
    s["_gamma"] = float(np.clip(math.log(0.42) / math.log(max(min(lum, 0.95), 0.05)), 0.7, 1.4))
    s["_lut"] = np.clip(((np.arange(256) / 255) ** s["_gamma"]) * 255, 0, 255).astype(np.uint8)
    if s.get("text", {}).get("behind") or s.get("mangabg"):
        s["_masks"] = {}

def get_frame(s, u):
    t = src_offset(s, max(u, 0)); i = min(int(round(t * s["_fps"])), len(s["_fr"]) - 1); return s["_fr"][i], i

def mask_for(s, i, img):
    k = i - i % s.get("mask_every", 2)
    if k not in s["_masks"]:
        key = hashlib.md5(f"{s.get('clip', P['src'])}{s.get('src',0)}{s['cx']}{k}{W}".encode()).hexdigest()[:12]
        f = os.path.join(CACHE, key + ".png")
        if os.path.exists(f):
            s["_masks"][k] = cv2.imread(f, 0).astype(np.float32) / 255
        else:
            m = seg_mask(img); cv2.imwrite(f, (m * 255).astype(np.uint8)); s["_masks"][k] = m
    return s["_masks"][k]

def zoom_blur(img, k, cx=0.5, cy=0.5):
    if k <= 0.01: return img
    acc = img.astype(np.float32); n = 6
    for j in range(1, n):
        z = 1 + 0.18 * k * j / n
        M = cv2.getRotationMatrix2D((W * cx, H * cy), 0, z); acc += cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT)
    return (acc / n).astype(np.uint8)

def dir_blur(img, px, vertical=False):
    px = int(px * SC)
    if px < 3: return img
    return cv2.blur(img, (1, px) if vertical else (px, 1))

def rgb_split(img, px):
    px = int(px * SC)
    if px < 1: return img
    b, g, r = cv2.split(img)
    return cv2.merge([np.roll(b, -px, 1), g, np.roll(r, px, 1)])

def glow(img, k):
    if k <= 0: return img
    small = cv2.resize(img, (W // 4, H // 4)); hi = np.clip(small.astype(np.float32) - 150, 0, 255) * 2.2
    bl = cv2.resize(cv2.GaussianBlur(hi, (0, 0), 6), (W, H))
    return np.clip(img.astype(np.float32) + bl * k, 0, 255).astype(np.uint8)

def look(img, s, T, u):
    lk = s.get("look", "color")
    img = cv2.LUT(img, s["_lut"])
    if lk == "flick":  # B&W/colour flip every half beat
        lk = "bw" if int(u / P.get("beat", 0.343) * 2) % 2 == 0 else "color"
    if lk == "bw":
        g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY); g = cv2.convertScaleAbs(g, alpha=1.35, beta=-40)
        img = cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)
    elif lk == "red":
        g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
        img = np.clip(g[..., None] ** 1.2 * RED * 1.3 + (g[..., None] ** 3) * 120, 0, 255).astype(np.uint8)
    else:  # punchy colour: contrast + a touch of saturation, cool shadows
        f = img.astype(np.float32); f = (f - 128) * 1.12 + 124
        hsv = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32)
        hsv[..., 1] *= 1.12; img = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)
    return glow(img, s.get("glow", 0))

_txt = {}
def text_layer(t):
    key = json.dumps(t, sort_keys=True)
    if key not in _txt:
        size = int(t.get("size", 260) * SC); lines = t["s"].split("\n")
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        while True:  # auto-fit: widest line within 84% of the frame (the push-in zoom adds ~7%)
            font = ImageFont.truetype(t.get("font", FONT), size)
            wmax = max(d.textbbox((0, 0), ln, font=font)[2] - d.textbbox((0, 0), ln, font=font)[0] for ln in lines)
            if wmax <= 0.84 * W or size < 20: break
            size = int(size * 0.95)
        y = H * t.get("y", 0.45) - (len(lines) * size * 1.05) / 2
        for ln in lines:
            bb = d.textbbox((0, 0), ln, font=font); x = (W - (bb[2] - bb[0])) / 2 - bb[0]
            d.text((x, y), ln, font=font, fill=t.get("color", "#ffffff")); y += size * 1.05
        a = np.array(im).astype(np.float32)
        rgb = a[..., :3][..., ::-1]; al = a[..., 3:] / 255
        gl = cv2.GaussianBlur(al, (0, 0), 18 * SC)[..., None] if al.ndim == 3 else cv2.GaussianBlur(al, (0, 0), 18 * SC)
        _txt[key] = (rgb, al if al.ndim == 3 else al[..., None], gl if gl.ndim == 3 else gl[..., None])
    return _txt[key]

def draw_text(img, s, u, sub_mask):
    t = s["text"]; rgb, al, gl = text_layer(t)
    k = ease_out(u / 0.25)  # pop in
    z = 1.25 - 0.25 * k
    M = cv2.getRotationMatrix2D((W / 2, H * t.get("y", 0.45)), 0, z)
    rgb = cv2.warpAffine(rgb, M, (W, H)); al = cv2.warpAffine(al, M, (W, H))[..., None] * k
    gl = cv2.warpAffine(gl, M, (W, H))[..., None] * k
    f = img.astype(np.float32)
    f = f + gl * RED * 0.9                      # red neon glow
    f = f * (1 - al) + rgb * al
    if sub_mask is not None:                    # subject back on top: text sits behind the character
        m = sub_mask[..., None]; f = f * (1 - m) + img.astype(np.float32) * m
    return np.clip(f, 0, 255).astype(np.uint8)

def transform(img, z, rot, dx, dy):
    M = cv2.getRotationMatrix2D((W / 2, H / 2), rot, z); M[0, 2] += dx * SC; M[1, 2] += dy * SC
    return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

rng = np.random.default_rng(7)
SH = [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)) for _ in range(5000)]
TIN, TOUT = 0.17, 0.12
_panels = None
def panels():
    global _panels
    if _panels is None:
        _panels = [cv2.resize(cv2.imread(f), (W, H)) for f in P.get("manga", [])]
    return _panels

def zoomed(img, z):
    M = cv2.getRotationMatrix2D((W / 2, H / 2), 0, z); return cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT)

def manga_bg(pre, m, T):
    ps = panels(); k = int(T / 0.1); x = (T - k * 0.1) / 0.1
    bg = zoomed(ps[k % len(ps)], 1 + 0.30 * ease_out(x)).astype(np.float32)
    mm = cv2.GaussianBlur(m, (0, 0), 1.2)[..., None]
    rim = np.clip(cv2.GaussianBlur(m, (0, 0), 7 * SC) - m, 0, 1)[..., None] * 2.2   # white rim light like the owner's frame
    return np.clip(bg * (1 - mm) + pre.astype(np.float32) * mm + rim * 255, 0, 255).astype(np.uint8)

def eye_flicker(pre, e, T):
    ps = panels(); k = int(T / 0.1) * 3 + 1; pnl = zoomed(ps[k % len(ps)], 1.6)
    cx, cy, r = int(e.get("cx", 0.5) * W), int(e.get("cy", 0.5) * H), int(e.get("r", 0.11) * W)
    mk = np.zeros((H, W), np.float32); cv2.circle(mk, (cx, cy), r, 1.0, -1); mk = cv2.GaussianBlur(mk, (0, 0), r * 0.15)[..., None]
    tint = pnl.astype(np.float32) * np.array([1.0, 0.95, 0.6], np.float32)       # cool tint so it sits in a blue iris
    return np.clip(pre * (1 - mk * 0.85) + tint * mk * 0.85, 0, 255).astype(np.uint8)

_floor = {}
def floor_text(pre, f, u):
    key = json.dumps(f, sort_keys=True)
    if key not in _floor:
        tw, th = 2000, 360; im = Image.new("RGBA", (tw, th), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        font = ImageFont.truetype(f.get("font", FONT), 250); bb = d.textbbox((0, 0), f["s"], font=font)
        d.text(((tw - bb[2]) / 2 - bb[0], (th - bb[3]) / 2 - bb[1]), f["s"], font=font, fill=f.get("color", "#ff5a6e"))
        a = np.array(im).astype(np.float32)
        q = np.float32([[W * 0.20, H * 0.70], [W * 0.80, H * 0.70], [-W * 0.08, H * 0.97], [W * 1.08, H * 0.97]])
        M = cv2.getPerspectiveTransform(np.float32([[0, 0], [tw, 0], [0, th], [tw, th]]), q)
        wt = cv2.warpPerspective(a, M, (W, H)); _floor[key] = (wt[..., :3][..., ::-1], wt[..., 3:] / 255)
    rgb, al = _floor[key]; k = ease_out(u / 0.3) * f.get("alpha", 0.85)
    glow = cv2.GaussianBlur(al, (0, 0), 10 * SC)[..., None] if al.ndim == 3 else cv2.GaussianBlur(al, (0, 0), 10 * SC)[..., None]
    al = al if al.ndim == 3 else al[..., None]
    out = pre.astype(np.float32) + glow * k * np.array([90, 60, 255], np.float32) * 0.7
    out = out * (1 - al * k) + rgb * al * k
    return np.clip(out, 0, 255).astype(np.uint8)

def draw_counter(img, T):
    c = P["counter"]
    if not (c["t0"] <= T < c["t1"]): return img
    keys = c["keys"]; v = 1
    for (ta, va), (tb, vb) in zip(keys, keys[1:]):
        if ta <= T < tb: v = va + (vb - va) * ((T - ta) / (tb - ta)) ** c.get("curve", 1.0); break
    else:
        v = keys[-1][1] if T >= keys[-1][0] else keys[0][1]
    v = int(min(max(v, 1), 99)); im = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB)); d = ImageDraw.Draw(im)
    x0, y0, bw, bh = int(W * 0.62), int(H * 0.05), int(W * 0.33), int(H * 0.045)
    d.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=int(bh / 2), outline=(255, 255, 255), width=max(2, int(4 * SC)))
    fill = int((bw - 10 * SC) * v / 99)
    if fill > 4: d.rounded_rectangle([x0 + 5 * SC, y0 + 5 * SC, x0 + 5 * SC + fill, y0 + bh - 5 * SC], radius=int(bh / 3), fill=(255, 31, 61))
    font = ImageFont.truetype(FONT, int(H * 0.06)); txt = f"{v}"
    bb = d.textbbox((0, 0), txt, font=font); d.text((x0 + bw - (bb[2] - bb[0]), y0 + bh + 8 * SC), txt, font=font, fill=(255, 255, 255))
    return cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)

def render(T, n):
    i = max(k for k in range(len(shots)) if shots[k]["at"] <= T + 1e-6); s = shots[i]; u = T - s["at"]
    img, fi = get_frame(s, u)
    z = 1.0 + 0.07 * u / max(s["dur"], 0.01); rot = 0.0; dx = dy = 0.0; zb = 0.0; db = 0.0; vert = False
    tin = s.get("tin", "cut"); d = s.get("dir", 1)
    if u < TIN:
        x = u / TIN; e = 1 - ease_out(x)
        if tin == "punch": z *= 1 + 0.35 * e; zb = e
        elif tin == "zoom": z *= 1 + 0.7 * e; zb = e * 1.4
        elif tin == "whip": dx = d * OW * 0.9 * e; db = 140 * e
        elif tin == "vwhip": dy = d * OH * 0.9 * e; db = 140 * e; vert = True
        elif tin == "spin": rot = d * 35 * e; z *= 1 + 0.4 * e; zb = e
    nxt = shots[i + 1] if i + 1 < len(shots) else None
    if nxt is not None and s["end"] - T < TOUT:
        x = 1 - (s["end"] - T) / TOUT; e = ease_in(x); nt = nxt.get("tin", "cut"); nd = nxt.get("dir", 1)
        if nt == "zoom": z *= 1 + 0.6 * e; zb = max(zb, e * 1.4)
        elif nt == "whip": dx = -nd * OW * 0.9 * e; db = max(db, 140 * e)
        elif nt == "vwhip": dy = -nd * OH * 0.9 * e; db = max(db, 140 * e); vert = True
        elif nt == "spin": rot = -nd * 35 * e; z *= 1 + 0.3 * e; zb = max(zb, e)
    # decaying shakes on hits (notes: strong on the hit, near zero a few frames later)
    fl = (1 - u / 0.25) ** 2 if tin == "flash" and u < 0.25 else 0.0; split = 0.0
    if "eye" in s and s["end"] - T < 0.12: fl = max(fl, 1 - (s["end"] - T) / 0.12)  # white-out inside the pupil
    for h in P.get("hits", []):
        if 0 <= T - h < 0.45:
            a = math.exp(-(T - h) / 0.11); r = SH[n % 5000]
            dx += r[0] * 34 * a; dy += r[1] * 34 * a; rot += r[2] * 2.2 * a; z *= 1 + 0.05 * a
            fl = max(fl, math.exp(-(T - h) / 0.06)); split = max(split, 16 * math.exp(-(T - h) / 0.09))
    for b in P.get("soft", []):  # light shake on ordinary kicks
        if 0 <= T - b < 0.25:
            a = math.exp(-(T - b) / 0.07); r = SH[(n * 7) % 5000]; dx += r[0] * 10 * a; dy += r[1] * 10 * a
    pre = look(img, s, T, u)
    if s.get("mangabg"):        # manga faces behind the character: new face every 0.1 s, zoom 1.0 -> 1.30 each
        m = mask_for(s, fi, img); pre = manga_bg(pre, m, T)
    if "eye" in s:              # flicker manga panels inside the pupil, then fly into it
        pre = eye_flicker(pre, s["eye"], T)
        e = ease_in(u / s["dur"]); ez = 1 + s["eye"].get("zoom", 9) * e; z *= ez; zb = max(zb, 0.6 * e)
    if "floor" in s:
        pre = floor_text(pre, s["floor"], u)
    sub = mask_for(s, fi, img) if s.get("text", {}).get("behind") else None
    if "text" in s and sub is None:
        pre = draw_text(pre, s, u, None)
    elif sub is not None:
        pre = draw_text(pre, s, u, sub)
    out = transform(pre, max(z, 1.0) if abs(rot) < 0.01 else max(z, 1.0 + abs(rot) / 60), rot, dx, dy)
    out = zoom_blur(out, zb); out = dir_blur(out, db, vert)
    if s.get("echo"):
        global _prev
        if _prev is not None: out = np.maximum(out, (_prev.astype(np.float32) * 0.55).astype(np.uint8))
    out = rgb_split(out, split)
    if any(0 <= T - r < 2.0 / FPS for r in P.get("red", [])):
        g = cv2.cvtColor(out, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
        out = np.clip(g[..., None] * RED * 1.4, 0, 255).astype(np.uint8)
    if "counter" in P: out = draw_counter(out, T)
    if fl > 0.02: out = np.clip(out.astype(np.float32) + 255 * 0.85 * fl, 0, 255).astype(np.uint8)
    if T < 0.25: out = (out.astype(np.float32) * (T / 0.25)).astype(np.uint8)
    if TOTAL - T < 0.5: out = (out.astype(np.float32) * max((TOTAL - T) / 0.5, 0)).astype(np.uint8)
    return out

VIG = None
def finish(img, n):
    global VIG
    if VIG is None:
        yy, xx = np.mgrid[0:H, 0:W]; r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
        VIG = (1 - 0.35 * np.clip(r - 0.55, 0, 1) ** 1.5)[..., None].astype(np.float32)
    g = rng.normal(0, 5, (H // 2, W // 2, 1)).astype(np.float32); g = cv2.resize(g, (W, H))[..., None]
    return np.clip(img.astype(np.float32) * VIG + g, 0, 255).astype(np.uint8)

tmpv = A.out + ".video.mp4"
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS),
                        "-i", "-", "-c:v", "libx264", "-crf", "18" if not A.preview else "24", "-preset", "medium",
                        "-pix_fmt", "yuv420p", tmpv], stdin=subprocess.PIPE)
N = int(round(TOTAL * FPS)); loaded = set(); _prev = None
for n in range(N):
    T = n / FPS
    i = max(k for k in range(len(shots)) if shots[k]["at"] <= T + 1e-6)
    for k in (i, i + 1):
        if k < len(shots) and k not in loaded: load_shot(shots[k]); loaded.add(k)
    for k in list(loaded):
        if k < i - 1: shots[k].pop("_fr", None); shots[k].pop("_masks", None); loaded.discard(k)
    fr = finish(render(T, n), n); _prev = fr
    enc.stdin.write(fr.tobytes())
    if n % 60 == 0: print(f"\r{n}/{N}", end="", file=sys.stderr, flush=True)
enc.stdin.close(); enc.wait(); print(file=sys.stderr)
dur = TOTAL
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmpv, "-ss", str(P["t0"]), "-t", f"{dur:.3f}", "-i", P["track"],
                "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af",
                f"afade=t=in:d=0.12,afade=t=out:st={dur - 0.6:.3f}:d=0.6,loudnorm=I=-14:TP=-1:LRA=9",
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-shortest", A.out], check=True)
os.remove(tmpv); print("done", A.out)
