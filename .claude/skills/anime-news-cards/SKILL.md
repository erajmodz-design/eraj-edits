---
name: anime-news-cards
description: Make an «Anime News» post for TikTok/Instagram in the stacked-banner format (owner's reference: three horizontal news banners, each with a grey label, big title in «quotes», yellow date, small grey details and the official key visual on the right fading into the banner colour). Use when the owner asks «аниме новости», «сделай новости», «проверь сегодняшние новости», or sends a news post as a reference.
---

# anime-news-cards

Channel: TikTok `@anidunews` «Anime News» (avatar: black AN on red `#ff1f3d`). Russian text, short.

## 1. News (facts first, nothing invented)
- Search: WebSearch (extended) for the date, then read the articles. Reachable here: `animecorner.me`
  (curl works; articles quote the official site and carry the © line). ANN shows a bot check: do not bypass it.
- Pick 3 items with a clear date: season/film premiere, episode date, new key visual/trailer.
- Per item keep: label («Сезон третий:» / «Фильм второй:» / «Сезон второй, серия 7:»), Russian title
  (official RU title if it exists, else a faithful translation), date, one line of details (arc, new
  characters, studio, where to watch), and the source URL. Unverified = not on the card.

## 2. Images (official only)
- Only official key/teaser visuals or episode previews (official site, studio/publisher, or the image an
  article reproduces from the official site), with the © line in the source note.
- The owner allowed downloading official visuals (2026-11-13). From an article: take its `og:image` /
  full-size `static.animecorner.me` URL (strip `-1024x576`) with curl into the work folder `img/`; never commit them.
- Landscape art, character face on the right half; upscale small ones with `tools/upscale_anime.py`.

## 3. Video v3 (default for TikTok): tension + dopamine sound design
- Template `templates/anime_news_cards/video_v3.html` + data like `news_2026-11-12_v3.js`: kinetic hook
  («3» slam + typed «АНИМЕ-НОВОСТИ»), one full-screen 3D card per news (blurred art background, tilted card,
  cut-out character popping above it, glitch badge, title word by word, date slam, «1/3» counter), a 2 s
  tension build («А теперь главное…», pulsing red vignette, growing shake, white flash), the last news on the
  music drop, then summary rows + CTA. Record with `rec_v3.js` (30 fps).
- Music: rank candidates with earshot (`api.rank(paths, query)`), e.g. Mixkit «Epical Drums 02» (z +4.5 for
  «tense cinematic trailer drums»); map it with `tools/audio_map.py` and put the last news on the biggest energy
  jump. Credit Mixkit; music for posting: TikTok library is safer.
- SFX from the earshot bank (`earshot sfx render`), placed by `tools/news_mix.py` (onset/peak/end alignment,
  music ducks before the drop and before the summary): kick + impact on the hook, ticks per letter, reverse swell
  into the first card, whip whoosh + punch per card, pop for the cut-out, glitch for the badge, click per title word,
  sub hit on the date, a riser ending exactly on the drop with accelerating clock ticks, thump + pops + logo sting at
  the end (plan: `edits/anime_news_v3_mix.json`).
- Check: `tools/qa.py`, `earshot timeline --cues`, `earshot sheet` (open the PNG), `earshot critique` (target:
  all metrics in range).

## 3b. Build (v2)
- `templates/anime_news_cards/cards_v2.html` + data file like `news_2026-11-12_v2.js` (hook, sub, nick, starts,
  dur; per card: badge (ТРЕЙЛЕР / ЗАВТРА / НОВЫЙ ПОСТЕР, badgeY for yellow), label, title, date, details,
  art, cut, bg, credit). Art prep (python, see edits/catalog.md): crop each visual to 600x490 around the face
  (face on the right half), anime-seg cutout -> `cut_*.png`; banner colour = darkened background colour of the art.
- Still: render(99). Video: `rec.js` records render(t) at 30 fps; SFX from the earshot bank (swell at 0,
  swish on each banner, punch on each cut-out pop); music is added in TikTok.
- Header says the real date range of the news («Главное за неделю · 11–12 ноября»), never a date the news is not from.

## 3a. Build (v1, simple)
- Template `templates/anime_news_cards/cards.html` + a data file like `news_2026-11-13.js`
  (`window.NEWS=[{label,title,date,details,img,pos,bg}]`, `window.META={date,source}`); replace `FONTS/` with
  the fonts dir (`/home/user/montage/fonts/`, fontsource Inter + Anton, see setup).
- Banner colour = dominant colour of the art, dark (e.g. `#1b2f6b`, `#5a1414`, `#0f3d26`).
- Render 1080x1920 with Playwright; for a video, 2-3 s per card at -14 LUFS with platform music.
- Self-check: titles fit in 2 lines, details in 3, the source line does not overlap a banner, text
  away from the bottom 20% (TikTok UI).

## 4. Post text
Hook line + 3 short lines (one per news) + hashtags (#аниме #анименовости + titles) + «Источник: официальные сайты».
