"""Region-bound Gojo effects: glow on the irises only, cyan rim light on the hair edges only.

eyes(img, subject_mask) -> list of iris blobs (cx, cy, r) found by colour + shape inside the character
eye_glow(img, blobs, k, t) -> glow, star rays and sparks centred on each iris (k = intensity 0..1, t = time)
hair_rim(img, subject_mask, k, light=(-1,-1)) -> rim light on the edges of the white hair, from the light side
Nothing here brightens the whole frame: every layer is masked to the eyes or the hair.
"""
import numpy as np, cv2

CYAN = np.array([255, 235, 120], np.float32)       # BGR, Six Eyes cyan
CORE = np.array([255, 250, 225], np.float32)

def eyes(img, mask=None, max_n=3):
    a = _eyes(img, mask, max_n, 5); b = _eyes(img, mask, max_n, max(9, img.shape[1] // 40))
    ra = max([e[2] for e in a], default=0); rb = max([e[2] for e in b], default=0)
    found = b if rb > ra * 1.6 else a                               # cracked / textured iris: glue fragments
    big = _hough(img)                                               # large irises: the dark circular outline is the best cue
    grown = sorted(big + [_grow(img, e) for e in found], key=lambda e: -e[2]); out = []
    for e in grown:                                                 # one ring per iris: drop blobs inside a bigger one
        if all(np.hypot(e[0] - o[0], e[1] - o[1]) > o[2] * .9 for o in out): out.append(e)
    return out

def _hough(img):
    h, w = img.shape[:2]; g = cv2.medianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), 7)
    c = cv2.HoughCircles(g, cv2.HOUGH_GRADIENT, dp=2, minDist=w * .3, param1=80, param2=60, minRadius=int(w * .1), maxRadius=int(w * .3))
    if c is None: return []
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV); cyan = (hsv[..., 0] >= 78) & (hsv[..., 0] <= 118) & (hsv[..., 1] >= 35)
    out = []
    for x, y, r in c[0][:4]:
        m = np.zeros((h, w), np.uint8); cv2.circle(m, (int(x), int(y)), int(r * .8), 1, -1)
        if m.sum() and cyan[m > 0].mean() >= .42: out.append((float(x), float(y), float(r)))
    return out[:2]

def _grow(img, e):
    """grow the iris from the detected seed with looser colour limits, so the glow follows the real iris edge."""
    cx, cy, r = e; h, w = img.shape[:2]; R = int(r * 4)
    x0, y0, x1, y1 = max(0, int(cx - R)), max(0, int(cy - R)), min(w, int(cx + R)), min(h, int(cy + R))
    hsv = cv2.cvtColor(img[y0:y1, x0:x1], cv2.COLOR_BGR2HSV); H, S, V = cv2.split(hsv)
    loose = ((H >= 78) & (H <= 118) & (S >= 38) & (V >= 45)).astype(np.uint8)
    dark = (V < 90).astype(np.uint8)                                # pupil and iris lines belong to the eye too
    m = cv2.morphologyEx(loose | (dark & cv2.dilate(loose, np.ones((9, 9), np.uint8))), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    n, lab = cv2.connectedComponents(m, 8); sx, sy = int(cx - x0), int(cy - y0)
    if not (0 <= sy < lab.shape[0] and 0 <= sx < lab.shape[1]) or lab[sy, sx] == 0: return e
    comp = (lab == lab[sy, sx]).astype(np.uint8); ys, xs = np.nonzero(comp)
    a = comp.sum(); bw, bh = np.ptp(xs) + 1, np.ptp(ys) + 1
    if a < np.pi * r * r * .9 or not (.5 < bw / bh < 2.0) or a / (bw * bh) < .45: return e
    return (float(xs.mean() + x0), float(ys.mean() + y0), float(np.sqrt(a / np.pi)))

def _eyes(img, mask=None, max_n=3, close=5):
    """iris = bright cyan-blue, roundish blob that has a dark pupil inside (sky gaps have none)."""
    h, w = img.shape[:2]; hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV); H, S, V = cv2.split(hsv)
    m = ((H >= 85) & (H <= 112) & (S >= 100) & (V >= 140)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((close, close), np.uint8))
    n, lab, st, cen = cv2.connectedComponentsWithStats(m, 8); A = h * w; out = []
    use_mask = mask is not None and (mask > .5).mean() > .05
    for i in range(1, n):
        x, y, bw, bh, a = st[i]
        if not (A * 0.00012 < a < A * 0.08 and 0.4 < bw / max(bh, 1) < 2.4): continue
        fill = a / (bw * bh)
        if fill < 0.30: continue
        comp = (lab[y:y + bh, x:x + bw] == i).astype(np.uint8); ff = comp.copy(); pad = np.zeros((bh + 2, bw + 2), np.uint8)
        cv2.floodFill(ff, pad, (0, 0), 1) if comp[0, 0] == 0 else None
        holes = ((ff == 0) & (comp == 0)).sum() / a                      # pupil / highlight inside the iris
        vin = V[y:y + bh, x:x + bw][comp > 0]; box = V[y:y + bh, x:x + bw]
        darker = (box < np.median(vin) * .72).mean() if len(vin) else 0
        if holes < 0.01 and darker < 0.02: continue                        # needs a pupil (sky gaps have none)
        cx, cy = cen[i]
        if use_mask and cv2.dilate((mask > .5).astype(np.uint8), np.ones((25, 25), np.uint8))[int(cy), int(cx)] == 0: continue
        out.append((float(cx), float(cy), float(np.sqrt(a / np.pi)), int(a)))
    out.sort(key=lambda b: -b[3])
    if out:                                       # partner eye: same colour, roughly round, on the same line, no pupil test
        cx0, cy0, r0, _ = out[0]
        for i in range(1, n):
            x, y, bw, bh, a = st[i]; cx, cy = cen[i]
            if any(abs(cx - o[0]) < 2 and abs(cy - o[1]) < 2 for o in out): continue
            if A * 0.00005 < a < out[0][3] * 1.3 and 0.4 < bw / max(bh, 1) < 2.6 and a / (bw * bh) > .3 \
               and abs(cy - cy0) < r0 * 2.5 and r0 * 2 < abs(cx - cx0) < r0 * 14:
                out.append((float(cx), float(cy), float(np.sqrt(a / np.pi)), int(a)))
    return [b[:3] for b in out[:max_n]]

def eye_glow(img, blobs, k=1.0, t=0.0, rays_on=True):
    """glow hugs the iris rim and spills a little around it; the iris itself keeps its drawing."""
    if not blobs or k <= 0.01: return img
    h, w = img.shape[:2]; f = img.astype(np.float32)
    ring = np.zeros((h, w), np.float32); halo = np.zeros((h, w), np.float32); rays = np.zeros((h, w), np.float32)
    for cx, cy, r in blobs:
        c = (int(cx), int(cy))
        cv2.circle(ring, c, max(2, int(r)), 1.0, max(1, int(r * .25)), cv2.LINE_AA)
        cv2.circle(halo, c, max(3, int(r * 1.05)), 1.0, -1)
        if rays_on:
            L = r * (1.8 + .8 * np.sin(t * 6.0)) * k
            for ang in (0, 90):
                a = np.deg2rad(ang + 8 * np.sin(t * 1.5)); dx, dy = np.cos(a) * L * (1.6 if ang == 0 else 1), np.sin(a) * L
                cv2.line(rays, (int(cx - dx), int(cy - dy)), (int(cx + dx), int(cy + dy)), .6, max(1, int(r * .06)), cv2.LINE_AA)
    inner = cv2.GaussianBlur(halo, (0, 0), max(1.5, r * .15))
    glow = cv2.GaussianBlur(ring, (0, 0), max(1.5, w / 400)) * 1.1 + cv2.GaussianBlur(halo, (0, 0), max(3, w / 70)) * .8
    glow = glow * (1 - inner * .7)                                 # keep the iris drawing readable
    rays = cv2.GaussianBlur(rays, (0, 0), max(.8, w / 1200))
    add = glow[..., None] * CYAN * k + rays[..., None] * CORE * .55 * k
    out = 255 - (255 - f) * (255 - np.clip(add, 0, 255)) / 255     # screen blend: no clipping to flat white
    out = out * (1 - inner[..., None] * .15 * k) + (f * 1.12 + np.array([25, 12, 0])) * inner[..., None] * .15 * k
    return np.clip(out, 0, 255).astype(np.uint8)

def hair_mask(img, mask):
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    white = ((hsv[..., 1] < 70) & (hsv[..., 2] > 165)).astype(np.float32)
    if (mask > .5).mean() > .05:
        m = white * (mask > .5)
    else:                                                     # face close-up: the mask fails, hair = white strands from the top edge
        n, lab, st, _ = cv2.connectedComponentsWithStats(white.astype(np.uint8), 8)
        keep = [i for i in range(1, n) if st[i][1] <= 2 and st[i][4] > 200]
        m = np.isin(lab, keep).astype(np.float32); mask = m
    ys = np.where(mask.sum(1) > 3)[0]
    if len(ys):                                              # hair lives in the upper part of the character
        top, bot = ys[0], ys[-1]; lim = top + (bot - top) * .55; m[int(lim):] = 0
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    return m

def hair_rim(img, mask, k=1.0, light=(-1, -1), t=0.0):
    hm = hair_mask(img, mask)
    if hm.sum() < 50 or k <= .01: return img
    h, w = img.shape[:2]; d = max(2, int(w / 220))
    M = np.float32([[1, 0, -light[0] * d], [0, 1, -light[1] * d]])
    shifted = cv2.warpAffine(hm, M, (w, h))
    edge = np.clip(hm - shifted, 0, 1)                         # edge facing the light
    b = d + 3; edge[:b] = 0; edge[-b:] = 0; edge[:, :b] = 0; edge[:, -b:] = 0   # no rim along the frame border
    sheen = .75 + .25 * np.sin(t * 5 + np.linspace(0, 6, w))[None, :]   # light sliding along the hair
    rim = cv2.GaussianBlur(edge, (0, 0), 1.2) * 2.2 + cv2.GaussianBlur(edge, (0, 0), max(3, w / 140)) * 1.8
    a = np.clip(rim * sheen * .55 * k, 0, .85)[..., None]
    tint = np.array([255, 205, 70], np.float32)                 # saturated cyan so it shows on white hair
    out = img.astype(np.float32) * (1 - a) + tint * a
    return np.clip(out, 0, 255).astype(np.uint8)
