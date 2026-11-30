# Eframe effects plan

## Our own effect code (owner 2026-11-30)
No neural network for blur and similar effects: a network is heavier, not lighter.
We write the effects ourselves, tuned for Eframe:
- **Motion blur along the key path.** Eframe knows how a layer moves from its keys, so the blur follows that path
  in one pass with 4-8 samples instead of 16-32 copies of the frame. Footage that moves by itself (camera shake,
  a running character) has no known path: that needs optical flow, which is heavy. Handle it later.
- **Blur:** dual Kawase on a downscaled picture, then scaled back up. Same look, about 10× less work.
- **Neural networks only where nothing else works:** Twixtor (frame interpolation, RIFE-like), background removal,
  upscaling. Run them at export, not in the preview.
- Measure every new effect against the "Замер" baseline (see CLAUDE.md).

## «Колдовать» = eye glow in one tap
Reference: a NodeVideo tutorial (@XeniosTutorials, "How to make eye glow like @Nanimalo_aep"). Done by hand it takes
six steps, about 20 minutes per clip, and you must know which settings to use. The tutorial itself says
"you might use different values depending on your clip".
1. Two copies of the frame: the bottom one is the picture, the top one becomes the glow.
2. Smart Matting: an AI cut-out of the iris on the top copy.
3. Fill Color: the cut-out is filled with one colour.
4. Basic Correction: Exposure and Gamma pushed up so the colour "burns".
5. Blur/Glow on the spot: the halo.
6. Blend Add/Screen over the frame.

Eframe does all six in one tap. The network finds the eyes (iris/eye segmentation, tracked through the clip).
The user only picks the colour, the strength and when it glows (keys). The user never sees the six steps.
Pro feature with a small free allowance; the limit is still to be chosen by the owner.
Owner: "not just 20 minutes of settings, you also have to KNOW these settings".
