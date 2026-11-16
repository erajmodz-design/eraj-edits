"""KADR: the ERAJ EDITZ editing language. One text file = one edit; the editing knowledge lives in its words and rules.

usage:
  kadr.py check edit.kadr            # lint against the pros' and the owner's rules (no render)
  kadr.py render edit.kadr out.mp4   # check, then render with the track muxed
  kadr.py words                      # list every word with what it does and where the knowledge comes from

Spec and examples: notes/kadr-language.md
"""
import math, os, re, subprocess, sys
import numpy as np, cv2

# ======================================================================================== parsing
class Edit:
    def __init__(s): s.W, s.H, s.fps, s.N = 1080, 1080, 60, 0; s.track = None; s.beats = []; s.look = "none"; s.clips = {}; s.segs = []; s.lets = {}; s.src = ""; s.voices = []; s.subs = []; s.font = None

def num(x):
    try: return float(x)
    except ValueError: return None

def to_frame(tok, E):
    """time: 123 (frame), 4.2s (seconds), b7 (beat 7 of the grid), b7+3 (beat plus frames)."""
    m = re.fullmatch(r"b(\d+)([+-]\d+)?", tok)
    if m: return int(round(E.beats[int(m.group(1))] * E.fps)) + int(m.group(2) or 0)
    if tok.endswith("s"): return int(round(float(tok[:-1]) * E.fps))
    return int(tok)

def parse(path):
    E = Edit(); E.src = path; base = os.path.dirname(os.path.abspath(path)); E.base = base
    for ln, raw in enumerate(open(path, encoding="utf-8"), 1):
        line = raw.split("#", 1)[0].strip()
        if not line: continue
        for k, v in E.lets.items(): line = re.sub(rf"\${k}\b", v, line)
        t = line.split(); w = t[0]
        try:
            if w == "edit":
                for x in t[1:]:
                    if re.fullmatch(r"\d+x\d+", x): E.W, E.H = map(int, x.split("x"))
                    elif x.endswith("fps"): E.fps = int(x[:-3])
                    elif x.endswith("f"): E.N = int(x[:-1])
                    elif x.endswith("s"): E.N = int(round(float(x[:-1]) * E.fps))
            elif w == "track": E.track = os.path.join(base, t[1])
            elif w == "beats":                       # beats <first s> <period s> | beats list 1.16 1.76 ...
                if t[1] == "list": E.beats = [float(x) for x in t[2:]]
                else:
                    a, p = float(t[1]), float(t[2]); E.beats = [a + i * p for i in range(int(E.N / E.fps / p) + 2)]
            elif w == "look": E.look = t[1]
            elif w == "voice":                       # voice <file> <from>-<to> at <seconds> [gain]: a dialogue line over the music
                a, b = map(float, t[2].split("-")); E.voices.append(dict(file=os.path.join(base, t[1]), a=a, b=b, at=float(t[4]), gain=float(t[5]) if len(t) > 5 else 1.0, line=ln))
            elif w == "sub":                         # sub <from>-<to> word@sec word@sec ...: word-by-word subtitle (seconds)
                a, b = t[1].split("-"); ws = []
                for x in t[2:]:
                    word, _, tt = x.rpartition("@"); ws.append((word.replace("_", " "), float(tt)))
                E.subs.append(dict(a=to_frame(a, E), b=to_frame(b, E), words=ws, line=ln))
            elif w == "font": E.font = (os.path.join(base, t[1]), float(t[2]) if len(t) > 2 else .045)
            elif w == "let": E.lets[t[1]] = " ".join(t[2:])
            elif w == "clip":
                c = dict(name=t[1], file=os.path.join(base, t[2]), speed=1.0, tags={}, line=ln)
                for x in t[3:]:
                    k, _, v = x.partition("="); c["speed" if k == "speed" else "tags"] = float(v) if k == "speed" else {**c["tags"], k: v}
                E.clips[t[1]] = c
            else:                                    # timeline: <from>[-<to>] <source> <word>...
                a, _, b = w.partition("-"); fa = to_frame(a, E); fb = to_frame(b, E) if b else fa + 1
                src = t[1]; words = [parse_word(x) for x in t[2:]]
                E.segs.append(dict(a=fa, b=fb, src=src, words=words, line=ln, text=line))
        except Exception as e:
            sys.exit(f"{path}:{ln}: cannot read '{raw.strip()}': {e}")
    if not E.N: E.N = max(s["b"] for s in E.segs)
    return E

def parse_word(x):
    k, _, v = x.partition("=")
    return (k, [p for p in v.split(",")] if v else [])

# values may be ramps: 0.4>0 (over the segment), 0.4>0/6 (over its first 6 frames), 0.4>0/6:out (eased)
EASE = {"lin": lambda u: u, "out": lambda u: 1 - (1 - u) ** 3, "in": lambda u: u ** 3,
        "io": lambda u: u * u * u * (u * (u * 6 - 15) + 10)}
def val(v, i, n):
    if v is None: return None
    m = re.fullmatch(r"(-?[\d.]+)>(-?[\d.]+)(?:/(\d+))?(?:@(\d+))?(?::(\w+))?", v)
    if not m: return float(v)
    a, b = float(m.group(1)), float(m.group(2)); L = int(m.group(3) or n); s0 = int(m.group(4) or 0)
    u = min(max((i - s0) / max(L, 1), 0), 1)                     # reaches b after L frames
    return a + (b - a) * EASE[m.group(5) or "lin"](u)

# ======================================================================================== pixels
class R:
    def __init__(s, E): s.E = E; s.W, s.H = E.W, E.H; s.cache = {}
    def frames(s, k):
        if k in s.cache: s.cache[k] = s.cache.pop(k)                          # most recently used last
        if k not in s.cache:
            while len(s.cache) >= 8: s.cache.pop(next(iter(s.cache)))       # keep memory bounded on long edits
            c = s.E.clips[k]; cap = cv2.VideoCapture(c["file"]); fps = cap.get(cv2.CAP_PROP_FPS); fr = []
            while True:
                ok, f = cap.read()
                if not ok: break
                fr.append(cv2.resize(f, (s.W, s.H), interpolation=cv2.INTER_AREA))
            if not fr: sys.exit(f"clip {k}: cannot read {c['file']}")
            s.cache[k] = (fr, fps / s.E.fps * c["speed"])
        return s.cache[k]
    def shot(s, k, i):
        fr, step = s.frames(k); j = int(round(i * step)); return fr[min(max(j, 0), len(fr) - 1)].copy()

_LAY = {}
def layer_frame(path, i, W_, H_, speed=1.0):
    """frame i of an overlay video (looped), resized to the edit; cached per file at edit size."""
    if path not in _LAY:
        cap = cv2.VideoCapture(path); fps = cap.get(cv2.CAP_PROP_FPS) or 30; fr = []
        while len(fr) < 900:
            ok, f = cap.read()
            if not ok: break
            fr.append(cv2.resize(f, (W_, H_), interpolation=cv2.INTER_AREA))
        if not fr: sys.exit(f"layer: cannot read {path}")
        _LAY[path] = (fr, fps)
    fr, fps = _LAY[path]; j = int(i * fps / 60 * speed) % len(fr); return fr[j]

_CAM = {}
def camcurve(path):
    if path not in _CAM:
        import json; _CAM[path] = json.load(open(path))
    return _CAM[path]

def gblur(img, s): return img if s < .5 else cv2.GaussianBlur(img, (0, 0), s)
def mblur(img, L, ang=0):
    L = int(L)
    if L < 3: return img
    k = np.zeros((L, L), np.float32); k[L // 2, :] = 1 / L
    k = cv2.warpAffine(k, cv2.getRotationMatrix2D((L / 2, L / 2), ang, 1), (L, L)); k /= max(k.sum(), 1e-6)
    return cv2.filter2D(img, -1, k)
def xform(img, z=1, rot=0, cx=.5, cy=.5, dx=0, dy=0):
    h, w = img.shape[:2]; M = cv2.getRotationMatrix2D((w * cx, h * cy), rot, z); M[0, 2] += dx; M[1, 2] += dy
    return cv2.warpAffine(img, M, (w, h), borderMode=cv2.BORDER_REFLECT)
def radial(img, k, n=8):
    if k < .01: return img
    acc = img.astype(np.float32)
    for j in range(1, n): acc += xform(img, 1 + k * j / n).astype(np.float32)
    return (acc / n).astype(np.uint8)
def mix(a, b, t): return cv2.addWeighted(a, 1 - t, b, t, 0)
def bw(img): g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY); return cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)
def invert(img):
    n = 255 - img; n = cv2.addWeighted(n, .82, np.full_like(n, 40), 1, 0); return cv2.addWeighted(bw(n), .55, n, .45, 8)
BLURIN = [(55, .7, 0, 0), (45, 0, .45, 0), (20, 0, .1, 90), (14, 0, 0, 40), (6, 0, 0, 0), (12, 0, 0, 0), (8, 0, 0, 0), (5, 0, 0, 0), (3, 0, 0, 0)]
def blurin(img, k):
    if k < 0 or k >= len(BLURIN): return img
    s, wm, dk, st = BLURIN[k]; o = gblur(img, s)
    if st: o = mblur(o, st)
    if wm: o = mix(o, np.full_like(o, 245), wm)
    if dk: o = (o * (1 - dk)).astype(np.uint8)
    return o

def rgbsplit(img, px):
    px = int(px)
    if px < 1: return img
    b, g_, r_ = cv2.split(img); h, w = img.shape[:2]
    M = lambda d: cv2.warpAffine(r_ if d > 0 else b, np.float32([[1, 0, d], [0, 1, 0]]), (w, h), borderMode=cv2.BORDER_REFLECT)
    return cv2.merge([M(-px), g_, M(px)])
def bloom(img, k):
    if k < .01: return img
    f = img.astype(np.float32); hi = cv2.GaussianBlur(np.clip(f - 150, 0, 255), (0, 0), img.shape[1] / 60)
    return np.clip(255 - (255 - f) * (255 - hi * k) / 255, 0, 255).astype(np.uint8)
def leak(img, k, f, col=(80, 160, 255)):
    """warm light leak drifting across the frame (additive), k 0..1."""
    if k < .01: return img
    h, w = img.shape[:2]; yy, xx = np.mgrid[0:h:4, 0:w:4].astype(np.float32)
    cx = w * (.15 + .7 * (.5 + .5 * math.sin(f / 37))); cy = h * (.3 + .3 * math.cos(f / 53))
    g = np.exp(-(((xx - cx) / (w * .35)) ** 2 + ((yy - cy) / (h * .5)) ** 2))
    g = cv2.resize(g, (w, h))[..., None] * k
    return np.clip(img + g * np.array(col, np.float32), 0, 255).astype(np.uint8)
def sparkle(img, k, f, n=90):
    """glitter dust: small twinkling points drifting up (story overlay), k 0..1."""
    if k < .01: return img
    h, w = img.shape[:2]; rng = np.random.default_rng(7); P = rng.random((n, 4))
    lay = np.zeros((h, w), np.float32)
    for x, y, ph, sz in P:
        yy = (y * h - f * (0.4 + sz) * 1.2) % h; tw = .5 + .5 * math.sin(f / 6 + ph * 20)
        cv2.circle(lay, (int(x * w), int(yy)), max(1, int(1 + sz * w / 700)), float(tw), -1, cv2.LINE_AA)
    lay = cv2.GaussianBlur(lay, (0, 0), 1.2) * 1.5 + cv2.GaussianBlur(lay, (0, 0), 6) * 2
    return np.clip(img + lay[..., None] * k * np.array([200, 225, 255], np.float32), 0, 255).astype(np.uint8)
def gridshot(r, ks, i, step, W_, H_):
    """vertical strips, one clip each (clip or clip:x, x = 0..1 centre of the strip in the frame), revealed one per
    `step` frames, thin black seams. Before a strip appears its place stays black, like the reference."""
    n = len(ks); sw = W_ // n; out = np.zeros((H_, W_, 3), np.uint8)
    for j, kx in enumerate(ks):
        if i < j * step: continue
        k, _, cx = kx.partition(":"); cx = float(cx) if cx else .5
        im = r.shot(k, i); x0 = int(min(max(cx * W_ - sw / 2, 0), W_ - sw)); z = 1 + .06 * min((i - j * step) / 20, 1)
        im = xform(im, z)[:, x0:x0 + sw]; out[:, j * sw:(j + 1) * sw] = im
        if j: out[:, j * sw - 2:j * sw + 2] = 0
    return out

def _eo(u): return 1 - (1 - u) ** 3
def _sm(u): return u * u * u * (u * (u * 6 - 15) + 10)
def rev(r, k, g, nf, nt, nr, S, zp, off=0):
    """reverse pendulum by the owner's director rules (see words: rev)."""
    if g < nf:
        u = g / max(nf - 1, 1); p = S * _eo(u); z = 1 + zp * _eo(u); rot = 0; v = S * 3 * (1 - u) ** 2 / nf
    elif g < nf + nt:
        u = (g - nf) / max(nt - 1, 1); p = S; z = 1 + zp + .05 * math.sin(math.pi * u); v = 0
        rot = 2.5 * math.sin(u * math.pi * 3) * (1 - u)
    else:
        u = (g - nf - nt) / max(nr - 1, 1); p = S * (1 - _sm(u)); z = 1 + zp * (1 - _sm(u)); rot = 0
        v = S * 30 * u * u * (1 - u) ** 2 / nr
    img = r.shot(k, off + p)
    if v > .8: img = mix(img, mix(r.shot(k, off + p - v * .5), r.shot(k, off + p + v * .5), .5), .5)
    return xform(img, z, rot, cy=.45)

def grade(img, look):
    if look == "none": return img
    H, W = img.shape[:2]; x = img.astype(np.float32) / 255
    if look == "cold":                                       # lifted blacks, blue-violet shadows, soft glow, vignette
        x = .06 + x * .92; l = x.mean(2, keepdims=True); x = x + np.array([.07, .02, .03]) * (1 - l) ** 2
        x = np.clip((x - .5) * 1.08 + .5, 0, 1); glow = cv2.GaussianBlur(np.clip(x - .62, 0, 1), (0, 0), 18)
        x = 1 - (1 - x) * (1 - glow * .55); vig = .45
    elif look == "deep":                                     # deep blacks, clean whites, cold cyan
        x = np.clip((x - .5) * 1.16 + .5, 0, 1) ** 1.05; l = x.mean(2, keepdims=True)
        x = x + np.array([.06, .025, -.02]) * (1 - l) ** 2; vig = .35
    elif look == "vivid":                                    # clean contrast, a little saturation, light vignette
        x = np.clip((x - .5) * 1.1 + .5, 0, 1); l = x.mean(2, keepdims=True); x = np.clip(l + (x - l) * 1.12, 0, 1); vig = .3
    else: sys.exit(f"unknown look '{look}'")
    yy, xx = np.mgrid[0:H, 0:W]; x = x * (1 - vig * ((xx / W - .5) ** 2 + (yy / H - .5) ** 2))[..., None]
    return np.clip(x * 255, 0, 255).astype(np.uint8)

# ======================================================================================== words
# name: (what it does, where the knowledge comes from). The renderer below implements each one.
WORDS = {
    "@":       ("@N after a clip name: start N frames into the shot (shot time, at the clip's speed)", "basic"),
    "*":       ("*K after a clip name: play K times faster (time remap)", "collab guide: time remap"),
    "blurin":  ("appear out of a white smear in 9 frames (gauss 55 -> 0)", "ERROR reference fr 0-9"),
    "invert":  ("milky negative of the frame: the drop teaser; invert=1.5 adds contrast so the hero reads; invert=1.5,bw makes it a cold white negative", "ERROR reference 0.50 s"),
    "radial":  ("radial zoom blur, strength 0..0.5; ramps a>b[/frames][@start][:out|in|io]", "ERROR ref; Xenoz zoom-blur cuts"),
    "blur":    ("gaussian blur sigma", "basic"),
    "smear":   ("directional motion blur: smear=length[,angle]", "collab guide: motion blur from real speed"),
    "zoom":    ("scale: zoom=1.3 or zoom=1>1.3:out; zoom=z,cx,cy to centre on a point", "Xenoz: scale keyframes"),
    "rot":     ("rotation in degrees (rotate the way the shot already moves)", "Xenoz: edge rotation"),
    "shake":   ("shake amplitude px, must decay: shake=18>0/8:out", "collab guide: shakes with decay"),
    "white":   ("mix toward white 0..1 (flash)", "basic"),
    "bright":  ("bright=gain[,contrast]: lift a dark shot on a key moment (drop must not be dimmer than the hook)", "Fable critic v6; collab guide: fix exposure per clip"),
    "dim":     ("darken by factor (0.85 = 15 % darker)", "ERROR ref mirrored freeze"),
    "bw":      ("black and white, bw or bw=0.6 for partial", "ERROR ref; colour flips"),
    "flip":    ("mirror horizontally (owner: mirror only an inserted different shot)", "owner 2026-11-15"),
    "echo":    ("echo trail: echo=frames_back,strength", "collab guide: echo"),
    "bar":     ("censor bar: bar=x0,y0,x1,y1", "ERROR ref 7.1 s"),
    "pop":     ("black square with a dim copy inside: pop=x0,y0,x1,y1", "ERROR ref 7.15 s"),
    "split":   ("left of x shows B&W negative: split=x", "ERROR ref 7.25 s"),
    "rev":     ("reverse pendulum rev=fwd,turn,back,depth[,zoom]: ease-out into the peak, shake+zoom kick at the turn, "
                "slow start / whip / ease-in back, counter-zoom, speed blur", "owner's director rules 2026-11-15"),
    "rgb":     ("RGB split in px (ramp it on hits: rgb=14>0/6)", "Xenoz/collab: chromatic hits"),
    "bloom":   ("soft glow on the bright parts, 0..1", "AE Deep Glow, ref Yuta edit story"),
    "leak":    ("warm light leak drifting over the shot, 0..1", "ref Yuta edit transitions"),
    "sparkle": ("glitter dust overlay, 0..1 (story moods)", "ref Yuta edit story"),
    "gridstep":("frames between the strips of a GRID appearing", "ref Yuta edit 18.4 s"),
    "grid":    ("source GRID: grid=c1,c2,c3[,c4] vertical strips, gridstep=frames between strips", "ref Yuta edit 18.4 s"),
    "tr":      ("Remotion transition from the previous shot: tr=name[,frames:16][,prop:val]; names: kadr.py words", "@remotion/transitions"),
    "rfx":     ("Remotion effect on the shot: rfx=name[,prop:val|a>b]; rfx2=, rfx3= to stack", "@remotion/effects"),
    "rfx2":    ("second Remotion effect", "@remotion/effects"), "rfx3": ("third Remotion effect", "@remotion/effects"),
    "ovl":     ("Remotion overlay, screen blend: ovl=lightLeak,seed:3,hueShift:200,progress:0>1", "@remotion/effects"),
    "cam":     ("camera work extracted from a reference: cam=curve.json[,all|move|shake][,gain][,start frame] (tools/motion_extract.py)", "reference edits (measured)"),
    "flashcurve": ("white flashes on the reference's measured brightness hits: flashcurve=curve.json", "reference edits (measured)"),
    "layer":   ("video overlay: layer=path[,screen|add|multiply][,opacity or ramp][,start frame][,speed]; layer2=, layer3= stack", "Mixkit free overlays (edits/kadr/overlays.md)"),
    "layer2":  ("second overlay", "Mixkit"), "layer3": ("third overlay", "Mixkit"),
    "t":       ("t=N: segment-local time starts at N (continue a shot after an insert)", "basic"),
    "black":   ("source 'black': black frame (hold)", "ERROR ref black holds"),
    "white!":  ("source 'white': one white frame", "ERROR ref white frames"),
}

def render_frame(r, E, s, f):
    i = f - s["a"]; n = s["b"] - s["a"]; W = dict(s["words"]); li = i          # li: local time for ramps
    if "t" in W: i += int(W["t"][0])
    src = s["src"]
    if src == "black": return np.zeros((E.H, E.W, 3), np.uint8), False
    if src == "white": return np.full((E.H, E.W, 3), 248, np.uint8), False
    if src == "GRID":
        img = gridshot(r, W["grid"], i, int(W.get("gridstep", ["9"])[0]), E.W, E.H)
        if "rgb" in W: img = rgbsplit(img, val(W["rgb"][0], li, n))
        return img, True
    m = re.fullmatch(r"(\w+)(?:@([\d.]+))?(?:\*([\d.]+))?", src); k = m.group(1); st = float(m.group(2) or 0); sp = float(m.group(3) or 1)
    g = lambda key, j=0, d=None: val(W[key][j], li, n) if key in W and len(W[key]) > j else d
    if "rev" in W:
        a = [int(x) for x in W["rev"][:4]]; img = rev(r, k, i, *a, g("rev", 4, .2), off=st)
    else: img = r.shot(k, st + i * sp)
    if "echo" in W: img = mix(img, r.shot(k, st + (i - g("echo", 0, 6)) * sp), g("echo", 1, .25))
    if "blur" in W: img = gblur(img, g("blur"))
    if "smear" in W: img = mblur(img, g("smear"), g("smear", 1, 0))
    if "blurin" in W: img = blurin(img, i - int(g("blurin", 0, 0)))
    if "bright" in W:                                                    # exposure gain, contrast around mid grey
        x = img.astype(np.float32) * g("bright", 0, 1.0); c = g("bright", 1, 1.0)
        img = np.clip((x - 128) * c + 128, 0, 255).astype(np.uint8)
    if "invert" in W:
        if len(W["invert"]) > 1 and W["invert"][1] == "bw": img = bw(img)       # cold white negative, no colour cast
        img = invert(img); c = g("invert", 0, 1.0)
        if c != 1.0: img = np.clip((img.astype(np.float32) - 128) * c + 128, 0, 255).astype(np.uint8)
    if "radial" in W: img = radial(img, g("radial"))
    if "cam" in W:                                                       # camera work extracted from a reference
        cv_ = camcurve(os.path.join(E.base, W["cam"][0])); mode = W["cam"][1] if len(W["cam"]) > 1 else "all"; gain = float(W["cam"][2]) if len(W["cam"]) > 2 else 1.0
        o = int(W["cam"][3]) if len(W["cam"]) > 3 else 0                # start frame inside the curve
        j = min(li + o, len(cv_["move"]) - 1); mv = np.array(cv_["move"][j]); mv0 = np.array(cv_["move"][o]); sh = np.array(cv_["shake"][j])
        v = (mv - mv0 if mode in ("all", "move") else 0) + (sh if mode in ("all", "shake") else 0)
        z = (mv[2] / mv0[2] if mode in ("all", "move") else 1) * (1 + sh[2] if mode in ("all", "shake") else 1)
        img = xform(img, 1 + (z - 1) * gain, v[3] * gain if np.ndim(v) else 0, dx=(v[0] if np.ndim(v) else 0) * E.W * gain, dy=(v[1] if np.ndim(v) else 0) * E.H * gain)
    if "flashcurve" in W:
        cv_ = camcurve(os.path.join(E.base, W["flashcurve"][0])); j = min(li, len(cv_["flash"]) - 1); img = mix(img, np.full_like(img, 245), min(cv_["flash"][j], 1.0))
    if any(x in W for x in ("zoom", "rot", "shake")):
        sh = g("shake", 0, 0); rr = np.random.default_rng(f)
        img = xform(img, g("zoom", 0, 1), g("rot", 0, 0), g("zoom", 1, .5), g("zoom", 2, .5), sh * rr.uniform(-1, 1), sh * rr.uniform(-1, 1))
    if "flip" in W: img = cv2.flip(img, 1)
    if "dim" in W: img = (img * g("dim")).astype(np.uint8)
    if "white" in W: img = mix(img, np.full_like(img, 245), g("white"))
    if "bw" in W: img = mix(img, bw(img), g("bw", 0, 1))
    if "bar" in W: x0, y0, x1, y1 = map(int, W["bar"]); cv2.rectangle(img, (x0, y0), (x1, y1), (170, 170, 175), -1)
    if "pop" in W:
        x0, y0, x1, y1 = map(int, W["pop"]); inner = cv2.resize(img, (x1 - x0 - 16, y1 - y0 - 16))
        cv2.rectangle(img, (x0, y0), (x1, y1), (8, 8, 8), -1); img[y0 + 8:y1 - 8, x0 + 8:x1 - 8] = (inner * .45).astype(np.uint8)
    if "split" in W: x = int(W["split"][0]); img[:, :x] = bw(invert(img))[:, :x]
    if "rgb" in W: img = rgbsplit(img, g("rgb"))
    for key in [k_ for k_ in W if k_.startswith("layer")]:              # video overlays (light leaks, particles, sparks...)
        v = W[key]; path = os.path.join(E.base, v[0]); mode = v[1] if len(v) > 1 else "screen"
        op = val(v[2], li, n) if len(v) > 2 else 1.0; off = int(v[3]) if len(v) > 3 else 0; sp = float(v[4]) if len(v) > 4 else 1.0
        o = layer_frame(path, li + off, E.W, E.H, sp).astype(np.float32) * op; b_ = img.astype(np.float32)
        if mode == "add": img = np.clip(b_ + o, 0, 255).astype(np.uint8)
        elif mode == "multiply": img = np.clip(b_ * (o / 255 + (1 - op)), 0, 255).astype(np.uint8)
        else: img = np.clip(255 - (255 - b_) * (255 - o) / 255, 0, 255).astype(np.uint8)
    if "bloom" in W: img = bloom(img, g("bloom"))
    if "leak" in W: img = leak(img, g("leak"), f)
    if "sparkle" in W: img = sparkle(img, g("sparkle"), f)
    return img, True

# ======================================================================================== rules
_MOT = {}
def motion_of(E, k):
    """mean frame-to-frame change of a clip at 60 fps on a 96x128 copy (measured, tags can lie)."""
    if k not in _MOT:
        cap = cv2.VideoCapture(E.clips[k]["file"]); fps = cap.get(cv2.CAP_PROP_FPS) or 60; prev = None; d = []
        while True:
            ok, f = cap.read()
            if not ok: break
            g = cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), (96, 128)).astype(np.float32)
            if prev is not None: d.append(np.abs(g - prev).mean())
            prev = g
        _MOT[k] = float(np.mean(d)) * fps / 60 if d else 0.0
    return _MOT[k]
def check(E, measure=True):
    """the editing knowledge as checks. Returns (errors, warnings, notes)."""
    err, warn, note = [], [], []
    at = lambda s: f"line {s['line']}"
    # owner: never a video without music
    if not E.track or not os.path.exists(E.track): err.append("MUSIC: no track (owner: never send a video without music)")
    # timeline covers every frame once
    cover = np.zeros(E.N, int)
    for s in E.segs: cover[max(s["a"], 0):min(s["b"], E.N)] += 1
    gaps = np.nonzero(cover == 0)[0]; over = np.nonzero(cover > 1)[0]
    if len(gaps): warn.append(f"GAP: frames without a segment render black: {gaps[:8].tolist()}{'...' if len(gaps) > 8 else ''}")
    if len(over): warn.append(f"OVERLAP: frames covered twice (first wins): {over[:8].tolist()}")
    for s in E.segs:
        m = re.fullmatch(r"(\w+)", s["src"].split("@")[0].split("*")[0]); k = m.group(1)
        if k not in ("black", "white", "GRID") and k not in E.clips: err.append(f"{at(s)}: unknown clip '{k}'")
        for w, v in s["words"]:
            if w == "tr" and v and v[0] not in TRANS_NAMES: err.append(f"{at(s)}: unknown transition '{v[0]}' (known: {', '.join(TRANS_NAMES)})")
            if w in ("rfx", "rfx2", "rfx3", "ovl") and v and v[0] not in FX_NAMES: err.append(f"{at(s)}: unknown effect '{v[0]}' (known: {', '.join(FX_NAMES)})")
            if w in ("rfx", "rfx2", "rfx3", "ovl") and not os.environ.get("KADR_GPU"):
                err.append(f"{at(s)}: NO-GPU: Remotion effects render blank without a GPU (tested 2026-11-16); use KADR words "
                           f"(bloom, leak, rgb, sparkle, radial) or run on a GPU server with KADR_GPU=1")
            if w not in WORDS: err.append(f"{at(s)}: unknown word '{w}' (kadr.py words)")
        W = dict(s["words"])
        # owner reverse rules: no talking/laughing mouth, needs motion
        if "rev" in W and k in E.clips:
            face = E.clips[k]["tags"].get("face")
            if face in ("talk", "laugh"): err.append(f"{at(s)}: REVERSE-FACE: clip {k} has face={face}: lips give a reverse away")
            if E.clips[k]["tags"].get("motion") == "low": warn.append(f"{at(s)}: REVERSE-MOTION: clip {k} barely moves, the reverse will not read")
            if E.clips[k]["tags"].get("face") == "hidden": err.append(f"{at(s)}: HERO-FACE: the reverse shows the hero without a face (back, covered): the face must be visible")
            mv = motion_of(E, k)
            if mv < 1.2: warn.append(f"{at(s)}: REVERSE-MOTION: clip {k} measured motion {mv:.1f} (< 1.2): the reverse will not read, whatever the tags say")
            hero = E.clips[k]["tags"].get("hero")
            if hero is None: err.append(f"{at(s)}: HERO: tag clip {k} with hero=yes|no (is the main character visible?)")
            elif hero != "yes": err.append(f"{at(s)}: HERO: the reverse shows no main character (clip {k}): the viewer must see the hero")
        # pros: shake decays, never constant
        if "shake" in W and ">" not in W["shake"][0]: err.append(f"{at(s)}: SHAKE-DECAY: shake must decay (e.g. shake=18>0/8:out)")
        # owner: mirror only on an inserted different shot
        if "flip" in W:
            nb = [x["src"].split("@")[0] for x in E.segs if x["b"] == s["a"] or x["a"] == s["b"]]
            if s["src"].split("@")[0] in nb: err.append(f"{at(s)}: MIRROR: mirror the inserted different shot, not the shot itself")
    # a clip must not contain a cut to another scene (measured; Fable: wrong-scene tails)
    for k, c in E.clips.items():
        if c["tags"].get("fx") == "flash": continue                  # effect shots (flashes, splashes) were checked by eye
        cap = cv2.VideoCapture(c["file"]); prev = None; j = 0; hist = []
        while True:
            ok, fr = cap.read()
            if not ok: break
            g = cv2.resize(fr, (64, 36)).astype(np.float32)
            if j >= 4: hist.append(g)
            if prev is not None and (np.abs(g - prev).mean() > 30 or (len(hist) > 4 and np.abs(g - hist[-5]).mean() > 45)):
                err.append(f"line {c['line']}: SCENE-CUT: clip {k} jumps to another scene at its frame {j}: trim the clip"); break
            prev = g; j += 1
    # every voice line gets a subtitle (owner: subtitles like the reference)
    for v in E.voices:
        if not os.path.exists(v["file"]): err.append(f"line {v['line']}: voice file missing")
        t0 = int(v["at"] * E.fps)
        if not any(s["a"] - 30 <= t0 <= s["b"] for s in E.subs): warn.append(f"line {v['line']}: SUB: voice line at {v['at']} s has no subtitle")
    # opening must hook
    first = [s for s in E.segs if s["a"] == 0]
    if not first or first[0]["src"] in ("black", "white"): err.append("HOOK: the video must open on a strong shot, not black")
    elif first[0]["src"].split("@")[0].split("*")[0] in E.clips and E.clips[first[0]["src"].split("@")[0].split("*")[0]]["tags"].get("hero") == "no":
        err.append("HERO: the opening shot shows no main character")
    elif first[0]["b"] < .3 * E.fps: warn.append("HOOK: first shot shorter than 0.3 s: unclear flicker at the start")
    # cuts on the beat
    if E.beats:
        grid = np.array(E.beats) * E.fps; cuts = sorted({s["a"] for s in E.segs if s["a"] > 0 and s["src"] not in ("black",)})
        on = [c for c in cuts if np.min(np.abs(grid - c)) <= 2]
        note.append(f"BEAT: {len(on)}/{len(cuts)} cuts within 2 frames of a beat")
    # loop ending
    if E.segs:
        last = max(E.segs, key=lambda s: s["b"]); drop = [s for s in E.segs if "rev" in dict(s["words"])]
        if drop and last["src"] == drop[-1]["src"]: note.append("LOOP: ends on the drop material: the video loops")
    # measured: two dark shots in a row
    if measure:
        r = R(E); prev = None
        for s in sorted(E.segs, key=lambda s: s["a"]):
            if s["src"] in ("black", "white") or s["b"] - s["a"] < 6: continue
            k = s["src"].split("@")[0].split("*")[0]
            if k not in E.clips: continue
            img, _ = render_frame(r, E, s, (s["a"] + s["b"]) // 2); lum = float(img.mean())
            if prev and prev[1] < 45 and lum < 45 and prev[0] != k: warn.append(f"{at(s)}: DARK-PAIR: two dark shots in a row ({prev[0]}, {k})")
            prev = (k, lum)
    return err, warn, note

def draw_subs(img, E, f):
    on = [s for s in E.subs if s["a"] <= f < s["b"]]
    if not on: return img
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    path, rel = E.font or ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", .045)
    fnt = ImageFont.truetype(path, int(E.H * rel)); t = f / E.fps
    pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB)).convert("RGBA")
    for s in on:
        txt = " ".join(w for w, wt in s["words"] if wt <= t + 1e-6)
        if not txt: continue
        lay = Image.new("RGBA", pil.size, (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
        tw = d.textlength(txt, font=fnt); x = (E.W - tw) / 2; y = E.H * .86
        d.text((x, y), txt, font=fnt, fill=(0, 0, 0, 200), stroke_width=int(E.H * .006), stroke_fill=(0, 0, 0, 160))
        glow = lay.filter(ImageFilter.GaussianBlur(E.H * .008)); pil = Image.alpha_composite(pil, glow)
        d2 = ImageDraw.Draw(pil); d2.text((x, y), txt, font=fnt, fill=(255, 255, 255, 255))
    return cv2.cvtColor(np.array(pil.convert("RGB")), cv2.COLOR_RGB2BGR)

def mix_audio(E, out_wav):
    """music + voice lines; the music ducks under the voices (sidechain), loudness -14 LUFS."""
    if not E.voices:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", E.track, "-t", f"{E.N / E.fps:.3f}", "-af", "loudnorm=I=-14:TP=-1", out_wav], check=True); return
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", E.track]; fl = []; lab = []
    for j, v in enumerate(E.voices):
        cmd += ["-i", v["file"]]; d = int(v["at"] * 1000)
        fl.append(f"[{j + 1}:a]atrim={v['a']}:{v['b']},asetpts=PTS-STARTPTS,afade=t=in:d=0.04,afade=t=out:st={v['b'] - v['a'] - 0.08:.3f}:d=0.08,"
                  f"volume={v['gain']},adelay={d}|{d},apad[v{j}]"); lab.append(f"[v{j}]")
    n = len(lab)
    fl.append(f"{''.join(lab)}amix=inputs={n}:normalize=0,asplit=2[vo][sc]")
    fl.append("[0:a][sc]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=300[mu]")
    fl.append(f"[mu][vo]amix=inputs=2:normalize=0,atrim=0:{E.N / E.fps:.3f},loudnorm=I=-14:TP=-1[a]")
    subprocess.run(cmd + ["-filter_complex", ";".join(fl), "-map", "[a]", out_wav], check=True)

# ======================================================================================== Remotion bridge
# tr=   transition from the previous segment into this one:  tr=crossZoom[,frames:16][,strength:0.6]
# rfx=  Remotion effect on this segment's frames:          rfx=glow[,intensity:0.6] (several: rfx=... rfx2=...)
# ovl=  Remotion overlay screen-blended over the segment:   ovl=lightLeak,seed:3,hueShift:200,progress:0>1
# Param values: number, text, or a ramp a>b (optionally a>b~in|out|io) animated over the clip.
FXDIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kadrfx")
# tested on this CPU server 2026-11-16 (demo sheet edits/kadr/transitions-demo.md); clockWipe and iris fail
# ("Malformed path data"), dreamyZoom renders blank without a GPU
TRANS_NAMES = ["fade", "slide", "wipe", "cube", "flip", "bookFlip", "zoomBlur", "filmBurn", "linearBlur",
               "zoomInOut", "dissolve", "ripple", "crosswarp", "crossZoom", "swap", "pushCut", "blurSlide"]
FX_NAMES = ["glow", "chromaticAberration", "shatter", "tear", "lightTrail", "starburst", "tvSignalOff", "shine", "lightLeak", "zoomBlur",
            "filmBurn", "barrelDistortion", "noiseDisplacement", "pixelDissolve", "scanlines", "halftone", "outline", "vignette", "wave",
            "fisheye", "mirror", "lensBlur", "evolve"]

def fxspec(vals):
    name = vals[0]; props = {}; frames = None
    for kv in vals[1:]:
        k, _, v = kv.partition(":")
        m = re.fullmatch(r"(-?[\d.]+)>(-?[\d.]+)(?:~(\w+))?", v)
        if m: val_ = [float(m.group(1)), float(m.group(2))] + ([m.group(3)] if m.group(3) else [])
        else:
            try: val_ = float(v)
            except ValueError: val_ = {"true": True, "false": False}.get(v, v)
        if k == "frames": frames = int(val_)
        else: props[k] = val_
    return name, props, frames

def write_mp4(frames, path, fps):
    h, w = frames[0].shape[:2]
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
                          "-c:v", "libx264", "-crf", "12", "-pix_fmt", "yuv420p", path], stdin=subprocess.PIPE)
    for f in frames: p.stdin.write(f.tobytes())
    p.stdin.close(); p.wait()

def read_mp4(path, W, H):
    cap = cv2.VideoCapture(path); out = []
    while True:
        ok, f = cap.read()
        if not ok: break
        out.append(cv2.resize(f, (W, H)) if f.shape[1] != W else f)
    return out

def remotion_pass(E, r, segs, out):
    """render every tr=/rfx=/ovl= through Remotion once (cached), return {frame: image} replacements."""
    import hashlib, json
    work = out + ".fx"; os.makedirs(work, exist_ok=True); jobs = []; plan = []
    def pix(f, s):                                            # graded KADR pixels of segment s at frame f (may be outside s)
        img, gr = render_frame(r, E, s, f); return grade(img, E.look) if gr else img
    for n, s in enumerate(segs):
        W_ = dict(s["words"])
        if "tr" in W_ and n:
            name, props, T = fxspec(W_["tr"]); T = T or 16; c = s["a"]; a0 = c - T // 2; prev = segs[n - 1]
            A = [pix(f, prev) for f in range(a0, a0 + T)]; B = [pix(f, s) for f in range(a0, a0 + T)]
            plan.append(("tr", a0, T, dict(trans=dict(name=name, props=props)), A, B))
        for key in [k for k in W_ if k.startswith("rfx")]:
            name, props, _ = fxspec(W_[key])
            plan.append(("rfx", s["a"], s["b"] - s["a"], dict(effects=[dict(name=name, props=props)]), None, None))
        if "ovl" in W_:
            name, props, _ = fxspec(W_["ovl"])
            plan.append(("ovl", s["a"], s["b"] - s["a"], dict(overlay=dict(name=name, props=props)), None, None))
    if not plan: return {}
    rep_ = {}; ovl = {}; todo = []
    for kind, a0, T, extra, A, B in plan:                        # rfx stacks on whatever is already there
        if kind == "rfx": A = [rep_.get(f) if f in rep_ else pix(f, next(x for x in segs if x["a"] <= f < x["b"])) for f in range(a0, a0 + T)]
        key = hashlib.md5((kind + json.dumps(extra, sort_keys=True) + str(T) +
                           ("" if A is None else str([float(x.mean()) for x in A[::3]])) + ("" if B is None else str([float(x.mean()) for x in B[::3]]))).encode()).hexdigest()[:12]
        d = os.path.join(work, key); os.makedirs(d, exist_ok=True); res = os.path.join(d, "out.mp4")
        if not os.path.exists(res):
            if A is not None: write_mp4(A, os.path.join(d, "a.mp4"), E.fps)
            if B is not None: write_mp4(B, os.path.join(d, "b.mp4"), E.fps)
            props = dict(w=E.W, h=E.H, fps=E.fps, frames=T, a="a.mp4", b="b.mp4", **extra)
            subprocess.run(["node", os.path.join(FXDIR, "render.mjs"), "/dev/stdin"], input=json.dumps([dict(id=key, dir=d, out=res, props=props)]).encode(),
                           check=True, cwd=FXDIR)
        got = read_mp4(res, E.W, E.H)
        for k, im in enumerate(got[:T]):
            if kind == "ovl": ovl[a0 + k] = im
            else: rep_[a0 + k] = im
        print(f"remotion {kind} {extra.get('trans', extra.get('effects', [extra.get('overlay')]))} frames {a0}-{a0 + T}")
    return rep_, ovl

def render(E, out):
    r = R(E); segs = sorted(E.segs, key=lambda s: s["a"])
    rp = remotion_pass(E, r, segs, out); REP, OVL = rp if rp else ({}, {})
    wav = out + ".mix.wav"; mix_audio(E, wav); E.track = wav
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{E.W}x{E.H}", "-r", str(E.fps), "-i", "-",
                          "-i", E.track, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-crf", "16", "-preset", "medium",
                          "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", out], stdin=subprocess.PIPE)
    for f in range(E.N):
        if f in REP: img = REP[f]
        else:
            s = next((x for x in segs if x["a"] <= f < x["b"]), None)
            img, gr = render_frame(r, E, s, f) if s else (np.zeros((E.H, E.W, 3), np.uint8), False)
            if gr: img = grade(img, E.look)
        if f in OVL: o = OVL[f].astype(np.float32); img = np.clip(255 - (255 - img.astype(np.float32)) * (255 - o) / 255, 0, 255).astype(np.uint8)
        img = draw_subs(img, E, f)
        p.stdin.write(img.tobytes())
    p.stdin.close(); p.wait(); os.remove(wav); print("done", out)

def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ("check", "render", "words"): sys.exit(__doc__)
    if sys.argv[1] == "words":
        for k, (d, src) in WORDS.items(): print(f"{k:8s} {d}   [{src}]")
        print("\nRemotion transitions (tr=):", ", ".join(TRANS_NAMES)); print("Remotion effects (rfx=, ovl=):", ", ".join(FX_NAMES))
        return
    E = parse(sys.argv[2]); err, warn, note = check(E)
    for x in err: print("ERROR  ", x)
    for x in warn: print("warning", x)
    for x in note: print("note   ", x)
    if err: sys.exit(1)
    if sys.argv[1] == "render": render(E, sys.argv[3])

if __name__ == "__main__": main()
