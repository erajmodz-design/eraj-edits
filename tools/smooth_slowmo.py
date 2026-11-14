#!/usr/bin/env python3
"""Smooth slow-motion prep for one shot: drop dead (duplicate) frames, then fill the gaps with RIFE.

usage: smooth_slowmo.py in.mp4 start end out.mp4 [--crop X:W] [--mult 2] [--thr 1.2]

Anime is drawn on 2s/3s, so plain slow-mo stutters. This keeps only frames where the picture changes, keeps
their real times, and renders a uniform clip at fps*mult with RIFE (v4.26, CPU) frames in between.
Then slow it down with setpts (e.g. 0.5x of a mult=2 clip has no repeated frames).
Model: /home/user/montage/models/rife/RIFEv4.26_0921 (see setup.md).
"""
import argparse, json, subprocess, sys, types
import numpy as np
import torch
import torch.nn.functional as F

RIFE = "/home/user/montage/models/rife/RIFEv4.26_0921"


def warp(img, flow, _grid={}):
    k = (flow.shape, flow.device)
    if k not in _grid:
        n, _, h, w = flow.shape
        gx = torch.linspace(-1, 1, w).view(1, 1, 1, w).expand(n, -1, h, -1)
        gy = torch.linspace(-1, 1, h).view(1, 1, h, 1).expand(n, -1, -1, w)
        _grid[k] = torch.cat([gx, gy], 1)
    f = torch.cat([flow[:, 0:1] / ((img.shape[3] - 1) / 2), flow[:, 1:2] / ((img.shape[2] - 1) / 2)], 1)
    g = (_grid[k] + f).permute(0, 2, 3, 1)
    return F.grid_sample(img, g, mode="bilinear", padding_mode="border", align_corners=True)


def load_rife():
    m = types.ModuleType("model"); wl = types.ModuleType("model.warplayer"); wl.warp = warp
    sys.modules["model"] = m; sys.modules["model.warplayer"] = wl
    sys.path.insert(0, RIFE)
    import IFNet_HDv3
    net = IFNet_HDv3.IFNet()
    sd = torch.load(f"{RIFE}/flownet.pkl", map_location="cpu")
    net.load_state_dict({k.replace("module.", ""): v for k, v in sd.items()}, False)
    return net.eval()


def probe(path):
    s = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                   "stream=width,height,r_frame_rate", "-of", "json", path],
                                  capture_output=True, text=True).stdout)["streams"][0]
    a, b = s["r_frame_rate"].split("/")
    return s["width"], s["height"], float(a) / float(b)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("start", type=float); ap.add_argument("end", type=float); ap.add_argument("out")
    ap.add_argument("--crop", help="X:W horizontal crop of the source (full height)")
    ap.add_argument("--mult", type=int, default=2); ap.add_argument("--thr", type=float, default=1.2)
    a = ap.parse_args()
    W, H, fps = probe(a.src)
    vf = "null"
    if a.crop:
        x, w = map(int, a.crop.split(":")); vf = f"crop={w}:{H}:{x}:0"; W = w
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(a.start), "-to", str(a.end), "-i", a.src, "-vf", vf,
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
    fr = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    keep = [0]
    for i in range(1, len(fr)):
        if np.abs(fr[i].astype(np.int16) - fr[keep[-1]]).mean() > a.thr:
            keep.append(i)
    print(f"{len(fr)} frames, {len(keep)} unique", file=sys.stderr)
    torch.set_num_threads(torch.get_num_threads())
    net = load_rife()
    ph, pw = (H + 63) // 64 * 64, (W + 63) // 64 * 64
    def ten(i):
        t = torch.from_numpy(fr[i].copy()).permute(2, 0, 1)[None].float() / 255
        return F.pad(t, (0, pw - W, 0, ph - H), mode="replicate")
    ofps = fps * a.mult
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                            "-r", f"{ofps}", "-i", "-", "-c:v", "libx264", "-crf", "12", "-preset", "fast",
                            "-pix_fmt", "yuv420p", a.out], stdin=subprocess.PIPE)
    n_out = int(len(fr) * a.mult); cache = {}
    with torch.no_grad():
        for o in range(n_out):
            t = o / a.mult  # in source-frame units
            j = max(k for k in range(len(keep)) if keep[k] <= t)
            if j + 1 >= len(keep):
                img = fr[keep[j]]
            else:
                i0, i1 = keep[j], keep[j + 1]; ts = (t - i0) / (i1 - i0)
                if ts < 0.02:
                    img = fr[i0]
                else:
                    for i in (i0, i1):
                        if i not in cache:
                            cache = {k: v for k, v in cache.items() if k >= i0}; cache[i] = ten(i)
                    x = torch.cat((cache[i0], cache[i1]), 1)
                    _, _, merged = net(x, ts, [16, 8, 4, 2, 1])
                    img = (merged[-1][0, :, :H, :W].clamp(0, 1).permute(1, 2, 0).numpy() * 255 + 0.5).astype(np.uint8)
            enc.stdin.write(np.ascontiguousarray(img).tobytes())
            if o % 30 == 0:
                print(f"\r{o}/{n_out}", end="", file=sys.stderr)
    enc.stdin.close(); enc.wait(); print(file=sys.stderr)


if __name__ == "__main__":
    main()
