#!/usr/bin/env python3
"""Hear the track: beats, downbeats, bass hits, snares/claps, vocal parts and drops, all in milliseconds.

usage: python3 tools/audio_map.py track.mp3 [--from SEC --to SEC] [--am-markers] > map.json

Output (times in ms from the start of the track, or from --from when given):
  tempo, beats, downbeats (bar starts), strong (top 30% beats), bass (kick/808 hits),
  snare (high transient hits), vocal [[start,end],...] (rough: harmonic mid-band energy),
  drops (big low-end jumps, snapped to the nearest beat), sections (loud/quiet per bar).
--am-markers adds "am_bookmarks": ready <bookmark t=".."/> lines for Alight Motion (beats).
Precision: onset times are refined on a 256-sample hop (~12 ms at 22.05 kHz), then rounded to 1 ms.
"""
import argparse, json, sys
import numpy as np, librosa

p = argparse.ArgumentParser()
p.add_argument('track'); p.add_argument('--from', dest='a', type=float, default=0.0)
p.add_argument('--to', dest='b', type=float, default=None); p.add_argument('--am-markers', action='store_true')
o = p.parse_args()

SR, HOP = 22050, 256
y, sr = librosa.load(o.track, sr=SR, mono=True, offset=o.a, duration=None if o.b is None else o.b - o.a)
if len(y) < SR:
    sys.exit('track shorter than 1 s')
ms = lambda t: int(round(float(t) * 1000))

# beats
oenv = librosa.onset.onset_strength(y=y, sr=sr, hop_length=HOP)
tempo, bf = librosa.beat.beat_track(onset_envelope=oenv, sr=sr, hop_length=HOP)
beats = librosa.frames_to_time(bf, sr=sr, hop_length=HOP)
tempo = float(np.atleast_1d(tempo)[0])
strength = oenv[bf] if len(bf) else np.array([])

# bass band (<150 Hz) and high band (>2 kHz) after splitting harmonic/percussive
S = np.abs(librosa.stft(y, hop_length=HOP))
f = librosa.fft_frequencies(sr=sr)
H, P = librosa.decompose.hpss(S)
def band_onsets(M, lo, hi, delta):
    env = np.diff(np.log1p(M[(f >= lo) & (f < hi)].sum(0)), prepend=0).clip(0)
    env = env / (env.max() + 1e-9)
    fr = librosa.onset.onset_detect(onset_envelope=env, sr=sr, hop_length=HOP, delta=delta, wait=4, units='frames')
    return librosa.frames_to_time(fr, sr=sr, hop_length=HOP)
bass = band_onsets(P, 20, 150, 0.15)
snare = band_onsets(P, 2000, 8000, 0.12)

# downbeats: phase (0..3) whose beats carry the most bass
down = []
if len(beats) >= 8:
    bass_at = np.array([np.sum(np.abs(bass - b) < 0.06) + strength[i] / (strength.max() + 1e-9) for i, b in enumerate(beats)])
    phase = int(np.argmax([bass_at[k::4].mean() for k in range(4)]))
    down = beats[phase::4]

# vocal (rough): harmonic energy 300-3000 Hz relative to its median, smoothed over 0.5 s
hv = H[(f >= 300) & (f < 3000)].sum(0)
hv = np.convolve(hv, np.ones(43) / 43, 'same')
on = hv > np.median(hv) * 1.8
t_fr = librosa.frames_to_time(np.arange(len(on)), sr=sr, hop_length=HOP)
vocal, start = [], None
for i, v in enumerate(on):
    if v and start is None: start = t_fr[i]
    if (not v or i == len(on) - 1) and start is not None:
        if t_fr[i] - start >= 0.6: vocal.append([ms(start), ms(t_fr[i])])
        start = None

# drops: biggest rises of low-end per bar, snapped to a beat
low = S[f < 150].sum(0)
rms = librosa.feature.rms(S=S)[0]
bars = list(down) if len(down) >= 2 else list(beats[::4])
sections, drops = [], []
for a, b in zip(bars, bars[1:] + [len(y) / sr]):
    i0, i1 = librosa.time_to_frames([a, b], sr=sr, hop_length=HOP)
    sections.append({'t': ms(a), 'low_db': round(float(20 * np.log10(low[i0:i1].mean() + 1e-9)), 1),
                     'rms_db': round(float(20 * np.log10(rms[i0:i1].mean() + 1e-9)), 1)})
for k in range(1, len(sections)):
    jump = sections[k]['low_db'] - sections[k - 1]['low_db']
    if jump >= 6: drops.append((jump, sections[k]['t']))
drops = [t for _, t in sorted(drops, reverse=True)[:3]]
for s in sections:
    s['level'] = 'loud' if s['rms_db'] > np.median([x['rms_db'] for x in sections]) + 3 else 'quiet' if s['rms_db'] < np.median([x['rms_db'] for x in sections]) - 6 else 'mid'

out = {'track': o.track, 'from_s': o.a, 'tempo': round(tempo, 1),
       'note': 'times in ms; phonk often reads half-time (78 -> 156 BPM)',
       'beats': [ms(b) for b in beats], 'downbeats': [ms(b) for b in down],
       'strong': [ms(b) for b, s in zip(beats, strength) if len(strength) and s > np.percentile(strength, 70)],
       'bass': [ms(b) for b in bass], 'snare': [ms(b) for b in snare],
       'vocal': vocal, 'drops': sorted(drops), 'sections': sections}
if o.am_markers:
    out['am_bookmarks'] = [f'<bookmark t="{ms(b)}" />' for b in beats]
print(json.dumps(out, ensure_ascii=False))
