# Notes: "AMV basics in DaVinci Resolve, part 1" (English, 15 min)

Source: Drive folder **Монтаж**, `2_5334524740851759551.mp4` (1080p30). Demo: an Evangelion close-up.

## Project order
- Two timelines: **raw** (clip selection and prep) and **main edit** (the edit). Bins: Timeline, Clips.
- Raw clip sources mentioned: koanima.com, animeclips.online, Discord servers.

## Clip prep for "super slow motion" (the main idea)
1. Detect scene cuts, keep the scene you want, drop audio.
2. **Remove dead (duplicate) frames**: anime is drawn on 2s/3s, so cut at every real change of the picture; each
   remaining piece = 1 frame; delete gaps. No two neighbouring frames may be identical.
3. Render that (H.265), **interpolate x10-12** (Flowframes: 24 -> 240-300 fps).
4. **Upscale to 4K** (Topaz, "anime" preset).
5. Time remap with an eased curve (Fusion Time Stretcher: source-time keyframes + bezier graph).

## Fusion habits
- Auto-smooth splines, guides on, bigger grab distances; Reactor plugins; macro packs (Ikawa: framers, warps, CC,
  shakes); set the timeline to 4K so presets render at the right size.

## For our pipeline
Dead-frame removal (`mpdecimate`) -> `minterpolate` (or RIFE if available) -> `tools/upscale_anime.py` -> speed curve.
This is the recipe behind smooth slow-mo; worth turning into a tool.
