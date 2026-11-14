#!/usr/bin/env python3
"""Calm 9:16 edit from prepared shots: slow-mo to a bar grid, slow push-in, soft bloom grade, dissolves.

usage: calm_edit.py out.mp4 BPM BARS_PER_SHOT shot1.mp4 [shot2.mp4 ...] [--xf 0.5] [--music track.mp3 --start S]
Each shot is stretched to BARS_PER_SHOT bars (+ the dissolve overlap), so every dissolve centre sits on a bar line.
Shots come from tools/smooth_slowmo.py (608x1080 crops, already free of dead frames).
"""
import argparse, subprocess

ap = argparse.ArgumentParser()
ap.add_argument("out"); ap.add_argument("bpm", type=float); ap.add_argument("bars", type=float)
ap.add_argument("shots", nargs="+"); ap.add_argument("--xf", type=float, default=0.5)
ap.add_argument("--music"); ap.add_argument("--start", type=float, default=0.0)
a = ap.parse_args()

seg = a.bars * 4 * 60 / a.bpm          # seconds each shot is on screen
L = seg + a.xf                          # each clip carries the overlap
dur = lambda f: float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                                      "csv=p=0", f], capture_output=True, text=True).stdout)
n = len(a.shots); fps = 30; total = n * seg + a.xf
inputs, fc = [], []
for i, s in enumerate(a.shots):
    inputs += ["-i", s]
    k = L / dur(s); frames = int(round(L * fps))
    # slow centred push-in 1.00 -> 1.06 over the shot
    zoom = f"1+0.06*on/{frames}"
    fc.append(f"[{i}:v]setpts=PTS*{k:.5f},fps={fps},scale=1216:2160:flags=lanczos,"
              f"zoompan=z='{zoom}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps={fps},"
              f"trim=0:{L:.4f},setpts=PTS-STARTPTS,format=yuv420p[v{i}]")
prev = "v0"
for i in range(1, n):
    # clip i starts fading in on bar line i*seg (offset must be <= stream length - xf, which is exactly i*seg)
    fc.append(f"[{prev}][v{i}]xfade=transition=fade:duration={a.xf}:offset={i * seg:.4f}[x{i}]")
    prev = f"x{i}"
grade = (f"[{prev}]eq=contrast=0.96:saturation=0.95:gamma=1.02,format=gbrp,split[b0][b1];"
         f"[b1]gblur=sigma=30[bl];[b0][bl]blend=all_mode=screen:all_opacity=0.16,format=yuv420p,"
         f"colorbalance=rh=0.02:bm=0.02,vignette=angle=PI/6,noise=alls=3:allf=t,"
         f"fade=t=in:st=0:d=0.8,fade=t=out:st={total - 1.2:.3f}:d=1.2:color=white,"
         f"trim=0:{total:.3f},unsharp=5:5:0.4,format=yuv420p[v]")
fc.append(grade)
cmd = ["ffmpeg", "-v", "error", "-y", *inputs]
if a.music:
    cmd += ["-ss", str(a.start), "-i", a.music]
cmd += ["-filter_complex", ";".join(fc), "-map", "[v]"]
if a.music:
    cmd += ["-map", f"{n}:a", "-af", f"afade=t=in:d=0.5,afade=t=out:st={total - 1.5:.3f}:d=1.5,loudnorm=I=-14:TP=-1",
            "-c:a", "aac", "-b:a", "192k", "-shortest"]
cmd += ["-c:v", "libx264", "-crf", "19", "-preset", "slow", "-r", str(fps), "-movflags", "+faststart", a.out]
subprocess.run(cmd, check=True)
print(f"{n} shots x {seg:.3f}s, total {total:.2f}s")
