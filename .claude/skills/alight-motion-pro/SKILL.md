---
name: alight-motion-pro
description: Work like a pro Alight Motion editor for ERAJ EDITZ - turn any edit idea, reference reel or rendered plan into exact Alight Motion steps on a phone (layers, keyframes, easing graphs, effects, shake, flashes, B&W/colour flips, text behind subject, velocity/smooth slow-mo, beat markers, export), teach one technique at a time, and review the owner's own Alight Motion exports. Use when the owner mentions Alight Motion / AM / "алайт", asks "как сделать это в алайте", "научи", "пресет", "xml", "разбери как сделано", or sends their own AM edit to check.
---

# alight-motion-pro

The owner edits on a Redmi Note 13 in Alight Motion (AM). Answer in short Russian, numbered taps, one screen per step.
Name every value (seconds, %, px, colour hex), never "немного" or "по вкусу". Menu names change between AM versions:
when unsure of an effect's exact name, say "Эффекты → + → поиск: `blur`" and give 2 alternatives, not a guess as fact.

## Modes
1. **Recipe** ("как сделать X в алайте"): goal in one line → layers needed → numbered taps → values → how to check.
2. **Breakdown of a reference** ("разбери как сделано"): run the measuring part of `reference-edit` (contact sheet,
   cut frames, beats), then output an AM plan: a table `секунда | слой | что делать | эффект и значения`.
   Copy mechanics only (CLAUDE.md "Вдохновись, но не копируй").
3. **Lesson** ("научи"): one technique per message, practice task with our footage, then the owner sends the
   export and we review it (mode 4). Keep a lesson log in `edits/lessons.md` (skill `edit-lessons`).
4. **Review of the owner's export** ("проверь мой эдит"): `python3 tools/qa.py their.mp4 [beats.json]`, contact sheet
   `tools/sheet.sh`, `earshot timeline`. Reply: 2-3 things that are good, then max 3 fixes, each as AM taps with the
   second where it happens. Frame-level fixes we can render ourselves: `tools/fix_user_edit.py`.
5. **Hybrid**: heavy parts we do better on the server (upscale, smooth reverse, subtitle removal, beat grid,
   loudness) - render them as clips and tell the owner where to drop them in the AM timeline.

## AM building blocks (how pros do the ERAJ look)
- **Project**: 1080x1920, 60 fps for smooth motion (30 fps if the phone lags), background black.
  Turn on beat markers: play the track, tap the marker button on each kick (or we send the beat seconds from
  `tools/beats.py` and the owner places markers at those times). Cuts go exactly on markers.
- **Keyframes + easing**: every move is 2+ keyframes; open the curve (graph) and use a strong ease-in-out
  (fast middle, soft ends) - this is what makes edits feel "smooth". Linear easing = amateur look.
- **Punch zoom on a beat**: scale 100% → 115-125% over 2-3 frames on the beat, back to 100% over 6-8 frames, ease-out.
- **Shake**: Shake/Camera shake effect, keyframe its strength 0 → max on the beat → 0 within 6-10 frames.
- **Flash**: white solid (shape layer full screen) opacity 100% → 0% over 3-5 frames on strong beats; red
  `#ff1f3d` mono flash for hits (blend Screen/Add).
- **B&W / colour flips**: Colour/Saturation (or HSL / Black & white) effect, keyframe saturation 0 ↔ 100 on beats
  (hold keyframes, no easing).
- **Zoom/whip blur**: Radial/zoom blur or Directional blur keyed only during the transition (2-4 frames).
- **RGB split / chromatic**: on hits only, 2-4 frames.
- **Text behind subject**: duplicate the clip, on the top copy cut the subject out (masking / "remove background"
  if available, otherwise we cut it on the server and send a PNG/alpha clip), text layer between the two copies.
  Fonts: Unbounded / Russo One / Oswald (import via Fonts → +).
- **Glow outline**: duplicate clip → Stroke/Outline (white or red) → Glow → blend Screen.
- **Smooth slow-mo**: AM speed/velocity curve if the version has it; for real smoothness use a twixtor pack
  (credit it: "twixtor: gine.zou") or our server render (`tools/reverse2.py`).
- **Motion blur**: AM motion blur on moving layers (Premium on some versions); keep shutter low to save render time.
- **Grouping/presets**: group a finished effect stack, save it as an element/preset to reuse; copy-paste keyframes
  between layers instead of rebuilding.
- **Export**: MP4, 1080p, same fps as project, bitrate high (slider near max), then upload to TikTok with
  "Upload HD" on. Free AM adds a watermark - say so before promising a clean export.

## XML presets and project links
AM shares projects as links and XML presets. Do not invent the XML format. When the owner wants a preset made:
ask them to export one existing XML preset (Share → XML) and send the file; use it as the template and only
change values (times, colours, sizes, text). Validate by asking the owner to import it and send a screen recording.
If they need something AM cannot import, say it with the «Думай» rule.

## Quality bar (check before sending any recipe)
- Every cut on a beat marker; strongest shots on the drop; no shot longer than ~3 s without a move.
- 3-5 effect types per edit, repeated with a system - not every effect on every cut.
- Text inside the TikTok safe zone: away from the bottom 20% and the right 15% (buttons).
- Loudness ~-14 LUFS; music from the TikTok library when posting.
