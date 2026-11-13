#!/usr/bin/env python3
"""Sound design mix for the anime-news video v3: music bed + SFX cues placed on picture events.

usage: python3 tools/news_mix.py plan.json
plan: {"music": path, "music_from": s, "dur": s, "sfx_dir": dir, "out": wav, "cues_out": json,
       "duck": [[start, end, dB], ...], "cues": [[time_s, sound, gain_db, align], ...]}
align: "onset" (sound starts on the frame), "peak" (sound's loudest point on the frame: whooshes, swells),
       "end" (sound's end on the frame: risers). Writes the mix (48 kHz stereo, -14 LUFS, peak <= -1.5 dBTP)
and a cues json for `earshot timeline --cues`.
"""
import json, subprocess, sys
import numpy as np, soundfile as sf

P = json.load(open(sys.argv[1]))
SR = 48000


def load(path, start=0.0, dur=None):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(start)] + (['-t', str(dur)] if dur else []) + \
          ['-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-']
    a = np.frombuffer(subprocess.run(cmd, capture_output=True).stdout, np.float32).reshape(-1, 2)
    return a.copy()


N = int(P['dur'] * SR)
music = load(P['music'], P['music_from'], P['dur'] + 0.5)[:N]
music = np.pad(music, ((0, max(0, N - len(music))), (0, 0)))
g = np.ones(N, np.float32)
for a, b, db in P.get('duck', []):                      # smooth duck with 60 ms ramps
    ia, ib, r = int(a * SR), int(b * SR), int(0.06 * SR)
    lvl = 10 ** (db / 20)
    env = np.ones(N, np.float32)
    env[ia:ib] = lvl
    env[max(0, ia - r):ia] = np.linspace(1, lvl, ia - max(0, ia - r))
    env[ib:ib + r] = np.linspace(lvl, 1, len(env[ib:ib + r]))
    g *= env
music *= g[:, None] * 10 ** (P.get('music_db', -3) / 20)

fx = np.zeros((N, 2), np.float32)
cache, cues = {}, []
for t, name, gain, align in P['cues']:
    if name not in cache:
        cache[name] = load(f"{P['sfx_dir']}/{name}.wav")
    s = cache[name]
    env = np.abs(s).max(1)
    pk = int(np.argmax(env))
    on = int(np.argmax(env > env.max() * 0.05))
    ref = {'onset': on, 'peak': pk, 'end': len(s)}[align]
    st = int(t * SR) - ref
    a0, b0 = max(0, st), min(N, st + len(s))
    if b0 > a0:
        fx[a0:b0] += s[a0 - st:b0 - st] * 10 ** (gain / 20)
    cues.append({'t': round(t, 3), 'label': name})

mix = music + fx
end = int(0.6 * SR)
mix[-end:] *= np.linspace(1, 0, end)[:, None]
sf.write('_premix.wav', mix, SR, subtype='FLOAT')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '_premix.wav', '-af', 'loudnorm=I=-14:TP=-2.5:LRA=11,alimiter=limit=0.75:level=false,aresample=48000',
                P['out']], check=True)
json.dump(cues, open(P['cues_out'], 'w'), indent=0)
print('ok', len(cues), 'cues ->', P['out'])
