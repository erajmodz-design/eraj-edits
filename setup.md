# Setup (once per fresh machine)
Already installed by the environment setup script: FFmpeg, yt-dlp, whisper.cpp (`/opt/whisper.cpp`), librosa,
earshot + real-sound + openverse-sfx skills. Then:
```bash
pip install -q onnxruntime opencv-python-headless fonttools brotli
pip install -e /tmp/es        # earshot engine (needs the owner's OK; pulls torch), models load on first use
mkdir -p /home/user/montage/models && cd /home/user/montage/models
curl -sL -o anime6b.onnx https://huggingface.co/RekluzLabs/realesrgan_anime6b.onnx/resolve/main/realesrgan_anime6b.onnx
curl -sL -o x4.zip https://qaihub-public-assets.s3.us-west-2.amazonaws.com/qai-hub-models/models/real_esrgan_x4plus/releases/v0.66.0/real_esrgan_x4plus-onnx-float.zip && unzip -q x4.zip -d esr
mkdir -p /home/user/montage/fonts && cd /home/user/montage/fonts && for p in unbounded russo-one oswald; do npm pack -q @fontsource/$p; done
for t in *.tgz; do tar xzf $t --one-top-level; done
python3 -c "from fontTools.ttLib import TTFont;f=TTFont('fontsource-unbounded-5.3.0/package/files/unbounded-latin-900-normal.woff2');f.flavor=None;f.save('Unbounded-Black.ttf')"
```
`tools/upscale_anime.py` expects `/home/user/montage/models/anime6b.onnx`; `tools/upscale_photo.py` expects the
x4plus model under `/home/user/montage/models/esr/`.

## Android SDK for the Eframe APK
The cloud setup script must install it, or every new chat has no SDK (2026-11-30: it was only ever installed by hand).
The setup-script tool refuses edits over 4096 bytes and the script is already ~4 KB, so the owner pastes the line from
`tools/setup_android_sdk.sh` at the end of the setup script himself (environment menu -> Edit -> Setup script).
Until then: `bash tools/setup_android_sdk.sh` (about 2 minutes), then `export ANDROID_HOME=/opt/android-sdk`.
