# KADR transitions (tr=), tested 2026-11-16 on the CPU server

Works (17): fade, slide, wipe, cube, flip, bookFlip, zoomBlur, filmBurn, linearBlur, zoomInOut, dissolve, ripple,
crosswarp, crossZoom, swap, pushCut, blurSlide. Each renders in about 30-50 s and is cached.

Fails here: clockWipe and iris (Remotion error "Malformed path data"), dreamyZoom (blank without a GPU).

Best for anime edits: crossZoom and zoomBlur (zoom through), filmBurn (burning film flash), pushCut (punch-in with flash),
crosswarp (warp), blurSlide (fast smear), bookFlip/cube/flip (3D turns), dissolve (burn-through: reads as an effect, use rarely).
