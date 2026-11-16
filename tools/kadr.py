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
    def __init__(s): s.W, s.H, s.fps, s.N = 1080, 1080, 60, 0; s.track = None; s.beats = []; s.look = "none"; s.clips = {}; s.segs = []; s.lets = {}; s.src = ""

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
    E = Edit(); E.src = path; base = os.path.dirname(os.path.abspath(path))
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
        if k not in s.cache:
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
        if k not in ("black", "white") and k not in E.clips: err.append(f"{at(s)}: unknown clip '{k}'")
        for w, _ in s["words"]:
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

def render(E, out):
    r = R(E); segs = sorted(E.segs, key=lambda s: s["a"])
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{E.W}x{E.H}", "-r", str(E.fps), "-i", "-",
                          "-i", E.track, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-crf", "16", "-preset", "medium",
                          "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", out], stdin=subprocess.PIPE)
    for f in range(E.N):
        s = next((x for x in segs if x["a"] <= f < x["b"]), None)
        img, gr = render_frame(r, E, s, f) if s else (np.zeros((E.H, E.W, 3), np.uint8), False)
        if gr: img = grade(img, E.look)
        p.stdin.write(img.tobytes())
    p.stdin.close(); p.wait(); print("done", out)

def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ("check", "render", "words"): sys.exit(__doc__)
    if sys.argv[1] == "words":
        for k, (d, src) in WORDS.items(): print(f"{k:8s} {d}   [{src}]")
        return
    E = parse(sys.argv[2]); err, warn, note = check(E)
    for x in err: print("ERROR  ", x)
    for x in warn: print("warning", x)
    for x in note: print("note   ", x)
    if err: sys.exit(1)
    if sys.argv[1] == "render": render(E, sys.argv[3])

if __name__ == "__main__": main()
