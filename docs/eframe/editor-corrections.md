# Eframe editor: owner's corrections from Alight Motion screenshots (2026-11-28)

Status: collected one by one, not built yet. Owner explains, then we design and build.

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
