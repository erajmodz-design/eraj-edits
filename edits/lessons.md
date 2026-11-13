# Lessons (read before every edit; skill edit-lessons)

## Монтаж и ритм
- 2026-11-13 | Memory trend intro = 1 s of music, then the memories on the hit: trim the track start instead of a long static hero intro | why: owner «музыка 1 секунда, потом анимации позади Годжо»; v4 approved direction | source: gojo_memory
- 2026-11-13 | The main visual change (memories, drop) must start on the track's biggest energy jump, measured (rms/onset), not on the reference's visual cut time | why: owner «удар не совпадает»; real hit at 3.11 s, not 1.2 s | source: gojo_memory
- 2026-11-13 | Zoom transitions: in 1.32->1.0 over 9 frames (ease-out), out last 7 frames 1.0->1.28 (ease-in), real motion blur from sub-frame samples; gaussian defocus + linear zoom looks cheap | why: owner «зум и переходы дешёвые» | source: gojo_memory
- 2026-11-13 | Source shots with huge measured motion (>40) are often glitch/transition frames in fan packs: check the frame before using it | why: self-check found a noise frame at 7.4 s | source: gojo_memory
- 2026-11-10 | Copy a reference frame-exactly: measure its cut frames and beats, place every cut/flicker/turn on them | why: owner asked for a frame-exact copy | source: Gojo DfHTPXuyFH7
- 2026-11-10 | Reverse is a pendulum: cosine ease to zero at each turn, turns on beats, never pause-then-rewind | why: owner feedback | source: Gojo / Shadow reverse
- 2026-11-10 | Pick motion moments by measured frame difference, not by stills | why: stills chose static moments | source: Gojo

## Стиль
- 2026-11-13 | News posts: hook header, badges, per-card © credit, cut-out character popping above its banner, cut-out faded on the left so it never sits under text; header date = real news dates | why: own critique accepted by the owner («делай всё») | source: anime news v2
- 2026-11-13 | Anime News avatar: owner picked the flat «AN on red» concept and wanted it bigger - in a profile circle the mark should fill ~85% of the circle | why: owner «сделай крупнее» | source: anime news avatar
- 2026-11-13 | Logos/avatars: flat, editorial (one bold font, 2-3 colours, no glow, chrome, speed lines, lightning, emoji or decorative katakana); those read as cheap «AI» (owner 4/10). Fonts: Anton, Archivo Black, Inter, Noto Sans JP (fontsource) | why: owner feedback on the first avatar | source: anime news avatar
- 2026-11-13 | Memory trend: memories behind the hero must flash very fast (~0.13 s accelerating to ~0.06 s, ~20 in 2 s), each with a 2-frame white pop | why: owner «сзади героя должны бить очень быстрее кадры» | source: gojo_memory
- 2026-11-13 | Brand ERAJ EDITZ: low (≈77% height, above the TikTok caption zone), semi-transparent white with thin red outline, not bright red at the top | why: owner asked to move it down and make it transparent | source: gojo_memory
- 2026-11-13 | Avoid close-ups where only a hand/blur fills the frame on a beat cut: owner calls them weak | why: owner flagged 0:03 | source: gojo_memory
- 2026-11-13 | Motion edit gojo_motion did NOT satisfy the owner («вообще не устраивает»); wait for their reasons/tutorial references before reusing that style | why: owner correction | source: gojo_motion
- 2026-11-13 | If an owner message reads ambiguous (typo, missing «не»), ask in one line before recording it as a lesson | why: misread «вообще устраивает» | source: gojo_motion
- 2026-11-13 | Bloom on anime washes out white hair/bright bg: threshold >=0.82, strength <=0.3, scale eye glow down by blue area | why: self-check round 1, many near-white frames | source: gojo_motion
- 2026-11-13 | Heavy per-frame blurs: compute at 1/4 size (0.3 s/frame instead of >1.5 s); background renders are cut at 30 min | why: first render was killed | source: gojo_motion
- 2026-11-13 | Body glow: anime-seg (HF skytnt/anime-seg isnetis.onnx, ~1 s/frame) works on lit frames; on dark/greyscale frames it returns nothing - use lit parts only when the frame is dark, else no outline (luminance fallback on busy frames makes noisy outlines) | why: self-check found noise on the final | source: gojo_undress_glow
- 2026-11-13 | Check every 9:16 crop of a reverse shot on a still before rendering: a wide shot cropped in the middle can be empty background | why: self-check, rev shot 1:17 was blank | source: gojo_undress_glow
- 2026-11-13 | Real-ESRGAN on CPU = 30 s per frame: not for video; use lanczos+unsharp+hqdn3d, upscale only stills/covers | why: measured | source: gojo_undress_glow
- 2026-11-10 | Owner preferred the smooth-reverse version over 3D-card fx for Shadow | why: owner choice | source: Shadow trakella

## Alight Motion XML
- 2026-11-13 | am_build.py XML imports into the owner's real Alight Motion (com.alightcreative.motion): layers, keyframes, beat markers, flash, text all load | why: owner's screenshot | source: test hard preset
- 2026-11-13 | Font Unbounded did not apply (shown as a default font): tell the owner to pick the font in AM or test another font string | why: screenshot | source: test hard preset
- 2026-11-13 | A test preset on a synthetic beat means nothing to the owner: always build presets on the owner's real track and say what to do next | why: owner asked «и что с ним делать» | source: test hard preset

## Звук
- 2026-11-13 | News video v3 sound: 74 cues on picture events; earshot critique launch-grade 23/23, 86% of cues within 40 ms (median 5 ms), -14.8 LUFS, -2.1 dBTP. Keep AAC true peak <= -2 dBTP (loudnorm TP=-2.5 + limiter) | why: first mix peaked at -0.3 dBTP | source: anime_news_v3
- 2026-11-10 | Do not embed the reference's music; owner adds it in the app ("Use audio") | why: takedowns | source: Gojo

## Что заходит (статистика постов)
(пусто - добавлять, когда владелец присылает цифры)
