# Edits

| Date | Edit | Track | Style | Plan / notes |
|---|---|---|---|---|
| 2026-11-10 | Gojo twixtor (gine.zou), 4:5, 10 s, no music | add the reference's sound in the app | copy of reel DfHTPXuyFH7: green iris wipe, B&W/colour flicker + red flare, white glow outline + reverse, pink shard burst + HUD, eye light streak, magenta zigzag wipe, over-exposed finish; two identical halves | `tools/style_dfhtp.py d26.mp4 out.mp4 '{"grin":20.7,"face":5.0,"move":18.5,"cover":12.9,"eyes":33.1,"finish":31.23,"finish2":51.07}' '{"swing":1.0}'` (v2: frame-exact cuts 17/38/70/93/107/109/130/149, pendulum reverse turning on the beat, burst on the beat; moments picked by measured motion)` |
| 2026-11-10 | Gojo twixtor (gine.zou), 9:16, 18.5 s, 10 reverse shots | Rushex - TRAKELLA, 21.78-40.31 s | reverse v2 (ease-out whips, blur by speed), beat-dependent transitions | `gojo_trakella_reverse.json`, tools/reverse2.py |
| 2026-11-10 | Shadow (Eminence in Shadow), 9:16, 31 s | Rushex - TRAKELLA, 18.62-49.53 s | hard B&W/colour cuts before the beat, smooth reverse ping-pong from the drop, no 3D | `shadow_trakella_reverse.json`, reference reel DdIXiiTTvCh |
| 2026-11-10 | Shadow, 1:1, 34 s | Rushex - TRAKELLA, 15.56-49.53 s | ordinary Cid intro, "I am atomic" line from source on the build, explosion on the drop, 3D cards, reverse | built with tools/fx.py (owner preferred the reverse version) |
| 2026-11-10 | Shadow and Gojo, 1:1, 15 s | none (add in TikTok) | copy of reference DcZHL9tul7- / De_AOGIRgud: 3D card, outline, echo, glint, spin; earshot bank SFX, titles I AM ATOMIC / DOMAIN EXPANSION | tools/fx.py; Gojo pack: twixtor gine.zou |
| 2026-11-09 | Memes "Кто здесь злодей?" Toji vs Gojo, Muzan vs Tanjiro | - | cover 9:16, chrome title, B&W hero column vs red-neon villain column | tools/cover_villain.py |
| 2026-11-09 | Memes "Обзор от ИИ" Gojo, Toji, Sukuna | - | search card + red circle on "Нет", manga-processed art, 7 s animated versions | templates/meme_card.html, meme_anim.html, tools/manga.py |

Source files (owner's Drive folder Cloud): `1.mp4` (Shadow 4K CC scenes, 152 s, sound removed), `a.mp4` (atomic scene, 38 s),
`2_5287712552262847773.mp4` (Shadow 4K repaired), `4_5803232593423901779.mp4`, `2_5397577240168929399.mp4`,
`2_5247224067362168872 (2).mp4` (Gojo twixtor, gine.zou).

| 2026-11-17 | Gojo glitch-cutout, 9:16 letterboxed, 14.6 s | reference reel's sound | copy of the moto glitch reel: subject cut out with anime-seg (`tools/anime_seg.py`, model skytnt/anime-seg isnetis.onnx in /opt/animeseg), strips/rows/kaleido/cross window/negative silhouette behind or inside the subject, cuts on the reference's measured frames | `tools/styles/glitch_cutout_tl.py` + `glitch_cutout_render.py` |
| 2026-11-17 | Gojo "spotlight words", 9:16 letterboxed 2:1, 16 s | reference reel's sound | copy of a gym motivation reel's mechanics with our own Russian words: dark spotlight grade via subject mask, glowing Inter text on the darkest part of the subject, white blur flashes, side clones + negative clone, vertical whip-ins, ERAJ EDITZ glitch card | `tools/styles/spotlight_words_tl.py` + `spotlight_words_render.py` |
