"""Take the mechanics of a pro edit: every cut, its transition type, each shot's camera move, shake and flashes.

usage: steal.py ref.mp4 <name> [--start s] [--end s]
writes edits/kadr/lib/<name>/: lib.json (shots + cuts), cam_<n>.json per shot (motion_extract format),
and recipe.kadr: the reference's exact timeline written in KADR with placeholder clips S1, S2, ... to be swapped for
our footage. Only motion, timing and transition types are taken from the reference, never its pixels or audio.
"""
import json, os, sys
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from motion_extract import est

LIB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "edits", "kadr", "lib")

def main():
    src, name = sys.argv[1], sys.argv[2]
    t0 = float(sys.argv[sys.argv.index("--start") + 1]) if "--start" in sys.argv else 0.0
    t1 = float(sys.argv[sys.argv.index("--end") + 1]) if "--end" in sys.argv else 1e9
    out = os.path.join(LIB, name); os.makedirs(out, exist_ok=True)
    cap = cv2.VideoCapture(src); fps = cap.get(cv2.CAP_PROP_FPS); cap.set(cv2.CAP_PROP_POS_MSEC, t0 * 1000)
    orb = cv2.ORB_create(800); bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    G = []; lum = []; sharp = []; ax = []
    while True:
        ok, f = cap.read()
        if not ok or len(G) / fps > t1 - t0: break
        g = cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), (320, int(320 * f.shape[0] / f.shape[1])))
        G.append(g); lum.append(float(g.mean())); sharp.append(float(cv2.Laplacian(g, cv2.CV_32F).var()))
        gx = np.abs(cv2.Sobel(g, cv2.CV_32F, 1, 0)).mean(); gy = np.abs(cv2.Sobel(g, cv2.CV_32F, 0, 1)).mean(); ax.append(gx / (gy + 1e-3))
    n = len(G); lum = np.array(lum); sharp = np.array(sharp); ax = np.array(ax)
    d = np.array([0] + [np.abs(G[i].astype(np.float32) - G[i - 1]).mean() for i in range(1, n)])
    # per-frame transform; a cut is a big jump that no similarity transform explains
    T = [None] + [None if d[i] > 40 else est(G[i], G[i - 1], orb, bf) for i in range(1, n)]
    cuts = [i for i in range(1, n) if (d[i] > 28 and (T[i] is None or not (.85 < T[i][2] < 1.2))) or lum[i] < 8 <= lum[i - 1] or (lum[i] > 235 and lum[i - 1] <= 235)]
    merged = []
    for c in cuts:
        if not merged or c - merged[-1] > 3: merged.append(c)
    bounds = [0] + merged + [n]
    med_sharp = float(np.median(sharp)) + 1e-3
    shots = []; lines = []; W = 1.0 / fps
    def kind(c):
        w = slice(max(c - 2, 0), min(c + 7, n))
        if lum[w].max() > 230: return "flash", "white=.95>0/6:out"
        if lum[w].min() < 10: return "black", "blurin"
        lo = sharp[w].min() / med_sharp
        if lo < .25:
            a = ax[w][int(np.argmin(sharp[w]))]
            if a < .6: return "smear-h", "smear=110>0/6:out"          # blurred along x: horizontal whip
            if a > 1.6: return "smear-v", "smear=110>0/6:out,90"
            return "zoomblur", "radial=.45>0/7:out zoom=1.15>1/7:out"
        return "cut", ""
    for k, (a, b) in enumerate(zip(bounds, bounds[1:]), 1):
        if b - a < 2: continue
        acc = [0.0, 0.0, 1.0, 0.0]; rows = [list(acc)]
        for i in range(a + 1, b):
            e = T[i]
            if e and .85 < e[2] < 1.2 and abs(e[3]) < 12:
                acc = [acc[0] + e[0] / G[0].shape[1], acc[1] + e[1] / G[0].shape[0], acc[2] * e[2], acc[3] + e[3]]
            rows.append(list(acc))
        R = np.array(rows); kk = max(3, int(fps * .15) | 1); ker = np.ones(kk) / kk
        sm = np.stack([np.convolve(np.pad(R[:, j], kk // 2, mode="edge"), ker, "valid") for j in range(4)], 1)
        L = lum[a:b] / 255; base = np.convolve(np.pad(L, kk // 2, mode="edge"), ker, "valid"); fl = np.clip((L - base) * 2.5, 0, 1)
        # resample to 60 fps so KADR frames line up
        m = max(2, int(round((b - a) * 60 / fps))); ti = np.linspace(0, b - a - 1, m)
        rs = lambda A: np.stack([np.interp(ti, np.arange(b - a), A[:, j]) for j in range(A.shape[1])], 1)
        cam = dict(src=src, t0=t0 + a / fps, t1=t0 + b / fps, fps=60, cuts=[],
                   move=np.round(rs(sm), 5).tolist(), shake=np.round(rs(R - sm), 5).tolist(), flash=np.round(np.interp(ti, np.arange(b - a), fl), 4).tolist())
        json.dump(cam, open(os.path.join(out, f"cam_{k}.json"), "w"))
        kd, words = kind(a) if a else ("start", "")
        zoom = float(sm[:, 2].max() / max(sm[0, 2], 1e-3)); rot = float(np.ptp(sm[:, 3])); shake = float(np.abs(R - sm)[:, :2].max())
        shots.append(dict(n=k, start=round(t0 + a / fps, 3), end=round(t0 + b / fps, 3), cut_in=kd, zoom=round(zoom, 3), rot_range=round(rot, 2),
                          shake=round(shake, 4), flashes=int((fl > .3).sum()), sharp=round(float(sharp[a:b].mean() / med_sharp), 2)))
        lines.append(f"{(a / fps) :.3f}s-{(b / fps):.3f}s S{k} cam=lib/{name}/cam_{k}.json,all,1 flashcurve=lib/{name}/cam_{k}.json {words}".rstrip()
                     + f"   # ref shot {k}: in={kd}, zoom x{zoom:.2f}, rot {rot:.1f} deg, shake {shake * 100:.1f}%")
    json.dump(dict(src=src, fps=fps, frames=n, shots=shots), open(os.path.join(out, "lib.json"), "w"), indent=1)
    hdr = [f"# Mechanics of {os.path.basename(src)} taken by tools/steal.py: cut times, transition types, camera moves, shakes, flashes.",
           "# Replace each placeholder clip S1, S2, ... with our footage (clip S1 path ...), add track/look, then kadr.py check/render.",
           f"edit 1280x720 60fps {n / fps:.3f}s"]
    open(os.path.join(out, "recipe.kadr"), "w").write("\n".join(hdr + lines) + "\n")
    kinds = {}
    for s in shots: kinds[s["cut_in"]] = kinds.get(s["cut_in"], 0) + 1
    print(f"{name}: {n / fps:.1f} s, {len(shots)} shots, cut types {kinds}, avg shot {np.mean([s['end'] - s['start'] for s in shots]):.2f} s, "
          f"shots with zoom move {sum(s['zoom'] > 1.08 for s in shots)}, with shake {sum(s['shake'] > .01 for s in shots)}")

if __name__ == "__main__": main()
