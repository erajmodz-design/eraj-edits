#!/usr/bin/env python3
"""Gojo / Montagem Zora edit engine: region-bound eye glow + hair rim (tools/gojo_fx.py), varied transitions,
speed curves on RIFE-prepared clips, beat-synced shakes/flashes/RGB split, cold Gojo grade.

usage: zora_edit.py plan.json out.mp4 [--preview]
shot: at, end, clip, speed | remap[] | pingpong, z[z0,z1], rot[r0,r1], pan[x0,x1], ease, tin, dir, eye, hair
tin: cut whip vwhip push zoom punch spin flash glitch rgb mask
Effects are bound to regions: eye glow only on detected irises (positions smoothed in time), hair rim only on
white hair inside the character mask; RGB split / flashes / shakes only on listed beats.
"""
import argparse, json, math, os, subprocess, sys, hashlib
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gojo_fx as gf

ap = argparse.ArgumentParser(); ap.add_argument("plan"); ap.add_argument("out"); ap.add_argument("--preview", action="store_true")
A = ap.parse_args(); P = json.load(open(A.plan)); FPS = P.get("fps", 60)
SC = .5 if A.preview else 1.0; W = H = int(P.get("size", 1080) * SC)
CACHE = os.path.join(os.path.dirname(os.path.abspath(A.plan)), "cache"); os.makedirs(CACHE, exist_ok=True)
clamp = lambda x: min(max(x, 0.0), 1.0)
E = {"in": lambda x: clamp(x) ** 3, "out": lambda x: 1 - (1 - clamp(x)) ** 3,
     "io": lambda x: 4 * clamp(x) ** 3 if x < .5 else 1 - (-2 * clamp(x) + 2) ** 3 / 2, None: lambda x: clamp(x) ** 2 * (3 - 2 * clamp(x))}
shots = P["shots"]; TOTAL = P["total"]; rng = np.random.default_rng(3)
hexbgr = lambda h: np.array([int(h[5:7], 16), int(h[3:5], 16), int(h[1:3], 16)], np.float32)

_seg = None
def seg(img):
    global _seg
    if _seg is None:
        import onnxruntime as ort
        _seg = ort.InferenceSession("/home/user/montage/models/isnetis.onnx", providers=["CPUExecutionProvider"])
    x = cv2.resize(img[:, :, ::-1], (1024, 1024)).astype(np.float32) / 255
    return cv2.resize(_seg.run(None, {"img": x.transpose(2, 0, 1)[None]})[0][0, 0], (img.shape[1], img.shape[0]))

def fps_of(p):
    o = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", p],
                       capture_output=True, text=True).stdout.strip(); a, b = o.split("/"); return float(a) / float(b)

def src_t(s, u):
    d = s["end"] - s["at"]
    if "pingpong" in s:
        x = clamp(u / d); p = x * 2 if x < .5 else 2 - x * 2; return s["pingpong"] * E[None](p)
    if "remap" in s:
        k = s["remap"]; xs = np.linspace(0, u, 40)
        def sp(t):
            x = clamp(t / d) * (len(k) - 1); i = min(int(x), len(k) - 2); f = E[None](x - i); return k[i] + (k[i + 1] - k[i]) * f
        return float(np.trapezoid([sp(t) for t in xs], xs))
    return u * s.get("speed", 1.0)

def load(s):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", s["clip"], "-vf", f"scale={W}:{H}:flags=lanczos", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                         capture_output=True).stdout
    s["_fr"] = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3); s["_fps"] = fps_of(s["clip"]); s["_m"] = {}; s["_eyes"] = {}
    s["_n0"] = len(s["_fr"])
    if s.get("cut"): s["_fr"] = s["_fr"][:s["cut"]]                                      # another scene follows: never show it
    need = src_t(s, s["end"] - s["at"]) * s["_fps"]
    s["_stretch"] = min(1.0, (len(s["_fr"]) - 1) / need) if need > 0 else 1.0           # too short after the cut: slow it down
    lum = cv2.cvtColor(s["_fr"][len(s["_fr"]) // 2], cv2.COLOR_BGR2GRAY).mean() / 255
    g = float(np.clip(math.log(.42) / math.log(min(max(lum, .05), .95)), .8, 1.25))      # per-clip exposure fix
    s["_lut"] = np.clip(((np.arange(256) / 255) ** g) * 255, 0, 255).astype(np.uint8)

def mask_of(s, i):
    k = i - i % 3
    if k not in s["_m"]:
        f = os.path.join(CACHE, hashlib.md5(f"{s['clip']}{k}{W}".encode()).hexdigest()[:12] + ".png")
        if os.path.exists(f): m = cv2.imread(f, 0).astype(np.float32) / 255
        else: m = seg(s["_fr"][k]); cv2.imwrite(f, (m * 255).astype(np.uint8))
        s["_m"] = {kk: v for kk, v in s["_m"].items() if kk >= k - 9}; s["_m"][k] = m
    return s["_m"][k]

def eyes_of(s, i):
    """iris positions, smoothed: detection per frame, then averaged over neighbours so the glow never jumps."""
    if not s.get("eye"): return []
    if "eyes_kf" in s:                                            # hand-marked irises: interpolate between keyframes
        kf = s["eyes_kf"]; u = i / max(s["_n0"] - 1, 1); sc = W / 1080
        if u <= kf[0][0]: e = kf[0][1]
        elif u >= kf[-1][0]: e = kf[-1][1]
        else:
            for (ua, ea), (ub, eb) in zip(kf, kf[1:]):
                if ua <= u <= ub:
                    f = (u - ua) / (ub - ua); e = [[a + (b - a) * f for a, b in zip(p, q)] for p, q in zip(ea, eb)]; break
        return [tuple(v * sc for v in p) for p in e]
    def det(j):
        j = min(max(j, 0), len(s["_fr"]) - 1)
        if j not in s["_eyes"]: s["_eyes"][j] = gf.eyes(s["_fr"][j], mask_of(s, j) if s.get("hair") else None)
        return s["_eyes"][j]
    cur = det(i)
    if not cur:                                                   # missed this frame: reuse the nearest found one
        for d in (1, -1, 2, -2, 3, -3, 4, -4):
            if det(i + d): cur = det(i + d); break
    out = []
    for cx, cy, r in cur:
        pts = [(cx, cy, r)]
        for d in (-2, -1, 1, 2):
            for q in det(i + d):
                if abs(q[0] - cx) < r * 1.5 and abs(q[1] - cy) < r * 1.5: pts.append(q)
        out.append(tuple(np.mean(pts, 0)))
    return out

# ------------------------------------------------------------ colour: deep blacks, clean whites, cold cyan
def grade(img):
    f = img.astype(np.float32) / 255
    f = np.clip((f - .5) * 1.16 + .5, 0, 1); f = f ** 1.05                                   # contrast, deeper blacks
    l = cv2.cvtColor((f * 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)[..., None] / 255
    f = f + np.array([.06, .025, -.02]) * (1 - l) ** 2 + np.array([.015, .01, -.005]) * l ** 2  # cold shadows, clean highs
    out = (np.clip(f, 0, 1) * 255).astype(np.uint8)
    hsv = cv2.cvtColor(out, cv2.COLOR_BGR2HSV).astype(np.float32); s_ = hsv[..., 1] / 255
    hsv[..., 1] = np.clip((s_ + .3 * s_ * (1 - s_)) * 255, 0, 255)                          # vibrance, not saturation
    out = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)
    small = cv2.resize(out, (W // 4, H // 4)).astype(np.float32); hi = np.clip(small - 205, 0, 255) * 1.4   # controlled bloom
    return np.clip(out + cv2.resize(cv2.GaussianBlur(hi, (0, 0), 4), (W, H)) * .35, 0, 255).astype(np.uint8)

def eye_k(T):
    c = P["eye_curve"]
    for (ta, va), (tb, vb) in zip(c, c[1:]):
        if ta <= T < tb: return va + (vb - va) * E["io"]((T - ta) / (tb - ta))
    beat = P["beat"]; ph = ((T - P["grid"][0]) % beat) / beat
    return c[-1][1] * (.75 + .25 * math.exp(-ph * 5))                                         # pulse on every beat

def shot_frame(i, T):
    s = shots[i]; u = max(T - s["at"], 0); fi = min(int(round(src_t(s, u) * s["_fps"] * s["_stretch"])), len(s["_fr"]) - 1)
    img = grade(cv2.LUT(s["_fr"][fi], s["_lut"]))
    if s.get("hair"): img = gf.hair_rim(img, mask_of(s, fi), .85, light=(-1, -1), t=T)
    if s.get("eye"): img = gf.eye_glow(img, eyes_of(s, fi), eye_k(T), t=T)
    return img, fi

# ------------------------------------------------------------ camera
SHK = [(rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)) for _ in range(4096)]
TIN, TOUT = .2, .14
def cam(i, T, n):
    s = shots[i]; x = (T - s["at"]) / (s["end"] - s["at"]); e = E[s.get("ease")](x)
    z0, z1 = s.get("z", [1, 1.08]); r0, r1 = s.get("rot", [0, 0]); p0, p1 = s.get("pan", [0, 0])
    z = z0 + (z1 - z0) * e; rot = r0 + (r1 - r0) * e; dx = p0 + (p1 - p0) * e; dy = 0.0
    u = T - s["at"]; tin = s.get("tin"); d = s.get("dir", 1)
    if u < TIN:
        k = 1 - E["out"](u / TIN)
        if tin == "punch": z *= 1 + .3 * k
        elif tin == "zoom": z *= 1 + .9 * k
        elif tin == "spin": rot += d * 40 * k; z *= 1 + .3 * k
        elif tin == "whip": dx += d * 1080 * .9 * k
        elif tin == "vwhip": dy += d * 1080 * .9 * k
    nx = shots[i + 1] if i + 1 < len(shots) else None
    if nx and s["end"] - T < TOUT:
        k = E["in"](1 - (s["end"] - T) / TOUT); nt = nx.get("tin"); nd = nx.get("dir", 1)
        if nt == "zoom": z *= 1 + .8 * k
        elif nt == "spin": rot -= nd * 40 * k
        elif nt == "whip": dx -= nd * 1080 * .9 * k
        elif nt == "vwhip": dy -= nd * 1080 * .9 * k
    for h in P.get("hits", []):                                   # cinematic shake: strong, decays in ~0.3 s
        if 0 <= T - h < .4:
            a = math.exp(-(T - h) / .085); r = SHK[n % 4096]; dx += r[0] * 36 * a; dy += r[1] * 36 * a; rot += r[2] * 2.4 * a; z *= 1 + .05 * a
    return z, rot, dx, dy

def place(img, z, rot, dx, dy, border=cv2.BORDER_REFLECT):
    z = max(z, 1 + abs(rot) / 50 + (abs(dx) + abs(dy)) / 1080 * 1.1) if border == cv2.BORDER_REFLECT else z
    M = cv2.getRotationMatrix2D((W / 2, H / 2), rot, z); M[0, 2] += dx * SC; M[1, 2] += dy * SC
    return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=border)

def mblur(img, dz, ddx, ddy):
    if abs(dz) > .004:
        acc = img.astype(np.float32); k = min(abs(dz) * 7, 1.2)
        for j in range(1, 6): acc += cv2.warpAffine(img, cv2.getRotationMatrix2D((W / 2, H / 2), 0, 1 + .2 * k * j / 6), (W, H), borderMode=cv2.BORDER_REFLECT)
        img = (acc / 6).astype(np.uint8)
    L = int(min(abs(ddx) * SC, 240 * SC)); Lv = int(min(abs(ddy) * SC, 240 * SC))
    if L > 2: img = cv2.blur(img, (L, 1))
    if Lv > 2: img = cv2.blur(img, (1, Lv))
    return img

def rgb_split(img, px):
    px = int(px * SC)
    if px < 1: return img
    b, g, r = cv2.split(img); return cv2.merge([np.roll(b, -px, 1), g, np.roll(r, px, 1)])

def glitch(img, n):
    out = img.copy(); r = np.random.default_rng(n // 2)
    for _ in range(r.integers(4, 8)):
        y = r.integers(0, H - 10); h = int(r.integers(8, 70) * SC); out[y:y + h] = np.roll(out[y:y + h], int(r.integers(-110, 110) * SC), 1)
        if r.random() < .5: out[y:y + h, :, 2] = np.roll(out[y:y + h, :, 2], int(12 * SC), 1)
    return out

PART = [(rng.random(), rng.random(), rng.uniform(.7, 2.2), rng.uniform(.03, .12), rng.uniform(0, 6.3)) for _ in range(60)]
def particles(img, T, m=None, k=1.0):
    """energy particles drifting up, kept around the character (behind or next to him), not all over the frame."""
    lay = np.zeros((H, W), np.float32)
    for px, py, sz, sp, ph in PART:
        x = int(((px + .02 * math.sin(T * 1.7 + ph)) % 1) * W); y = int(((py - T * sp) % 1) * H)
        cv2.circle(lay, (x, y), max(1, int(sz * SC * 1.6)), 1.0, -1)
    if m is not None and (m > .5).mean() > .03:
        near = cv2.GaussianBlur((m > .5).astype(np.float32), (0, 0), W / 8); lay *= np.clip(near * 3, 0, 1)
    glow = cv2.GaussianBlur(lay, (0, 0), 2.5 * SC) * 1.4 + lay * .8
    return np.clip(img.astype(np.float32) + glow[..., None] * gf.CYAN * .8 * k, 0, 255).astype(np.uint8)

def render(T, n):
    i = max(k for k in range(len(shots)) if shots[k]["at"] <= T + 1e-6); s = shots[i]; u = T - s["at"]
    nx = shots[i + 1] if i + 1 < len(shots) else None
    # push: both shots slide together
    for j, sh in ((i, s), (i + 1, nx)):
        if sh is not None and j > 0 and sh.get("tin") == "push" and abs(T - sh["at"]) < TOUT:
            e = E["io"]((T - sh["at"] + TOUT) / (2 * TOUT)); d = sh.get("dir", 1)
            ia, _ = shot_frame(j - 1, min(T, sh["at"] - 1e-3)); ib, _ = shot_frame(j, max(T, sh["at"]))
            out = np.maximum(place(ia, 1.02, 0, -d * 1080 * e, 0, cv2.BORDER_CONSTANT), place(ib, 1.02, 0, d * 1080 * (1 - e), 0, cv2.BORDER_CONSTANT))
            v = abs(E["io"]((T - sh["at"] + TOUT) / (2 * TOUT)) - E["io"]((T - 1 / FPS - sh["at"] + TOUT) / (2 * TOUT))) * 1080
            return post(mblur(out, 0, v, 0), T, i, n)
    img, fi = shot_frame(i, T)
    if s.get("tin") == "mask" and u < .3 and i > 0:              # mask transition: the character appears first, the world follows
        prev, _ = shot_frame(i - 1, s["at"] - 1e-3); m = cv2.GaussianBlur(mask_of(s, fi), (0, 0), 2)[..., None]
        k = E["out"](u / .3); bg = prev.astype(np.float32) * (1 - k) + img.astype(np.float32) * k
        img = (bg * (1 - m) + img.astype(np.float32) * m).astype(np.uint8)
    if s.get("energy"): img = particles(img, T, mask_of(s, fi) if s.get("hair") else None)
    z, rot, dx, dy = cam(i, T, n); z0, r0, x0, y0 = cam(i, max(T - 1 / FPS, s["at"]), n - 1)
    out = place(img, z, rot, dx, dy); out = mblur(out, z - z0, dx - x0, dy - y0)
    if s.get("tin") == "glitch" and u < .3 and (n // 2) % 3 != 2: out = glitch(out, n)
    if s.get("tin") == "rgb" and u < .25: out = rgb_split(out, 18 * (1 - u / .25))
    return post(out, T, i, n)

def post(out, T, i, n):
    for h in P.get("rgb", []):
        if 0 <= T - h < .25: out = rgb_split(out, 16 * math.exp(-(T - h) / .07))
    f = out.astype(np.float32)
    for t0, col, pk in P.get("flashes", []):
        if 0 <= T - t0 < .3: a = pk * math.exp(-(T - t0) / .07); f = f * (1 - a) + hexbgr(col) * a
    s = shots[i]
    if s.get("tin") == "flash" and T - s["at"] < .2: a = (1 - (T - s["at"]) / .2) ** 2; f = f * (1 - a) + 255 * a
    if i == len(shots) - 1 and TOTAL - T < .8: f *= max((TOTAL - T) / .8, 0)
    if T < .25: f *= T / .25
    return np.clip(f, 0, 255).astype(np.uint8)

VIG = None
def finish(img):
    global VIG
    if VIG is None:
        yy, xx = np.mgrid[0:H, 0:W]; r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
        VIG = (1 - .35 * np.clip(r - .55, 0, 1) ** 1.4)[..., None].astype(np.float32)
    g = cv2.resize(rng.normal(0, 2.6, (H // 2, W // 2)).astype(np.float32), (W, H))[..., None]
    return np.clip(img.astype(np.float32) * VIG + g, 0, 255).astype(np.uint8)

N = int(round(TOTAL * FPS)); tmp = A.out + ".v.mp4"
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                        "-c:v", "libx264", "-crf", "24" if A.preview else "18", "-preset", "medium", "-pix_fmt", "yuv420p", tmp], stdin=subprocess.PIPE)
for n in range(N):
    T = n / FPS; i = max(k for k in range(len(shots)) if shots[k]["at"] <= T + 1e-6)
    for k in (i - 1, i, i + 1):
        if 0 <= k < len(shots) and "_fr" not in shots[k]: load(shots[k])
    for k in range(len(shots)):
        if k < i - 1 and "_fr" in shots[k]: del shots[k]["_fr"]; shots[k]["_m"] = {}; shots[k]["_eyes"] = {}
    enc.stdin.write(finish(render(T, n)).tobytes())
    if n % 120 == 0: print(f"\r{n}/{N}", end="", file=sys.stderr, flush=True)
enc.stdin.close(); enc.wait(); print(file=sys.stderr)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp, "-ss", "0", "-t", f"{TOTAL:.3f}", "-i", P["track"], "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                "-af", f"afade=t=out:st={TOTAL - 0.8:.3f}:d=0.8,loudnorm=I=-14:TP=-1:LRA=9", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                "-movflags", "+faststart", "-shortest", A.out], check=True)
os.remove(tmp); print("done", A.out)
