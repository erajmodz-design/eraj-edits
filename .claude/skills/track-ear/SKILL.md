---
name: track-ear
description: Hear a track before animating - tools/audio_map.py finds beats, bar starts (downbeats), strong beats, bass/808 hits, snares/claps, rough vocal parts and drops in milliseconds and saves JSON, plus ready Alight Motion beat markers. Use before any edit, AM XML, shake/zoom/flash timing or Remotion animation that must sit on the music, and when the owner sends a track ("под этот трек", "найди биты", "где дроп").
---

# track-ear

Never guess timings. Measure the track first, then place every cut, shake, zoom and flash on the measured times.

## Run
`python3 tools/audio_map.py track.mp3 [--from START --to END] [--am-markers] > map.json`
- times in ms from START (the edit's 0 s); precision ~±20 ms (about 1 frame at 60 fps).
- `beats`, `downbeats` (bar starts), `strong` (top 30%), `bass`, `snare`, `vocal` [[start,end]], `drops`,
  `sections` (per bar: loud/mid/quiet), `am_bookmarks` (paste-ready AM markers).
- Phonk often reads half-time (78 = 156 BPM): if cuts feel slow, use `beats` + half-beats.
- Then listen-check with earshot (`earshot timeline track.mp3 --detail low`) before trusting a drop.

## What goes where (default mapping)
| event | effect |
|---|---|
| downbeats | hard cut, white flash |
| strong beats | punch zoom |
| bass (808/kick) | RGB split hit, small shake |
| snare/clap | B&W/colour flip, red mono hit |
| drops | big shake + exposure flash + the best shot |
| vocal parts | calmer cuts, text, no flashes on words |

Older `tools/beats.py` (seconds) still feeds `reference-edit` / `tools/qa.py`; seconds = ms / 1000.
