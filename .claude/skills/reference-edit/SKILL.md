---
name: reference-edit
description: Make an anime edit for ERAJ EDITZ by copying the mechanics of a reference reel (Instagram/TikTok link) onto the owner's own source clips and a chosen track - beat analysis, shot selection, effects (smooth reverse, punch zoom, flashes, B&W/colour flips, outline, echo, 3D card), SFX and loudness checked with earshot. Use when the owner sends a reference link and/or sources and says "сделай эдит", "копируй этот ролик", "сделай как тут", "под этот трек".
---

# reference-edit

The owner works from a phone and is not a programmer: decide yourself, show results, explain in short Russian.
Copy techniques and timing from the reference, never its footage, logos or text (CLAUDE.md "Вдохновись, но не копируй").

## Inputs (ask only for what is missing, in one message)
- Reference link (Instagram works with `yt-dlp`; YouTube downloads hit a bot check - ask for a screen recording instead).
- Sources: files attached in chat (<=30 MB) or the Google Drive folder **Cloud** (shared by link: any size, see "Drive" below).
- Track: an mp3 the owner sends. Publishing advice: the same track from the TikTok library.

## Pipeline (run it end to end, then report once)
0. Read `edits/lessons.md` first (skill `edit-lessons`) and apply what fits.
1. **Reference.** `yt-dlp -o ref.mp4 <url>`; `tools/sheet.sh ref.mp4 sheet.jpg 64 8` gives a contact sheet + cut times.
   Read the sheet; for dense parts make a 6-10 fps sheet of that window. Write down per cut: shot length in beats,
   move (reverse ping-pong, punch zoom, whip/zoom blur, spin, tilt), colour (B&W/colour flip), overlays (flash, outline,
   echo, light streak), format (9:16 / 1:1), fps. Do not add techniques the reference does not use (e.g. no 3D cards
   if it has none) unless the owner asks.
2. **Track.** `python3 tools/beats.py track.mp3 > beats.json`: tempo (phonk often reads half-time, ~78 = 156 BPM),
   beats, strong beats, per-second rms/low-end. The drop is the first big low-end jump after a build. Choose a music
   window: start on a beat a few beats before the beat enters, end on a beat; target 15-35 s.
3. **Sources.** Contact sheet of every source (`tools/sheet.sh`). Note good moments with seconds: full body, clear
   motion (sword swing, cloak, fire walk, turn), close-ups, bright vs dark. Skip title cards, watermarks, uploader voice.
   Find dialogue with `whisper-cli -m /opt/whisper.cpp/models/ggml-base.bin -f x.wav -l en` (try `-l auto`/`ja`).
4. **Placement rules.** Calm/ordinary shots before the beat; hard cuts on every beat there, doubling speed in the last
   2 beats. Strongest shots on the drop and strong beats. Motion shots get the reverse. Never two dark shots in a row.
   Vertical crop takes the centre: prefer shots whose subject is centred.
5. **Build.** Reverse style: write a plan JSON like `edits/gojo_trakella_reverse.json` and run `tools/reverse2.py` (v2:
   each piece is a fast blurred whip that eases to a sharp stop, pieces alternate forward/rewind, first piece colour,
   rest B&W, motion blur follows speed; strong-beat shot starts get flash + shake + RGB split, others a zoom blur).
   `tools/reverse_edit.py` is the older constant-speed version.
   Square/effects style: `tools/fx.py` gives `G(kind, dur)` filter graphs (intro, zoomblur, glint, tilt, echo, outline,
   spin, swoosh, whipzoom, card, cardflash, leak, darkblur, redout, black); segment length in frames =
   round(end*60)-round(start*60) so cuts stay on the beat grid. Brand: `ERAJ EDITZ` small, red `#ff1f3d`, Unbounded.
6. **Check** (skill `self-check`). `python3 tools/qa.py out.mp4 beats.json --offset START`, then contact sheet of the result at 3-4 fps: replace black, washed-out, wrong-character or watermark frames,
   rebuild only those segments. `earshot timeline out.mp4 --detail low`: report % of cuts on the beat grid and LUFS.
   Loudness target -14 LUFS (`loudnorm I=-15` single pass lands near -14).
7. **Deliver.** Copy to the scratchpad, SendUserFile, then a short Russian summary: what is where (by second), what
   was fixed, what to do in TikTok (track from the library, start second, original sound volume).

## Lessons from the owner (keep)
- Match the reference frame-exactly: measure its cut frames (per-frame difference) and its music beats/onsets with
  librosa; place every cut, flicker step, reverse turn and burst on those frames. Then the original sound fits.
- Reverse must be a pendulum: speed eases to zero at each turn and eases back (cosine), never "pause then rewind";
  turns land on beats; blur comes from averaging the source frames passed (60 fps source).
- Pick reverse moments by measured motion (mean frame difference over 0.7 s windows), not by looking at stills.
- The reference's music is only measured for timing, not embedded: the owner adds that sound in the app
  ("Use audio"), which keeps the post safe from takedowns.

## SFX
earshot bank (no network, no licence issue): `earshot sfx list`, `earshot sfx render <id> -o x.wav`; align the
sound's peak (from the list) to the cut. Openverse search works (`~/.claude/skills/openverse-sfx`), limit 20/min and
200/day, but Freesound CDN refuses this server: do not retry or bypass it. Never synthesize or clone a character's
voice; use the line from the owner's footage or a title card.

## Drive
The folder **Cloud** (`1ext7qTPPiW3k439bX3HRFqXrjNLZsa1q`) is shared by link. List it with the Google Drive connector
(`search_files` parentId = folder id); download any size with
`curl -L -o f.mp4 "https://drive.usercontent.google.com/download?id=<id>&export=download&confirm=t"`.
Files under 10 MB can also come through the connector's `download_file_content` (base64).

## Upscale / frames
`tools/upscale_anime.py in.png out.png` (Real-ESRGAN anime 6B ONNX, see setup.md), `tools/upscale_photo.py` for real
photos, `tools/clean_frame.py` crops phone letterboxing and inpaints subtitles in given boxes, `tools/manga.py` manga look.
