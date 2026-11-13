#!/usr/bin/env python3
"""Motion edit: every shot gets its own camera move and its own shake, entries by dive / whip-spin / whip-pan
with real motion blur, teal-orange grade + bloom + light streaks, cut SFX from the earshot bank.

usage: python3 tools/motion_edit.py plan.json
plan: {"out","source","music","beats":[ms of the music window, first = edit 0],"downbeats":[ms],"font",
       "drop": ms, "sfx_dir": dir,
       "segs":[{"src":sec,"x":0.5,"a":ms,"b":ms,"role":"build|calm|drop|hit|breath|final","eye":false}]}
Inspired by the mechanics of a reference reel (constant camera motion, dives, shake, grade); no footage copied.
"""
import json, subprocess, sys
import numpy as np, cv2

P = json.load(open(sys.argv[1]))
W, H, FPS = 1080, 1920, 60
B = P['beats']; T0 = B[0]; DOWN = set(P.get('downbeats', []))
fr = lambda ms: int(round((ms - T0) * FPS / 1000))


def read(st, dur, xc):
    cw = 608
    x0 = int(np.clip(xc * 1920 - cw / 2, 0, 1920 - cw))
    vf = f'crop={cw}:1080:{x0}:0,scale={W}:{H}:flags=lanczos,hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.9:5:5:0.0'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{st:.3f}', '-t', f'{dur:.3f}', '-i', P['source'], '-vf', vf,
                          '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)


def at(src, pos):
    pos = float(np.clip(pos, 0, len(src) - 1)); i = int(pos); f = pos - i
    if f < 0.05 or i + 1 >= len(src):
        return src[i].astype(np.float32)
    return src[i].astype(np.float32) * (1 - f) + src[i + 1].astype(np.float32) * f


def warp(f, z, rot, dx, dy):
    M = cv2.getRotationMatrix2D((W / 2, H / 2), rot, z)
    M[0, 2] += dx; M[1, 2] += dy
    return cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def grade(f):
    """teal shadows, warm highlights, contrast, bloom, anamorphic streaks (blurs computed at 1/4 size)"""
    f = f.astype(np.float32) / 255.0
    lum = (0.299 * f[..., 2] + 0.587 * f[..., 1] + 0.114 * f[..., 0])[..., None]
    teal = np.array([0.10, 0.04, -0.06], np.float32); warm = np.array([-0.06, 0.0, 0.05], np.float32)
    f = f + (1 - lum) ** 2 * teal + lum ** 2 * warm
    f = np.clip((f - 0.5) * 1.12 + 0.5, 0, 1)
    sm = cv2.resize(f, (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    sl = (0.299 * sm[..., 2] + 0.587 * sm[..., 1] + 0.114 * sm[..., 0])[..., None]
    hi = np.clip((sl - 0.82) / 0.18, 0, 1) * sm
    bloom = cv2.GaussianBlur(hi, (0, 0), 4.5) * 0.28 + cv2.GaussianBlur(hi, (0, 0), 12.5) * 0.18
    vhi = np.clip((sl - 0.93) / 0.07, 0, 1)[..., 0]
    streak = cv2.GaussianBlur(vhi, (0, 0), sigmaX=22, sigmaY=0.6)[..., None] * np.array([1.0, 0.85, 0.55], np.float32) * 0.35
    glow = cv2.resize(np.clip(bloom + streak, 0, 1), (W, H), interpolation=cv2.INTER_LINEAR)
    f = 1 - (1 - f) * (1 - glow)      # screen
    return f * 255


def eye_glow(f, k):
    hsv = cv2.cvtColor(np.clip(f, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV)
    m = ((hsv[..., 0] > 85) & (hsv[..., 0] < 125) & (hsv[..., 1] > 90) & (hsv[..., 2] > 110)).astype(np.float32)
    g = cv2.GaussianBlur(m, (0, 0), 8) * 1.4 + cv2.GaussianBlur(m, (0, 0), 30) * 2.2
    k = k / (1 + 25 * m.mean())          # big blue areas (eye close-ups) get less glow
    return np.clip(f + k * g[..., None] * np.array([255, 230, 120], np.float32), 0, 255)


def radial(f, k):
    if k < 0.03:
        return f
    acc = f.copy()
    for s in (1.02, 1.045, 1.075, 1.11):
        acc += warp(f, 1 + (s - 1) * k * 2.5, 0, 0, 0)
    return acc / 5


def rgb(f, px):
    px = int(px)
    if px < 1:
        return f
    o = f.copy(); o[..., 2] = np.roll(f[..., 2], px, 1); o[..., 0] = np.roll(f[..., 0], -px, 1)
    return o


snap = lambda u: 1 - (1 - min(max(u, 0), 1)) ** 3
ease = lambda u: 0.5 - 0.5 * np.cos(np.pi * min(max(u, 0), 1))


def camera(seg, si, n, rng):
    """returns cam(k_float) -> (zoom, rot, dx, dy) unique per shot"""
    role = seg.get('role', 'build')
    sign = 1 if si % 2 == 0 else -1
    r0 = sign * rng.uniform(3, 8); r1 = -sign * rng.uniform(0, 3)
    zin = (si % 3 != 1)
    z0, z1 = (1.12, 1.12 * rng.uniform(1.05, 1.12)) if zin else (1.12 * rng.uniform(1.06, 1.12), 1.12)
    px0, px1 = rng.uniform(-50, 50), rng.uniform(-50, 50)
    if role == 'breath':
        r0, r1, z0, z1 = sign * 4, -sign * 2, 1.08, 1.32
    entry = ['dive', 'spin', 'pan'][si % 3] if role != 'breath' else 'dive'
    if role in ('drop', 'final'):
        entry = 'dive'
    amp = rng.uniform(5, 13) * (1.6 if role in ('drop', 'hit') else 1.0) * (0.5 if role == 'breath' else 1.0)
    fq = rng.uniform(0.15, 0.35, 4); ph = rng.uniform(0, 6.28, 4)
    hits = [fr(x) - fr(seg['a']) for x in B if seg['a'] < x < seg['b']]
    E = 8 if role != 'breath' else 14

    def cam(k):
        u = k / max(1, n - 1)
        z = z0 + (z1 - z0) * ease(u); r = r0 + (r1 - r0) * ease(u); dx = px0 + (px1 - px0) * ease(u); dy = 0.0
        e = 1 - snap(k / E)
        if entry == 'dive':
            z *= 1 + 0.55 * e
        elif entry == 'spin':
            r += sign * 28 * e; z *= 1 + 0.15 * e
        else:
            dx += sign * 520 * e
        # handheld shake, new pattern per shot, plus a kick on every beat inside the shot
        dx += amp * (np.sin(k * fq[0] + ph[0]) + 0.5 * np.sin(k * fq[1] * 2.3 + ph[1]))
        dy += amp * (np.sin(k * fq[2] + ph[2]) + 0.5 * np.sin(k * fq[3] * 1.7 + ph[3]))
        r += amp * 0.04 * np.sin(k * fq[1] + ph[3])
        for h in hits + [0]:
            d = k - h
            if 0 <= d < 9:
                kk = (1 - d / 9) ** 2 * (22 if role in ('drop', 'hit', 'final') else 12)
                dx += kk * np.sin(d * 2.1 + si); dy += kk * np.cos(d * 1.7 + si)
        return z, r, dx, dy, e
    return cam


def render(seg, si):
    a, b = seg['a'], seg['b']; n = fr(b) - fr(a); role = seg.get('role', 'build')
    rng = np.random.default_rng(1000 + si)
    sp = 0.55 if role == 'breath' else 0.85
    src = read(seg['src'], n / FPS * sp + 0.4, seg.get('x', 0.5))
    cam = camera(seg, si, n, rng)
    out = []
    for k in range(n):
        base = at(src, k * sp * 30 / FPS).astype(np.float32)
        # motion blur: 3 sub-frame camera samples
        acc = None
        for sub in (-0.33, 0.0, 0.33):
            z, r, dx, dy, e = cam(k + sub)
            w = warp(base, z, r, dx, dy)
            acc = w if acc is None else acc + w
        f = acc / 3
        z, r, dx, dy, e = cam(k)
        f = radial(f, e * (0.9 if role != 'breath' else 0.4))
        if seg.get('eye'):
            f = eye_glow(f, 0.3 + 0.5 * k / n if role == 'breath' else 0.5)
        f = grade(f)
        if role in ('drop', 'hit', 'final') and k < 6:
            f = rgb(f, 16 * (1 - k / 6))
        if a in DOWN and k < 3 and role != 'breath':
            f = f * (1 - 0.55 * (1 - k / 3)) + 255 * 0.55 * (1 - k / 3)
        if role == 'drop' and k < 4:
            f = f * (k / 4) + 255 * (1 - k / 4)
        if role == 'breath' and k > n - 8 and seg.get('flash_out'):
            q = (k - (n - 8)) / 8; f = f * (1 - q) + 255 * q
        if role == 'final' and k > n * 0.55:
            f = f * (1 - (k - n * 0.55) / (n * 0.45))
        out.append(np.clip(f, 0, 255).astype(np.uint8))
    return out


segs = P['segs']
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS),
                        '-i', '-', '-c:v', 'libx264', '-crf', '14', '-preset', 'medium', '-pix_fmt', 'yuv420p', 'mv_tmp.mp4'],
                       stdin=subprocess.PIPE)
for si, s in enumerate(segs):
    fs = render(s, si)
    for f in fs:
        enc.stdin.write(f.tobytes())
    print(si, s.get('role'), s['src'], len(fs), flush=True)
enc.stdin.close(); enc.wait()

# sound: music window + a cut sound on every cut
D = P['sfx_dir']
dur = fr(segs[-1]['b']) / FPS
cues = []   # (file, time_s, gain_db)
sw = ['swish_flick', 'swish_blade', 'swish_bright', 'swish_zing', 'swish_stick']
peak = {'swish_flick': .111, 'swish_blade': .059, 'swish_bright': .155, 'swish_zing': .065, 'swish_stick': .098,
        'cut_hit_punch': .058, 'cut_hit_kick': .013, 'riser_rush': 1.746, 'whoosh_big_thump': .138,
        'impact_punch': .066, 'reverse_swell_short': .333}
for si, s in enumerate(segs):
    t = (s['a'] - T0) / 1000; role = s.get('role')
    if si > 0:
        if role == 'breath':
            cues.append(('whoosh_big_thump', t, -9))
        else:
            cues.append((sw[si % len(sw)], t, -11))
    if s['a'] in DOWN and role not in ('breath',):
        cues.append(('cut_hit_punch', t, -10))
drop = (P['drop'] - T0) / 1000
cues += [('riser_rush', drop, -12), ('cut_hit_kick', drop, -6), ('impact_punch', (segs[-1]['a'] - T0) / 1000, -8)]
inputs = ['-i', 'mv_tmp.mp4', '-ss', f'{T0 / 1000:.3f}', '-t', f'{dur:.3f}', '-i', P['music']]
fl = []
for j, (name, t, g) in enumerate(cues):
    inputs += ['-i', f'{D}/{name}.wav']
    st = max(0, t - peak.get(name, 0.05))
    fl.append(f'[{j + 2}:a]aresample=48000,volume={g}dB,adelay={int(st * 1000)}:all=1[s{j}]')
mix = ''.join(f'[s{j}]' for j in range(len(cues)))
fc = ';'.join(fl) + f';[1:a]aresample=48000,volume=-2dB[m];[m]{mix}amix=inputs={len(cues) + 1}:normalize=0:duration=first,' \
     f'afade=t=out:st={dur - 0.6:.3f}:d=0.6,loudnorm=I=-13:TP=-1.5:LRA=11[a]'
font = P.get('font')
brand = (f",drawtext=fontfile={font}:text='ERAJ EDITZ':fontsize=32:fontcolor=0xff1f3d@0.85:x=(w-text_w)/2:y=150"
         if font else '')
subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex',
                fc + f';[0:v]noise=alls=3:allf=t,vignette=PI/5{brand},format=yuv420p[v]',
                '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '15', '-preset', 'slow', '-r', str(FPS),
                '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', P['out']], check=True)
print('ok', round(dur, 2), 's', len(cues), 'sfx ->', P['out'])
