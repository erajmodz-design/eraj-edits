# Eraj: phone video editor (Android)

Own editor for ERAJ EDITZ, made "по мотивам" a mobile motion app but with its own look (neon red on near-black).
Web app in `www/` (plain HTML/CSS/JS, no build step) wrapped into an Android APK with Capacitor.

## Build
The cloud session cannot reach Google's Android SDK host, so GitHub builds the APK:
every push touching `apps/eraj/**` runs `.github/workflows/eraj-apk.yml` and uploads `Eraj-<version>.apk` as a run artifact.
Bump `version` in `package.json` and `VERSION` in `www/js/app.js` together.

Local preview: open `www/index.html` in a browser (phone viewport). Icons/splash: `assets/` -> `npx @capacitor/assets generate --android`.

## Stages
1. **Done (0.1.0):** launch intro, project list (open/rename/duplicate/delete), new project (format 9:16/16:9/1:1/4:5/3:4,
   480p/720p/1080p, 24/30/60 fps, background), editor shell (stage, ruler, toolbar), settings (defaults, intro, haptics, grid).
2. Media import, timeline with clips, keyframes, speed-curve editor, reverse, export.
3. Effects: shakes, transitions, glow (eyes), flashes, B&W + colour strips, RGB split, presets.
4. 3D effects, auto beat markers.

Owner's wishes: full curve control, reverse, effects, ready-made 3D effects, smooth pictures, shakes, transitions, glowing eyes.
