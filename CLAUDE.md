# eraj-edits: memory for Claude sessions

Workshop of the channel **ERAJ EDITZ** (TikTok `@eraj_editz`): anime edits, memes, covers.
The owner writes Russian from a phone and is not a programmer: answer in short Russian, deliver files with SendUserFile.

- To copy a reference edit, follow `.claude/skills/reference-edit/SKILL.md`.
- Choosing frames and every storyboard: follow `.claude/skills/anime-frame-selection/SKILL.md` (owner: "запомни навсегда"); review the storyboard with the owner before any editing.
- Learning notes from tutorials are in `notes/`; read `notes/editing-playbook.md` and `notes/kadr-language.md` before any edit.
- Tools are in `tools/`, image overlays and HTML templates in `templates/`, finished edits are listed in `edits/catalog.md`
  with their plan JSON. First-time setup of models and fonts: `setup.md`.
- Never commit videos, frames from anime, music or models (see `.gitignore`): the repo holds code, plans and notes only.
  Finished videos go to the owner (phone, Google Drive folder Cloud).
- Never send the owner a video without music: always mux the track (owner, 2026-11-14).
- Credit twixtor packs in the post text (e.g. "twixtor: gine.zou"). Music for posting: the platform's own library.
- If something is unclear or hard, ask Fable (a subagent on the `fable` model); for multi-part work, run agents in parallel. The owner allows it (2026-11-15, "запомни").
- Edits are written in KADR, our editing language (`notes/kadr-language.md`, `tools/kadr.py`): write the edit as a `.kadr` file in `edits/kadr/`, run `kadr.py check`, then `render`. New techniques become words, new owner rules become checks (owner, 2026-11-16).
- Before sending a storyboard or a finished video, run the `fable-critic` skill (Fable reviews the contact sheet); colour work follows `color-grading-finishing` (installed 2026-11-16).
- MAIN RULE (owner, 2026-11-16): the deliverable is an Alight Motion XML project with SOURCE_NN placeholders, not a rendered video; one concept per edit, no merging of all styles, never invent XML syntax. Read `notes/alight-motion-xml.md` first; generator `tools/am_xml.py`.
