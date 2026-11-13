#!/usr/bin/env python3
"""Self-check of a finished edit before it goes to the owner.

usage: python3 tools/qa.py out.mp4 [beats.json] [--offset SEC] [--format 9:16|1:1|4:5|16:9]

Prints JSON: facts (size, fps, length, loudness, cuts) and `problems`, each with a time and a fix hint.
Exit code 0 = clean, 1 = problems found. beats.json is tools/beats.py output; --offset is the
music start second in the track (the edit's 0 s = track second OFFSET).
"""
import json, re, subprocess, sys

FORMATS = {'9:16': (1080, 1920), '1:1': (1080, 1080), '4:5': (1080, 1350), '16:9': (1920, 1080)}


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def probe(path):
    r = run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', path])
    return json.loads(r.stdout or '{}')


def ffmpeg_log(path, vf=None, af=None):
    cmd = ['ffmpeg', '-hide_banner', '-nostats', '-i', path]
    if vf:
        cmd += ['-vf', vf]
    else:
        cmd += ['-vn']
    if af:
        cmd += ['-af', af]
    else:
        cmd += ['-an']
    cmd += ['-f', 'null', '-']
    return run(cmd).stderr


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        sys.exit(2)
    path = args.pop(0)
    beats_path, offset, fmt = None, 0.0, '9:16'
    while args:
        a = args.pop(0)
        if a == '--offset':
            offset = float(args.pop(0))
        elif a == '--format':
            fmt = args.pop(0)
        else:
            beats_path = a

    info = probe(path)
    v = next((s for s in info.get('streams', []) if s['codec_type'] == 'video'), None)
    a = next((s for s in info.get('streams', []) if s['codec_type'] == 'audio'), None)
    problems, facts = [], {}
    if not v:
        print(json.dumps({'problems': [{'what': 'no video stream'}]}, ensure_ascii=False))
        sys.exit(1)

    num, den = (int(x) for x in v['avg_frame_rate'].split('/'))
    fps = num / den if den else 0
    dur = float(info['format'].get('duration', 0))
    facts.update(size=f"{v['width']}x{v['height']}", fps=round(fps, 2), duration=round(dur, 2),
                 codec=v['codec_name'], pix_fmt=v.get('pix_fmt'), audio=bool(a),
                 bitrate_kbps=int(int(info['format'].get('bit_rate', 0)) / 1000))

    want = FORMATS.get(fmt)
    if want and (v['width'], v['height']) != want:
        problems.append({'what': f'size {v["width"]}x{v["height"]}, expected {want[0]}x{want[1]} for {fmt}',
                         'fix': 'scale+crop to the target format'})
    if v['codec_name'] != 'h264' or v.get('pix_fmt') != 'yuv420p':
        problems.append({'what': f'{v["codec_name"]}/{v.get("pix_fmt")}: phones/TikTok may refuse or re-encode badly',
                         'fix': '-c:v libx264 -pix_fmt yuv420p -movflags +faststart'})
    if fps < 24:
        problems.append({'what': f'fps {fps:.1f} is too low', 'fix': 'render at 30 or 60 fps'})
    if facts['bitrate_kbps'] and facts['bitrate_kbps'] < 4000 and dur > 1:
        problems.append({'what': f'bitrate {facts["bitrate_kbps"]} kbps: blocky after TikTok re-encode',
                         'fix': 'libx264 -crf 16..18 -preset slow'})

    # black frames (ignores intentional cuts to black shorter than 0.12 s)
    log = ffmpeg_log(path, vf='blackdetect=d=0.12:pix_th=0.08')
    blacks = [(float(s), float(e)) for s, e in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', log)]
    facts['black'] = blacks
    for s, e in blacks:
        problems.append({'what': f'black {s:.2f}-{e:.2f} s', 'at': s, 'fix': 'replace the shot or move the source start'})

    # frozen picture (a stuck frame, broken source, or a too-long reverse turn)
    log = ffmpeg_log(path, vf='freezedetect=n=0.002:d=0.6')
    starts = [float(x) for x in re.findall(r'freeze_start: ([\d.]+)', log)]
    ends = [float(x) for x in re.findall(r'freeze_end: ([\d.]+)', log)] + [dur]
    facts['frozen'] = [(round(s, 2), round(e, 2)) for s, e in zip(starts, ends)]
    for s, e in facts['frozen']:
        problems.append({'what': f'picture frozen {s:.2f}-{e:.2f} s', 'at': s,
                         'fix': 'source ran out / still image: pick another moment or add motion'})

    # cuts (scene changes) and beat sync
    log = ffmpeg_log(path, vf="select='gt(scene,0.35)',showinfo")
    cuts = [round(float(x), 3) for x in re.findall(r'pts_time:([\d.]+)', log)]
    facts['cuts'] = len(cuts)
    if cuts and dur:
        gaps = [b - a2 for a2, b in zip([0] + cuts, cuts + [dur])]
        long_shots = [(round(t, 2), round(g, 2)) for t, g in zip([0] + cuts, gaps) if g > 3.5]
        for t, g in long_shots:
            problems.append({'what': f'shot at {t} s lasts {g} s: edits lose viewers on long static shots', 'at': t,
                             'fix': 'cut on the next beat or add a move (zoom, shake, reverse)'})
    if beats_path and cuts:
        bj = json.load(open(beats_path))
        beats = [b - offset for b in bj.get('beats', []) if b - offset >= -0.1]
        grid = sorted(beats + [(x + y) / 2 for x, y in zip(beats, beats[1:])])
        tol = 1.5 / (fps or 30)
        off = [c for c in cuts if grid and min(abs(c - g) for g in grid) > tol]
        facts['cuts_on_grid_pct'] = round(100 * (1 - len(off) / len(cuts)))
        for c in off:
            g = min(grid, key=lambda x: abs(x - c))
            problems.append({'what': f'cut at {c:.2f} s is {1000 * (c - g):+.0f} ms off the beat ({g:.2f})', 'at': c,
                             'fix': 'move the cut to the beat frame round(beat*fps)'})

    # sound
    if a:
        log = ffmpeg_log(path, af='ebur128=peak=true')
        m = re.findall(r'I:\s+(-?[\d.]+) LUFS', log)
        p = re.findall(r'Peak:\s+(-?[\d.]+|-inf) dBFS', log)
        lufs = float(m[-1]) if m else None
        peak = float(p[-1]) if p and p[-1] != '-inf' else None
        facts.update(lufs=lufs, true_peak=peak)
        if lufs is not None and not -16 <= lufs <= -12:
            problems.append({'what': f'loudness {lufs} LUFS, target -14', 'fix': 'loudnorm=I=-15:TP=-1.5'})
        if peak is not None and peak > -1.0:
            problems.append({'what': f'true peak {peak} dBFS: clipping after TikTok encode', 'fix': 'limit to -1.5 dBTP'})
        log = ffmpeg_log(path, af='silencedetect=n=-50dB:d=1.0')
        for s in re.findall(r'silence_start: ([\d.]+)', log):
            problems.append({'what': f'silence from {float(s):.2f} s', 'at': float(s),
                             'fix': 'intended? (music added in TikTok) otherwise fill or trim'})

    print(json.dumps({'file': path, 'facts': facts, 'problems': problems}, ensure_ascii=False, indent=1))
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
