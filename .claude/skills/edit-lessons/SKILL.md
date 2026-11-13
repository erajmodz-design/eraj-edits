---
name: edit-lessons
description: Learn from every edit - record the owner's feedback, self-check findings and post results as short rules in edits/lessons.md, read them before starting any new edit, and promote rules that repeat into the right skill. Use at the start of every edit, cover or meme task (read), whenever the owner reacts to a result ("нравится", "не то", "переделай", "запомни", "лучше так", views/likes stats), and when self-check finds a mistake (write).
---

# edit-lessons

Memory that makes each edit better than the last. File: `edits/lessons.md` (committed, no media).

## Before any task: read
Read `edits/lessons.md` fully and apply every rule that fits. Mention in one line which lessons were used.

## After feedback: write
Add one line per lesson under the right heading, newest first:
`- 2026-11-13 | <rule as an instruction> | why: <owner's words or measured fact> | source: <edit name>`
- Write the general rule, not the incident ("reverse turns must land on beats", not "fix second 4.2").
- Owner's taste beats the reference and beats our defaults; if a new lesson contradicts an old one, replace the
  old line and say so.
- Post stats the owner shares (views, retention, likes) go under "Что заходит" with numbers.
- Commit with the edit's other changes on the working branch.

## Promote
When 3 lessons say the same thing, or a lesson is about a tool/pipeline, move it into the matching file
(`reference-edit`, `alight-motion-pro`, `self-check` or a tool's code) and delete it from lessons.md.
