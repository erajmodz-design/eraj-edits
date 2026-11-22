import numpy as np, soundfile as sf, os, subprocess
SR = 48000; DUR = 19.0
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

# cues v4
put('whoosh_airy', 0.03, -10)
for i in range(0,18,3): put('tap_tone', .08+i*.032+.22, -12, pan=(i/18-.5)*.6, rate=1+i*.01)
put('notify_lift', 0.66, -9)
put('whoosh_soft', 1.68, -9)
put('glass_tap', 1.86, -6); put('toggle_up', 1.9, -12)
for i in range(0,18,2): put('type_light' if i % 4 else 'type_mechanical', 2.28+i*.03, -13, pan=(i%5-2)*.1, rate=1+(i%3)*.05)
put('pop_mouth', 2.9, -7); put('swell_air', 3.25, -12)
put('click_mouse', 3.50, -3)
put('whoosh_fast', 3.72, -6); put('impact_deep', 3.95, -11)
put('whoosh_pass', 3.95, -10)
for j in range(10): put('tick_glass' if j%2 else 'tap_tone', 4.0+j*.1+.34, -9, pan=((j*3)%5-2)*.25, rate=1+(j%4)*.06)
for i in range(0,22,4): put('tap_tone', 4.85+i*.028+.2, -14, rate=1.1+i*.01)
put('swell_air', 6.75, -9); put('whoosh_airy', 7.1, -6); put('whoosh_fast', 7.45, -5)
FT=[7.6,9.6,11.6]
for n,T in enumerate(FT):
    put('whoosh_soft', T, -8)
    put('logo_bag', T+.43, -3); put('hit_drop', T+.44, -9)
    for j in range(3): put('bubblewrap_pop', T+.95+j*.09+.05, -10, rate=1+j*.1)
    put('glass_tap', T+.55, -12)
    nxt = FT[n+1] if n<2 else 13.25
    put('whoosh_fast', nxt-.12, -8, pan=-.4)
for i in range(4): put('tap_tone', 13.62+i*.15+.2, -12, rate=1+i*.06)
put('toggle_up', 14.0, -8); put('pop_mouth', 14.02, -9)
put('click_mouse', 14.84, -2)
put('success_triad', 14.9, -6); put('sparkle_burst', 14.92, -9)
put('sub_swell', 14.9, -14); put('whoosh_airy', 15.55, -6)
put('impact_deep', 15.76, -5); put('logo_bloom', 15.85, -8); put('swell_air', 16.0, -14)
put('pop_mouth', 16.55, -8)
# fade tail
n = int(.6 * SR); out[-n:] *= np.linspace(1, 0, n)[:, None]
sf.write(os.path.join(D, 'mix4_raw.wav'), out / max(1, np.abs(out).max()) * .9, SR)
print('ok')
