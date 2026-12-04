# Notes: phone course "AMV like Xenoz" (Hindi, 30 min)

Source: Drive folder **Монтаж**, `2_5456349576942364042.mp4` (1080p60, 30:10). A lesson, not source footage.
Editor in the lesson: Alight Motion. Demo: JJK, Yuji + Todo vs Hanami fight scene. Techniques only.

## Before editing
- Anime choice: your favourite character, or whatever anime is trending right now.
- Clips: YouTube clip channels (4K scene uploaders), not whole episodes.
- Dialogue: pick scenes with lines, split vocals (vocal remover site, or a Telegram vocal-remover bot = unlimited).
  Keep three stems: vocals, music, instrumental.
- Music, 3 checks: matches the scene's emotion (death scene -> sad, Gojo fight -> intense); viral on
  TikTok/Reels right now; gives goosebumps. A track missing the last one is a weak pick.

## Editing order (time saver)
1. Beat marks: every frame change of the source lands on a beat mark.
2. Clip arrangement; open with a blackout + opacity fade-in.
3. Transitions only, **no shakes / effects / motion blur yet**: export and watch, fix the ones that are not smooth.
4. Then shakes, overlays, effects; then colour; then upscale.

## Transitions
- Each clip sits under 4 stacked null layers (parented 1->2->3->4); each layer carries one move, so moves add up
  smoothly: scale punch in/out, position push to where the next action goes, opposite move on the next clip.
- **Hard (steep) ease graphs**: fast in the middle of the cut, slow at the ends. Too much scale + hard graph looks
  senseless: match graph strength to how far the scale goes.
- **Edge rotation**: rotate in the direction the shot already moves (water flow, swing), not randomly.
- Inward effect: scale keyframe 1.30 -> 1.0 with a right swipe, opacity 0 -> 100 on the same graph.
- Pinch/bulge only at zoom-out ends of transitions, kept small.

## Overlays / look
- Copy-background layer with a red tint + flicker on hits.
- Black circle with gaussian blur as a soft vignette, zoomed by keyframes (Gojo-style focus).
- Letterbox bars at the bottom/top at the end.
- Exposure/gamma touches only where the frame needs them; judge on single frames.
- Colour: an adjustments app with dispersion + clarity/sharpen, then AI upscale (VMake; we use `tools/upscale_anime.py`).

## Takeaways for our pipeline
Our `tools/fx.py` punch zoom / reverse already cover single moves; worth adding: stacked eased moves per cut,
rotation that follows on-screen motion, and the "transitions first, effects last" review render.
