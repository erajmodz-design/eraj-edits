pip install -q faster-whisper fonttools brotli || true
claude mcp add --scope user --transport http context7 https://mcp.context7.com/mcp || true
claude mcp add --scope user --transport http 21st https://21st.dev/api/mcp || true
mkdir -p ~/.claude/skills/find-skills && curl -sSfL -o ~/.claude/skills/find-skills/SKILL.md \
  https://raw.githubusercontent.com/vercel-labs/skills/main/skills/find-skills/SKILL.md || true
for r in anthropics/skills:skills/frontend-design:frontend-design leonxlnx/taste-skill:skills/taste-skill:design-taste-frontend \
  rknall/claude-skills:svg-logo-designer:svg-logo-designer kaankiziltug/logo-design-skill:skills/logo-design:logo-design \
  arnabbagxd/brand-building-skills:skills/brand-identity:brand-identity; do IFS=: read repo p n <<< "$r"; d=/tmp/ds_$n; \
  rm -rf $d && git clone -q --depth 1 https://github.com/$repo $d && rm -rf ~/.claude/skills/$n && cp -rL $d/$p ~/.claude/skills/$n; done || true
[ -d /opt/android-sdk/platforms/android-36 ] || { mkdir -p /opt/android-sdk/cmdline-tools && cd /tmp \
  && curl -sSfLo c.zip https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip \
  && unzip -qo c.zip -d /opt/android-sdk/cmdline-tools && mv /opt/android-sdk/cmdline-tools/cmdline-tools /opt/android-sdk/cmdline-tools/latest; \
  yes | /opt/android-sdk/cmdline-tools/latest/bin/sdkmanager --sdk_root=/opt/android-sdk platform-tools "platforms;android-36" \
  "build-tools;36.0.0" >/dev/null 2>&1; cd -; } || true
if [ -d eraj-edits/apps/eraj ]; then (cd eraj-edits/apps/eraj && npm ci --no-audit --no-fund && npm run vendor) || true; fi
if [ -f eraj-edits/apps/eraj/signing/eraj-debug.keystore ]; then mkdir -p ~/.android \
  && cp eraj-edits/apps/eraj/signing/eraj-debug.keystore ~/.android/debug.keystore || true; fi
