"""Extract the camera work of a reference edit as data, so KADR can replay it on our footage.

usage: motion_extract.py ref.mp4 <start s> <end s> out.json [--fps 60]

For every frame it measures the whole-frame transform against the previous frame (ORB features + RANSAC similarity,
phase correlation as a fallback) and accumulates it: dx, dy (fraction of the frame), zoom, rot (degrees).
It also stores the luminance curve (flashes, fades) and splits motion into a smooth part (zoom / pan / spin) and a
high-frequency part (shake). Only motion and timing are taken from the reference, never its pixels.

KADR: `cam=curve.json` replays all of it, `cam=curve.json,shake` only the shake, `cam=curve.json,move` only the smooth
move, `cam=curve.json,all,0.7` scales it; `flashcurve=curve.json` replays its brightness hits as white flashes.
"""
import json, sys
import numpy as np, cv2

def est(a, b, orb, bf):
    """similarity transform b->a: (dx, dy, scale, rot_deg), or None."""
    ka, da = orb.detectAndCompute(a, None); kb, db = orb.detectAndCompute(b, None)
    if da is not None and db is not None and len(ka) > 20 and len(kb) > 20:
        m = bf.match(da, db)
        if len(m) > 15:
            pa = np.float32([ka[x.queryIdx].pt for x in m]); pb = np.float32([kb[x.trainIdx].pt for x in m])
            M, inl = cv2.estimateAffinePartial2D(pb, pa, method=cv2.RANSAC, ransacReprojThreshold=3)
            if M is not None and inl is not None and inl.sum() > 12:
                s = float(np.hypot(M[0, 0], M[1, 0])); r = float(np.degrees(np.arctan2(M[1, 0], M[0, 0])))
                return float(M[0, 2]), float(M[1, 2]), s, r
    (sx, sy), resp = cv2.phaseCorrelate(np.float32(b), np.float32(a))
    return (sx, sy, 1.0, 0.0) if resp > .05 else None

def main():
    src, t0, t1, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
    fps_out = float(sys.argv[sys.argv.index("--fps") + 1]) if "--fps" in sys.argv else 60
    cap = cv2.VideoCapture(src); fps = cap.get(cv2.CAP_PROP_FPS); cap.set(cv2.CAP_PROP_POS_MSEC, t0 * 1000)
    orb = cv2.ORB_create(800); bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    prev = None; acc = [0.0, 0.0, 1.0, 0.0]; rows = []; lum = []; W = H = None; cut = []
    for k in range(int((t1 - t0) * fps)):
        ok, f = cap.read()
        if not ok: break
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY); H, W = g.shape; g = cv2.resize(g, (W // 2, H // 2))
        lum.append(float(g.mean()) / 255)
        if prev is not None:
            d = float(np.abs(g.astype(np.float32) - prev).mean())
            e = None if d > 45 else est(g, prev.astype(np.uint8), orb, bf)                  # hard cut: do not track across it
            if e is None or not (.8 < e[2] < 1.25) or abs(e[3]) > 15:
                cut.append(k); acc = [0.0, 0.0, 1.0, 0.0]                 # new shot: its move starts from rest
            else:
                dx, dy, s, r = e
                acc = [acc[0] + dx / (W / 2), acc[1] + dy / (H / 2), acc[2] * s, acc[3] + r]
        rows.append(list(acc)); prev = g.astype(np.float32)
    A = np.array(rows); n = len(A)
    # resample to the output fps
    ti = np.linspace(0, n - 1, max(2, int(round(n * fps_out / fps))))
    R = np.stack([np.interp(ti, np.arange(n), A[:, j]) for j in range(4)], 1); L = np.interp(ti, np.arange(n), lum)
    # smooth part (move) vs shake (high frequency)
    k_ = max(3, int(fps_out * .15) | 1); ker = np.ones(k_) / k_
    cuts_o = sorted({0, len(R)} | {min(len(R), round(c * fps_out / fps)) for c in cut}); sm = np.zeros_like(R)
    for a0, b0 in zip(cuts_o, cuts_o[1:]):                         # smooth inside each shot, never across a cut
        if b0 - a0 < 1: continue
        for j in range(4): sm[a0:b0, j] = np.convolve(np.pad(R[a0:b0, j], k_ // 2, mode="edge"), ker, "valid")
    base = np.convolve(np.pad(L, k_ // 2, mode="edge"), ker, "valid"); flash = np.clip((L - base) * 2.5, 0, 1)
    json.dump(dict(src=src, t0=t0, t1=t1, fps=fps_out, cuts=[round(c * fps_out / fps) for c in cut],
                   move=np.round(sm, 5).tolist(), shake=np.round(R - sm, 5).tolist(), flash=np.round(flash, 4).tolist()),
              open(out, "w"))
    amp = np.abs(R - sm); print(f"{out}: {len(R)} frames, zoom {R[:, 2].min():.2f}-{R[:, 2].max():.2f}, "
                                f"rot {R[:, 3].min():.1f}..{R[:, 3].max():.1f} deg, shake max {amp[:, 0].max() * 100:.1f}% / {amp[:, 1].max() * 100:.1f}%, "
                                f"flash frames {int((flash > .3).sum())}, cuts {len(cut)}")

if __name__ == "__main__": main()
