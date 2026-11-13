---
name: am-xml
description: Generate Alight Motion project XML presets (beat-synced punch zoom, shake, flashes, RGB split, exposure hits, blur-in, slow zoom, brand text, beat markers) from a plan + track map with tools/am/am_build.py, then lint them with tools/am/am_lint.py and fix until clean before the owner imports them on the phone. Use when the owner asks for an Alight Motion preset, XML, "сделай пресет", "xml для алайта", "проект для алайт моушн".
---

# am-xml

Format knowledge comes from 178 real AM projects (bevy_alight_motion test assets, MIT/Apache-2.0), summed up in
`tools/am/catalog.json` (33 real effect ids with property names/types, easing kinds, blend modes, shapes).
Never invent tags or effect ids: if an effect is not in the catalog, say so («Думай» rule) and ask the owner to
export one AM project that uses it (Share → XML / project file), then `python3 tools/am/make_catalog.py <dir>`.

## Format facts (verified)
- Root `<scene width height fps totalTime(ms) bgcolor="#AARRGGBB" ...>`; layers: `shape` (`s=".rect"`,
  `.circle`...), `text` (`<content>`), `embedScene` (group), `nullobj` (parent), `camera`; `<bookmark t="ms"/>` markers.
- Layer time: `startTime`/`endTime` in ms. Keyframes `<kf t v e/>`: `t` is 0..1 of the layer's length
  (may go outside), `e` on a keyframe shapes the move INTO it: `cubicBezier x1 y1 x2 y2`, `step a b`,
  `bounce`, `elastic`, `elasticStep`, `cyclic`.
- Transform: `location` "x,y,z", `scale` "sx,sy" (1 = 100%), `rotation` degrees, `opacity` 0..1.
- Effects: `<effect id="com.alightcreative.effects.gaussianblur"><property name="strength" type="float">`.
  Useful ids: gaussianblur, rgbsep, exposure, oscillate3/swing2/randomdisplace (wobble), wavewarp2,
  stretchsegment, pixelate2, threshold, repeat.echokf (echo), fade, wipe2, transform2, spin, mirror.
- Not in the catalog yet (do not fake): directional blur, turbulent displace, tiles, saturation/B&W, glow.

## Loop (mandatory, silent)
1. `python3 tools/audio_map.py track.mp3 --from S --to E > map.json` (skill `track-ear`).
2. Write `plan.json` (schema in `tools/am/am_build.py` docstring; style from skill `anime-stylebook`).
3. `python3 tools/am/am_build.py plan.json out.xml [--template owner.xml]` - it lints itself.
4. If FAIL: fix the plan or the builder, rebuild, re-lint. Repeat until `OK 0 errors`; read warnings and fix
   the ones that change the result. Only then send.
5. Send the .xml with SendUserFile + taps: AM → «+» / Импорт → выбрать файл (if the version cannot import a bare
   XML, ask the owner how their presets usually arrive and match that). Clips are grey rectangles named
   «Клип N»: tap → Заливка → Медиа → choose the video. Mention: first test import, send a screen recording back.

## Honest limits
- The header (`am`, `amver`) comes from Alemon 4.3.4 projects; the first time, ask the owner to export any of
  their own AM projects and pass it as `--template` so the version matches their app.
- We cannot open AM on the server: the linter guarantees structure, the owner's import is the real test.
  Record the result in `edits/lessons.md`.
