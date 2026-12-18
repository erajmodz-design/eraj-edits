# ИИ отложен «на потом» (owner 2026-12-18: «убери, но оставь для пока, мы их вернём»)

Зачем убрано: «Приложение» на телефоне весило 163 МБ. Причина — ИИ внутри APK: две модели (~88 МБ) + ONNX Runtime.
Код не удалён, весь лежит здесь. В приложении на месте ИИ-файлов стоят заглушки с теми же именами функций,
флаг `AI_ENABLED = false` (экспорт из `www/js/segment.js`).

## Что здесь лежит
| Файл здесь | Куда вернуть | Что это |
|---|---|---|
| `www-js/segment.js` | `apps/eraj/www/js/segment.js` (заменить заглушку) | «Вырезать героя» (ISNet) + «Тап по герою» (MobileSAM), маски, кэш |
| `www-js/autosubs.js` | `apps/eraj/www/js/autosubs.js` (заменить заглушку) | Автосубтитры: Whisper через transformers.js |
| `www-lib/transformers.min.js`, `.LICENSE`, `README.txt` | `apps/eraj/www/lib/` | движок для Whisper (0,6 МБ в коде) |
| `android/SegmentPlugin.java` | `apps/eraj/android/app/src/main/java/com/erajeditz/eraj/` | нативный плагин: ONNX Runtime на телефоне |
| `scripts/make_cut_model.py` | `apps/eraj/scripts/` | собирает модели `isnet_q8.onnx` (44 МБ), `sam_enc.onnx` (28 МБ), `sam_dec.onnx` (16 МБ) в `android/app/src/main/assets/models/` (в git не кладутся, `*.onnx` в .gitignore) |

## Сколько весило (из кода и заметок, не из замера APK)
- Модели в APK: ISNet 44 МБ + MobileSAM 28 + 16 МБ = ~88 МБ (в gradle стоял `noCompress 'onnx'`, то есть без сжатия).
- ONNX Runtime Android 1.22.0: нативные библиотеки для arm64-v8a и armeabi-v7a (размер не мерили).
- Whisper-base ~77 МБ: в APK НЕ входит, качается при первом запуске и лежит в данных приложения.
- В памяти «Вырезать героя» держал ~150 МБ при работе.

## Как вернуть (по шагам)
1. Скопировать файлы по таблице выше (заглушки `segment.js` и `autosubs.js` заменяются настоящими).
2. `android/app/build.gradle`: добавить `implementation "com.microsoft.onnxruntime:onnxruntime-android:1.22.0"` и в `aaptOptions` строку `noCompress 'onnx'`.
3. `MainActivity.java`: вернуть `registerPlugin(SegmentPlugin.class);` рядом с GalleryPlugin и ProxyPlugin.
4. `bop.js`: вернуть `["ai", "ИИ"]` в `BOP_SHAPES`.
5. Модели: `pip install onnx onnxruntime huggingface_hub && python3 scripts/make_cut_model.py`.
6. Включить флаг: в настоящем `segment.js` есть своя логика, поэтому добавить в него `export const AI_ENABLED = true;` (и в `autosubs.js` тоже).
   Все скрытые места в `editor.js` смотрят на `AI_ENABLED`: плитки «Удалить фон» и «Автосубтитры», окна `openCutWin`, `openSubsWin`,
   `openSubsStart`, кнопки зон в «Колдовать» (Тап/Клетки/Перо/Весь герой).
7. Прогнать на телефоне и только потом собирать APK (с разрешения владельца).

## Что в приложении выключено сейчас
- «Удалить фон» (Вырезать героя, Тап по герою): плитка «скоро».
- «Автосубтитры»: плитки «скоро», карточка «Субтитры» на главной даёт тост.
- «Колдовать» на видео и фото: остаётся только «Весь кадр»; на тексте, фигурах и 3D работает как раньше.
  Зоны по глазам и герою, Клетки и Перо на видео вели зону через MobileSAM, поэтому тоже ждут ИИ.
- Вайб: форма зоны «ИИ» убрана (Овал, Квадрат, Звезда, Сердце, Перо остались).
- Старые проекты: уже сделанные вырезы героя и зоны свечения просто не рисуются, данные не стираются.

## Идеи полегче, когда вернёмся
- Модели скачивать при первом использовании (как Whisper), а не класть в APK: APK остаётся лёгким.
- Нейросети по плану идут в самом конце (решение владельца 2026-12-01).
