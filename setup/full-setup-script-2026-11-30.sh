pip install -q -U yt-dlp faster-whisper || true
if [ ! -x /opt/whisper.cpp/build/bin/whisper-cli ]; then
  git clone --depth 1 https://github.com/ggml-org/whisper.cpp /opt/whisper.cpp || true
  cmake -S /opt/whisper.cpp -B /opt/whisper.cpp/build -DCMAKE_BUILD_TYPE=Release || true
  cmake --build /opt/whisper.cpp/build -j --config Release || true
fi
ln -sf /opt/whisper.cpp/build/bin/whisper-cli /usr/local/bin/whisper-cli || true
[ -f /opt/whisper.cpp/models/ggml-base.bin ] || sh /opt/whisper.cpp/models/download-ggml-model.sh base || true
npm install -g hyperframes@0.9.19 remotion@4.0.541 @remotion/cli@4.0.541 || true
mkdir -p ~/.claude/skills/find-skills && curl -sSfL -o ~/.claude/skills/find-skills/SKILL.md \
  https://raw.githubusercontent.com/vercel-labs/skills/main/skills/find-skills/SKILL.md || true
pip install -q piper-tts || true
mkdir -p /opt/piper && for n in denis dmitri irina; do for e in onnx onnx.json; do \
  [ -f /opt/piper/ru_RU-$n-medium.$e ] || curl -sSfL -o /opt/piper/ru_RU-$n-medium.$e \
  "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/$n/medium/ru_RU-$n-medium.$e" || true; done; done
pip install -q torch spandrel || true
mkdir -p /opt/esrgan && [ -f /opt/esrgan/RealESRGAN_x4plus_anime_6B.pth ] || curl -sSfL -o /opt/esrgan/RealESRGAN_x4plus_anime_6B.pth \
  https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.2.4/RealESRGAN_x4plus_anime_6B.pth || true
rm -rf /tmp/rs && git clone -q --depth 1 https://github.com/remotion-dev/skills /tmp/rs && mkdir -p ~/.claude/skills \
  && rm -rf ~/.claude/skills/remotion-best-practices && cp -r /tmp/rs/skills/remotion-best-practices ~/.claude/skills/ || true
pip install -q omnivoice || true
pip install -q graphifyy strix-agent || true
(cd ~ && graphify install --platform claude) || true
claude mcp add --scope user --transport http context7 https://mcp.context7.com/mcp || true
claude mcp add --scope user --transport http 21st https://21st.dev/api/mcp || true
rm -rf /tmp/as && git clone -q --depth 1 https://github.com/vercel-labs/agent-skills /tmp/as \
  && for s in /tmp/as/skills/*/; do rm -rf ~/.claude/skills/$(basename $s); cp -r $s ~/.claude/skills/; done || true
pip install -q librosa matplotlib soundfile pyloudnorm || true
rm -rf /tmp/es && git clone -q --depth 1 https://github.com/leonxlnx/earshot /tmp/es \
  && for s in earshot real-sound; do rm -rf ~/.claude/skills/$s; cp -r /tmp/es/skills/$s ~/.claude/skills/; done || true
rm -rf /tmp/od && git clone -q --depth 1 --filter=blob:none --sparse https://github.com/varnan-tech/opendirectory /tmp/od \
  && (cd /tmp/od && git sparse-checkout set skills/openverse-sfx) && rm -rf ~/.claude/skills/openverse-sfx \
  && cp -r /tmp/od/skills/openverse-sfx ~/.claude/skills/ || true
rm -rf /tmp/hf && git clone -q --depth 1 --filter=blob:none --sparse https://github.com/heygen-com/hyperframes /tmp/hf \
  && (cd /tmp/hf && git sparse-checkout set skills .claude/skills .agents/skills) && for s in skills/hyperframes skills/hyperframes-cli \
  skills/hyperframes-registry skills/reverse-any-video .claude/skills/motion-doctrine .claude/skills/captions-overlay; do \
  rm -rf ~/.claude/skills/$(basename $s); cp -rL /tmp/hf/$s ~/.claude/skills/; done || true
[ -d /tmp/rs/skills/remotion-captions ] && rm -rf ~/.claude/skills/remotion-captions && cp -r /tmp/rs/skills/remotion-captions ~/.claude/skills/ || true
for r in iart-ai/kinetic-typography-skills:skills/kinetic-typography iart-ai/ad-video-skills:skills/ad-creative-video \
  minimax-ai/minimax-h3:skills/brand-promo-video-generator roble3/cc-blender-skill:plugin/skills/blender-modeling; do \
  repo=${r%%:*}; p=${r#*:}; d=/tmp/sk_$(basename $repo); rm -rf $d && git clone -q --depth 1 https://github.com/$repo $d \
  && rm -rf ~/.claude/skills/$(basename $p) && cp -rL $d/$p ~/.claude/skills/; done || true
pip install -q opencv-python-headless fonttools brotli || true
[ -d /tmp/es ] && pip install -q -e /tmp/es || true
for r in anthropics/skills:skills/frontend-design:frontend-design leonxlnx/taste-skill:skills/taste-skill:design-taste-frontend \
  rknall/claude-skills:svg-logo-designer:svg-logo-designer kaankiziltug/logo-design-skill:skills/logo-design:logo-design \
  arnabbagxd/brand-building-skills:skills/brand-identity:brand-identity; do IFS=: read repo p n <<< "$r"; d=/tmp/ds_$n; \
  rm -rf $d && git clone -q --depth 1 https://github.com/$repo $d && rm -rf ~/.claude/skills/$n && cp -rL $d/$p ~/.claude/skills/$n; done || true
