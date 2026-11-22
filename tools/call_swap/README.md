# Discord-style call intro with swapped avatars

Replaces the round avatars in a reference "call" intro (reel Dfz4qscKAkf, 60 fps) with the owner's pictures,
keeping the reference camera, toolbar and timing. Steps: extract frames to `fr/%04d.png` ->
`detect.py` (Hough circles scored by rim contrast) -> `track.py` (identity by template match) -> `fill.py`
(interpolation, join/leave ramps, manual fixes) -> `AVATAR_DIR=... python3 swap.py out.mp4` (erases the old disc
leftovers in the avatar row, redraws the green speaking ring, motion blur by speed, tracks smoothed with savgol).
`render2.py` is the from-scratch 3D version (the owner preferred the swap). Avatars: B&W, silver rim, no gold.
