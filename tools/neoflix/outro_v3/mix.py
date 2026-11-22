import numpy as np, soundfile as sf, os, subprocess
SR = 48000; DUR = 15.5
D = os.path.dirname(os.path.abspath(__file__))
out = np.zeros((int(SR * DUR), 2))
cache = {}
def load(n):
    if n not in cache:
        x, sr = sf.read(os.path.join(D, 'sfx', n + '.wav'), always_2d=True)
        if sr != SR:
            idx = np.arange(0, len(x), sr / SR); x = np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in range(x.shape[1])], 1)
        if x.shape[1] == 1: x = np.repeat(x, 2, 1)
        x = x / (np.abs(x).max() + 1e-9)
        cache[n] = x
    return cache[n]
def put(n, t, db=0, pan=0.0, rate=1.0):
    x = load(n)
    if rate != 1.0:
        idx = np.arange(0, len(x) - 1, rate); x = np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in range(2)], 1)
    g = 10 ** (db / 20); s = int(t * SR); e = min(len(out), s + len(x))
    l, r = np.sqrt((1 - pan) / 2) * 1.41, np.sqrt((1 + pan) / 2) * 1.41
    out[s:e, 0] += x[:e - s, 0] * g * l; out[s:e, 1] += x[:e - s, 1] * g * r

# S1 words
put('whoosh_airy', 0.05, -10)
for i, t in enumerate([.15, .31]): put('bubblewrap_pop', t, -8, rate=1 + i * .12)
put('notify_lift', 0.50, -9)
put('whoosh_soft', 1.72, -9)
# S2 search pill + typing
put('glass_tap', 1.86, -6); put('toggle_up', 1.9, -12)
for i in range(24):
    if i % 2 == 0: put('type_light' if i % 4 else 'type_mechanical', 2.35 + i * .035, -13 + (i % 3), pan=(i % 5 - 2) * .1, rate=1 + (i % 3) * .05)
put('pop_mouth', 3.2, -7)
put('click_mouse', 3.84, -3)
put('swell_air', 3.55, -12)
put('whoosh_fast', 4.02, -6); put('impact_deep', 4.25, -10)
# S3 cards
for T in [4.35, 6.15, 7.95]:
    put('whoosh_soft', T - .06, -6, pan=.3)
    put('glass_tap', T + .28, -9)
    for j in range(2): put('tap_tone', T + .62 + j * .08 + .08 * 3, -11, rate=1 + j * .1)
put('whoosh_airy', 9.5, -7); put('sparkle_burst', 9.68, -10)
for i in range(4): put('bubblewrap_pop', 9.75 + i * .1, -12, rate=1 + i * .08)
put('whoosh_fast', 10.33, -7)
# S4 subscribe
for i in range(4): put('tap_tone', 10.65 + i * .11, -11, rate=1 + i * .06)
put('toggle_up', 11.0, -8); put('pop_mouth', 11.02, -9)
put('click_mouse', 11.84, -2)
put('success_triad', 11.9, -6); put('sparkle_burst', 11.92, -9)
# S5 logo
put('whoosh_airy', 12.55, -6); put('sub_swell', 11.9, -14)
put('impact_deep', 12.76, -5); put('logo_bloom', 12.85, -8)
put('pop_mouth', 13.55, -8)
# fade tail
n = int(.6 * SR); out[-n:] *= np.linspace(1, 0, n)[:, None]
sf.write(os.path.join(D, 'mix_raw.wav'), out / max(1, np.abs(out).max()) * .9, SR)
print('ok')
