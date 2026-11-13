#!/usr/bin/env python3
"""Glow + 3D + pendulum-reverse edit (9:16, 60 fps) on a measured beat grid.

usage: python3 tools/glow_edit.py plan.json
plan: {"out","source","music","music_start","beats":[ms],"font",
       "segs":[{"kind":"card|push|eye|drop|rev|glow3d|final","src":sec,"x":0.5,"a":ms,"b":ms,
                "bw":false,"glow":"#hex","swings":1}]}
Kinds: card = 3D flip-in then hold; push = slow push-in (build); eye = eyes glow ramp into the drop;
drop = flash+shake+RGB+body glow; rev = pendulum reverse turning on beats (cosine speed, blur from passed frames);
glow3d = slow 3D sway + body glow outline; final = hit + glow + fade out.
Body glow uses the anime-seg model (/home/user/montage/models/isnetis.onnx); dark frames fall back to luminance.
"""
import json, subprocess, sys
import numpy as np, cv2, onnxruntime as ort

P = json.load(open(sys.argv[1]))
W, H, FPS = 1080, 1920, 60
SRC = P['source']
B = P['beats']
T0 = B[0] if 'start' not in P else P['start']
fr = lambda ms: int(round((ms - T0) * FPS / 1000))
SEG = ort.InferenceSession('/home/user/montage/models/isnetis.onnx', providers=['CPUExecutionProvider'])


def hexbgr(h):
    h = h.lstrip('#')[-6:]
    return np.array([int(h[4:6], 16), int(h[2:4], 16), int(h[0:2], 16)], np.float32)


def read(st, dur, xc):
    """source frames (30 fps native) cropped to 9:16 around xc, scaled to 1080x1920 and sharpened"""
    cw = 608
    x0 = int(np.clip(xc * 1920 - cw / 2, 0, 1920 - cw))
    vf = (f'crop={cw}:1080:{x0}:0,scale={W}:{H}:flags=lanczos,'
          f'unsharp=5:5:0.8:5:5:0.0,hqdn3d=1.5:1.5:3:3')
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{st:.3f}', '-t', f'{dur:.3f}', '-i', SRC, '-vf', vf,
                          '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    return a


def at(src, pos):
    """frame at fractional source index (blend neighbours)"""
    pos = float(np.clip(pos, 0, len(src) - 1))
    i = int(pos); f = pos - i
    if f < 0.05 or i + 1 >= len(src):
        return src[i].astype(np.float32)
    return src[i].astype(np.float32) * (1 - f) + src[i + 1].astype(np.float32) * f


def span(src, p0, p1):
    """motion blur: mean of every source frame passed between p0 and p1"""
    lo, hi = sorted((p0, p1))
    idx = list(range(int(np.floor(lo)), int(np.ceil(hi)) + 1))
    idx = [min(max(i, 0), len(src) - 1) for i in idx] or [int(lo)]
    if len(idx) <= 2:
        return at(src, (p0 + p1) / 2)
    return src[idx].astype(np.float32).mean(0)


_mask_cache = {}


def body_mask(f, key):
    if key in _mask_cache:
        return _mask_cache[key]
    S = 1024; small = cv2.resize(f.astype(np.uint8), (576, 1024))
    pad = np.zeros((S, S, 3), np.float32); x0 = (S - 576) // 2
    pad[:, x0:x0 + 576] = small[..., ::-1] / 255.
    m = SEG.run(None, {'img': pad.transpose(2, 0, 1)[None]})[0][0, 0][:, x0:x0 + 576]
    if m.mean() < 0.03:  # model sees nothing: on a dark frame use the lit parts, otherwise no outline
        g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32)
        m = np.clip((g - 45) / 60, 0, 1) if g.mean() < 45 else np.zeros_like(g)
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 3)   # smooth: no noisy outline
    m = cv2.resize(m.astype(np.float32), (W, H))
    _mask_cache[key] = m
    return m


def body_glow(f, m, col, k):
    """neon outline around the character + soft halo"""
    if k <= 0:
        return f
    mb = (m > 0.5).astype(np.uint8)
    edge = cv2.dilate(mb, np.ones((9, 9), np.uint8)) - cv2.erode(mb, np.ones((5, 5), np.uint8))
    e = edge.astype(np.float32)
    g1 = cv2.GaussianBlur(e, (0, 0), 6); g2 = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 40)
    halo = (g1 * 1.6 + np.clip(g2 - m, 0, 1) * 1.2)[..., None]
    core = cv2.GaussianBlur(e, (0, 0), 1.5)[..., None]
    out = f + k * (halo * col * 0.9 + core * 255 * 0.8)
    return np.clip(out, 0, 255)


def eye_glow(f, k, col=np.array([255, 230, 120], np.float32)):
    """glow on bright saturated blue (Gojo's iris / blue energy)"""
    if k <= 0:
        return f
    hsv = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV)
    m = ((hsv[..., 0] > 85) & (hsv[..., 0] < 125) & (hsv[..., 1] > 90) & (hsv[..., 2] > 110)).astype(np.float32)
    g = cv2.GaussianBlur(m, (0, 0), 8) * 1.5 + cv2.GaussianBlur(m, (0, 0), 30) * 2.5
    return np.clip(f + k * g[..., None] * col, 0, 255)


def bw(f, red=0.0):
    g = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)
    g = np.clip((g - 128) * 1.35 + 128, 0, 255)
    o = np.repeat(g[..., None], 3, 2)
    if red:
        o[..., 2] = np.clip(o[..., 2] * (1 + 0.35 * red), 0, 255); o[..., 0] *= (1 - 0.25 * red)
    return o


def zoom(f, z, dx=0, dy=0):
    if abs(z - 1) < 1e-3 and not dx and not dy:
        return f
    M = np.float32([[z, 0, (1 - z) * W / 2 + dx], [0, z, (1 - z) * H / 2 + dy]])
    return cv2.warpAffine(f, M, (W, H), borderMode=cv2.BORDER_REFLECT)


def card(f, yaw, scale=0.86):
    """3D card: rotate around the vertical axis over a blurred dark copy, red rim"""
    bg = cv2.GaussianBlur(cv2.resize(f, (W // 8, H // 8)), (0, 0), 3)
    bg = cv2.resize(bg, (W, H)) * 0.35
    w2, h2 = W * scale / 2, H * scale / 2
    a = np.radians(yaw); d = 2400.0
    pts = []
    for x, y in [(-w2, -h2), (w2, -h2), (w2, h2), (-w2, h2)]:
        X = x * np.cos(a); Z = x * np.sin(a)
        s = d / (d + Z)
        pts.append([W / 2 + X * s, H / 2 + y * s])
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [W, 0], [W, H], [0, H]]), np.float32(pts))
    warped = cv2.warpPerspective(f, M, (W, H))
    msk = cv2.warpPerspective(np.ones((H, W), np.float32), M, (W, H))
    rim = cv2.GaussianBlur(cv2.dilate(msk, np.ones((25, 25), np.uint8)) - msk, (0, 0), 10)[..., None]
    out = bg * (1 - msk[..., None]) + warped * msk[..., None] + rim * hexbgr('#ff1f3d') * 1.6
    return np.clip(out, 0, 255)


def rgb(f, px):
    px = int(px)
    if px < 1:
        return f
    o = f.copy(); o[..., 2] = np.roll(f[..., 2], px, 1); o[..., 0] = np.roll(f[..., 0], -px, 1)
    return o


def flash(f, k, col=255.0):
    return f * (1 - k) + col * k


def shake(f, px, i):
    if px < 0.5:
        return f
    return zoom(f, 1.04, px * np.sin(i * 2.3), px * np.cos(i * 1.7))


snap = lambda u: 1 - (1 - u) ** 3            # fast start, soft stop
build = lambda u: u ** 2.2


def render(s, n, a_ms, b_ms, si):
    kind = s['kind']; col = hexbgr(s.get('glow', '#7fd4ff'))
    beats_in = [x for x in B if a_ms <= x < b_ms]
    need = n / FPS * 1.3 + 0.4
    src = read(s['src'], need if kind != 'rev' else 1.2, s.get('x', 0.5))
    out = []
    if kind == 'rev':
        # pendulum: forward over one beat, back over the next; speed is 0 at every turn (cosine), turns on beats
        bounds = [fr(x) - fr(a_ms) for x in beats_in] + [n]
        S = min(len(src) - 1, s.get('reach', 14))       # how far (source frames, 30 fps) each swing travels
        prev = 0.0
        for j in range(len(bounds) - 1):
            L = bounds[j + 1] - bounds[j]
            fwd = j % 2 == 0
            for k in range(L):
                u = (k + 1) / L
                pos = S * (1 - np.cos(np.pi * u)) / 2 if fwd else S * (1 + np.cos(np.pi * u)) / 2
                f = span(src, prev, pos); prev = pos
                f = eye_glow(f, 0.6)
                if not fwd:
                    f = bw(f, red=0.6)
                out.append(f)
        # hit on the segment start
        for i in range(min(8, len(out))):
            d = 1 - i / 8
            out[i] = rgb(shake(out[i], 22 * d, i), 14 * d)
            if i < 3:
                out[i] = flash(out[i], 0.7 * (1 - i / 3))
        return out
    sp = s.get('speed', 0.8)                     # source seconds per output second
    for k in range(n):
        u = k / max(1, n - 1)
        f = at(src, k * sp * 30 / FPS)
        if kind == 'card':
            f = bw(f, red=0.15) if s.get('bw', True) else f
            yaw = 80 * (1 - snap(min(1, k / 14)))
            f = zoom(f, 1.0 + 0.06 * u)
            f = card(f, yaw if si % 2 == 0 else -yaw, scale=0.86 + 0.14 * snap(min(1, k / 14)))
            if k < 3:
                f = flash(f, 0.5 * (1 - k / 3))
        elif kind == 'push':
            f = zoom(f, 1.0 + 0.18 * build(u))
            f = bw(f, red=0.15) if u < 0.75 else f
        elif kind == 'eye':
            f = zoom(f, 1.0 + 0.12 * build(u))
            f = eye_glow(f, 0.3 + 1.6 * build(u))
            if u > 0.85:
                f = flash(f, (u - 0.85) / 0.15 * 0.85)
        elif kind == 'drop':
            m = body_mask(at(src, k * sp * 30 / FPS), ('m', si, int(k * sp * 30 / FPS)))
            f = body_glow(f, m, col, 1.0)
            f = zoom(f, 1.22 - 0.22 * snap(min(1, k / 12)))
            f = rgb(shake(f, 26 * max(0, 1 - k / 14), k), 16 * max(0, 1 - k / 8))
            if k < 4:
                f = flash(f, 0.95 * (1 - k / 4))
        elif kind in ('glow3d', 'final'):
            m = body_mask(at(src, k * sp * 30 / FPS), ('m', si, int(k * sp * 30 / FPS)))
            f = body_glow(f, m, col, min(1, 0.3 + k / 10))
            f = eye_glow(f, 0.5)
            if kind == 'glow3d' and s.get('card', True):
                f = card(f, 14 * np.sin(np.pi * (u - 0.5)) * (1 if si % 2 else -1), scale=0.92)
            else:
                f = zoom(f, 1.0 + 0.08 * u)
            if kind == 'final':
                if k < 10:
                    f = rgb(shake(f, 20 * (1 - k / 10), k), 10 * (1 - k / 10))
                if k < 3:
                    f = flash(f, 0.8 * (1 - k / 3))
                if u > 0.7:
                    f = f * (1 - (u - 0.7) / 0.3)
            elif k < 3:
                f = flash(f, 0.4 * (1 - k / 3))
        out.append(f)
    return out


segs = P['segs']
total = fr(segs[-1]['b'])
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS),
                        '-i', '-', '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-pix_fmt', 'yuv420p', 'video_tmp.mp4'],
                       stdin=subprocess.PIPE)
for si, s in enumerate(segs):
    n = fr(s['b']) - fr(s['a'])
    frames = render(s, n, s['a'], s['b'], si)
    for f in frames[:n]:
        enc.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
    for _ in range(n - len(frames)):
        enc.stdin.write(np.clip(frames[-1], 0, 255).astype(np.uint8).tobytes())
    print(si, s['kind'], s['src'], n, flush=True)
enc.stdin.close(); enc.wait()

dur = total / FPS
font = P.get('font')
brand = (f",drawtext=fontfile={font}:text='ERAJ EDITZ':fontsize=34:fontcolor=0xff1f3d@0.85:x=(w-text_w)/2:y=150"
         if font else '')
ms0 = P['music_start'] + (segs[0]['a'] - B[0]) / 1000
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'video_tmp.mp4', '-ss', f'{ms0:.3f}', '-t', f'{dur:.3f}', '-i', P['music'],
                '-filter_complex',
                f"[0:v]eq=contrast=1.06:saturation=1.12,noise=alls=4:allf=t,vignette=PI/5{brand},format=yuv420p[v];"
                f"[1:a]afade=t=out:st={dur - 0.6:.3f}:d=0.6,loudnorm=I=-13:TP=-1.5:LRA=11[a]",
                '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-r', str(FPS),
                '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', P['out']], check=True)
print('ok', round(dur, 2), 's ->', P['out'])
