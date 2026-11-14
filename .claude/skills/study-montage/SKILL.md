---
name: study-montage
description: When the owner writes «изучи» (or «изучи монтаж», «изучи папку Монтаж»), study every video in the Google Drive folder «Монтаж» (tutorials and edits by pro editors), write one knowledge note per video into knowledge/montage/, then build or update the skill «ErajEditz» that captures the owner's target editing style and turns an edit request into Alight Motion XML (tools/am). Use only for this study job.
---

# study-montage («изучи»)

Goal: understand the editing the owner wants, so later requests become code: an Alight Motion XML the owner imports.
Read `edits/lessons.md` first. The owner allowed all needed actions for this job (2026-11-14). Warn once that this is
heavy (7 videos, ~1.6 GB, 2026-11-14) and work in batches; commit after each video so nothing is lost.

## 0. Folder
- Drive folder «Монтаж», id `1JAKznGFIR4bNOOZkYO5PSGTlXzPcxpYf` (list: `search_files` parentId = id).
- Download: `curl -L -o f.mp4 "https://drive.usercontent.google.com/download?id=<id>&export=download&confirm=t"`.
  If it returns HTML (~900 KB), the folder is not shared by link: tell the owner the taps (Drive → «Монтаж» → ⋮ →
  «Открыть доступ» → «Все, у кого есть ссылка» → «Читатель») and stop.
- Work folder `/home/user/montage/study/` (never commit videos or frames).

## 1. Per video (one at a time, delete the mp4 after)
1. `ffprobe` (length, fps, size); speech: `whisper-cli -m /opt/whisper.cpp/models/ggml-base.bin -l auto -otxt -osrt`
   on the audio (16 kHz mono wav). Tutorials in English or Russian: keep the language, summarise in Russian.
2. Picture: cut list (frame difference), contact sheets at 1 fps for the whole video and 6-10 fps for dense parts;
   read them. For screen-recorded tutorials (CapCut / Alight Motion / After Effects) note the menu path, effect name
   and every value shown on screen, with the timestamp.
3. Sound: `earshot timeline <video> --detail high` + `earshot sheet` (open the PNG): which sound sits on which
   visual event (whoosh on transition, riser before drop, hit on cut, silence before impact), levels vs music.
4. Write `knowledge/montage/NN_<short-name>.md`: source file id, length, author if visible, 5-15 techniques as
   «что → зачем → как (шаги, значения) → где у нас (tool / AM preset) », plus sound rules with times, plus «чего
   у нас нет» (missing effect id, needs a plugin). Own words; no copying of paid course text or assets.
5. Commit + push.

## 2. Skill «ErajEditz» (after all videos)
Create/update `.claude/skills/erajeditz/SKILL.md`: the owner's target style as rules (cuts per beat, transitions,
shakes, text, colour, sound), each rule pointing to how it is produced:
- Alight Motion XML via `tools/am/am_build.py` (extend its presets when a technique is missing; only effect ids
  from `tools/am/catalog.json`; lint with `tools/am/am_lint.py` until 0 errors),
- step-by-step taps for what XML cannot do,
- server renders for what AM cannot do (upscale, cut-outs, smooth reverse).
Workflow for a request: track → `tools/audio_map.py` → plan → `am_build.py` → lint → SendUserFile the .xml + taps.
Record the result of the owner's first import test in `edits/lessons.md`.
