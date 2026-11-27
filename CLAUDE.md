# eraj-edits: memory for Claude sessions

Workshop of the channel **ERAJ EDITZ** (TikTok `@eraj_editz`): anime edits, memes, covers.
The owner writes Russian from a phone and is not a programmer: answer in short Russian, deliver files with SendUserFile.
- **Ask before building:** when a request is unclear (especially UI for the Eraj app), ask short tap-to-answer questions
  (AskUserQuestion with options) first, then build. The owner asked for this explicitly.

- To copy a reference edit, follow `.claude/skills/reference-edit/SKILL.md`.
- Tools are in `tools/`, image overlays and HTML templates in `templates/`, finished edits are listed in `edits/catalog.md`
  with their plan JSON. First-time setup of models and fonts: `setup.md`.
- Never commit videos, frames from anime, music or models (see `.gitignore`): the repo holds code, plans and notes only.
  Finished videos go to the owner (phone, Google Drive folder Cloud).
- Credit twixtor packs in the post text (e.g. "twixtor: gine.zou"). Music for posting: the platform's own library.
- Owner's second channel **NEOFLIX** (Telegram "NEOFLIX | ANIME", private, link always "в описании"; VK Video "NEOFLIX"; news channel @kumolist).
  Ads and end screens for it: `tools/neoflix/README.md` (brand, scripts, owner's feedback). Call-intro avatar swap: `tools/call_swap/`.
- The editor app's new name is **Eframe** (owner's choice 2026-11-25, "Effect + frame"; backups Eferem, Eramo). Icon since 0.10.0: the owner's own mark - a white stick figure (from his hand drawing, pose refined: relaxed step, arm up) holding his gold glowing wand picture (`brand/eframe/wizard/owner-wand-gold.jpg`), aimed at a glowing gold star, on black (`brand/eframe/wizard/`, build.py; 2048 px render). Wand halo removed (owner: the glow spoiled it; `owner-wand-gold-noglow.png`). Splash since 0.10.1, Kimi-style: native splash is plain black, then the figure draws itself line by line from the feet up, the wand slides out of the hand, the star pops where it points (haptic), while the word "Eframe" (Sora 700 outlines) draws its strokes and fills in at the same time; then home (`www/js/splash.js`, inline SVG in index.html). Global `svg {stroke...}` in app.css must be reset for splash SVGs. OPEN (next chat): owner says Kimi has NO blank/black frame - its logo animation starts smoothly the very moment the app opens; ours still shows a short black native splash before the web draw-in. Fix that first (e.g. animated native splash / AnimatedVectorDrawable, or start the draw in the native splash), owner's Kimi recording was in this chat. The owner rejected Claude-like orange, serif and starbursts: Claude is on almost every phone, avoid anything that looks like it. Earlier icons, concepts and prototypes are kept in `brand/eframe/`. Never put a star-slash inside a JS block comment: 0.8.4 hung on the splash because of that. Pixel-wipe effect kept for the editor later (`brand/eframe/splash/pixelwipe.js`). Brand accounts registered by the owner: Instagram, TikTok, YouTube `@eframe_app` + a brand Gmail. YouTube monetization is not available in Tajikistan (owner's country): never suggest faking the country.
- Own Android editor app, renamed Eraj → **Eframe** in 0.7.2 (appId unchanged; 0.7.0: touchpad transform, curves, 3D tilt; wish list in its README): `apps/eraj/README.md`; APK built locally (GitHub Actions blocked by billing).
- Video skills installed by the environment: hyperframes (+cli, registry), motion-doctrine, reverse-any-video, captions-overlay,
  kinetic-typography, remotion-captions, ad-creative-video, brand-promo-video-generator, blender-modeling, earshot.
- Design skills (installed 2026-11-26 at the owner's request, in the setup script): logo-design (brief → concepts → 16 px/one-colour tests,
  1,400-logo library), svg-logo-designer, brand-identity, frontend-design (Anthropic), design-taste-frontend. Use them for any logo,
  icon, brand or UI work; the owner's 7 logo rules are in `brand/eframe/logo-rules.md`.
