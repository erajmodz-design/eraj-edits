# Notes: phone tutorial "Anime edit like Sanchezae" (Hindi, 25 min)

Source: Drive folder **Монтаж**, `2_5456349576942364003.mp4` (1080p60, 25:07). A lesson, not source footage.
Editor in the lesson: Alight Motion (null objects + keyframe graphs). Techniques only; nothing copied from the video.

## Structure (the useful part)
- Script the edit like a story, 5 segments: **story -> edit -> story -> edit -> ending** (ending carries a final message).
  Story segments: dialogue/calm shots with vocals; edit segments: beat-cut action.
- Pick the anime by: single anime vs multi-anime, genre, mood (action / romance / drama), animation quality.
  Only the scenes you need (twixtor packs, Telegram), not whole series.
- Split vocals from music (vocal remover site) to lay dialogue over the track.

## Beat marking (two ways)
1. Markers on every planned cut and on the drop.
2. Sound-first: lay whoosh / cinematic whoosh on drops, then depth layers: footsteps, punches, window crack.

## Transitions (rebuild in our tools)
- Zoom-in -> zoom-out across the cut, eased graph; slide left/right; rotate to about -130 deg and back.
- Tunnel: PNG copies of the frame stacked on the Z axis, camera flies through, then zoom into next clip.
- Blurred circle over the face, then zoom blur to hide the cut; shakes on hits; opacity fade-in for calm cuts.

## Colour recipe (from the lesson, as stated)
lens blur 0.045 -> brightness +5, contrast +5 -> exposure gamma 0.11-0.19 -> highlights/shadows -> saturation 0,
vibrance 1.6 -> temperature 8480 (warm) -> unsharp mask (amount ~51%) -> final light sharpen 0.03.
Then 4K upscale (they use VMake; we use `tools/upscale_anime.py`).

Examples in the video: 07:50-10:40 (demo edit), 23:50-end (final cut).
