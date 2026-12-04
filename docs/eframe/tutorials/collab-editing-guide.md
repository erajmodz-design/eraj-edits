# Notes: collab tutorial "complete editing guide" (English, 20 min)

Source: Drive folder **Монтаж**, `2_5282867743253636983.mp4` (1080p30, 20:00). A lesson by several AMV tutorial
makers (clips/remap, graphs, shakes, effects, compositing, colour). Alight Motion, but the ideas are software-free.

## Clips (00:02)
- Pick clips whose motion flows into the next clip; every clip has a purpose.
- Prep in 3 steps: **cut dead frames** (subject not moving) -> **interpolate** (raise fps so slow-mo stays smooth)
  -> **time remap** (speed curve so hits land on beats).
  Ours: dead-frame cut by motion measure (`style_dfhtp.py` already measures motion), `minterpolate`, speed ramps.

## Graphs and basic transitions (04:30)
- Graph up = speeds up, down = slows down, flat = constant.
- Three base transitions: scale, slide, rotate.
- **In-transition:** keyframes at start and end of the entry, change the first, ease-in graph.
- **Out-transition:** keyframe mid-clip and at the very end, change only the last, ease-out graph.

## Shakes (07:17)
- Three kinds: **soft** (patterned, cinematic pans/zooms), **aggressive** (fast, big, on drops and impact frames),
  **random** (handheld, fights/explosions).
- Settings: angle (0 = horizontal, 90 = vertical), frequency (speed; too high distracts), magnitude (distance).
- Pro trick: **decay** — strong values on the hit, near zero a few frames later, ease-in graph. Never constant.

## Effects (10:26)
- Learn why an effect exists: when it hits hard, when smooth, when it disappears. Timing > quantity.
- Example: bounce on a graph + echo trail + turbulence star field + motion blur.

## Compositing (12:35)
- Match light: tint the character's highlights to the background's dominant light colour (not one global layer).
- Effects are physical: blur far smoke (depth of field), mask it behind arms/hair; fire gets a glow and a colour
  falloff on what it lights.
- Depth: foreground / middle / background, slight background blur; depth map (white near, black far).

## Colour (16:26)
- Order: **fix exposure first** (washed-out clip: contrast up a bit, brightness down a bit) -> remove colour cast
  -> saturation by mood (sad = low, lively = high) -> only then the grade (style).
- Prefer **vibrance** over saturation. Correct each clip by its own needs, never one preset on everything.
