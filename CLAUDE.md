# eraj-edits: memory for Claude sessions

Workshop of the channel **ERAJ EDITZ** (TikTok `@eraj_editz`): anime edits, memes, covers.
The owner writes Russian from a phone and is not a programmer: answer in short Russian, deliver files with SendUserFile.

- Before any edit read `edits/lessons.md`; after every render run skill `self-check` (`tools/qa.py`); owner feedback goes to lessons (skill `edit-lessons`).
- When the owner writes «изучи»: follow `.claude/skills/study-montage/SKILL.md` (Drive folder «Монтаж» → knowledge/montage/ → skill ErajEditz → Alight Motion XML).
- Track timings: skill `track-ear` (`tools/audio_map.py`). AM XML presets: skill `am-xml` (`tools/am/`, always lint). Genre looks and curves: `anime-stylebook`.
- Alight Motion recipes, lessons and reviews of the owner's AM exports: `.claude/skills/alight-motion-pro/SKILL.md`.
- To copy a reference edit, follow `.claude/skills/reference-edit/SKILL.md`.
- Tools are in `tools/`, image overlays and HTML templates in `templates/`, finished edits are listed in `edits/catalog.md`
  with their plan JSON. First-time setup of models and fonts: `setup.md`.
- Never commit videos, frames from anime, music or models (see `.gitignore`): the repo holds code, plans and notes only.
  Finished videos go to the owner (phone, Google Drive folder Cloud).
- Credit twixtor packs in the post text (e.g. "twixtor: gine.zou"). Music for posting: the platform's own library.
