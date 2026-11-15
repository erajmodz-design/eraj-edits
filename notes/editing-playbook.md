# Editing playbook (summary of all tutorials, references and the owner's corrections)

Read this before any edit. Details per tutorial are in the other files of `notes/`.

## 1. Before editing
- Script it as a story: story -> edit -> story -> edit -> ending with a message. Not a pile of nice frames.
- Track, 3 checks: matches the scene's emotion, viral right now, gives goosebumps. One continuous piece of the track,
  never a window that crosses the track's own loop point (the owner hears it as "the music starts again").
- Every shot has a purpose; motion of one shot flows into the next. Cut the extra shots.

## 2. Clip prep (the main secret of smoothness)
- Drop dead (duplicate) frames: anime is drawn on 2s/3s.
- Interpolate (x2-x10, 60-300 fps): `tools/smooth_slowmo.py` (RIFE).
- Speed curve: fast -> slow on the hit -> fast again; hits land exactly on beats.

## 3. Movement and transitions
- Eased curves: slow at the ends, sharp in the middle. Linear moves look cheap.
- In: the shot arrives with zoom/slide/rotation and settles. Out: from mid-shot it leaves with zoom/slide/rotation.
- Rotate in the direction the shot already moves.
- Motion blur from the real speed of the move (not a fixed filter). No mirrored edges: push both shots.
- Reference transitions: fly-through floor, glitch blocks, whip, light-ray burst, zoom with rotation into the eye, flash.

## 4. Shakes
- Soft (pans), aggressive (drops), random (fights). Strong on the hit, decays in a few frames.
  Only on strong hits, not on every cut.

## 5. Compositing (Demon Slayer and Akaza lessons)
- Cut out the character -> darken/tint the background -> rim light from the light side.
- Fog and particles behind the character, blurred foreground = depth. Text behind the character.

## 6. Colour
- Fix each clip's exposure first, then one style for the whole edit.
- Style via a gradient map (shadows / mids / highlights), e.g. the reference's blue and orange. Vibrance over saturation.
- Bloom, light vignette and grain at the end.

## 7. Owner's rules
- The opening must hook at once: a strong shot, no flicker of fast unclear frames.
- When copying a reference: cuts frame-exact to it (measure its cut frames).
- Never send a video without music.
- Agree first and send a storyboard (reference frame | our frame), edit only after the owner's "да".

## Tools for this
- `tools/ref_edit.py`: frame-exact reference copy (grade, rays, glitch, whip, eye zoom, frame border).
- `tools/pro_edit.py`: tutorial-based engine (speed curves, push transitions, compositing, counter, floor text).
- `tools/smooth_slowmo.py`: dead-frame drop + RIFE.
- Seeing: contact sheets and frame grabs (`tools/sheet.sh`), read as images. Hearing: `earshot` (installed
  2026-11-15 with `pip install -e /tmp/es`): `earshot timeline out.mp4 --detail low`, `earshot sheet` for a PNG.

- Watching: skill `watching-videos` (`watch-skill watch file.mp4 --max-frames 24`: scene-aware key frames, OCR).
- Breaking down a reference: skill `analyze-video-editing`
  (`python3 ~/.claude/skills/analyze-video-editing/scripts/video_analyzer.py analyze ref.mp4 --work-dir out`):
  timeline.md with every shot, cut score and camera motion, plus contact sheets and transition strips.

## Limits
- No GPU: interpolation and upscaling are slow (about an hour per edit).
- No ready packs of fog/flares/particles like the pros: made in code, simpler.

## Reverse: the owner's director rules (2026-11-15, replace the earlier CapCut recipe)
1. Fragment: start the turn at the peak of the action (impact, top of a jump, debris at full spread, sharp head turn);
   no heavy motion blur at the turn unless it is the effect; look for anchors so the join is invisible.
2. Speed: never linear 100 %. Forward eases out into the turn, reverse starts slow, whips in the middle, eases in at
   the end. Optical flow (RIFE clips) against micro-stutter.
3. Camera: counter-move: zoom in on the forward pass, zoom out on the reverse; at the turn a scale kick + light
   rotation/shake hides the join.
4. Face: no talking or laughing mouths in a reverse (lips give it away); use closed mouth, a look or a still emotion;
   keep the face centred (tracking) and in focus at the turn.
Best material: gravity and destruction: debris, water, falling hair, smoke, jumps, thrown objects. Hide the join in the
fastest motion or when something covers the frame.
Code: `rev()` in `tools/error_edit.py`. Mirror in a reference -> insert a different shot instead (eye shots are fine).
