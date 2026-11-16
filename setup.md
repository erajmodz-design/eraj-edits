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
Smooth slow-mo, cut-outs, depth (downloaded 2026-11-14, all from Hugging Face):
```bash
cd /home/user/montage/models
curl -sL -o rife.zip https://huggingface.co/hzwer/RIFE/resolve/main/RIFEv4.26_0921.zip && unzip -qo rife.zip -d rife  # tools/smooth_slowmo.py
curl -sL -o isnetis.onnx https://huggingface.co/skytnt/anime-seg/resolve/main/isnetis.onnx                           # anime character cut-out
python3 -c "from transformers import pipeline; pipeline('depth-estimation', model='depth-anything/Depth-Anything-V2-Small-hf')"
```
No GPU here: RIFE runs about 0.3 s per 608x1080 frame on CPU.
`tools/upscale_anime.py` expects `/home/user/montage/models/anime6b.onnx`; `tools/upscale_photo.py` expects the
x4plus model under `/home/user/montage/models/esr/`.

Seeing and hearing tools (installed 2026-11-15; third-party code reviewed: local only, no keys set, telemetry off):
```bash
pip install -q -e /tmp/es                                   # earshot (hearing)
NODE_USE_ENV_PROXY=1 npx -y skills add gitethanwoo/video-editing@analyze-video-editing -g -y
NODE_USE_ENV_PROXY=1 npx -y skills add gitethanwoo/video-editing@video-editing -g -y
NODE_USE_ENV_PROXY=1 npx -y skills add oxbshw/watch-skill@watching-videos -g -y
git clone -q --depth 1 https://github.com/oxbshw/watch-skill /tmp/ws && pip install -q "/tmp/ws[perceive]"   # watch-skill CLI
```

## KADR Remotion bridge (2026-11-16)
```
cd tools/kadrfx && NODE_USE_ENV_PROXY=1 npm install   # Remotion 4.0.541 transitions/effects; renders with the preinstalled headless shell, --gl=swangle
```
Demucs weights (vocal separation): Hugging Face `dokodesuka/htdemucs_ft` into `/home/user/montage/models/demucs`, run with `--repo`.
