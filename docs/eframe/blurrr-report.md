# Blurrr: what it has, what Eframe lacks (2026-12-04, owner's Drive folder «Blur»)

Sources: 3 tutorials (Blurrr on iPad, 1280x720 recordings: «Shakes and transitions part one» 10.5 min, no voice;
Rengoku face-zoom edit 9 min; template walkthrough 4 min) + a 20 s phone screen recording. Old tutorial notes moved
from branch ccr-061ce2a7-vjf14l into `docs/eframe/tutorials/` (playbook, AE/DaVinci/Node/Alight lessons).

## Why their edits look smooth on a phone (no lag)
1. **Twixtor clips**: every tutorial imports ready-made twixtor (already interpolated, 60+ fps) clips. The smoothness
   is in the footage, not in the app. Eframe: Twixtor/frame interpolation still «скоро» = the biggest gap.
2. **Native GPU engine** (Metal) and the preview drops quality while playing. Eframe is WebView + WebGL: lighter
   preview while playing (done for blur), proxies (0.21.9), cut pre-roll (0.21.10).
3. **Motion blur lives in Transform**: a «Motion Blur» switch with X / Y % right in the Transform window; blur =
   how far the keyed move/scale travels per frame. No flow analysis, so it costs almost nothing. Eframe has this as
   «Ключи» mode hidden in the Моушн-блюр window -> move it into Перемещение as one switch + one %.
4. **Every move on eased curves** + «Copy curve / Curve pasted» onto other keys.

## Their structure (the real difference)
- **Groups** (= precompose): a clip goes into a group; a group can be entered (Main > Level1 > Level2 breadcrumbs
  at the top), has its own Transform / Fx / Preset / Blending / Grouping / Volume / Ungroup.
- **Null objects** (pink bars) stacked above the groups and cut per clip: each null carries ONE move (scale punch,
  slide, rotate, shake); groups are parented to nulls, so moves add up smoothly. «Parent you connect to» dialog.
- **Fx as timeline clips** (Ghost, Multi-fx, Contour Light): an effect is its own bar above the clips, applies to
  everything under it for its length, can be cut/moved like a clip. Eframe applies effects per object only.
- **Shape + Alpha Matte**: a circle shape keyed on the face, Blending = Alpha Matte, feather -> the next shot opens
  in a circle on the face (the Rengoku transition). Eframe has masks but no «matte from the layer above».
- Add toolbar: Video/Photo, Fx, Text, Shapes, 3D models, Particle, Null, Camera, Overlays.
- Templates with group placeholders: tap a group, put your clip, export.

## Their effects (names read from the screen, categories: Favorites, New, For You, Color Correction, Saber
Special, Glow, Move/Transfer, 3D, Text, Blur/Sharpen, Distort, Edges)
HDR, Deep Glow, Ghost, WaveWarp, Gradient Exposure, RGB Gamma, Tritone, Colorize, Lens Blur, Zoom Burst,
Chroma Blur, Warp Blur, Exposure Flicker, Rapid Glow, Glow Scan, TV Stripes, Faulty TV, Grid Collage, Mirror
Mask, Vector Mask, Auto Vignette, Edge Flicker, Edge Streamer, Displacement, Interference, RGB Glitch, Liquid
Flow, Metal Dissolve, Light Source, Starlight Blue, 3D Light Sweep, Scrolling Text, Wave, Fractal Ridge,
Contour Light (lightning outline: Blending Normal/Additive/Overlay/Dissolve/Screen/Multiply/Darken,
Brightness, Shadow, Smoothness, Position, Range), Ghost (echo: Type Line/Normal/Invert/Color invert,
Amplitude, Frequency, highlight colour).
Every parameter has the same ruler dial + keys; effect header has ••• / reset / curve / keyframe.

## Eframe has / lacks
| Blurrr | Eframe now | To do |
|---|---|---|
| Twixtor clips / interpolation | nothing | frame interpolation for slowed parts (heaviest) |
| Motion Blur switch in Transform | «Ключи» mode inside Моушн-блюр | move to Перемещение, X/Y % |
| Groups + levels | none | Группа (precompose) with enter/exit |
| Null objects + parenting | Прицепить к захвату only | Null layer, «Родитель» for any layer |
| Fx as a timeline clip | per-object effects | Эффект-слой (adjustment layer) on the timeline |
| Alpha Matte from a shape | masks (incl. «Маска слоем») | Blending «Альфа-маска» = layer below shows only inside |
| Shakes as an effect | none | Шейк (planned first on the effects screen) |
| Zoom Burst/Lens/Chroma/Warp Blur | 5 blur types in blurfx.js | keep as Fx-clip effects; drop the Эффект tab clutter |
| Glow, Deep Glow, Contour Light, Ghost, RGB Glitch, Displacement, Wave, Tritone, HDR | partial (filters, Колдовать idea) | effects screen list |
| Copy/paste curve | curve menu copy/paste | done |
| Templates with placeholders | Шаблоны tab empty | later (.eframe files) |

## Best transitions from all lessons (to build as ready presets)
1. Face circle zoom (shape + alpha matte, feather, eased scale/position) - Blurrr Rengoku.
2. Null-stacked scale punch in/out + slide toward the next action, opposite move on the next clip (Xenoz).
3. Edge rotation in the direction the shot moves (Xenoz).
4. Zoom-in -> zoom-out across the cut with zoom blur (Sanchezae, Zoom Burst).
5. Whip / swipe with directional blur; light-ray burst; flash; glitch blocks (playbook).
6. Tunnel: frame copies on Z, camera flies through (Sanchezae, needs 3D camera).
7. Reverse at the peak of the action with a scale kick at the turn (owner's director rules).
Shakes: soft / aggressive / random, strong on the hit, decay in a few frames (collab guide).
