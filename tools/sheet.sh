#!/usr/bin/env bash
# Contact sheet of a video: sheet.sh input.mp4 out.jpg [tiles=48] [cols=8]
in=$1; out=$2; n=${3:-48}; c=${4:-8}
d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$in")
fps=$(python3 -c "print(round($n/$d,4))")
ffmpeg -v error -y -i "$in" -vf "fps=$fps,scale=240:-1,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='%{pts\:hms}':x=4:y=4:fontsize=14:fontcolor=yellow:box=1:boxcolor=black@0.6,tile=${c}x$(( (n+c-1)/c ))" -frames:v 1 "$out"
# cut times (scene changes):
ffmpeg -v error -i "$in" -vf "scale=160:-1,select='gt(scene,0.25)',metadata=print:file=-" -an -f null - 2>/dev/null | grep -o "pts_time:[0-9.]*" | cut -d: -f2 | tr '\n' ' '; echo
