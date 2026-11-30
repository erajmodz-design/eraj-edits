# Cloud environment setup (Default environment)

Since 2026-11-30 the setup script is slim and serves **Eframe** (the owner's app): `new-setup-script.sh` is what
runs in every new chat. The full old script (video, voices, upscaling) is kept in `full-setup-script-2026-11-30.sh`.

## Installed now
- faster-whisper (transcribe the owner's screen recordings), fonttools + brotli (app fonts)
- MCP: context7 (docs), 21st (UI components)
- Skills: find-skills, frontend-design, design-taste-frontend, svg-logo-designer, logo-design, brand-identity
  (Emil's gesture/animation skills live in this repo under `.claude/skills/`)
- Android SDK (platform 36, build-tools 36.0.0) in `/opt/android-sdk`; `npm ci` + vendor for `apps/eraj`
- Env vars: ANDROID_HOME=/opt/android-sdk, NODE_USE_ENV_PROXY=1

## Removed (owner 2026-11-30), add back from the full script when needed
| What | Why removed | For |
|---|---|---|
| OmniVoice, Piper + Russian voices | owner dislikes synthetic voice | voice-over |
| PyTorch + Real-ESRGAN anime (~1.1 GB) | heaviest step | upscaling (`tools/upscale_*.py`) |
| whisper.cpp + ggml-base | faster-whisper does the job | subtitles |
| strix-agent | needs Docker, never runs here | security scans |
| graphify | not used for the app | knowledge graphs |
| yt-dlp, librosa, matplotlib, soundfile, pyloudnorm, opencv | channel edits only | edits, beats, loudness |
| Vercel agent-skills (composition-patterns, deploy-to-vercel, react-best-practices, react-native-skills, react-view-transitions, web-design-guidelines, writing-guidelines, vercel-optimize, vercel-cli-with-tokens) | websites / React Native | web projects |
| hyperframes, hyperframes-cli, hyperframes-registry, reverse-any-video, motion-doctrine, captions-overlay | channel videos | video edits |
| remotion + @remotion/cli, remotion-best-practices, remotion-captions | channel videos | anime-news template |
| earshot (+ engine), real-sound, openverse-sfx | channel videos | sound design |
| kinetic-typography, ad-creative-video, brand-promo-video-generator, blender-modeling | channel videos / ads | ads, 3D |

To bring something back: copy its lines from `full-setup-script-2026-11-30.sh` into the setup script
(environment menu -> Edit -> Setup script; Claude can do it with the environment tool if the script stays under 4 KB).
