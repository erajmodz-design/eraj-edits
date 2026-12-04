# KADR: the ERAJ EDITZ editing language

The pros edit by hand on a timeline; we edit by writing. KADR turns everything learned from the tutorials, the
references and the owner's corrections into a small text language: words for the techniques, rules that are
checked automatically, and a renderer that turns the text straight into the video.
Engine: `tools/kadr.py`. Example: `edits/kadr/gojo_error.kadr` (the Gojo ERROR edit v5; 623 of 642 frames
match the hand-coded render within 30 dB, the rest differ only in the palm shot's echo mix).

```
python3 tools/kadr.py words                  # every word, what it does, where the knowledge comes from
python3 tools/kadr.py check edit.kadr        # rules only, no render
python3 tools/kadr.py render edit.kadr out.mp4
```

## File layout
```
edit 720x960 60fps 642f        # size, fps, length (frames: 642f, or seconds: 10.7s)
track ref.wav                  # required: the owner never gets a video without music
beats list 1.16 1.76 2.37      # or: beats <first s> <period s>
look cold                      # grade for the whole edit: cold | deep | none
clip A clips/A.mp4 speed=.6 face=smirk motion=high    # tags feed the rules
let tease R1@75 invert         # a macro, used as $tease
0-30   A blurin                # <from>-<to> <source> <words...>
```
- Time: `123` frame, `4.2s` seconds, `b7` beat 7, `b7+3` beat plus frames. `from-to` excludes `to`; one number = 1 frame.
- Source: a clip name, `black`, `white`. `A@12` starts 12 frames into the shot, `A*1.4` plays 1.4x faster.
- Values can ramp: `a>b` (over the segment), `a>b/6` (reaches b after 6 frames), `@3` (starts at frame 3),
  `:out` `:in` `:io` easing. Example: `radial=.4>0/6:out`.
- `t=N`: continue a shot's own time after an insert (reverse, insert, reverse).

## Words (knowledge source in brackets, full list via `kadr.py words`)
- Appear / cut: `blurin` (white smear in 9 frames) [ERROR ref], `invert` drop teaser [ERROR ref],
  `white` flash, `black`/`white` frames.
- Motion: `zoom=z[,cx,cy]`, `rot` (rotate the way the shot moves) [Xenoz], `shake=a>0/n:out` (must decay)
  [collab guide], `smear=len,angle` (motion blur from speed) [collab guide], `radial` zoom blur.
- Time: `@`, `*`, `t=`, `rev=fwd,turn,back,depth[,zoom]`: the reverse pendulum by the owner's director rules
  (ease-out into the peak, shake + zoom kick at the turn, slow start / whip / ease-in back, counter-zoom,
  blur from speed).
- Look: `bw`, `dim`, `blur`, `echo=frames,strength`, `flip`.
- Glitch pack [ERROR ref]: `bar` (censor bar), `pop` (black square with a dim copy), `split` (negative half).

## Library effects (Remotion) and effects taken from reference videos
- `tr=name[,frames:16][,prop:val]`: a professional transition from the previous shot, rendered by Remotion
  (`tools/kadrfx`, CPU software WebGL, about 30-50 s per transition, cached). 17 work here (clockWipe, iris and dreamyZoom fail without a GPU). Demo sheet of all of them: `edits/kadr/transitions-demo.md`.
- `rfx=` / `ovl=` (Remotion glow, shatter, tear, light leak, starburst, chromatic aberration...) are wired but need a GPU:
  on this server they render blank, so `check` refuses them (NO-GPU) unless `KADR_GPU=1` on a GPU machine.
- `cam=curve.json[,all|move|shake][,gain][,start]`: replays camera work measured from any reference video;
  `flashcurve=curve.json` replays its flash hits. Make the curve with
  `python3 tools/motion_extract.py ref.mp4 <start s> <end s> curve.json` (only motion and timing are taken, never pixels).

## Taking the mechanics of pro edits (tools/steal.py)
`python3 tools/steal.py ref.mp4 <name> [--start s --end s]` cuts a pro edit into shots and stores, per shot, its camera
move, shake and flashes (`edits/kadr/lib/<name>/cam_<n>.json`), the type of every cut (cut, zoomblur, smear-h/v, flash,
black) and `recipe.kadr`: the whole timeline with placeholder clips. `tools/steal_index.py` lists the best moves by kind
in `edits/kadr/lib/INDEX.md`. Taken so far: ERROR reel, Yuta/Rika AMV, Instagram Gojo edit, demo edits from the
Sanchezae, Xenoz and collab tutorials. Only motion, timing and cut types are taken, never pixels or audio.
Mapping of cut types to KADR: zoomblur -> tr=crossZoom, smear -> tr=blurSlide, flash -> white, black -> blurin.

## Rules checked before every render
| Rule | Level | Knowledge |
|---|---|---|
| MUSIC: a track must exist | error | owner 2026-11-14 |
| HOOK: open on a strong shot, not black; first shot >= 0.3 s | error / warning | owner, Gojo v1 feedback |
| REVERSE-FACE: no reverse on `face=talk`/`laugh` | error | owner's reverse rules |
| HERO: every reverse and the opening shot must show the main character (`hero=yes`) | error | owner 2026-11-16 (debris-only reverse rejected) |
| HERO-FACE: a reverse on `face=hidden` (back, covered face) | error | Fable critic, v5 drop |
| REVERSE-MOTION: `motion=low` tag or measured motion < 1.2 | warning | owner's reverse rules; Fable: tags can lie |
| SHAKE-DECAY: a shake must ramp down | error | collab guide (shakes with decay) |
| MIRROR: flip an inserted different shot only | error | owner 2026-11-15 |
| unknown word / clip, GAP, OVERLAP | error / warning | basic |
| SCENE-CUT: a clip jumps to another scene (measured) | error | Fable critic, Gojo x Toji draft |
| SUB: a voice line without a subtitle | warning | owner: subtitles like the reference |
| DARK-PAIR: two dark shots in a row (measured) | warning | reference-edit skill |
| BEAT: share of cuts within 2 frames of a beat | note | every tutorial: cuts on the beat |
| LOOP: ends on the drop material | note | ERROR ref (loop ending) |

## How to grow it
New technique learned -> add a word to `WORDS` and its pixels to `render_frame` in `tools/kadr.py`, with the source.
New rule from the owner -> add a check to `check()`. The language only grows; old `.kadr` files keep working.
