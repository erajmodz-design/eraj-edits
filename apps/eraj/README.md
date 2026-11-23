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
2b. Next: keyframes, speed-curve editor, reverse.
3. Effects: shakes, transitions, glow (eyes), flashes, B&W + colour strips, RGB split, presets.
4. 3D effects, auto beat markers.

Owner's wishes: full curve control, reverse, effects, ready-made 3D effects, smooth pictures, shakes, transitions, glowing eyes.
