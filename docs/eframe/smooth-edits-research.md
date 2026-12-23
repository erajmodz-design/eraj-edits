# Why Blurrr / Alight / Node Video edits look smooth (research 2026-12-03, owner asked)

Sources: App Store / Google Play listings, Blurrr site, Alight Motion's own effect guide; SEO blogs only as hints.

1. Time remapping + speed curves (Blurrr: remap, linear, curve speed; Alight: velocity via graph). Speed changes
   follow an ease curve, never a jump. Eframe has: speed keys + curve (0.20.0). Gap: presets "velocity" curves.
2. Frame interpolation (optical flow). Blurrr: AI frame interpolation for velocity; Node Video: «Optical Flow X»
   for interpolation + motion blur; CapCut: optical-flow slow motion. Slowed parts get new in-between frames,
   so 30 fps footage does not stutter at 0.3x. Eframe gap: none yet (Twixtor «скоро»). Biggest single reason.
3. Motion blur from the movement itself. Alight: blur = distance a layer moves between frames (more at lower fps,
   «Tune» to adjust). Node Video: blur after interpolation + Direction. Eframe gap: effects-plan has «motion blur
   along the key path» - do it per layer from transform deltas, sub-frame samples.
4. Graph easing on every key (ease in/out, presets), beat marks + graph presets applied to keys (Blurrr: auto beat
   marks, move keys, apply graph presets). Eframe has curves per key; gap: auto beats + «apply curve to all keys».
5. Shake with frequency/amplitude as an effect property (Node Video «Shake & Twitch»), camera 3D (Blurrr, Node).
6. Export fps matched to the source or 60 fps; heavy blur is not a substitute for easing.
Weak spots users complain about: Blurrr lags, Node Video's new optical flow changed old shake looks.

Plan for Eframe (order to ask the owner): auto beats on music -> velocity curve presets -> motion blur from movement
-> frame interpolation for slowed parts (WebGL optical flow, heavy: test FPS on his Redmi first) -> shake property.
