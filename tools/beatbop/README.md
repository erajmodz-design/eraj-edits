# beatbop: head-bop on the beat (prototype, 2026-12-02)

FlashMuz TikTok test. `viz.html` draws one frame per time t: character cut out of a picture, WebGL shader bends the
HEAD around a neck pivot (tilt + nod + squash) and the body less (twist/rotate/stretch), camera shake and punch zoom on
each beat (librosa beats -> a.json), pose swaps every 4 beats with blur + flash + RGB split only at the swap,
calm intro (body still, head nods), 3D sway of the logo and background. `render.js` = Playwright frames -> ffmpeg.
Owner's verdict on v3: «не то что хотел» -> the idea goes into Eframe as an editor feature instead.
Inputs (not in git): poses p_*.png, bg.jpg, track mp3, a.json from librosa.
