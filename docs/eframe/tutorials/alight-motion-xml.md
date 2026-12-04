# Alight Motion XML: the owner's main instruction (2026-11-16) and the verified format

## Owner's instruction (summary, keep)
- The deliverable is an editable Alight Motion XML project, not a rendered video. The owner adds his own sources,
  music and voice, and does the final assembly in AM. Do not download sources or render unless he asks.
- Do not merge every learned author's style into one. Knowledge is split into categories (A sources, B rhythm,
  C animation, D transitions, E effects, F composition, G emotion); each edit gets ONE concept that decides tempo,
  animation type, transition character, effect amount, camera and emotional arc. Every technique must answer:
  which task it solves, does it suit this shot, does it conflict with the chosen motion, does it improve the scene.
- Quality over quantity: one right transition beats five random ones. No effects for their own sake.
- Placeholders SOURCE_01, SOURCE_02... with start/end, position, scale, rotation, animation and effects.
- Never invent XML syntax or effect properties; if something cannot be expressed in verified XML, say so.
- Course to follow: amvtutorial.com (not reachable from this server on 2026-11-16).

## Verified format facts (sources: real AM 5.0.273 exports in github.com/andikachan/alight-web-editor/preset,
## effect definitions from the APK in github.com/kuchingneko28/alight-motion-docs, AM code in github.com/boiniArun2006/am-xml)
- Root: `<scene title width height exportWidth exportHeight precompose="dynamicResolution" bgcolor="#ff000000"
  totalTime(ms) fps modifiedTime amver ffver am amplatform retime="freeze" retimeAdaptFPS="false">`.
- Video/image layer = `<shape ... fillType="media" fillVideo|fillImage="uri" s=".rect">`; a placeholder is the same
  rectangle with `fillType="color"` (owner: Fill -> Media). `startTime`/`endTime` in ms.
- `<property name="size" type="vec2">` is HALF width/height (720x1280 canvas -> 360,640).
- `<location value="x,y,z">`, `<scale>`, `<rotation>`, `<opacity>` take `<kf t v e>` children.
- `kf t` = fraction 0..1 of the layer's duration. The easing `e` on a keyframe shapes the motion ARRIVING at it
  (KeyableKt: `keyframeClosestAfterTime.getEasing()`); the boiniArun2006 docs claim the opposite and are wrong here.
- Easing strings seen in real files: `cubicBezier x1 y1 x2 y2`, `elastic ...`, `random ...`.
- Beat markers: `<bookmark t="ms" />` children of `<scene>`.
- Text: `<text size font="googlefonts?name=Montserrat&amp;weight=800" wrapWidth align="center">` + `<fillColor>` + `<content>`.
- Effects used so far (ids and params checked against the APK): shake2 (mag freq evolution seed angle slack zshake),
  rgbsep (strength angle centerChannel mode), zoomblur3 (strength radius cx cy adaptive), dblur (strength angle),
  motionblur4 (tune usePos useScale useAngle), shadow (radius sdx sdy), plus in real presets: exposure, fade, softglow,
  glow, gaussianblur, vignette, longshadow2, oscillate3, wavewarp2, wipe2, flip3.
- Generator: `tools/am_xml.py plan.json out.xml`; it checks nothing by itself: run the effect/param check against the
  APK definitions (see edits/am/README.md) before sending. Third-party validator scripts are not run.

## Not verified (say so to the owner)
- Import on his phone was not tested here (no Android device). Per-word colour inside one text layer is not
  expressible, so word-by-word subtitles are separate text layers per phrase state.
