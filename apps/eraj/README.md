# Eraj: phone video editor (Android)

Own editor for ERAJ EDITZ, made "по мотивам" a mobile motion app but with its own look (neon red on near-black).
Web app in `www/` (plain HTML/CSS/JS, no build step) wrapped into an Android APK with Capacitor.

## Build
GitHub Actions (`.github/workflows/eraj-apk.yml`) is blocked by a billing problem on the owner's account, so build here
(the environment allows `dl.google.com` since 2026-11-23; the SDK is lost when the container restarts):

```bash
export ANDROID_HOME=/opt/android-sdk
# once per container: unzip commandlinetools-linux-*_latest.zip from dl.google.com/android/repository into
# $ANDROID_HOME/cmdline-tools/latest, then: yes | sdkmanager --licenses; sdkmanager "platforms;android-36" "build-tools;36.0.0"
npm ci && npm run sync
cp signing/eraj-debug.keystore ~/.android/debug.keystore   # same key every build, so updates install over the old app
cd android && echo "sdk.dir=$ANDROID_HOME" > local.properties && ./gradlew assembleDebug --no-daemon --max-workers=1
```
`--max-workers=1`: Maven Central answers 429 to parallel downloads through the proxy.
On each release bump `version` (package.json), `VERSION` (www/js/app.js), `versionName` and `versionCode` (android/app/build.gradle).

Local preview: `npm run vendor`, serve `www/` over HTTP (ES modules) and open it at a phone viewport. Icons/splash: `assets/` -> `npx @capacitor/assets generate --android`.

## Stages
1. **Done (0.1.0):** launch intro, project list (open/rename/duplicate/delete), new project (format 9:16/16:9/1:1/4:5/3:4,
   480p/720p/1080p, 24/30/60 fps, background), editor shell (stage, ruler, toolbar), settings (defaults, intro, haptics, grid).
2. **Done (0.2.0):** gallery import (video + photo, kept in IndexedDB), preview player, scrollable timeline
   (pinch to zoom), clip tools (trim, split, fit/fill, volume, photo length, move, copy, delete),
   export sheet (480/720/1080p, 24/30/60 fps, bitrate 2-40 Mbit/s with auto, sound on/off) and an on-phone
   renderer (mediabunny + WebCodecs: H.264 + AAC MP4) that saves to the gallery album "Eraj" and can share.
3. **Done (0.3.0, after owner feedback with CapCut/Alight Motion screenshots):** no "Медиа" button or dashed drop box;
   a red **+** at the right of the timeline opens a compact add menu (video/photo, overlay, 3D, text, subtitles);
   Android gallery permission is asked before the picker; a resolution chip next to Export opens project settings
   while editing (format incl. own W×H, 480p-4K, 24/25/30/50/60 fps, background incl. any colour); toolbar
   Наложение / 3D / Субтитры / Настроить / Текст; layers (overlay media, text styles, three.js 3D objects) are
   moved/pinched on the preview and rendered into the export; per-clip adjustments (brightness, contrast,
   saturation, hue, blur, B&W). Overlay video is muted for now.
4. **Done (0.4.0, owner answered clarifying questions first):** Alight-Motion-style project form (frame row + ✏ own
   W×H, dropdowns for resolution/fps/background) in "New project" and the editor chip; clips default to "contain";
   transport bar (undo, redo, to start, play, to end, +); + opens a docked panel with tabs Фигура (48 2D shapes),
   Медиа, Звук (music layers, mixed into export), 3D, Шаблон (13 appear animations) and a side column Рисунок
   (finger drawing, neon brush, eraser), Текст, Субтитры; CapCut-style bottom bar: Текст, Субтитры, Наложение,
   Звук, Фильтры (11 presets), Настроить, Анимация. Owner's choices: mix layout, + in the control bar,
   templates = appear animations.
5. **Done (0.5.0):** CapCut-inspired transform panel for clips and layers (Положение X/Y, Масштаб, Поворот,
   Прозрачность) with ruler dials, tap-to-type values, Сброс/✓; ◆ keyframe button in the control bar (keys for all
   transform props, eased in-out, diamonds on the selected bar; once keyed, edits and finger drags create keys);
   the selected clip can be dragged/pinched on the preview; scrolling dropdowns and staggered appear motion
   (0.28 s, 0.04 s between items, owner's choice "средняя").
6. **Done (0.6.0, after a round of questions):** graphite design (red only for active/important), no tutorial hints,
   no staggered delay inside the editor, ▶ exactly centred (7-slot control bar incl. ◆ and big-preview toggle),
   floating round + bottom-right, no bottom button bar: tapping a clip/layer opens a tile grid of its functions
   (Alight-Motion-style) with copy/delete/done in its header, + panel ~1/3 screen with sideways pages + dots and
   shape sections (Базовые, Звёзды и взрывы, Стрелки, Символы); import/export fall back to the phone's own player
   when the fast decoder fails ("Decoding error"), HEIC photos get a clear message.
7. Next (owner's wish list, plus ChatGPT's list the owner forwarded): velocity/speed ramp + Twixtor-like frames,
   graph editor (Bézier), effects (glow, bloom, motion blur, RGB split, shake, distortion, particles, lens flare),
   blend modes, chroma key, masks/roto, beat sync, 3D camera, adjustment layer, presets, parenting, multi-track
   timeline (collapse/lock/hide), proxies, H.265 export; neural features last.
8. Earlier wish list: masks + blur by mask, auto beat markers, copy effects between clips, layer groups,
   object tracking + Locked-On stabilisation, "Позади объекта" (text behind an anime character via an on-device
   segmentation model), glossy white text style; later perspective tracking and depth.
3. Effects: shakes, transitions, glow (eyes), flashes, B&W + colour strips, RGB split, presets.
4. 3D effects, auto beat markers.

Owner's wishes: full curve control, reverse, effects, ready-made 3D effects, smooth pictures, shakes, transitions, glowing eyes.
