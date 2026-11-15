#!/usr/bin/env python3
"""Frame-exact copy of a reference edit's mechanics onto our own shots (After Effects ideas, written as code).

usage: ref_edit.py plan.json out.mp4 [--preview]

plan: {track, total, fps, size, border, hits[], counter{t0,t1,keys}, shots[], fx[]}
 shot: {at, end, clip (prepared smooth clip, square), speed | remap[], look blue|orange|dark, z[z0,z1], rot[r0,r1], ease in|out|io}
 fx (absolute time windows, measured from the reference):
   flash{color,peak} glowup{color} orb{color} zoomblur{k,out} whip{dir} rays glitch dark
Camera: eased zoom/rotation per shot + decaying shakes on hits; motion blur from real camera velocity.
Look like the reference: teal-blue grade that keeps warm highlights (eyes, fire), or an orange grade; bloom;
thin rounded frame inset; vignette; light grain.
"""
import argparse, json, math, subprocess, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser(); ap.add_argument("plan"); ap.add_argument("out"); ap.add_argument("--preview", action="store_true")
A = ap.parse_args(); P = json.load(open(A.plan)); FPS = P.get("fps", 60)
SC = 0.5 if A.preview else 1.0; S = int(P.get("size", 1080) * SC); W = H = S
FONT = "/home/user/montage/fonts/Unbounded-Black.ttf"
clamp = lambda x: min(max(x, 0.0), 1.0)
EASE = {"in": lambda x: clamp(x) ** 3, "out": lambda x: 1 - (1 - clamp(x)) ** 3,
        "io": lambda x: 4 * clamp(x) ** 3 if x < .5 else 1 - (-2 * clamp(x) + 2) ** 3 / 2, None: lambda x: clamp(x) * clamp(x) * (3 - 2 * clamp(x))}
hexbgr = lambda h: np.array([int(h[5:7], 16), int(h[3:5], 16), int(h[1:3], 16)], np.float32)
shots = P["shots"]; FX = P.get("fx", [])
rng = np.random.default_rng(5)

def probe_fps(p):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", p],
                       capture_output=True, text=True).stdout.strip(); a, b = o.split("/"); return float(a) / float(b)

def src_t(s, u):
    if "remap" in s:
        k = s["remap"]; xs = np.linspace(0, u, 40); d = s["end"] - s["at"]
        def sp(t):
            x = clamp(t / d) * (len(k) - 1); i = min(int(x), len(k) - 2); f = x - i; f = f * f * (3 - 2 * f); return k[i] + (k[i + 1] - k[i]) * f
        return float(np.trapezoid([sp(t) for t in xs], xs))
    return u * s.get("speed", 1.0)

def load(s):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", s["clip"], "-vf", f"scale={W}:{H}:flags=lanczos", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                         capture_output=True).stdout
    s["_fr"] = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3); s["_fps"] = probe_fps(s["clip"])
    lum = cv2.cvtColor(s["_fr"][len(s["_fr"]) // 2], cv2.COLOR_BGR2GRAY).mean() / 255     # exposure fix first
    g = float(np.clip(math.log(0.38) / math.log(min(max(lum, .05), .95)), .75, 1.3))
    s["_lut"] = np.clip(((np.arange(256) / 255) ** g) * 255, 0, 255).astype(np.uint8)

# ------------------------------------------------------------ looks (reference: teal-blue base, warm highlights kept)
TEAL_LO, TEAL_HI = np.array([28, 8, 0], np.float32), np.array([255, 238, 150], np.float32)
ORG_LO, ORG_HI = np.array([10, 15, 45], np.float32), np.array([170, 215, 255], np.float32)
def gmap(l, lo, mid, hi):
    lo, mid, hi = (np.array(c, np.float32) for c in (lo, mid, hi))
    a = np.clip(l * 2, 0, 1); b = np.clip(l * 2 - 1, 0, 1)
    return np.where(l < .5, lo + (mid - lo) * a, mid + (hi - mid) * b)

def look(img, kind):
    f = img.astype(np.float32); l = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)[..., None] / 255
    l = np.clip((l - .45) * 1.4 + .45, 0, 1)
    if kind == "natural":   # keep the source colours (gold, purple, blood): S-curve, vibrance, cool shadows
        c = np.clip((f / 255 - .5) * 1.18 + .5, 0, 1)
        hsv = cv2.cvtColor((c * 255).astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32); s = hsv[..., 1] / 255
        hsv[..., 1] = np.clip((s + .35 * s * (1 - s)) * 255, 0, 255)
        out = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR).astype(np.float32)
        out += np.array([14, 4, -4], np.float32) * (1 - l) ** 2                     # teal-ish shadows like the reference
    elif kind == "orange":
        out = gmap(l, (6, 8, 22), (30, 105, 235), (200, 235, 255)) * .85 + f * .15
    else:
        out = gmap(l, (22, 8, 2), (235, 135, 35), (255, 245, 215)) * .87 + f * .13
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
        warm = (((hsv[..., 0] < 22) | (hsv[..., 0] > 165)) & (hsv[..., 1] > 170) & (hsv[..., 2] > 190)).astype(np.float32)
        warm = cv2.GaussianBlur(warm, (0, 0), 2)[..., None]                          # eyes / fire stay orange
        out = out * (1 - warm) + (f * 1.15 + np.array([0, 20, 40])) * warm
        if kind == "dark": out *= .45
    small = cv2.resize(out, (W // 4, H // 4)); hi = np.clip(small - 175, 0, 255) * 1.8      # bloom
    out = out + cv2.resize(cv2.GaussianBlur(hi, (0, 0), 5), (W, H)) * .55
    return np.clip(out, 0, 255).astype(np.uint8)

# ------------------------------------------------------------ effects
def zoom_blur(img, k, cx=.5, cy=.5):
    if k < .02: return img
    acc = img.astype(np.float32); n = 7
    for j in range(1, n):
        acc += cv2.warpAffine(img, cv2.getRotationMatrix2D((W * cx, H * cy), 0, 1 + .22 * k * j / n), (W, H), borderMode=cv2.BORDER_REFLECT)
    return (acc / n).astype(np.uint8)

def rays(img, k):
    """light burst: radial streaks from the centre (polar blur of the bright parts)."""
    if k < .02: return img
    f = img.astype(np.float32); hi = np.clip(f - 140, 0, 255) * 2 + 40 * k
    pol = cv2.warpPolar(hi, (W, 360), (W / 2, H / 2), W * .75, cv2.WARP_POLAR_LINEAR)
    pol = cv2.blur(pol, (int(W * .35), 1)) * (0.6 + 0.8 * rng.random((360, 1, 1)).astype(np.float32))
    back = cv2.warpPolar(pol, (W, H), (W / 2, H / 2), W * .75, cv2.WARP_POLAR_LINEAR | cv2.WARP_INVERSE_MAP)
    return np.clip(f + back * 1.6 * k, 0, 255).astype(np.uint8)

def glitch(img, n):
    out = img.copy(); r = np.random.default_rng(n // 3)
    for _ in range(r.integers(4, 9)):
        y = r.integers(0, H - 20); h = r.integers(int(8 * SC), int(70 * SC)); dx = int(r.integers(-120, 120) * SC)
        out[y:y + h] = np.roll(out[y:y + h], dx, 1)
        if r.random() < .5: out[y:y + h, :, 0] = np.roll(out[y:y + h, :, 0], int(14 * SC), 1)
    for _ in range(r.integers(1, 4)):           # blocky pixel tiles
        x, y, w, h = r.integers(0, W - 80), r.integers(0, H - 60), int(r.integers(60, 260) * SC), int(r.integers(20, 90) * SC)
        blk = out[y:y + h, x:x + w]
        if blk.size: out[y:y + h, x:x + w] = cv2.resize(cv2.resize(blk, (max(1, w // 14), max(1, h // 14))), (blk.shape[1], blk.shape[0]), interpolation=cv2.INTER_NEAREST)
    return out

def orb(img, k, col):
    yy, xx = np.mgrid[0:H, 0:W]; r = np.sqrt((xx - W / 2) ** 2 + (yy - H / 2) ** 2) / W
    g = np.exp(-(r / (0.02 + 0.10 * k)) ** 2)[..., None]
    return np.clip(img.astype(np.float32) * (1 - .7 * (1 - k)) + g * (hexbgr(col) * 1.2 + 60), 0, 255).astype(np.uint8)

_border = None
def border(img):
    global _border
    if _border is None:
        m = np.zeros((H, W), np.float32); p = int(W * .022)
        cv2.rectangle(m, (p, p), (W - p, H - p), 1.0, max(1, int(2 * SC)), cv2.LINE_AA)
        _border = cv2.GaussianBlur(m, (0, 0), .6)[..., None]
    return np.clip(img.astype(np.float32) + _border * 85, 0, 255).astype(np.uint8)

def counter(img, T):
    c = P.get("counter")
    if not c or not (c["t0"] <= T < c["t1"]): return img
    v = c["keys"][-1][1]
    for (ta, va), (tb, vb) in zip(c["keys"], c["keys"][1:]):
        if ta <= T < tb: v = va + (vb - va) * EASE["out"]((T - ta) / (tb - ta)); break
    v = int(round(min(max(v, 1), 100))); x0, y0, bw, bh = int(W * .63), int(H * .06), int(W * .30), max(3, int(H * .01))
    bar = np.zeros((H, W), np.float32); cv2.rectangle(bar, (x0, y0), (x0 + bw, y0 + bh), .3, -1); cv2.rectangle(bar, (x0, y0), (x0 + int(bw * v / 100), y0 + bh), 1, -1)
    col = np.array([255, 230, 140], np.float32)
    f = img.astype(np.float32) + cv2.GaussianBlur(bar, (0, 0), 7 * SC)[..., None] * col * .8
    f = np.where(bar[..., None] > .9, col + 40, np.where(bar[..., None] > .2, f * .6 + 80, f))
    im = Image.fromarray(cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2RGB)); d = ImageDraw.Draw(im)
    font = ImageFont.truetype(FONT, int(H * .045)); t = f"{v}"; bb = d.textbbox((0, 0), t, font=font)
    d.text((x0 + bw - bb[2], y0 + bh + int(10 * SC)), t, font=font, fill=(255, 255, 255))
    return cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)

# ------------------------------------------------------------ camera
SHK = [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)) for _ in range(4096)]
def cam(s, T, n):
    x = (T - s["at"]) / (s["end"] - s["at"]); e = EASE[s.get("ease")](x)
    z0, z1 = s.get("z", [1, 1.08]); r0, r1 = s.get("rot", [0, 0]); z = z0 + (z1 - z0) * e; rot = r0 + (r1 - r0) * e; dx = dy = 0.0
    for h in P.get("hits", []):
        if 0 <= T - h < .35:
            a = math.exp(-(T - h) / .08); r = SHK[n % 4096]; dx += r[0] * 30 * a; dy += r[1] * 30 * a; rot += r[2] * 2 * a; z *= 1 + .05 * a
    for f in FX:
        if f["type"] == "whip" and f["t0"] <= T < f["t1"]:
            q = (T - f["t0"]) / (f["t1"] - f["t0"]); dx += f.get("dir", 1) * W / SC * (1 - EASE["out"](q)) * .6
    return z, rot, dx, dy

def place(img, z, rot, dx, dy):
    z = max(z, 1 + abs(rot) / 50 + (abs(dx) + abs(dy)) / (W / SC) * 1.1)
    M = cv2.getRotationMatrix2D((W / 2, H / 2), rot, z); M[0, 2] += dx * SC; M[1, 2] += dy * SC
    return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

def render(T, n):
    s = next((x for x in shots if x["at"] <= T < x["end"]), None)
    if s is None: return np.zeros((H, W, 3), np.uint8)
    u = T - s["at"]; i = min(int(round(src_t(s, u) * s["_fps"])), len(s["_fr"]) - 1)
    img = look(cv2.LUT(s["_fr"][i], s["_lut"]), s.get("look", "blue"))
    z, rot, dx, dy = cam(s, T, n); z0, r0, x0, y0 = cam(s, max(T - 1 / FPS, s["at"]), n - 1)
    out = place(img, z, rot, dx, dy)
    dz = z - z0; vx = abs(dx - x0)                                     # motion blur from the real velocity
    if abs(dz) > .004: out = zoom_blur(out, min(abs(dz) * 8, 1.2))
    if vx * SC > 3: out = cv2.blur(out, (int(min(vx * SC * 1.2, 260 * SC)), 1))
    f = out.astype(np.float32)
    for e in FX:
        if not (e["t0"] <= T < e["t1"]): continue
        q = (T - e["t0"]) / (e["t1"] - e["t0"]); t = e["type"]
        if t == "zoomblur":
            k = e.get("k", 1) * ((1 - q) if not e.get("out") else (1 - q)) ; out = zoom_blur(f.astype(np.uint8), k); f = out.astype(np.float32)
        elif t == "rays": f = rays(f.astype(np.uint8), math.sin(q * math.pi)).astype(np.float32)
        elif t == "glitch":
            if (n // 2) % 3 != 2: f = glitch(f.astype(np.uint8), n).astype(np.float32)
        elif t == "flash": a = e.get("peak", 1.0) * (math.sin(q * math.pi) if q < .5 else 1 - EASE["in"]((q - .5) * 2)) ; f = f * (1 - a) + hexbgr(e["color"]) * a
        elif t == "glowup": a = EASE["in"](q) * .8; f = f + a * hexbgr(e["color"]) * .9
        elif t == "orb": f = orb(f.astype(np.uint8), EASE["out"](q), e["color"]).astype(np.float32)
        elif t == "dark": f = f * (1 - .92 * math.sin(q * math.pi / 2) if e["t1"] < 24 else 1 - q)
    out = counter(np.clip(f, 0, 255).astype(np.uint8), T)
    return out

VIG = None
def finish(img):
    global VIG
    if VIG is None:
        yy, xx = np.mgrid[0:H, 0:W]; r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
        VIG = (1 - .45 * np.clip(r - .5, 0, 1) ** 1.4)[..., None].astype(np.float32)
    g = cv2.resize(rng.normal(0, 3, (H // 2, W // 2)).astype(np.float32), (W, H))[..., None]
    out = np.clip(img.astype(np.float32) * VIG + g, 0, 255).astype(np.uint8)
    return border(out) if P.get("border") else out

TOTAL = P["total"]; N = int(round(TOTAL * FPS)); tmpv = A.out + ".v.mp4"
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                        "-c:v", "libx264", "-crf", "24" if A.preview else "19", "-preset", "medium", "-pix_fmt", "yuv420p", tmpv], stdin=subprocess.PIPE)
for n in range(N):
    T = n / FPS
    for s in shots:
        if s["at"] - .5 <= T < s["end"] and "_fr" not in s: load(s)
        if T >= s["end"] + .1 and "_fr" in s: del s["_fr"]
    enc.stdin.write(finish(render(T, n)).tobytes())
    if n % 120 == 0: print(f"\r{n}/{N}", end="", file=sys.stderr, flush=True)
enc.stdin.close(); enc.wait(); print(file=sys.stderr)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmpv, "-i", P["track"], "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                "-ar", "48000", "-af", "loudnorm=I=-14:TP=-1:LRA=9", "-movflags", "+faststart", "-shortest", A.out], check=True)
import os; os.remove(tmpv); print("done", A.out)
