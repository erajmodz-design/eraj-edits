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

## Cloud environment
See `setup/README.md` (slim Eframe setup since 2026-11-30, Android SDK included, removed tools listed there).
