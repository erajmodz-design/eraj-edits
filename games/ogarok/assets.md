# Модели, анимации, звук: откуда и как

## Кто что делает
| Что | Откуда |
|---|---|
| Норман, жители, боссы, статуи (форма + текстура) | концепт в ChatGPT/Gemini → **Tripo** Image to 3D (Pro: $10 первый месяц, потом $20; отключить автопродление) |
| Человеческие анимации (бег, удары, кувырок, смерть) | скелет из Tripo + **Mixamo** (бесплатно; удобнее в «версии для ПК» браузера, формат FBX) |
| Монстры, тени, Уголёк, эффекты боссов, аура | код (процедурная анимация, шейдеры, частицы) |
| Камни, деревья, текстуры, небо | Poly Haven, ambientCG (CC0), Quaternius, Kenney (CC0) |
| Звуки / музыка | Freesound (CC0/CC BY), Pixabay Music |
| Концепт-арты, обложки | Intangible Studio (проект «Огарок — Каменный Городок»), рендеры за кредиты |

Скачивает владелец (сеть среды режет многие сайты), присылает файл в чат или в Google Диск.
Rodin (hyper3d.ai) на бесплатном тарифе не даёт скачать. Hugging Face Spaces из среды недоступны.

## Сжатие тяжёлых моделей Tripo
Tripo после раскраски отдаёт HD-сетку (~2 млн треугольников, 61 МБ). `tools/bake_lowpoly.py in.glb out.glb 30000 1024`
упрощает форму до 30 тыс., делает новую развёртку и запекает цвет: Скульптор 61 МБ → 2 МБ, цвета как в Tripo.
Нужны `pip install fast-simplification xatlas trimesh scipy pillow`. Файл с Google Диска скачивается по
`https://drive.usercontent.google.com/download?id=<id>&export=download&confirm=t`.

## Требования к файлам
- Формат GLB (или FBX для Mixamo), анимации внутри файла, текстуры встроены.
- До ~20–30 тыс. полигонов на персонажа: перед экспортом в Tripo искать Retopology / Low Poly / Face limit.
- Персонажи в A-pose (руки чуть опущены), белый фон, вид спереди + сзади.
- В Tripo — Image to 3D, не Text to 3D (по тексту выходит чиби).

## Запрос: Норман (аниме-3D, взрослый)
К картинке-примеру стиля приложить:
```
Use this image ONLY as a style reference (rendering, shading, face proportions). Create a NEW original character, not this one.

Character design sheet, full body, front view and back view, A-pose, plain white background.
Style: anime 3D game character, cel-shaded, clean colors, sharp elegant features, like a premium anime action game.

ADULT man, 25 years old, tall, realistic adult proportions (8 heads tall), NOT chibi, NOT a child, small head, long legs, lean athletic body, broad shoulders.
Face: slim mature handsome face, sharp jawline, narrow confident anime eyes with long lashes, vivid emerald green eyes, playful smirk.
Hair: fluffy spiky golden blonde hair swept upward, strands over the forehead.
Outfit: black and dark grey knee-length cultivator robe with silver embroidery, high collar, black belt with jade pendant, wrapped forearms, fitted black trousers, tall black boots, long white scarf.
```

## Запрос: Морнакс, фаза 1
```
Character design sheet, full body, front view, A-pose, plain white background.
Style: anime 3D game boss, cel-shaded, sharp dramatic silhouette, dark fantasy shonen anime demon.

Demon king, very tall and thin, unnaturally long arms and clawed fingers, pale grey skin with black cracks like broken porcelain, two large curved horns (one broken), long black hair, cloak made of torn black angel wings, black sclera with blood-red pupils, unnaturally wide grin with small sharp teeth, black flame wisps around his shoulders.
Elegant, calm and terrifying. Original character.
```

## Запрос: Скульптор (босс Главы 1)
См. ответ в чате от 2026-11-20; основной вариант:
```
Character design sheet, full body, front view and back view, A-pose, plain white background.
Style: anime 3D game boss, cel-shaded, sharp dramatic silhouette, dark fantasy shonen anime demon. Original character.

Demon general "the Sculptor": tall, hunched, about 2.5 m, gaunt body made of cracked white marble with black veins, joints of dark stone.
Head: smooth marble mask-like face with an unnaturally wide stitched grin, three red eyes in a vertical line on the forehead, two short curved horns like broken chisels.
Hands: very long fingers ending in chisel and needle blades, one hand holding a sculptor's mallet made of bone.
Clothes: torn dusty sculptor's apron and grey robe covered in stone dust, belt with hanging small stone heads of victims.
Small cracks glowing faint red across the chest. Creepy, artistic, elegant.
```
