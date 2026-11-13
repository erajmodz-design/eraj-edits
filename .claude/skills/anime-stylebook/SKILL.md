---
name: anime-stylebook
description: Style book for anime edits so motion never looks clumsy - per genre (Hard/Jugg/Phonk, Flow/Aesthetic, Sad, Hype/AMV, Anime-news) the speed curves as exact Alight Motion easing strings, cut rate, effects per beat type, colour grade and glow, text. Use when choosing the look of an edit, an AM preset (am-xml "style"), a Remotion animation or advice in Alight Motion, and when the owner names a genre ("жёсткий", "флоу", "грустный", "фонк").
---

# anime-stylebook

Pick one genre row, then keep it consistent for the whole edit. Owner's taste in `edits/lessons.md` wins.
Curves are AM strings (`e="..."` on the keyframe you move INTO); in other tools use the same 4 numbers.

## Curves
| name | AM string | feel | use |
|---|---|---|---|
| snap | `cubicBezier 0.9 0.0 0.1 1.0` | still → violent → dead stop | phonk/jugg zooms, whips |
| punch-out | `cubicBezier 0.0 0.0 0.58 1.0` | instant hit, soft settle | return after a hit, flash fade |
| flow | `cubicBezier 0.42 0.0 0.58 1.0` | soft both ends | flow/aesthetic moves |
| silk | `cubicBezier 0.25 0.1 0.25 1.0` | gentle | sad, slow zooms |
| build | `cubicBezier 0.42 0.0 1.0 1.0` | accelerates into the beat | zoom INTO the drop |
| hold | `step 1.0 0.0` | jump, no in-between | colour flips, flash on, one-frames |
| bounce | `bounce 0.3 0.8` | overshoot + settle | text pop-ins |

Velocity (speed ramp) with these curves: snap = fast-slow-fast twixtor feel ("velocity"), flow = speed 100% → 30%
→ 100% over the beat, peak slow on the hit.

## Genres
| genre | BPM | cut every | on downbeat | on strong/bass | grade | text |
|---|---|---|---|---|---|---|
| Hard / Jugg / Phonk | 140-170 | 1 beat, ½ beat in the last 2 bars before the drop | hard cut + white flash 3 f | punch 118-125% snap, shake 6 f, RGB split 3 f, one-frame inverts | B&W base, red `#ff1f3d` strips, high contrast, crushed blacks | Russo One / Unbounded, red, shakes with the hit |
| Flow / Aesthetic | 90-120 | 2 beats | soft cut or blur-in 6 f | slow zoom 100→108% flow, light leak | warm or teal-orange, glow on highlights (Screen copy, blur 20-30), soft contrast | thin Oswald, fade in 10 f |
| Sad | 60-90 | 1 bar | crossfade 8-12 f | silk zoom 100→105% over the shot | desaturated, cold blue shadows, grain | small, lower third, long hold |
| Hype / AMV | 120-150 | beat; 1-frame flashes on snares | flash + exposure hit | punch + spin/whip, echo trail | saturated, glow on fire/energy | big chrome title at the drop |
| Anime news | any | card 2-3 s | slide in build curve | - | brand red on near-black | Unbounded headline, one news per card, -14 LUFS |

## Rules that keep it from looking clumsy
- One curve family per edit (snap for hard, flow for soft); never linear.
- Effects land ON the measured event frame (skill `track-ear`), the return takes 2-4x longer than the hit.
- Max 3-5 effect types; repeat them as a system (same hit = same effect).
- Leave 1-2 calm shots before the drop so the drop hits harder; the best shot goes on the drop.
- Text inside the TikTok safe zone (not bottom 20%, not right 15%).
