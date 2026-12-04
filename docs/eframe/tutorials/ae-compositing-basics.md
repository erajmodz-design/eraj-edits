# Notes: "How to composite your AMVs" (English, After Effects, 9.5 min)

Source: Drive folder **Монтаж**, `2_5456349576942364040.mp4` (1080p24). Demo: Demon Slayer fight cut-out on a new
background. Techniques only.

## Foundation (before any effect)
1. **Character cut-out.** Moving clip -> Roto Brush (paint first frame, propagate, fix drift frame by frame, Freeze).
   Static/near-static pose -> pen mask (cleaner edge, can be tracked).
2. **Background**, 3 checks: same perspective/angle as the shot, high resolution, a clear light direction.
3. **Fore/background elements** give depth: foreground (particles, debris, out-of-focus things near the lens) is
   blurred more than the character; background elements (smoke, haze, far objects) slightly blurred too.

## Colour match
- Levels on the character to match the background's overall exposure; watch a scope (vectorscope) for temperature.
- Shift the character's temperature toward the background, **not an exact match** (real scenes vary slightly).

## Lighting
- Read the background's light: where from, warm or cool, hard or soft.
- **Global light:** solid + Optical Flares, big, wide, soft; then scale it down to the area to light + fast box blur.
- **Rim light** (sells the composite): Drop Shadow (shadow only, low opacity, set direction) + Set Matte to the
  character + CC Composite (behind); duplicate the layer, blend Screen, tune opacity. Colour it to the ambient light.

## Overlays and finish
- Keep overlays simple: haze, fog, volumetric light; Unmult to drop black.
- Adjustment layer with a gradient ramp in Overlay/Multiply to place where light starts and fades (also on the
  cut-out). Film grain/noise at the end.
