# Notes: "Composition + CC tutorial" (Node Video on phone, 25 min, almost no voice)

Source: Drive folder **Монтаж**, `2_5456349576942364036.mp4` (1080p30). Values read from the screen.
Demo: a warm sunset close-up of an anime girl.

## Layer stack (bottom to top)
clip -> background (blurred copy, Gaussian Blur ~0.13-0.53) -> **cutout** (character) -> **shadow** layer under the
cutout -> **depth map** (grey map: white near, black far; made in a depth-map app, then Luma Key) -> fire/ember
overlays -> **adjustment layer** on top. Project 1280x720 at 30 fps while working, export higher.

## Colour on the adjustment layer (Fast Adjusting++ / Mixer HSL)
- Mixer HSL: shift orange/yellow hue strongly (-75 to -83) so skin and light go warmer/redder; purple/magenta tuned.
- Hue shift ~346 deg, Red 1.155 (more red); on the overlay layer Red 1.075, Green 1.205.
- Gamma ~1.115-1.135, exposure ~0.96, background exposure -0.16 (darker background, brighter subject).
- Saturation left at 0 change; colour comes from channel gains and hue, not from saturation.

## Light
- **Rim light from Rays** (Glow -> Rays): centre on the light source (x 0.39), length 1.0, brightness 4.0,
  amount 1.0, based on luminance, threshold 0.30. Only on the cutout's lit edge.
- Displacement map (mirror edges) on fire overlays for heat shimmer.
