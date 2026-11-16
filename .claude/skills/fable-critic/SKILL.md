---
name: fable-critic
description: Second opinion before the owner sees anything. Use before sending an ERAJ EDITZ storyboard, a preview or a finished edit: a Fable subagent reviews the contact sheet against the owner's rules and the frame-selection skill and lists weak frames to fix first. Owner's choice (2026-11-16, "да").
---

# Fable critic

The owner allowed it: before sending a storyboard or a video, ask Fable to judge it like a strict director.
It costs one subagent call per check: run it once per storyboard and once per finished video, not on every draft.

## Steps
1. Make a contact sheet the critic can read: for a storyboard the storyboard image; for a video one frame per shot
   (or every 0.1-0.2 s around reverses and transitions), each tile labelled with its time. Save it as a JPG.
2. Spawn the Agent tool with `model: "fable"`, `run_in_background: false`, and a prompt that contains:
   - the path of the sheet (the critic reads it with Read) and the `.kadr` file if there is one;
   - what the edit is (character, track, format, reference);
   - the rules to judge by: `.claude/skills/anime-frame-selection/SKILL.md`, `notes/editing-playbook.md`
     (owner's rules and reverse rules), `notes/kadr-language.md` (rules table), `.claude/skills/my-montage-style`
     if it exists in the session;
   - the owner's known dislikes: shots without the main character in key moments (reverse, drop, opening),
     static shots in a reverse, the same shot repeated without a reason, weak or blurred frames, flicker at the start,
     effects that fake complexity (full-frame glow, plain zoom);
   - the answer format: score each shot 1-10, list the 3-5 weakest with the reason and, only if the sheet or
     sources show one, a better alternative; one line on the opening, the climax and the ending. No praise.
3. Fix what is clearly right, then tell the owner in one short line what the critic caught and what was changed.
   The owner's word beats the critic: never replace a frame the owner approved without asking.
4. A rule the critic keeps finding becomes a KADR check (`tools/kadr.py`), so the next edit catches it automatically.
