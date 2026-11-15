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
    """iris = bright cyan-blue, roundish blob that has a dark pupil inside (sky gaps have none)."""
    h, w = img.shape[:2]; hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV); H, S, V = cv2.split(hsv)
    m = ((H >= 85) & (H <= 112) & (S >= 100) & (V >= 140)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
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
