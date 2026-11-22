# NEOFLIX ads (owner's anime channel: Telegram "NEOFLIX | ANIME", VK Video "NEOFLIX")

Brand: neon purple/magenta (#a855f7 / #ff3df5) on near-black, crescent "C" + NEOFLIX in Oswald Bold,
Russian text in Inter Display Black. Telegram is a private channel: always point to "ссылка в описании".

| Script | Makes | Inputs (in the working folder) |
|---|---|---|
| `ad_square.py` + `ad_square_audio.py` | Inside Ads promo, 1080x1080 60 fps 14 s, <=10 MB (3D poster carousel, 1100+ counter, poll card, logo) | `posters/*.png` cropped from channel screenshots, `sfx/` (earshot bank renders), `vo/T1..T7.wav` (Piper) |
| `vk_outro.py` + `audio3.py` (+`audio2.py`, `tl3.py`) | VK end screen, 1920x1080 60 fps 15.5 s, no voice: Псс… → 3D phone with the channel feed → camera dives into the screen → full-screen posters on beats → "Ждать неделю в ВК? НЕТ." gag → link + logo | `posters/`, `feed.png` (stacked channel screenshots), `tg_screen.png`, `rs/*.wav` (sounds cut from SFX reel Df4gDULufUC), `sfx/` |

Run: `python3 ad_square_audio.py && ffmpeg -i mix_raw.wav -af loudnorm=I=-14:TP=-1.5 -ar 48000 mix.wav && python3 ad_square.py out.mp4`
(`ad_square.py x 1.5 3.0` renders single test frames). Same for the outro with `audio3.py` -> `outro3.wav` -> `vk_outro.py`.

Lessons from the owner:
- Piper Russian voice sounds bad to the owner: prefer no voice; carry meaning with kinetic words + funny SFX.
- Hook like reel DfEfhA5xW71 (Ugoki): words pop one by one on the sound, key word on a colour plate, big phone.
- The phone must be big and readable (fill ~85% of the height) and the camera should fly INTO the screen.
- Use the channel's own posters (Восхождение в тени, Поднятие уровня, Рагна, Клинок, Магическая битва...).
- "Мем" means real funny pictures (memes), not just text: ask the owner for them (free image sites are blocked here).
- Sounds from SFX showcase reels are fine to reuse (the owner's call).
- Inside Ads: text <=1000 chars, teaser <=120 chars, image/video >=450x450, <=10 MB.
- The owner was not happy with the VK outro v2 ("не то"): next time start from a reference picked in a gallery
  (Remotion / HyperFrames showcase) and rebuild it with the reverse-any-video skill.

VK end screen v3 (`outro_v3/`): an HTML page with `seek(t)` rendered by Playwright (`node render.js video video.mp4`),
SFX mixed by `mix.py` (earshot renders in `sfx/`). 15.5 s: words blur in → search bar typing → tap on the channel →
poster carousel (Восхождение в тени, Рагна Багровый, 7-й принц) with title and chips → fan of three → "Подписаться" tap
→ logo + "Ссылка в описании". Inputs: `img/*.png` posters cropped from channel screenshots, Oswald from @fontsource in `fonts/`.
Style taken from three reels the owner likes: Apple-like blur-in words, glass pills, cursor taps, soft UI sounds.
- v3.1 (`outro4.html` + `mix4.py`, `HTML=outro4.html DUR=19 node render.js video v.mp4`): owner asked for ALL channel titles
  (Чёрный клевер, Магическая битва, Клинок, Повелитель тайн, Solo Leveling, Ванпанчмен...) plus the three favourites big;
  effects wanted: posters falling from the top, letter-by-letter animation, display fonts (Unbounded, Russo One), motion, 3D,
  colour of the scene matched to each poster.
