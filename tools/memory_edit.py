#!/usr/bin/env python3
""""Memory" trend edit (CapCut trend, rebuilt in code), 9:16 60 fps.

Structure (measured on reference reel DcLNifnJP1S, a CapCut tutorial):
  intro  : hero shot in colour, slow push, light burst + sparks into the memory part
  memory : hero cut out (anime-seg) in front; behind him "memories" flash (each clip zooms 100->135%,
           played 1.7x), sketchy "canvas doodles" texture, B&W high-key; background slightly blurred (depth)
  montage: one clip per beat, defocus blur-in, eye glints, decaying shake on strong beats
usage: python3 tools/memory_edit.py plan.json
plan: {"out","source","music","music_from":0,"music_to":s,"font",
       "hero":{"src":s,"x":0.5}, "intro":[0,1.2], "burst":0.7, "memory":[[a,b,src,x],...],
       "montage":[[a,b,src,x,{"eye":true,"flash":true,"shake":true}],...]}
"""
import json, subprocess, sys
import numpy as np, cv2, onnxruntime as ort

P = json.load(open(sys.argv[1]))
W, H, FPS = 1080, 1920, 60
fr = lambda s: int(round(s * FPS))
SEG = ort.InferenceSession('/home/user/montage/models/isnetis.onnx', providers=['CPUExecutionProvider'])
rng = np.random.default_rng(7)


def read(st, dur, xc, w=W, h=H):
    cw = 608
    x0 = int(np.clip(xc * 1920 - cw / 2, 0, 1920 - cw))
    vf = f'crop={cw}:1080:{x0}:0,scale={w}:{h}:flags=lanczos,hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.8:5:5:0.0'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{st:.3f}', '-t', f'{dur:.3f}', '-i', P['source'], '-vf', vf,
                          '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)


def at(src, pos):
    pos = float(np.clip(pos, 0, len(src) - 1)); i = int(pos); f = pos - i
    a = src[i].astype(np.float32)
    return a if f < 0.05 or i + 1 >= len(src) else a * (1 - f) + src[i + 1].astype(np.float32) * f


def zoom(f, z, dx=0.0, dy=0.0, rot=0.0):
    M = cv2.getRotationMatrix2D((W / 2, H / 2), rot, z); M[0, 2] += dx; M[1, 2] += dy
    return cv2.warpAffine(f, M, (W, H), borderMode=cv2.BORDER_REFLECT)


def mask_of(f):
    S = 1024; small = cv2.resize(np.clip(f, 0, 255).astype(np.uint8), (576, 1024))
    pad = np.zeros((S, S, 3), np.float32); x0 = (S - 576) // 2
    pad[:, x0:x0 + 576] = small[..., ::-1] / 255.
    m = SEG.run(None, {'img': pad.transpose(2, 0, 1)[None]})[0][0, 0][:, x0:x0 + 576]
    return cv2.GaussianBlur(cv2.resize(m.astype(np.float32), (W, H)), (0, 0), 2)


PAPER = None


def doodle(f):
    """canvas-doodles look: B&W high key, pencil lines, paper grain, slight posterize (at half size for speed)"""
    global PAPER
    s = cv2.resize(np.clip(f, 0, 255).astype(np.uint8), (W // 2, H // 2))
    g = cv2.cvtColor(s, cv2.COLOR_BGR2GRAY).astype(np.float32)
    lines = cv2.adaptiveThreshold(cv2.medianBlur(g.astype(np.uint8), 5), 255, cv2.ADAPTIVE_THRESH_MEAN_C,
                                  cv2.THRESH_BINARY, 9, 4).astype(np.float32) / 255
    tone = np.clip((g - 128) * 0.8 + 170, 0, 255)            # lifted, high-key
    tone = np.round(tone / 32) * 32                          # posterize
    if PAPER is None:
        n = rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32)
        PAPER = cv2.GaussianBlur(n, (0, 0), 1.2) * 10 + cv2.GaussianBlur(n, (0, 0), 6) * 25
    o = tone * (0.55 + 0.45 * lines) + PAPER + rng.normal(0, 6, g.shape).astype(np.float32)
    o = cv2.resize(np.clip(o, 0, 255), (W, H))
    return np.repeat(o[..., None], 3, 2)


def eye_glow(f, k):
    hsv = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV)
    m = ((hsv[..., 0] > 85) & (hsv[..., 0] < 125) & (hsv[..., 1] > 90) & (hsv[..., 2] > 110)).astype(np.float32)
    g = cv2.GaussianBlur(m, (0, 0), 6) * 1.4 + cv2.GaussianBlur(m, (0, 0), 24) * 2.0
    k = k / (1 + 25 * m.mean())
    return np.clip(f + k * g[..., None] * np.array([255, 235, 150], np.float32), 0, 255)


def grade(f):
    """correct first (levels), then a gentle filmic grade"""
    f = f.astype(np.float32)
    lo, hi = np.percentile(f[::8, ::8], 1), np.percentile(f[::8, ::8], 99.5)
    f = np.clip((f - lo) * 255 / max(1, hi - lo), 0, 255)
    l = f.mean(2, keepdims=True) / 255
    f = f + (1 - l) ** 2 * np.array([10, 4, -6]) + l ** 2 * np.array([-6, 0, 8])
    return np.clip((f - 128) * 1.06 + 128, 0, 255)


def sparks(n, k, seed):
    """light burst: radial glow + flying sparks, k = 0..1 progress"""
    r = np.random.default_rng(seed)
    img = np.zeros((H // 2, W // 2, 3), np.float32)
    cx, cy = W // 4, int(H * 0.27)
    for _ in range(n):
        a = r.uniform(0, 2 * np.pi); sp = r.uniform(0.3, 1.0); L = r.uniform(8, 30)
        d = k * sp * 700
        x, y = cx + np.cos(a) * d, cy + np.sin(a) * d
        x2, y2 = x - np.cos(a) * L, y - np.sin(a) * L
        cv2.line(img, (int(x), int(y)), (int(x2), int(y2)), (90, 190, 255), 2, cv2.LINE_AA)
    img = cv2.GaussianBlur(img, (0, 0), 1.2) + cv2.GaussianBlur(img, (0, 0), 6) * 1.5
    yy, xx = np.mgrid[0:H // 2, 0:W // 2]
    glow = np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * (80 + 300 * k) ** 2)) * (1 - k) * 1.2
    img += glow[..., None] * np.array([120, 200, 255])
    return cv2.resize(img, (W, H))


ease = lambda u: 0.5 - 0.5 * np.cos(np.pi * min(max(u, 0), 1))
out_frames = []
hero = P['hero']
i0, i1 = P['intro']; m1 = P['memory'][-1][1]
hero_src = read(hero["src"], m1 * 0.55 + 0.3, hero["x"])
hero_mask = None

# intro + memory share the hero clip (slow, 0.6x)
for k in range(fr(m1)):
    t = k / FPS
    h = at(hero_src, t * 0.55 * 30)
    hz = 1.0 + 0.12 * (t / m1) ** 1.8
    h = zoom(h, hz)
    if t < i1:
        f = grade(h)
        if t > P['burst']:
            q = (t - P['burst']) / (i1 - P['burst'])
            f = 255 - (255 - f) * (1 - np.clip(sparks(70, q, 3) / 255, 0, 1))
            f = f * (1 - 0.6 * q ** 3) + 255 * 0.6 * q ** 3
    else:
        if hero_mask is None or k % 6 == 0:
            hero_mask = mask_of(h)
        mem = next(m for m in P['memory'] if m[0] <= t < m[1])
        a, b, src, x = mem
        key = (a, src)
        if not hasattr(sys, '_mem') or sys._mem[0] != key:
            sys._mem = (key, read(src, (b - a) * 1.7 + 0.3, x))
        ms = sys._mem[1]
        u = (t - a) / (b - a)
        bgf = at(ms, (t - a) * 1.7 * 30)
        zf = lambda q: 1.0 + 0.35 * (1 - (1 - min(max(q, 0), 1)) ** 2.4)   # 100 -> 135 %, ease-out graph
        du = 1 / FPS / (b - a)
        bgf = sum(zoom(bgf, zf(u + o * du)) for o in (-0.4, -0.13, 0.13, 0.4)) / 4   # motion blur
        bgf = cv2.GaussianBlur(doodle(bgf), (0, 0), 2.5)       # depth: background softer
        if t - a < 2 / FPS:                                   # 2-frame white pop on every memory
            bgf = bgf * 0.45 + 255 * 0.55
        hc = grade(h)
        gl = hc.mean(2, keepdims=True)
        hc = hc * 0.55 + gl * 0.45 + np.array([6, 4, 0])         # match the grey memories (compositing tint)
        m = hero_mask[..., None]
        rim = np.clip(cv2.GaussianBlur(hero_mask, (0, 0), 10)[..., None] - m, 0, 1) * 255 * 1.4
        f = bgf * (1 - m) + hc * m + rim
        sh = max(0, 1 - (t - a) / 0.15) * 14
        f = zoom(f, 1.0, sh * np.sin(k * 2.1), sh * np.cos(k * 1.7))
    out_frames.append(np.clip(f, 0, 255).astype(np.uint8))

# montage
snap_out = lambda q: 1 - (1 - min(max(q, 0), 1)) ** 3          # fast start, soft landing
ease_in = lambda q: min(max(q, 0), 1) ** 2.6                    # slow start, fast end


def mont_cam(k, n, opt):
    """in-transition: 1.32 -> 1.0 over 9 frames (ease out); out-transition: last 7 frames 1.0 -> 1.28 (ease in);
    gentle push in between; rotation follows the zoom a little; decaying shake on hits"""
    z = 1.03 + 0.05 * ease(k / n)
    z *= 1 + 0.32 * (1 - snap_out(k / 9))
    if not opt.get('last'):
        z *= 1 + 0.28 * ease_in((k - (n - 7)) / 7)
    r = 2.5 * (1 - snap_out(k / 9)) * (1 if opt.get('i', 0) % 2 else -1)
    dx = dy = 0.0
    if opt.get('shake') and k < 16:
        d = (1 - k / 16) ** 2 * 18
        dx, dy = d * np.sin(k * 2.3), d * np.cos(k * 1.9)
    return z, r, dx, dy


for i, (a, b, src, x, opt) in enumerate(P['montage']):
    n = fr(b) - fr(a)
    opt = dict(opt, i=i, last=(i == len(P['montage']) - 1))
    s = read(src, (b - a) * 0.9 + 0.3, x)
    for k in range(n):
        u = k / max(1, n - 1)
        base = at(s, k * 0.9 * 30 / FPS)
        z0 = mont_cam(k, n, opt)[0]; z1 = mont_cam(k + 1, n, opt)[0]
        smp = 6 if abs(z1 - z0) > 0.01 else 1                     # blur only while the camera moves fast
        acc = 0
        for o in np.linspace(-0.45, 0.45, smp):
            z, r, dx, dy = mont_cam(k + o, n, opt)
            acc = acc + zoom(base, z, dx, dy, r)
        f = acc / smp
        f = grade(f)
        if opt.get('eye'):
            f = eye_glow(f, 0.4 + 0.9 * np.exp(-((u - 0.45) / 0.18) ** 2))
        if opt.get('flash') and k < 3:
            f = f * (k / 3) + 255 * 0.8 * (1 - k / 3) + f * 0.2 * (1 - k / 3)
        out_frames.append(np.clip(f, 0, 255).astype(np.uint8))

dur = len(out_frames) / FPS
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS),
                        '-i', '-', '-c:v', 'libx264', '-crf', '14', '-preset', 'medium', '-pix_fmt', 'yuv420p', 'mem_tmp.mp4'],
                       stdin=subprocess.PIPE)
for f in out_frames:
    enc.stdin.write(f.tobytes())
enc.stdin.close(); enc.wait()
font = P.get('font')
brand = (f",drawtext=fontfile={font}:text='ERAJ EDITZ':fontsize=34:fontcolor=0xffffff@0.35:borderw=2:bordercolor=0xff1f3d@0.45:x=(w-text_w)/2:y=h*0.77" if font else '')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'mem_tmp.mp4', '-ss', str(P.get('music_from', 0)), '-t', f'{dur:.3f}',
                '-i', P['music'], '-filter_complex',
                f"[0:v]noise=alls=3:allf=t,vignette=PI/5{brand},format=yuv420p[v];"
                f"[1:a]afade=t=out:st={dur - 0.25:.3f}:d=0.25,loudnorm=I=-14:TP=-1.5:LRA=11[a]",
                '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '15', '-preset', 'slow', '-r', str(FPS),
                '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', P['out']], check=True)
print('ok', round(dur, 2), 's ->', P['out'])
