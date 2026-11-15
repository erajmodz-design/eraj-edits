"""Frame-exact copy of the mechanics of the football "ERROR" reference (10.7 s, 3:4, 60 fps) on our own footage.

usage: error_edit.py plan.json out.mp4
plan: {"track": wav, "clips": {"A": {"file": mp4, "off": 0, "speed": .6}, ...}, "glitch": {...}}
The timeline below is measured from the reference frame by frame (notes/ref_football_error_edit.md);
every effect starts and ends on the same frame number as in the reference, so its own sound fits.
"""
import json, subprocess, sys
import numpy as np, cv2

P = json.load(open(sys.argv[1])); OUT = sys.argv[2]
W, H, FPS, N = 720, 960, 60, 642
CL = {}
for k, c in P["clips"].items():
    cap = cv2.VideoCapture(c["file"]); fps = cap.get(cv2.CAP_PROP_FPS); fr = []
    while True:
        ok, f = cap.read()
        if not ok: break
        fr.append(cv2.resize(f, (W, H), interpolation=cv2.INTER_AREA))
    CL[k] = dict(fr=fr, step=fps / FPS * c.get("speed", 1.0), off=c.get("off", 0))

def shot(k, i):
    """frame i (output frames since the shot started, may be fractional) of clip k, played at its speed."""
    c = CL[k]; j = int(round(c["off"] + i * c["step"])); return c["fr"][min(max(j, 0), len(c["fr"]) - 1)].copy()

# ------------------------------------------------------------------ effects
def gblur(img, s): return img if s < .5 else cv2.GaussianBlur(img, (0, 0), s)
def mblur(img, L, ang=0):
    L = int(L)
    if L < 3: return img
    k = np.zeros((L, L), np.float32); k[L // 2, :] = 1 / L
    k = cv2.warpAffine(k, cv2.getRotationMatrix2D((L / 2, L / 2), ang, 1), (L, L)); k /= max(k.sum(), 1e-6)
    return cv2.filter2D(img, -1, k)
def zoom(img, z, cx=.5, cy=.5):
    M = cv2.getRotationMatrix2D((W * cx, H * cy), 0, z); return cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT)
def radial(img, k, n=8):
    if k < .01: return img
    acc = img.astype(np.float32)
    for j in range(1, n): acc += zoom(img, 1 + k * j / n).astype(np.float32)
    return (acc / n).astype(np.uint8)
def mix(a, b, t): return cv2.addWeighted(a, 1 - t, b, t, 0)
def white(img, t): return mix(img, np.full_like(img, 245), t)
def bw(img): g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY); return cv2.cvtColor(g, cv2.COLOR_GRAY2BGR)
def invert(img):
    n = 255 - img; n = cv2.addWeighted(n, .82, np.full_like(n, 40), 1, 0)                 # soft milky negative
    return cv2.addWeighted(bw(n), .55, n, .45, 8)
BLACK = np.zeros((H, W, 3), np.uint8); WHITE = np.full((H, W, 3), 248, np.uint8)

# blur-in from a white smear (reference frames 0-9): (gauss sigma, white mix, darken, horizontal streak)
BLURIN = [(55, .7, 0, 0), (45, 0, .45, 0), (20, 0, .1, 90), (14, 0, 0, 40), (6, 0, 0, 0), (12, 0, 0, 0), (8, 0, 0, 0), (5, 0, 0, 0), (3, 0, 0, 0)]
def blurin(img, k):
    if k >= len(BLURIN): return img
    s, wm, dk, st = BLURIN[k]; o = gblur(img, s)
    if st: o = mblur(o, st)
    if wm: o = white(o, wm)
    if dk: o = (o * (1 - dk)).astype(np.uint8)
    return o

def sq(img, x0, y0, x1, y1, inner=None):
    out = img.copy(); cv2.rectangle(out, (x0, y0), (x1, y1), (8, 8, 8), -1)
    if inner is not None:                                   # a tiny dim copy inside, like the reference's pop squares
        r = cv2.resize(inner, (x1 - x0 - 16, y1 - y0 - 16)); out[y0 + 8:y1 - 8, x0 + 8:x1 - 8] = (r * .45).astype(np.uint8)
    return out


# ------------------------------------------------------------------ reverse by the owner's director rules (2026-11-15)
# forward with ease-out into the peak of the action -> turn point (near-freeze, zoom kick, shake, small rotation hide the
# join) -> reverse: slow start, whip in the middle, ease-in stop. Counter-zoom: zoom in on the forward pass, zoom out on
# the reverse. Motion blur follows the playback speed (averaged neighbour frames; clips are optical-flow interpolated).
def _eo(u): return 1 - (1 - u) ** 3
def _sm(u): return u * u * u * (u * (u * 6 - 15) + 10)
def rev(k, g, nf, nt, nr, S, zp=.2, off=0):
    if g < nf:
        u = g / max(nf - 1, 1); p = S * _eo(u); z = 1 + zp * _eo(u); rot = 0; v = S * 3 * (1 - u) ** 2 / nf
    elif g < nf + nt:
        u = (g - nf) / max(nt - 1, 1); p = S; z = 1 + zp + .05 * np.sin(np.pi * u); v = 0
        rot = 2.5 * np.sin(u * np.pi * 3) * (1 - u)                    # shake at the turn
    else:
        u = (g - nf - nt) / max(nr - 1, 1); p = S * (1 - _sm(u)); z = 1 + zp * (1 - _sm(u)); rot = 0
        v = S * 30 * u * u * (1 - u) ** 2 / nr
    img = shot(k, off + p)
    if v > .8:                                                     # blur from the frames passed at this speed
        img = cv2.addWeighted(img, .5, cv2.addWeighted(shot(k, off + p - v * .5), .5, shot(k, off + p + v * .5), .5, 0), .5, 0)
    M = cv2.getRotationMatrix2D((W / 2, H * .45), rot, z)
    return cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT)

G = P.get("glitch", {})
def frame(f):
    # intro: hook clip A repeated on the beats, black between, invert-flash teasers of the drop shot B
    for a, b in ((0, 30), (69, 99), (140, 163), (177, 201)):
        if a <= f < b: return blurin(shot("A", f - a), f - a)
    if 30 <= f < 34 or 99 <= f < 103 or 246 <= f < 250 or 560 <= f < 564: return invert(shot("R1", 75))
    if f in (34, 103, 250, 564): return radial(invert(shot("R1", 75)), .35)
    if f in (35, 251, 565): return mblur(gblur(shot("R1", 2), 6), 120, 20)
    if 36 <= f < 69 or 104 <= f < 140 or 163 <= f < 177 or 201 <= f < 216: return BLACK
    if f == 216: return WHITE
    if 217 <= f < 246: return blurin(shot("A", f - 217), f - 216)
    # drop: B whips in (same frames again at 566 for the loop ending)
    # drop (252-291): Gojo's strike with flying debris (toji 269.3 s): forward into the peak (arm up), the mirrored
    # flash of another shot (eyes) covers the turn, then the reverse back; 292-369: Red swirl, reverse whip on beat 336
    if 252 <= f < 292 or 566 <= f < 606:
        g = f - (252 if f < 566 else 566)
        if 20 <= g < 26: return (cv2.flip(zoom(shot("X", g - 20), 1.08), 1) * .85).astype(np.uint8)
        img = rev("R1", g, 20, 0, 14, 50, zp=.25) if g < 20 else rev("R1", g - 6, 20, 0, 14, 50, zp=.25)
        if g < 4: img = mblur(img, 120 * (1 - g / 4) ** 1.5, 0)
        return img
    if 292 <= f < 370 or 606 <= f < N:
        g = f - 292 if f < 606 else f - 606
        img = rev("R2", g, 40, 4, 34, int(len(CL["R2"]["fr"]) * .92), zp=.12)
        if 366 <= f < 370: img = radial(img, .1 * (f - 365))
        return img
    # D: radial zoom-in with echo (370-406), smear and white flash into E
    if 370 <= f < 407:
        i = f - 370; img = shot("D", i)
        k = max(0, .45 * (1 - i / 22)) ** 1.3
        if k > .01: img = mix(radial(img, k, 10), shot("D", max(i - 6, 0)), .25 * k / .45)
        if f >= 404: img = mblur(img, 40 * (f - 403), 80)
        return zoom(img, 1.05 + .08 * i / 36)
    if f in (407, 408): return mblur(gblur(shot("E", 0), 10), 160, 80)
    if f == 409: return WHITE
    # E: soft blur-in, then the glitch pack: censor bar, black squares, split negative/colour, B&W
    if 410 <= f < 446:
        i = f - 410; img = shot("E", i)
        if i < 4: img = white(gblur(img, 30 - i * 7), .5 * (1 - i / 4))
        if 425 <= f < 429:
            img = mix(img, bw(img), .7); x0, y0, x1, y1 = G["bar"]
            cv2.rectangle(img, (x0, y0), (x1, y1), (170, 170, 175), -1)
        if 429 <= f < 434:
            img = sq(img, *G["sq1"], inner=img)
            if f >= 431: img = sq(img, *G["sq2"], inner=img)
            if f < 432: img = mix(img, bw(img), .6)
        if 434 <= f < 440:
            s = G.get("split", W // 2); neg = bw(invert(img)); img[:, :s] = neg[:, :s]
        if 440 <= f < 444: img = bw(img)
        if f >= 444: img = mblur(img, 70 * (f - 443), 0)
        return img
    # F: climax, close (F1) and wide (F2) swapped on the beats, radial zoom-in at each switch, punch on the orb
    if 446 <= f < 474: i = f - 446; return zoom(radial(shot("F1", i), max(0, .4 * (1 - i / 6))), 1.0 + .05 * i / 28)
    if 474 <= f < 491: i = f - 474; return zoom(shot("F2", i), 1.0 + .03 * i / 17)
    if 491 <= f < 505:                                                     # close-up replays from the start (measured)
        i = f - 491; img = shot("F1", 2 + i * 1.4); z = 1.05 + .25 * (1 - (1 - min(i / 6, 1)) ** 3)
        img = zoom(radial(img, max(0, .35 * (1 - i / 4))), z, *G.get("orb", (.4, .5)))
        if f >= 502: img = radial(img, .1 * (f - 501))
        return img
    if 505 <= f < 520: i = f - 505; return zoom(shot("F2", 17 + i), 1.03 + .03 * i / 15)
    if f == 520 or f == 530: return WHITE
    if 521 <= f < 530: i = f - 521; return bw(gblur(shot("F2", 32 + i), 26 * (1 - i / 9) + 2))
    if f == 531: return white(gblur(shot("A", 0), 40), .3)
    if 532 <= f < 560: return blurin(shot("A", f - 532), f - 530)
    return BLACK

def grade(img):
    x = img.astype(np.float32) / 255
    x = .06 + x * .92                                                     # lifted blacks
    l = x.mean(2, keepdims=True)
    x = x + np.array([.07, .02, .03]) * (1 - l) ** 2                      # blue-violet shadows (BGR)
    x = np.clip((x - .5) * 1.08 + .5, 0, 1)
    glow = cv2.GaussianBlur(np.clip(x - .62, 0, 1), (0, 0), 18)
    x = 1 - (1 - x) * (1 - glow * .55)
    yy, xx = np.mgrid[0:H, 0:W]; v = ((xx / W - .5) ** 2 + (yy / H - .5) ** 2)
    x = x * (1 - .45 * v)[..., None]
    return np.clip(x * 255, 0, 255).astype(np.uint8)

GRADE_SKIP = set()
p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                      "-i", P["track"], "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-crf", "16", "-preset", "medium",
                      "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", OUT], stdin=subprocess.PIPE)
for f in range(N):
    img = frame(f)
    if not (img is BLACK or img is WHITE): img = grade(img)
    p.stdin.write(img.tobytes())
p.stdin.close(); p.wait(); print("done", OUT)
