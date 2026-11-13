---
name: amv-guide
description: Rules and recipes learned from tutorials the owner sent - the "How to Make Better AMVs (2026) Ultimate Editing Guide" (clip prep, time remap, graphs, in/out transitions, shakes, effects, compositing, colour correction) and the CapCut "Memory" trend (cut-out hero over flashing memories). Use when planning or reviewing any anime edit, when the owner asks "сделай как в уроке", "мемори тренд", "memory edit", or asks for a tutorial-style explanation for Alight Motion / CapCut / After Effects.
---

# amv-guide

Learned from tutorials; sources are listed at the bottom. Take mechanics, not footage.

## 1. Clips (foundation; effects cannot save bad clips)
- Pick clips whose motion flows into the next one; every clip needs a purpose.
- Remove dead frames (subject not moving). Measure motion, do not guess (see lessons.md).
- Interpolate before slowing down (CapCut "Optical flow", AE Twixtor/RIFE). Server: frame blending only, no RIFE
  yet (no GPU) - keep slow-downs mild (>=0.6x) or use twixtor packs.
- Time remap: speed changes inside a clip so motion peaks hit beats.

## 2. Graphs and transitions
- A graph exists between two keyframes; up = speeding up, down = slowing down, flat = constant (amateur).
- In-transition: link clip to a null, 2 keyframes (start and end of the transition), change scale/slide/rotate,
  easy ease. Out-transition: keyframe in the middle and at the end, change only the last, easy ease out.
- AM/our strings: `anime-stylebook` curves.

## 3. Shakes
- Decide the purpose: soft (cinematic, patterned), aggressive (drops, impacts: fast, big), random (handheld, fights).
- Settings: angle (direction), frequency (speed; too high = distracting), magnitude (distance).
- Pro trick: animate them - strong at the hit, decaying to 0 a few frames later with an ease-in graph.
  Never a constant shake.

## 4. Effects
- Understand why an effect exists: when it should hit hard, feel smooth, or disappear. Timing, emotion, placement.
- Few base effects layered well (transform + echo + turbulence + motion blur) beat a wall of presets.

## 5. Compositing (making layers belong together)
- Match light: tint the character's highlights toward the background's dominant colour, not one global layer.
- Effects are physical: blur far smoke, mask it behind hair/arms, add colour spill around light sources.
- Depth: foreground / midground / background; blur the background a little; depth maps where possible.

## 6. Colour
- Correction first (fix levels, balance, make it look how it should have looked), grading after (the look).

## Recipe: CapCut "Memory" trend (reel DcLNifnJP1S, CapCut tutorial)
CapCut steps from the tutorial (for the owner):
1. Memory clips: cut each to 0.3 s; keyframe at start and end of each, end keyframe Transform → Zoom ≈135%.
   Export at 60 fps.
2. New project: import that export, Speed → Normal 1.7x; duplicate it.
3. Effects → Video effects → search "canvas doodles"; Adjust: speed 0, filter 60, texture 50.
4. Overlay → add the hero clip; Remove BG → Auto removal. Export.
Timing in the reference: hero shot 1.2 s with a light burst into the memory part, memories behind the cut-out
hero for ~3 beats (cuts ~0.13-0.43 s), then one clip per beat with defocus blur-in.
Server version: `tools/memory_edit.py plan.json` (plan `edits/gojo_memory.json`).

Sources: "How to Make Better AMVs (2026) | The Ultimate Editing Guide" (collab: zenios, Tyson, Wizzy, Zepp,
Noel; heard as mp3, no screen); "Memory Trend Edit Tutorial on Capcut" by toryalai_safi (Instagram).
