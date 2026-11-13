---
name: self-check
description: Re-watch and fix your own work before the owner sees it - an automatic QA pass (tools/qa.py: black/frozen frames, off-beat cuts, long static shots, size/fps/codec/bitrate, loudness, clipping, silence) plus a visual pass on contact sheets and an audio pass with earshot, then rebuild only the broken parts and check again (max 2 rounds), and report honestly what was found and fixed. Use after every render of an edit, cover, meme or template, before SendUserFile, and when the owner says "проверь", "найди ошибки", "исправь сам", "что не так".
---

# self-check

Rule: nothing goes to the owner unchecked. The owner sees only the fixed version plus a short honest list.

## Loop (round 1, then round 2 only for what changed; stop after 2 rounds)
1. **Machine pass**: `python3 tools/qa.py out.mp4 [beats.json --offset START] --format 9:16`. Every `problems`
   entry is either fixed or written down as intended with a reason (e.g. silence: music added in TikTok;
   low bitrate on flat graphics is fine).
2. **Eye pass**: `tools/sheet.sh out.mp4 sheet.jpg 64 8` and read it. Look for: wrong character / spoiler, watermark,
   subtitles or uploader text, letterbox bars, face cut off by the 9:16 crop, two dark shots in a row, washed-out
   or over-exposed frames, text in the TikTok UI zone (bottom 20%, right 15%), typos in titles, our brand present.
   For transitions look at a 10 fps sheet of that 1 s window.
3. **Ear pass**: `earshot timeline out.mp4 --detail low` - hits land on cuts, no clicks at joins, no voice clash.
4. **Compare** with the reference (if there is one): same sheet layout side by side; list differences in cut
   count, rhythm and effects. Missing mechanics are bugs; extra ones are bugs unless the owner asked.
5. **Fix**: rebuild only the affected segments, re-run steps 1-3 on the new file.
6. **Report** (Russian, short): «Проверил: N проблем нашёл, M исправил» + list `секунда - что было - что сделал`,
   and anything left with the reason. Never say "всё идеально" without having run the passes.

## Learn from it
Each mistake found here that could repeat goes to `edits/lessons.md` (skill `edit-lessons`) so the next edit
avoids it at build time, not at check time.

## For other outputs
- Images/covers: open the PNG, check text spelling, safe zone, contrast, brand colour `#ff1f3d`, size 1080x1920.
- Code/tools: run them once on a real or synthetic input before saying they work.
