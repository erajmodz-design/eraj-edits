# Eframe editor: owner's corrections from Alight Motion screenshots (2026-11-28)

Status: collected one by one. Build order (owner 2026-11-29): 7, 2, 6, then the rest; APK + honest done/not-done list after each.

- **7 built in 0.16.0** (not done yet: X/Y/Z scrub by dragging the number itself; on a video clip the other clips stay on the row dimmed until correction 6).
- **6 built for 0.19.0 (2026-11-29, not on the phone yet):** the single main track is gone; old projects' clips become full-frame media rows (`migrateClips` in timeline.js, `fit` contain/cover, start = where they played). Row = eye + thumb on the left (sticky), ≡ on the right (drag up/down), drag the selected bar along time (snaps to 0, the line, other rows' edges), eye off = hidden in preview/export and muted, video rows play and export their own sound, Разрезать/Стоп-кадр put pieces on new rows, new media start at the line, each on its own row. Not done: «Прилепить» still works by time only; no groups yet.
- **2 built in 0.17.0** (own Android plugin `GalleryPlugin`: recent photos/videos and music right in the + panel, "Все" / "Показать все" = full list with folders). Not done: waveform on music tiles, multi-select, audio preview before adding; never tested on a real phone yet.

1. **Фигуры (+ panel):** pages of 18 (6×3) swiped sideways with dots, no category chips, no vertical scroll.
   Question open: also simple icon shapes (heart, house, rocket, cloud, fire, plane...)?
2. **Медиа / Звук tabs:** recent phone videos/photos and music shown right in the panel (grid; music tiles with
   name, length, waveform, "+"); first tile "Все" / "Показать все" opens the full list with folders. No jump to the
   system gallery. Needs our own small Android plugin (MediaStore query; @capacitor-community/media getMedias is
   unimplemented on Android) and the audio permission.
3. **Объект / Элемент tab:** Камера (virtual camera over the whole scene), Пустой (null object for parenting /
   effects), Пустая группа (layer group), Элемент / Проект (another Eframe project as one layer).
   Question open: keep our "3D" tab separate or move it here.
4. **Шаблон tab:** empty for now - "Показать все" (user's saved presets, empty state) + "Добавить из файла"
   (preset shared via Telegram; no server). The 13 appear animations move out (they are in Анимация).
5. **Рисунок:** header "← Рисунок" + zoom button; layer bar "Рисунок 1" with eye + one more icon (ask owner);
   brush size slider with a typed value; colour picker (SV square, hue ring with hex + opacity, alpha slider,
   ✓, eyedropper, saved palette); tools: pencil, brush, smudge/stroke (ask), eraser.
6. **Every object on its own row:** free start time per row; row header = eye + thumbnail (the red ring on the owner's screenshot is his own marking). Eye off = the object stays in the project and on its row but is ignored everywhere: not drawn in the preview and NOT exported (and muted);
   ≡ handle on the right to reorder. Replaces the single main track; split piece goes to its own row;
   "Прилепить" works on rows. Old projects must still open.
7. **Перемещение и изменение (own screen):** header "← Перемещение и изменение" + zoom button; the timeline shows only
   the selected object's row with ‹ › to jump between its keys. Left column: back, ◆+ key, curve, •••. Right column
   tools: Move (X/Y fields, green when keyed, Z, touchpad "Проведите здесь…"), Rotate (round dial with degrees),
   Scale (width/height + link toggle + ruler), Skew (X and Y rulers). Red centre guides when snapping.
   Curve view: Bézier graph with presets (linear, ease in, ease out, ease in-out), curve types (Bézier, bounce /
   elastic, steps), segment name at the bottom with ‹ › between key segments.
8. **Эффекты (own screen per object):** "+ Добавить эффект" opens a full-screen "Браузер эффектов": search, recent
   effects on top, categories: Цвет и свет, Рисунок и край, Размытие, Искажение/Деформация, Процедурные, 3D,
   Перемещение/Изменение, Повтор, Виньетка/Маска/Ключ, Прозрачность/Видимость, Текст, Прочие. Our previews use a
   simple object (cube/star/ball), not photos (owner's rule). Selected object shows a frame with handles.
9. **View panel on the preview** (opened from the transport's frame button): side column with safe-area, grid
   (green when on), layers, camera, zoom + / 100 % / −.
10. **Фигуры answer:** yes, also simple icon shapes (drop, snowflake, shield, check, flag, like, cloud, play, spiral,
    sparkle, bookmark, pointer, heart, lightning, puzzle, pin, diamond, plane, paper plane, house, laurel, boat,
    magnifier, key, fire, ribbon, sun, man, rocket, umbrella, bomb, envelope, woman, car...).

11. **Настроить (colour), from CapCut screenshots:** two groups - "Умная ретушь" (Автокоррекция, Цветокоррекция)
    and "Настройки": Яркость, Контраст, Насыщенность, Чистота цвета, Резкость, Чёткость, HSL, Кривые, Света
    (highlights), Тени, Белый, Чёрный, Температура, Тон, Выцветание, Виньетка, Зернистость - a row of round icons,
    one slider under the chosen one, keyframes per value, "Сброс" + "Применить ко всем".
    HSL: 8 colour dots (red, orange, yellow, green, cyan, blue, purple, magenta) with Тон / Насыщенность /
    Осветлённость sliders. Кривые: RGB curve graph with channel dots (white = all, red, green, blue).
12. **Качество видео:** Автоулучшение, Повышение качества, Уменьшение шума, Автокоррекция, Стабилизация,
    Оптический поток (Twixtor-like), Суперразрешение (upscale), Устранить мерцание; "До / После" split slider on the
    preview to compare. Heavy ones (upscale, optical flow, denoise) = after the interface.
13. **Quick transform row:** Повернуть (90° steps), Отразить, Расширенные -> Расположение / Масштаб / Повернуть with
    X/Y rulers, Сброс, ✓.

14. **Icons (owner on 0.14.0):** unclear and old-fashioned. Use one modern, free icon set (e.g. Lucide / Phosphor /
    Material Symbols, permissive licences) everywhere, same size and stroke; no home-made icons.
15. **Remove "Влево / Вправо"** (they only swap the clip with its neighbour; owner did not understand them). Order
    changes by dragging, as in Alight Motion.
16. **+ panel keeps one height** on every tab (Медиа was shorter than Фигура, the panel jumped).
17. **Timeline items too tall** (owner marked the clip): slim rows like Alight Motion (~40 px), thumbnails inside.
18. **All buttons too big, no design system:** smaller tiles, one spacing/size scale, calmer colour pairing
    (one accent + neutrals, green only for confirm/selected).
19. **Curves panel unclear:** must show which object, which parameter, where the keys are (diamonds on a mini
    timeline), which segment is selected and the playhead position; empty state replaced by this view.
20. Owner asked "Биты?" - beat markers on music are not built yet (in the wish list); confirm what he meant.

21. **No "Длина" / "Обрезка" buttons:** length is changed by dragging the selected clip's edges on the timeline
    (white handles at both ends, like CapCut); the clip shows its current length while dragging. Applies to every
    object row (video, photo, text, shape, sound).

## Effects to build later (owner 2026-11-29: "write it down, build after the interface is ready")
From competitors (inspiration only, our own implementation, previews on cube/star/ball):
- Node Video style: blend modes, layer styles (stroke, shadow, glow), motion blur, lens flare, fractal noise,
  time remap / slow motion, chroma key, particles (snow, rain, embers/sparks), 8-bit stylize, Minimax blur,
  audio visualisation layers.
- Alight Motion browser categories: Цвет и свет, Рисунок и край, Размытие, Искажение/Деформация, Процедурные, 3D,
  Перемещение/Изменение, Повтор, Виньетка/Маска/Ключ, Прозрачность/Видимость, Текст, Прочие.
- After Effects plugin ideas: Twixtor-like slow motion (frame blend -> optical flow -> RIFE), Deep Glow-like glow,
  Saber-like energy lines.
- Our differentiators (owner agreed direction): smooth on weak phones, Alight-Motion power with VN clarity,
  free preset files via Telegram, "Колдовать" (eye glow + object tracking + magic), Russian-first for anime editors,
  basic features like slow motion never behind a paywall.

## Owner's screen recording 2026-11-29 (XRecorder, 13 min, Eframe 0.17.0 next to Alight Motion)
Fixed in 0.18.0: default name "Проект N" (not "Эдит N"); format row fades at the sides; preview like Alight (flat navy
around the frame, no grid/dashed border, thin flat transport icons, plain play); no "Нажми +" hint; gear instead of the
1080p chip opens the project window (format/resolution/fps/background live); Медиа = 2 rows swiped sideways, all files load
while scrolling; Звук = all music; big keyframe diamonds on the row, drag along time, tap = jump; red motion path of the
position; bigger trim grab area and ♦ buttons; "Кривые" tool = dialog "Нужны ключевые кадры" or the curve view of the
transform screen (old panel with how-to text and preset strip no longer opens).
Still open from the video: Настроить like CapCut (item 11), filters look poor, interface overloaded, every object on its
own row (item 6).
