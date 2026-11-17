# Envelope-transfer edit (copy of a long AMV's effects)

1. `measure.py` reads the reference frame by frame: sharpness, brightness, phase-correlation shift -> `meas.json`.
2. Voice is removed from the reference music with the official Demucs vocals model (`adefossez/HTDemucs-ft`,
   `04573f0d.safetensors`, loaded without pickle) -> `music.wav`; `voice.py` cuts clean dub lines from the episode.
3. `plan.json` = the reference's cut frames, `picks.json` = our shots (source, start second).
4. `edit.py` copies the reference per frame: zoom blur near cuts, flashes, high-passed shake, partial Lab colour
   transfer, bloom, RGB split, three slanted panels, word-by-word subtitles, brand tag, avatar outro.
   `R0=.. R1=..` re-renders only shots starting in that frame range (splice it back with ffmpeg).
