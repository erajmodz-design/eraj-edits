# СТАРТ СЛЕДУЮЩЕГО ЧАТА (записано 2026-12-04, владелец: «готовь всё к новому чату»)

- **2026-12-05 (7): APK 0.21.25 (vc96) СОБРАН И ОТПРАВЛЕН: пункты 1 (Шлейф: Длина/Шаг + шаблон Спидфорс в Колдовать; молний по контуру ещё нет), 2 (галерея: повтор вместо кэша пустого списка, чистое состояние нового проекта; на телефоне не проверено), 3 (Настройки + js/docs.js: Конфиденциальность/Условия/Разрешения/Лицензии) СДЕЛАНЫ. Дальше пункт 5 (Колдовать).**
- **2026-12-05 (6): APK 0.21.24 (vc95) СОБРАН И ОТПРАВЛЕН. СПИСОК ВЛАДЕЛЬЦА (2026-12-05 днём, делать по порядку, «навести порядок во всём»):**
  1) «Шлейф» (по рилсу instagram DdhaYheOFQe: бегун, синий неоновый trail): вырезанный герой оставляет 4-8 прошлых копий
     (эхо по ВРЕМЕНИ, не наше «Эхо» от центра), копии тают, цвет, свечение; + молнии по контуру героя. Владелец: «сначала шлейф».
  2) БАГ: новый проект -> добавить видео: список галереи ограничен «как раньше», ничего не добавить; помогает только перезапуск.
  3) Настройки: порядок, только то, что реально работает; + Политика конфиденциальности, условия и т.п.
  4) Личный кабинет — спросил, можно ли сейчас или на сервере (ответ: аккаунт/вход = сервер Firebase, без сервера только локальный профиль).
  5) Колдовать: бардак -> понятная структура, ПОИСК, больше эффектов; лучи ПРЯМЫЕ (сейчас только по бокам <>); ИИ-авто: найти
     глаза, обвести персонажа, одежду и т.д.
  6) Чёрный фон перед запуском плеера — убрать.
  7) Главная, 3 кнопки: Обрезка = авто-нарезка видео по биту или без; Субтитры = только раздел автосубтитров; 3D = 3D-моделирование.
  8) Голова: работает; поменять значок и название; метки бита неудобные; несколько слоёв сразу; квадраты/рамки как в других
     разделах; разделение частей тела.
  9) Шаблоны — пусто: заполнить/объяснить; Медиа — зачем он (объяснить/переделать); переход между вкладками как в Telegram.
  10) ДИЗАЙН: «везде одинаковое золото раздражает» -> новый дизайн и значки (пример: кнопка Эффекты = 4 цветных листа, мячики в
      экране эффектов непонятны). Сначала спросить/показать варианты (brainstorm), не менять молча.
- **2026-12-05 (5): после 0.21.23 в коде (APK 0.21.24 vc95 НЕ собран, ждёт «да»):** настройки как в Alight у 22 эффектов
  + Плитка как в Alight (Обрезать/Офсет/Отражение/Офсет по вертикали/Поворот, плитки по рамке слоя: uniforms box/brot, fxBox в
  keyframes.js); баг ключей (видео владельца): при отпускании перетащенного ключа код падал (m не определён в end() setupKeyDrag)
  -> ключ не сохранял новое время, возвращался после выхода, ◆+ удалял старый вместо нового. Исправлено (eba72f1), звезда при
  перетаскивании оставляет пустую ЗВЕЗДУ, на линейке тоже звезда. Подписка владельца кончается 5 дек ~15:00 (отменена в Google Play).
- **2026-12-05 (4): APK 0.21.22 (vc93) СОБРАН И ОТПРАВЛЕН. Дальше в коде: TWIXTOR + ГОЛОВА, APK 0.21.23 (vc94) СОБРАН И ОТПРАВЛЕН, ждём тест на телефоне.**
  Twixtor (js/twixtor.js, плитка на видео): item.twx {on, mode flow|blend, sf = к/с исходника через mediabunny
  computePacketStats}. Окно 8 кадров исходника (twxWindow), аниме: от первого кадра этого рисунка до первого кадра следующего
  (повторы пропускаются, сглаживает и на скорости ×1). Дорисовка = поток в обе стороны (flowField из flowblur.js, теперь export,
  + карта доверия conf: плохой блок = простое растворение) и WebGL-сдвиг пикселей; Смешивание = растворение. Видно на паузе
  (velFrames) и в экспорте (twxStream: кадры по порядку, кэш по номеру); во время проигрывания — обычные кадры плеера.
  Скорость меняется кнопкой в окне (открывает Скорость). Голова (js/bop.js, плитка на фото/видео): item.bop {x,y шея, r голова,
  kind nod|tilt|both, amt°, body, every 1|2}; биты = метки «Биты» на музыке (нет — 120 BPM); один GL-проход сгибает картинку
  вокруг шеи (мягкий круг головы, тело стоит), работает и при проигрывании, и в экспорте; в окне на паузе голова качается сама
  (демо), точку на шею тянут пальцем (#bop-ov). Минус 2D: фон рядом с головой тоже слегка гнётся (без вырезания).
- **2026-12-05 (3): недоделки + схема + АВТОСУБТИТРЫ в коде, APK 0.21.22 (vc93) не собран (ждём «да»).** Недоделки: GL-стык
  при скрабе = кадр из окна (trSnap) или свой кадр, не чёрный; «Мои» эффекты хранят ключи (myKeysClean); «Мои» файлом .eframe
  (shareMine/openMineFile: Share/скачать, открыть через выбор файла, строгая проверка, kind "eframe-mine"); «Символ» и числа
  Перемещения = inputBar() над клавиатурой. Схема на ЛЮБОМ стыке: tr.sch {st,mid,en} (transitions.js TRS_*, K_ST/K_EN длина половин,
  K_MID сила блюра), три кнопки-переключателя в окне перехода. Автосубтитры: js/autosubs.js + lib/transformers.min.js
  (transformers.js 4.3.2, Apache-2.0, закоммичен: www/vendor git-ignored), модель onnx-community/whisper-base_timestamped q8 ~77 МБ
  и движок ORT-web (jsdelivr) качаются при первом запуске и кэшируются; окно на видео/звуке: язык Рус/Eng/日本語/Авто, По слову /
  2-4 / Фразы, текстовые слои в одну строку (subs:1). Тест здесь: www/dev/ort (git-ignored) + window.__EF_ORT; English jfk 11 с = 11 с.
  Русский не проверен (нет русской записи) — проверить на телефоне; скорость на Redmi неизвестна.

- **2026-12-05 (после 0.21.21): весь его список СДЕЛАН в коде, APK 0.21.22 (vc93) ещё НЕ собран (ждём его «да»).** Проверено в браузере:
  1) сетки: 16 раскладок в «Сетка» (косые, треугольники, круги: GRID_LAYS cells {poly}/{o}), эффект «Сетка» (effects.js gridfx),
  формы рамки в Колдовать (MG_SHAPES, shapePoly: не-квадрат = зона-перо); 2) ввод текста над клавиатурой (#tbar, textBar() в editor.js:
  живое превью, Enter = строка, ✕ без следа, чипы Стиль/Цвет/Анимация/АА); 3) Колдовать на тексте/фигурах/3D/рисунках (mg.obj: зона =
  альфа объекта, layers.js objPaint) + «Весь кадр» на видео/фото; 4) свой переход (transitions.js myTr/myClean, B.tr={id:"my",dur,c},
  вкладка «★ Мои», localStorage eframe.myTr) и «★ Мои» эффекты (••• → Сохранить, eframe.myFx, строгая проверка при чтении);
  5) 66 GL-переходов gl-transitions MIT (js/gltr-lib.js из scripts/gen_gltr.js, drawGl: последний кадр A + шейдер; вкладки 3D/Формы/
  Раскол/Искажение/Ретро, во «Все» их нет) — всего 127; анимации: вкладка «Исчезновение» (item.animOut, itemAnim в anim.js = любая
  анимация наоборот в конце), +18 появлений, +6 постоянных.
  ОСТАЛОСЬ/минусы: GL-переход при скрабе в середину без проигрывания = чёрный старый кадр; ключи эффектов в «Мои» не сохраняются;
  «Мои» нельзя пересылать файлом (.eframe) — предложить; поле «Символ» и числа = старые окна; тест на телефоне всего этого.

- **2026-12-05: APK 0.21.21 (vc92) СОБРАН и отправлен.** Колдовать: несколько рамок-клеток, Перо (палец или точки), тапы+рамки+перо
  в одной зоне (segment.js penMask), несколько свечений (item.magic + item.magics, keyframes magicList/magicPre), вкладка Шаблоны
  с живым превью на кадре (10 шаблонов), ключи на Сила/Размер/Заливка («mg.amt», «mg1.amt»…), «ts.*» и «cut.soft» тоже на ключах,
  Сброс везде с тостом и снимает ключи окна, Символ = обычная клавиатура. Текст: вкладки Шаблоны (плитки на кадре) / Свой / Шрифт /
  Форма, новый текст = classic. СХЕМА (владельцу понравилось): Старт/Середина/Конец в листе Кривых (applyKeyScheme: кривая отрезка +
  пик блюра в середине по движению) и вкладка «Схема» в Моушн-блюр + «★ Мои» блюр-шаблоны (localStorage eframe.myBlur).
  ДАЛЬШЕ по его списку (2026-12-05, по одному): 1) сетки — формы рамки в Колдовать (круг, овал, ромб, многоугольник), больше
  раскладок в «Сетка», сетка-эффект на видео; 2) удобный ввод текста/символа над клавиатурой (везде, превью видно); 3) свечение на
  любой объект (текст, фигуры, фото, всё видео); 4) свои переходы/эффекты → «Мои»; 5) больше анимаций текста. Переходы на стыке
  по схеме — спросить.

- **2026-12-04 ночь: APK 0.21.20 (vc91) СОБРАН и отправлен.** В нём: тап по герою (MobileSAM, ведёт по видео), Колдовать
  (зоны, Рамка с клетками, Весь герой, 6 типов свечения, Символ / «Зона = символ», 5 пресетов глаз) и НОВОЕ — текст:
  18 готовых стилей (TEXT_STYLES в layers.js, движок paintSpec: заливка/градиент, обводка, внешняя обводка, тень, свечение, 3D, RGB),
  «Свой» стиль (окно «Стиль текста» с вкладками Стиль / Шрифт / Форма; в «Свой»: Заливка, Градиент, Обводка, Тень, Свечение, 3D —
  цвет + ползунок; «Сохранить как пресет» → localStorage eframe.textPresets, ★ в ряду стилей, имена экранируются), 15 новых шрифтов
  (@fontsource, OFL, www/fonts), анимации текста по группам Появление / Буквы / Слова / Эдит / Постоянные (anim.js ANIMS g/dur,
  TEXT_LOOPS + loopState, layer.tloop). Проверено в браузере (Playwright), на телефоне — ждём тест владельца.

- **2026-12-04: «Вырезать героя» (ИИ) — в коде, APK 0.21.19 vc90 СОБРАН и отправлен, ждём тест на телефоне.** Тайл в ряду видео/фото. Модель
  skytnt/anime-seg ISNet (Apache-2.0), int8 44 МБ, `apps/eraj/scripts/make_cut_model.py` кладёт её в
  `android/app/src/main/assets/models/isnet_q8.onnx` (git-ignored: перед сборкой запустить скрипт!). Нативно: `SegmentPlugin.java`
  (ONNX Runtime Android 1.22, 4 потока, вход 512, abiFilters arm64/armv7). JS: `www/js/segment.js` (кадры через trackrun
  fast/slowFrames, повторы кадров аниме пропускаются, маски PNG в IndexedDB «eframe-cut», layer.cut = {id,fps,s0,n,inv,soft,on}),
  layers.js режет картинку (applyCut), export.js ждёт маску (cutReady). Окно: 12/24/все к/с, прогресс+Стоп, Герой/Фон/Выкл,
  Мягкость края, «Текст за героем» (копия с вырезом наверх), Заново, Убрать. Тест в браузере: www/dev/ (ort-web + модель,
  git-ignored, УДАЛИТЬ перед `cap sync`, иначе попадёт в APK). Здесь 2 с видео = ~50 с (wasm 1 поток); на телефоне скорость неизвестна.
- **ПОСЛЕДНИЙ APK = 0.21.17 (vc88, 2026-12-05): хлысты по эдиту. До него 0.21.16 (vc87): экспорт/Отмена, переходы «Эдиты», буквы, По битам. Предыдущий 0.21.15 (vc86, 2026-12-04 ночь), ветка `claude/eframe-continuation-s5lop0`, отправлен, ждём тест.** В нём всё ниже до 0.21.14: биты (следы, подгонка, авто-нарезка), частицы, панели, текст по кругу, компактный «Стиль текста», 6 переходов, текст из размытия / эхо-строки / отражение. Следующий APK = 0.21.18 (vc89).

## 2026-12-05 (2): браузер эффектов как в Alight + 72 новых эффекта (всего 113)
- Окно «Эффекты» → «＋ Добавить»: поиск, «Недавние» (localStorage eframe.efxRecent), карточки 9 разделов
  (Цвет и свет, Рисунок и край, Размытие, Искажение, Процедурные, Повтор и 3D, Движение, Маска и ключ, Прозрачность),
  в разделе список с одной строкой «что делает» (EFFECTS[id].d). «Эффекты» первая в ряду объекта, «Хромакей» = эффект ckey.
- Новые эффекты (effects.js, одна GLSL-проходка каждый): Молнии, Энергетический луч, Звёздное поле, Звезда, Вороной,
  Переливчатость, Хребты, Блочный шум, Сетка, Точки, Дым-облака, Градиент, Клетка, Полосы, Лучи, Искры; размытия
  (Гаусс, направленное, радиальное, вращение, тилт-шифт, боке, хром-зум, полосы увеличения/вращения, резкость);
  края (выделение, свечение краёв, свечение изнутри, сканер, электрические края, грубые края, линии контура,
  полутон-линии, CMYK, рельеф); цвет (яркость/контраст, экспозиция, температура, тени/света, сплошной цвет,
  цветной градиент, спектр, сияние светлых/тёмных, радиальная тень); искажения (сдвиг, полярные, стекло, соты,
  сжатие, сферизация); повторы (линейный, рассеяние, по кругу, планета, наклон 3D, отражение); прозрачность
  (мерцание, пульс, растворение, блоками, смягчение); ключи (хромакей, яркостный, маски овал/линия, радиальное
  вытеснение, подавление подложки, заливка позади); движение (колебание, свинг).
- Нет пока: текстовые (таймкод, счётчик), 3D-фигуры из Alight (у нас свои 3D-объекты), загиб страницы,
  карта смещения по другому слою, копировать фон (нужен кадр под слоем), повтор по пути.
- APK 0.21.19 НЕ собран: ждёт «да».


## 2026-12-05: переходы по разбору другого ИИ (владелец: «всё делай по его инструкции»)
- Хлысты: 4 кадра до стыка (0.4 ширины, t³) и 4 после (1-(1-t)³), смаз = сдвиг кадра × 0.5 (затвор 180°), зеркальные края.
- «Эдиты» (transitions.js): Циан-удар (stylefx mode 6), Контур-удар (mode 7, белые линии на чёрном), Растр-RGB, Ч/Б-зум,
  Радуга-строб (huesh через efxRender, L.fx), Белый силуэт (L.sil: альфа слоя белым, на полном видео = вспышка),
  Дымная шторка (L.smoke: FBM-поле 128², красные края), Овал (L.oval + bulge).
- Эффект «Огненное кольцо» (effects.js ring): вокруг круглого аватара, «Волна» > 0 = расходящиеся кольца.
- Код в ветке, APK 0.21.18 vc89 собран и отправлен 2026-12-05, ждём его тест.

- **2026-12-05 после 0.21.16 (в коде, в APK 0.21.17):** владелец по видео с телефона: «Хлысты абсолютно все не те». Причина: смаз до сдвига, максимум 14 % ширины, швы зеркальных копий, пружина. Теперь (drawTr, post): кадр сначала сдвигается с зеркалами в свой холст, потом смазывается на длину сдвига за кадр (до 63 % ширины, второй короткий проход убирает «копии»); хлысты по КАДРАМ: уход 0.7·0.5^(n-1), приход 0.7·0.3^n, без пружины. Касается всех переходов со сдвигом (Хлыст ←→↑↓, Смаз, Рывок, Хлыст в темноту, Рывок-провал и др.). Сверено с JJK 199-210.
- **2026-12-05 (в коде, тоже в APK 0.21.16):** владелец прислал 2 AMV (JJK «ZYPER», Клинок «GREAT AMV») и сказал: «ты видишь только 1-2 кадра перехода». Разобрал ВСЕ 30 кадров/с (scratchpad am/met.py: резкость+яркость по кадрам находит окна переходов). Вывод: стык = 4-6 кадров, уходящий кадр 1-2 кадра, новый встаёт за 3-4 без пружины, блюр на стыке нечитаемый. Новая группа «Эдиты» (transitions.js, по КАДРАМ: oF/o5/iF, своё ap = доля ухода): Удар-блюр, Белый взрыв, Инверт-рывок, Хлыст в темноту, Рывок-провал, Спин-блюр; сверены кадр в кадр с эдитом (экспорт + ffmpeg tile). Кап половинок перехода на коротком куске 35 %. Текст: анимации «Буквы вразброс» и «Мигание букв» (по буквам, lineOp в layers.js), кнопка «По битам» у текста (wordsToBeats: слово на каждую метку бита). Окно «Анимация» стало компактным (openMkWindow, ряд плиток).
- **После 0.21.15 (в коде, ждёт «да» на APK 0.21.16):** жалоба «мелкие куски с переходами лагают, экспорт висит на 0 %, Отмена вечно «Отменяю…»». Сделано: «Отмена» обрывает экспорт сразу (Promise.race), декодер куска закрывается с await до открытия следующего (на телефоне мало аппаратных декодеров), таймауты на кадр (12 с -> плеер телефона, 15 с -> понятная ошибка), на звук куска (8 с -> кусок тихий), на открытие видео (15 с); прогресс «Собираю звук…» по всем кускам. Переход на коротком куске берёт не больше четверти куска с каждой стороны (100 кусков по 0.12 с: кадров с переходом 360 -> 180). Проверено в Playwright (100 кусков, dissolve / bdissolve, отмена на 32 % закрывает окно за <1 с). Зависание на телефоне здесь не воспроизвести: ждём его тест.
- **2026-12-04 ночь (после 0.21.14, владелец: «нормально»; НЕ в APK, ждёт «да» на 0.21.15 vc86):** метки бита остаются на полоске музыки
  всегда (beatTicks в renderTimeline: выбранные режимом = жёлтые #e8c76a, остальные серые). В окне «Метки бита» новый ряд «Подогнать видео
  под биты» (BEAT_FIT): Обрезать (fitToBeats: куски строки встают подряд, каждый конец = ближайшая метка; куски, уходящие за музыку >0,5 с,
  не трогаются), Скоростью (то же, но скорость 0.25-4×, ключи растягиваются; куски с кривой скорости и картинки — обрезкой), Авто-нарезка
  (autoCutBeats: самое длинное видео → кусок на каждый промежуток меток, места равномерно по всему видео по порядку, новая строка,
  исходник удаляется). Проверено в браузере (scratchpad bt/t.js).
- **2026-12-04 ночь, без ИИ по референсу VID_20261203 (Gemini: ИИ нужен только для вырезки человека — 00:07 силуэт на Земле, 00:20 текст за
  персонажем = MobileSAM позже):** fxlayers.js: «Частицы» (formula of time, без состояния; пресеты Пыль/Космос/Искры/Гиперпрыжок/Снег/Пепел,
  12 ползунков, рисуются «lighter» спрайтами) и «Панели» (fx.mode v/h/grid + наклон; въезжают по очереди, «Разный кадр», фон за панелями =
  тот же кадр размыт+затемнён). Текст по кругу: l.arc (±градусы, 360 = круг) и l.arcSpin (°/с, только полный круг) в layers.js
  (drawArcText/paintGlyph), кнопки в «Стиль текста» (По кругу / Вращение). НЕ в APK. Нет ещё: 3D-планета, ключи на arc.
- **2026-12-04 ночь, референс разобран КАДР ЗА КАДРОМ сам (Gemini ошибся: это ролик CLIPS/RESULTS, переходы только в нижней половине,
  crop=322:178:19:378):** добавлены переходы Растворение, Размытое растворение (mix: снимок последнего кадра куска A по ключу стыка,
  snapPrev; при прыжке прямо в половину B снимка нет — B проявляется из темноты), Затемнение (0,8 с), Полоса (кадр из тонкой полоски),
  Лучи (белые полосы света), Блик-засвет (оранжевые пятна плывут); у перехода своё dur по умолчанию, длины 0,2–1,2 с. Текст: анимации
  «Из размытия» и «Наплыв» (st.blur), в «Стиль текста» → Добавить: Отражение (l.refl), Эхо-строки (l.echo3). «Стиль текста» = компактное
  окно (openMkWindow). Осталось из референса: панели с РАЗНЫМИ клипами, текст за персонажем (ИИ).
- **2026-12-04 поздно (владелец: «собрать апк и записать в новый чат»): ПОСЛЕДНИЙ APK = 0.21.14 (vc85), отправлен, ждём тест на телефоне.**
  Ветка `claude/eframe-continuation-08e5dj`. Следующий APK = 0.21.15 (vc86), собирать только после «да».
  В 0.21.13 (vc84): эффекты (effects.js, 39 + «Жидкость»), метки бита (beats.js), переход «Жидкость» (Audi-рил DZck3eAIkFV, расплав хрома), один плеер на цепочку кусков.
  В 0.21.14 по жалобам владельца («видео стоит перед переходом, лаги, паузы, музыка обрывается/играет заново, запись экрана — ошибка ТОЛЬКО в Eframe, кнопки стыков большие»):
  1) превью перехода останавливается по ЛИНИИ (playStopAt), а не по таймеру 1,4 с (телефону нужно до 0,9 с на старт плеера);
  2) tick в try/catch: ошибка кадра не останавливает проигрывание, тост «Ошибка кадра: …»;
  3) часы ведёт МУЗЫКА (videoMaster: сначала audio), видео догоняет скоростью ±25 % (без перемотки), перемотка только при >0,6 с;
  4) startLag: приложение замеряет, сколько телефон стартует плеер, pre-roll начинается раньше на это время; пока плеер стартует (starting) — не перематывать;
  5) startHold: после ▶ линия и музыка ждут, пока видео тронется (≤1,5 с);
  6) плееры дальше 2 с от линии отпускают аппаратный кодек (гипотеза: из-за этого падала запись экрана) + скрытый плеер mbframes отпускается через 5 с;
  7) «Ко всем стыкам» не трогает звук; метки стыков 14/18 px с большой зоной нажатия.
  ОТЧЁТ: зажать ▶ 0,7 с → копируется отчёт последнего проигрывания (кадры p50/p95/макс, паузы >120 мс, «видео перемотка», «застряло», «старт плеера N мс», ошибки). ПЕРВЫМ ДЕЛОМ попросить у владельца этот отчёт, если лаги остались, и чинить по цифрам.
  Тесты (scratchpad, пропадут): music_d.js = 8 кусков + музыка, переходы на всех стыках, имитация медленного старта 0,9 с + CPU x4; метрика «картинка отстаёт»: было 0,51 с → 0,12 с (переставленные куски), 0,08 (подряд); музыка 0 перемоток. window.__ef = хук для тестов (t, плееры, слои).
  Не сделано: переставленные куски — заминка ~0,2 с на одном стыке (была и раньше). Идеи из референсов в очереди: Колдовать (глаза), текст на трекере, вырезка человека, неоновый след.
- 2026-12-04 вечер (НЕ в APK, ждёт «да» на 0.21.13 вместе с эффектами и фиксом стыков): МЕТКИ БИТА по одобренному макету. `www/js/beats.js`: detectBeats (поток энергии низ ~150 Гц + весь звук, порог среднее+0.9σ за ±0.75 с, ≥0.18 с, точность ±2 мс на тест-бите 120 BPM; фонк 25 с = 72 метки), режимы Все/Через один/Сильные/Каждый 4-й, l.beats = {list:[[srcTime,сила]], mode} на строке музыки (время источника). Окно «Метки бита» = инструмент «Биты» у музыки: Найти биты, Тап в ритм (играет, большая красная кнопка «Тап!»), чёрточки на строке музыки, точки на линейке (песочные/серые, тап убирает в открытом окне), плитки Вспышка/Зум-удар/Тряска/Эффект = полоска fx kind "beat" (окно «Биты»: Сила, Кадров, Цвет, Выбрать эффект), Склейки = режет видео/картинки по меткам в той же строке. Куски прилипают к меткам при перетаскивании. Экспорт проверен (вспышка ровно на кадре метки).
- 2026-12-04, скрин владельца на 0.21.12: с переходами на всех стыках проигрывание вставало на первом стыке, музыка заикалась, запись экрана выдавала ошибку. Причина (вероятно): каждый кусок после разреза открывал СВОЙ <video> того же файла + пре-ролл = 2-3+ декодера; телефону их не хватает, один плеер «играет», но время стоит, а часы шли за ним (videoMaster) = стоп навсегда. Фикс (в коде, не в APK): куски одного видео без разрыва (chainPrev/chainHasPlayer/handOverPlayers в editor.js) передают друг другу ОДИН плеер — тест 8 кусков: 1 плеер вместо 5, 1 перемотка; при прыжке назад кусок берёт свободный плеер того же файла; stalled(): плеер, чьё время не двигается 0,3 с (при старте 1,5 с), больше не держит часы.
- 2026-12-04 (после 0.21.12, НЕ в APK, ждёт «да» на 0.21.13 vc84): ЭФФЕКТЫ КАК В ALIGHT MOTION. `www/js/effects.js` = один WebGL-движок, 39 эффектов в 4 группах (Искажение / Свет и цвет / Стиль / Движение), стопка `item.efx=[{uid,id,on,p}]`, ключи `e.<uid>.<k>` (звезда тоже). Два пути (владелец: «оба»): инструмент «Эффекты» у клипа/слоя → окно стопки (‹ каталог справа, настройки справа, свайп с края назад, перетаскивание порядка, глаз, ••• копировать/вставить/ко всем) и «+» → Эффекты → плитка = полоска-эффект `{type:"fx",fx:{kind:"efx"},efx:[...]}` на всё, что под ней. Плитки = красный шар на сетке, короткие подписи EFX_SHORT. Экспорт проверен (efx_exp.mp4), 2-3 мс на эффект headless. Риск: drawImage GL→2D ~7 мс на телефоне.
- 2026-12-04, запись владельца XRecorder_20261204_01 (7,6 с, разбор всех 224 кадров): после ▶ 0,86 с чёрного; после каждого стыка новый кусок стоял 0,3/0,41/0,58 с; на блюр-переходе ~10 кадр/с. Исправлено в коде: startVid() держит последний кадр, пока видео не дало первый новый; следующий кусок за 0,6 с до стыка уже играет (без звука) с нужного кадра. Ждёт проверки на телефоне в 0.21.12.
- 2026-12-04 (после 0.21.11): лаг на стыке с переходом исправлен в коде (не в APK): шейдер и первый GL→2D перенос прогреваются заранее (bfxWarm при открытии и на ▶), при игре копия кадра в половину размера. Замер: было 33–133 мс застрявший кадр, стало ≤16,8 мс. Ждёт «да» на APK 0.21.12.


## APK 0.21.11 (vc82, 2026-12-04, отправлен, ждём тест): ЭФФЕКТ-СЛОИ + ПЕРЕХОДЫ
- Отчёт по Blurrr и старые уроки: `docs/eframe/blurrr-report.md`, `docs/eframe/tutorials/`. Порядок владельца: эффект-полоска + Шейк (сделано) → переходы (сделано) → нули и группы → альфа-маска (круг на лицо, растворение) → дорисовка кадров (сначала тест Redmi).
- `www/js/fxlayers.js`: слой type "fx" (l.fx = {kind, preset, params}), ключи "fx.<p>". «+» → вкладка Эффекты. Шейк (10 шаблонов, 3 главных + «Ещё» 8), Свечение, RGB-сдвиг, Зум-блюр, Вихрь, Эхо; окно openFxWin, «Другой эффект» = openFxSwap. Действует на всё нарисованное ПОД полоской (editor draw + export).
- `www/js/transitions.js`: 28 переходов на стыке, B.tr = {id, dur}; половинки (A уходит, B приходит, ease x³), смаз через blurfx; окно openTrWin (тап по метке стыка), плитки из двух кадров, «Ко всем стыкам». Нет растворения и настоящего круга на лицо (нужна альфа-маска).
- Риск: «Свечение» = CSS blur фильтр, может тормозить на Redmi.

## APK 0.21.10 (vc81, 2026-12-04, отправлен, ждём тест): БЛЮР-ЭФФЕКТЫ + магнит + •••
- Новый `www/js/blurfx.js`: GPU-блюр, который НЕ зависит от движения: Направленный / Зум / Вращение / Размытие / RGB-сдвиг; сила = ключи `bfx.amt` с кривыми.
- Окно Моушн-блюр: вкладки «Шаблоны» (26 шаблонов, плитка = твой кадр + кривая, длина 0,25-1,5 с, ключи ставятся от линии) / «Эффект» (Вид, Сила, Угол, Центр — тап по картинке, RGB, Кривая: график по всему клипу + готовые кривые/Ступени/Случайно/Упругость) / «По движению» (старый смаз, теперь 180° и 12 по умолчанию, не включается сам).
- Экспорт проверен: резкость кадра 6.5 → 2.9 с Зумом 80.
- На ходу эффект в половину размера и 8 сэмплов; headless полный 1280 = 87 мс (SwiftShader), на телефоне проверить.
- Магнит = переключатель (project.magnet): вкл = разрез оставляет куски в одной строке (lane, как CapCut) и собирает разбросанные; выкл = новая строка (Alight). Мягкий песочный свет; звезда-ключ спокойнее (#d8bd8a).
- ••• у галочки в окнах Фильтры/Настроить/Маска/Моушн-блюр/Затемнение/Граница/Отразить/Громкость: Копировать / Вставить / Применить ко всем (SEC в editor.js). Нет в Анимации и Наложении (спросил владельца).
- В том же APK: pre-roll на разрезах и диалог ошибки прокси (ждём его скрин).
- ШАГ 0, ОБЯЗАТЕЛЬНО (в чате 2026-12-04 я начал со старого main 0.20.9 и заново сделал уже готовую маску — владелец разозлился):
  `git fetch origin` → `git branch -r --sort=-committerdate | head` → взять САМУЮ СВЕЖУЮ ветку Eframe
  (сейчас `claude/eframe-continuation-08e5dj`, если нет новее) → `git checkout -B <ветка сессии> origin/<эта ветка>` →
  проверить VERSION в apps/eraj/www/js/app.js = последнему APK ниже. Никогда не начинать работу с main.
- Последний APK: **0.21.9 (versionCode 80, 2026-12-04)**. В 0.21.9: ЛЁГКАЯ КОПИЯ (прокси) — `ProxyPlugin.java` (Media3
  Transformer 1.8.0: 540p, H.264, ключевой кадр 0.5 с, звук сохранён), файл в filesDir/proxy/<mediaId>.mp4, карта mediaId→URL в
  localStorage `eframe.proxy` (media.js proxyOf/setProxy/editMedia). Делается сам для видео ≥20 с при открытии проекта и после
  добавления (ensureProxies в editor.js, плашка «Лёгкая копия N%» на картинке), исходник ищется в галерее по имени+размеру.
  Превью, захват, блюр на паузе берут копию; ЭКСПОРТ, реверс — оригинал (getMedia). Нативная часть на телефоне НЕ проверена.
  Причина (его Gojo.mp4 с Drive): H.264 High 1080p, 10 мин, ключевой кадр в среднем раз в 2.4 с, макс 9.9 с → каждая перемотка
  декодирует до 300 кадров. Также в 0.21.9: блюр в ЭКСПОРТЕ был нулевым на запасном пути (плеер = одна картинка, окно из 4 кадров
  держало один кадр + сдвиг на 3 кадра) — export.js elementStream копирует кадры в кольцо; блюр на паузе через плеер (mbframes).
  Если копия не получится — тост с причиной, для этого видео больше не пробует (eframe.proxy[id].failed). Подпись: signing/eraj-debug.keystore (SHA-256 239803dd...).
  Сборка: поднять VERSION (www/js/app.js, android/app/build.gradle, package.json) → скопировать ключ в ~/.android/debug.keystore →
  `npx cap sync android` → `cd android && ./gradlew assembleDebug --no-daemon --max-workers=1`. Если www/vendor пустой: `npm install && node scripts/copy-vendor.mjs`.
- Что в 0.21.6–0.21.7: Захват объекта (см. раздел ниже), кривые скорости как в CapCut (готовые + своя, белая линия, +/− точка),
  звезда на экране «Скорость», блюр-пресеты (0.21.5). 0.21.7 = захват читает кадры через плеер, если WebCodecs не декодирует
  видео (на телефоне владельца 0.21.6 показал «Не получилось прочитать кадры» на 10-минутном аниме-видео; причина не доказана —
  в 0.21.7 тост пишет её текстом: попросить скрин, если снова).
- В 0.21.8: лаги (владелец: «много лагов» в кривых скорости, захват лагает в начале) — кривая
  обновляется раз в кадр экрана (rAF), захват считается в отдельном потоке `www/js/trackworker.js` (запасной путь — на странице),
  перемотка превью при захвате раз в 0.35 с, назад максимум 10 с (кадры 1-байтным серым), фото фильтров. И ЛЁГКИЙ МОУШН-БЛЮР ПРИ ИГРЕ (владелец по статье про мобильный блюр:
  «непонятно, что создаёт блюр»): flowLive в flowblur.js — движение от прошлого показанного кадра (быстрый поиск шагом 2),
  половинный размер, 6 выборок с шумом, неподвижное резкое (alpha по длине смаза); на паузе полный, экспорт полный.
  Окно: «Стрелки» включены при первом открытии (рисуются в 4× длиннее, без точек), палец на картинке = кадр без блюра.
  Если на телефоне лагает при игре — уменьшить размер ещё вдвое (renderGL lite: w/4). Следующий APK = 0.21.9.
- ЖДЁМ от владельца проверку на телефоне: лёгкий блюр при игре (лагает?), захват на его аниме (работает ли, скорость, рука закрывает), кривые скорости,
  старое: блюр «Видео», реверс, LUT .cube, Сетка.
- Фото для превью фильтров (www/img/fx: winter, neon, football, lake, 360 px) владелец прислал 2026-12-04, они в git (`git add -f`, *.jpg игнорируется). Вошли в APK 0.21.8.
- ДАЛЬШЕ по порядку владельца: ЭКРАН ЭФФЕКТОВ — Шейк → Свечение/RGB-сдвиг → метки бита → переходы → Колдовать.
  Потом (владелец «MobileSAM его, но не сейчас»): MobileSAM тап → маска. Референс-ролики владельца — раздел REFERENCE REELS ниже.
- Правила: сначала короткие вопросы (AskUserQuestion), картинка, APK только по «да»; окна без пустот; строка объекта с ключами видна над окном.

# СТАРЫЙ СТАРТ (2026-12-03 ночью)
- Последний APK: **0.21.5 (versionCode 76, 2026-12-04: компактное окно блюра, пресеты, порог, RGB, края; БЕЗ фото фильтров www/img/fx — их нет в git, попросить заново)**, ветка `claude/eframe-continuation-08e5dj`. Подпись: signing/eraj-debug.keystore (SHA-256 239803dd...).
  Сборка: поднять VERSION (www/js/app.js, android/app/build.gradle, package.json) → `npx cap sync android` → `cd android && ./gradlew assembleDebug --no-daemon --max-workers=1`.
  Если www/vendor пустой: `npm install && node scripts/copy-vendor.mjs`.
- Ждём от владельца проверку на телефоне:
  1) Моушн-блюр v2 «Видео» на его аниме (Годжо): нет ли двоения/мерцания, хватает ли смаза (ручки: Точность → Макс. смаз, Детали).
     Известно: в тесте 1 кадр из 6 вышел без смаза; стрелки мелкие; кисть одного размера; скорость экспорта с «Видео» не мерили.
  2) Реверс на его видео: работает ли запасной путь через плеер после «Decoding error» (в тесте 6 с → 14 с).
  3) LUT: видит ли проводник Android файл .cube в «Загрузить .cube».
  4) Сетка компактная.
- Его видео в «Проект 42» повёрнуто на 90° самим файлом — не баг.
- Что дальше (я предложил, владелец не возражал): Шейк → Свечение/RGB-сдвиг (начало экрана эффектов) → метки бита → переходы → Колдовать.
  Список того, что есть у конкурентов и нет у нас, — в чате 2026-12-03 («Что ещё есть у конкурентов»): шейк, стек эффектов, переходы,
  метки бита, анимация текста по буквам, группы, привязка слоёв, камера, контур/градиент/trim path, экспорт GIF/PNG/проекта;
  нейросети (хромакей, фон, стабилизация, трекинг, Twixtor, автосубтитры) — в конце.
- Правила: сначала вопросы (AskUserQuestion) и картинка, APK только после «да»; коротко, по-русски, без лести.

## 2026-12-04 (in code, not built): Моушн-блюр from Google's review the owner forwarded
Presets row (Лёгкий / Кино 180° / Экшн / Удар RGB + «+ Свой» saved on the phone as numbers only, long press deletes),
Порог (slow motion stays sharp: keys mode px/frame, video mode per block), RGB-смаз (keys: channel split along the path;
video: in the shader), Края Тянуть/Отразить (video mode, Точность tab). Keys on Сила already existed (star).
NOTE: a session on 2026-12-04 first worked from stale main (0.20.9) and redid the mask; that duplicate is kept only in
history (merged with -s ours), the tree is 0.21.4 + this.

## ЗАХВАТ ОБЪЕКТА (built 2026-12-04, not in an APK yet)
Mock v2 approved (owner: presets + no empty space). Code: `www/js/track.js` (Shi-Tomasi points + pyramidal Lucas-Kanade with
forward-backward check + RANSAC similarity/homography; tested: synthetic perspective <1.2 px error over 40 frames, real guitar
clip 105 frames), `www/js/trackrun.js` (frames via mediabunny at 480 px, forward or back from the line, Стоп),
`keyframes.js` applyTrack (V.trk samples in picture parts per SOURCE second; L.pin = layer rides it: point = move/size/turn,
plane = drawn into the 4 corners (drawTransformed t.quad, mesh 10x10); mask.trk = the video's own mask rides it; trk.stab =
Стабилизация with zoom 1.1), `editor.js` openTrackWin / openPinWin (tile on video rows; on text/photo/shape = pin to a tracked
video). Browser test: 120 frames tracked, text pinned in the grid, mask follows, stab keeps the centre within ~1 % of the frame.
Occlusion (owner: «в аниме рука прикрывает»): partly covered = RANSAC drops the hand's points, no fresh points while the
fit is unclean; fully covered = the frame glides on with its last speed and 11x11 templates from the last good frame are
looked for (NCC) every frame, found again = the hidden frames are filled smoothly; gives up after 2.5 s. Tests: 11 frames
fully covered -> found 3 frames after the hand left, 1.2 px; half covered -> never lost; guitar clip with a fake hand 0.5 s -> all 120 frames.
LATER (owner 2026-12-04, «MobileSAM его, но не сейчас»): add MobileSAM (Apache 2.0, ~40 MB, downloaded on first use, not in
the APK) = tap an object -> mask; then maybe NanoTrack (~2 MB) for the tracker, MI-GAN (MIT) for erase/fill. Never AGPL (Ultralytics YOLO).
No neural net needed (owner asked). Next: owner's «собрать APK?», then the EFFECTS screen.

## REFERENCE REELS Eframe must be able to make (owner 2026-12-04, «запомни эти ролики, их тоже нужно добавить»)
1. instagram.com/reel/DfaIlIUufq4 (car meet, UFX): beat cuts, speed ramps, punch zooms with blur, whip moves, shake.
2. instagram.com/reel/DZpQ_T9tmRV (Lamborghini Temerario): speed ramps, white flashes, zoom blur, whip pans, wheel close-ups.
3. instagram.com/reel/DgPVAVlBo-D (10 sports effects): contrast motion overlay, hyperlapse merge, crowd masking (masks +
   exposure keys), stadium reveal wipe, court reveal (masks), masked frame build, logo match cut, colour flip frame by
   frame, logo replace (content-aware fill + 3D place), warp reveal (rotoscope + shake + bulge).
4. instagram.com/reel/DgZH_BWufyp (DaVinci: cherry-blossom world on a guitar fretboard): PLANAR TRACKING + corner pin +
   mask + texture.
Have now: speed curves, key zooms + motion blur, masks on keys, filters/LUT, flashes via shape+opacity keys, reverse.
Missing (my order of use): Шейк, zoom/radial blur + flash effect, beat marks, TRACKING (owner asked first, 2026-12-04),
bulge/warp, neural cut-out of a person, content-aware fill.
5-7 (owner 2026-12-04 evening, Demon Slayer AMVs, watched with Gemini):
5. instagram.com/reel/DcCpzLEuabp (Hashira + Akaza, 14 s): hard beat cuts, zoom-in, CRT glitch, outline glow, speed ramps, frame doubling.
6. instagram.com/reel/De94BWUyhH2 (Akaza, 25 s): red flashes, red→neon-blue colour swap on his technique, Twixtor-smooth,
   motion blur, camera shake, flash on every bass hit, fade to black.
7. instagram.com/reel/DLkKYq1SDdk (Infinity Castle trailer style, 23 s): SHAPE-MASK TRANSITIONS (fire circle, slash,
   screen tear), glowing eyes/blades, animated titles (slide-in text, logo, end card).
Have (0.21.13 code): beat cuts by hand, Шейк, glow, RGB shift, motion blur, masks, joint transitions, 39 efx incl. glitch/vhs.
Missing for 5-7: beat marks (auto flash/zoom on beats), Колдовать (eyes only), mask transitions with fire/slash edge,
text animation presets, Twixtor (frame interpolation).
8-11 (owner 2026-12-04 night, watched with Gemini):
8. instagram.com/reel/Dc9VxF4CPLe (Akaza/Hakuji): beat cuts, eye glow, shake, zoom, motion blur, blue/orange grade, white flash -> black.
9. instagram.com/reel/DMVJyEfohqn (Demon Slayer AMV 33 s): eye glow, KINETIC TEXT PINNED BY TRACKING, beat zoom-shakes,
   flashes, halftone overlay, text with motion blur, scroll transitions, glitch, glowing blades, round logo pop outro.
10. instagram.com/reel/DdhaYheOFQe (AE tutorial): runner cut out (roto) + NEON SPEED TRAIL, chromatic displacement,
    lightning + particles, appears on the drop.
11. instagram.com/reel/DZck3eAIkFV (Audi wrap): LIQUID/FLUID transition from a title, beat cuts, dutch-angle whip pans,
    masked details, selective colour (yellow headlights).
Have now (code): beat marks + flash/zoom/shake, motion blur, halftone, glitch, chroma, colour accent, masks, tracking, whip.
Missing for 8-11: Колдовать (eye glow), text pinned to a tracker + text animations, person cut-out (neural), neon trail /
particles / lightning, liquid transition, scroll transition check.

# Продолжение Eframe (handoff, 2026-11-30)

## NEXT CHAT = РЕВЕРС (owner 2026-12-03 evening: «после этих функций в новом чате реверс»)
State at the end of chat 2026-12-03 (branch ccr-dbe14b33-dhc0ar; everything below is in APK 0.21.1 vc72, sent 2026-12-03, waiting for his phone test;
next APK 0.21.2 vc73, ask «собрать APK?» first):
- 3D models: bone names from any rig (partOfName in model3d.js: Mixamo, Blender .L/.R, 3ds Max Bip001, Unity, VRM J_Bip,
  Meshy/Tripo); unknown names -> the file's own bones listed by name; no bones -> «В модели нет костей» + make Rig in
  Meshy/Tripo. Owner takes models from **Tripo** (use its Auto-Rig, export GLB). His mascot GLB had no bones.
- New windows in one style (like Маска: the object's own row with keys stays above the window, star key, Сброс, ✓,
  slides up from below; openMkWindow() helper in editor.js for simple ones):
  Громкость (0-200 % via Web Audio gain, quick 0/50/100/150/200, Нарастание/Затухание = item.afIn/afOut, sound wave +
  volume line drawn on the row, export follows: volume.js soundVol), Отразить и повернуть (tabs; card-flip animation via
  item._fx/_fy, ±90/180/0, finger ruler 4 px/deg catching 0/90/180/270 with a buzz; flip itself is NOT keyable yet),
  Затемнение (cards + quick seconds, dark ends drawn on the row), Граница (thickness, rounding, quick values, colour
  swatches + own colour - the old window had no colour).
- Fixed: `.lrow {display:flex !important}` had beaten the tf-layer rule, so mask windows showed every row.
- Колдовать: design APPROVED in principle (sketch scratchpad koldovat-mock: tabs Зона | Свечение | Появление | Захват;
  zones = points (eyes), brush, figure presets like mask, letters, own mesh; glow types Ровное/Шлейф/Лучи/Контур/Дымка,
  colour inside the zone filled (Заливка: Свет/Краска), appear Вспышка/Разгорается/Только ключи + Мерцание/Пульс; Захват =
  tracker inside Колдовать AND as its own tile). Owner chose auto-tracking now. Neural net later: MobileSAM ~40 MB +
  ONNX Runtime ~10 MB downloaded on first use (tap -> zone outline); MediaPipe face is bad on anime. Not built yet.
- FlashMuz TikTok carousel «скачать видео из TikTok без водяного знака» made: brand/flashmuz/tiktok/ (node render.js).
- After 0.21.1 (owner's phone test 2026-12-03): flip animation removed - Отразить flips instantly (in code, next APK).
- Owner: «ты не добавил функцию выреза 2Д персонажа» - cutting a 2D character out of a picture/video (background removal,
  the «Удалить фон» tile is still «скоро»; also cutting parts for Кости). Not built. Ask him: whole character off the
  background vs cutting it into parts; photo only or video too. On-device options: MobileSAM (~40 MB, tap -> outline) or
  a person/anime segmentation model; downloaded on first use, not in the APK.
- Реверс: owner's wishlist says «обратная перемотка, как договаривались, проще / для реверс эффект». Ask him short
  questions (whole clip reversed vs a reversed piece/boomerang, sound reversed or muted, where the tile lives - it is a
  «скоро» tile now), picture first, then build.

Read this first in a new chat about Eframe, together with `CLAUDE.md` (memory) and `docs/eframe/editor-corrections.md`.
The owner reads Russian; this note is for the next Claude session.

## Реверс DONE in code 2026-12-03 (not built; owner's order now: 1 Реверс, 2 вырез 2D-персонажа = LAST with the other neural nets, 3 Колдовать = tap on the eyes + tracker first, auto search later, train our own if none found)
- `www/js/reverse.js` (mediabunny/WebCodecs): only the used piece [in, srcTime(end)], long side <= project's, groups of frames
  read once from their key frame (memory budget 72 MB), written back to front, key every 0.5 s, sound reversed too.
  Browser test: 6 s 720p in 2.8 s on the container CPU. Test pages need an https origin (WebCodecs = secure context only).
- Window = variant A like CapCut + «Скрыть» (owner): centred card (ring, Отмена/Скрыть); hidden = ring with % on the bar.
  Done: ⏪ mark before the bar label, tile sand. Tap again = original (l.rev keeps it), again = instant (l.revCache).
  Clip deleted/changed meanwhile = not applied; leaving the editor cancels. gcMedia keeps rev/revCache files.
- Merged with ccr-dbe14b33 (0.21.1) on 2026-12-03. Owner then: Отразить и повернуть / Затемнение / Граница too big -> tile = «Отразить»,
  compact windows (label | slider | value on one line, small quick values, no card boxes, flip buttons one short row; palette.css).
  Fresh clone: `npm install` + `npm run vendor` in apps/eraj (www/vendor is gitignored, three-vrm/GLTFLoader live there).
- Маска 2026-12-03 (owner): «Инверсия» = labelled pill in the head (.mk-invp); new shape «Текст» = word/symbol/emoji typed on the
  keyboard (m.text, m.font of MASK_FONTS, h = letter height, w = stretch; textMaskBox/maskAlpha fillText in layers.js), quick symbols row.
- Моушн-блюр 2026-12-03 (owner, after asking about Blurrr; chose ALL three kinds, Сила + Затвор, light preview while playing):
  l.mblur {on, keys, vel, amt (keyable "mb.amt", on the star), shutter 0-360 default 120, phase back|center|fwd, q auto|4|8|16};
  layers.js drawLayerMB = the layer drawn n times inside the shutter window, averaged with "lighter" + alpha 1/n (n from how
  far the box travels, max 4 while playing, 12 paused, 16 export); vel = export averages nv source frames per output frame
  (frameStream with times inside each window, bigger pool), preview while playing = mbTrail (fading trail). Window = tile
  «Моушн-блюр» (layers only). «Внутри видео» (optical flow, RSMB-like) = chip «скоро», next step, measure on the phone.
- Not done: playing the start before 100% (needs a streaming file); main-track clips (old) still «скоро».

## Магнит like CapCut (owner 2026-12-02, after 0.20.11, NOT built into an APK yet - he said no APK, went to sleep)
Pieces of one object (fam) go end to end on ONE line: layers share `lane` (= id of the first piece), renderTimeline
groups rows by laneOf(); white joint marks (.ljoint) between pieces that touch (hidden next to the selected piece,
tap = «Переходы — скоро»); dragging a piece up/down, glue up/down and copy drop the lane; delete of a piece on a
shared line removes only its bar. Next: real transitions on the joints (his CapCut screenshot has them there).

## NEXT (owner 2026-12-02 evening): «Head-bop / эффект на бит» in Eframe
Owner wants the CapCut head-bop trick (his reference: CapCut tutorial reel, transcript summary below) as an Eframe
feature, and cutting + animating right while editing. Ask him short questions first (AskUserQuestion), picture before APK.
- Auto beats on the music row (yellow beat dots, like CapCut Beats -> Auto-generate); keys snap to beats.
- One-tap «Бит-эффект» on a layer: a key on every beat with twist/rotate/zoom and a key between them back to 0,
  curves cubic-in on the hit / cubic-out after (all editable keys, not a baked preset).
- Camera shake per layer with its own strength (tutorial: 7, 8, 9, 10 so each layer bops differently).
- Head separate from body: a pivot point the user places (neck), the part above bends/tilts/nods more than the body.
- Pose/clip swaps on beats with a transition only at the swap (blur + flash + RGB split).
- Cut out (remove background) and animate without leaving the editor.
Prototype that shows the maths: `tools/beatbop/viz.html` (shader headMove + body warp). Owner did not like the
rendered result itself, so ask what exactly he expects (show reference) before building.

## After 0.20.9 (owner's test, 2026-12-01; in code, not built)
- Star keys now behave like CapCut/Alight (owner: «как у CapCut и Alight, две звезды»): once an object has a star, a change
  made off a star creates a new FULL star there (all settings as they are now, starSet in keyframes.js) and only that star
  takes the change; on a star = edit it; no stars = whole video. One star alone = constant value (that is correct).
- **Filters redesign (owner's list of 12):** looks on our shader in glfx.js (LOOKS: Негатив, Инверсия (luma), Импакт,
  Тепловизор, Соляризация | Янтарь, Кибер неон, Crisp HDR, Отбеливание | Уютный очаг, Морозный, Рождество), stored as
  adjust.look + adjust.lookAmt (0-100, keyable, default 100); old 11 kept under «База». Window: no dimming, tags
  Все/Эдиты/Атмосфера/Зима/База with a sliding sand underline, strip of 66×88 tiles of this frame, chosen tile lifts with
  a sand ring, «Сила» slides out for looks, ✓ on top; picture glides into a new look in 0.25 s (fadeLook by object id).
- **Filter preview pictures (owner 2026-12-01):** tiles show the current frame; if it is dark/empty, fall back to the
  owner's AI-generated PHOTOREALISTIC pictures (not drawings): portrait with hard light on black for «Эдиты» (the only
  place a person is allowed in previews; fictional, not a celebrity), winter evening for «Зима»/default, summer lake for
  «Атмосфера», neon street spare. Got winter, lake, neon (www/img/fx, 240 px): football (stadium, legs + ball, Nike marks inpainted out) = «Эдиты», neon = «База». Used when the frame is dark/empty (frameIsEmpty). One base picture per tab run
  through OUR filters (never pre-filtered images: tiles must show the real result).
- No captions for the star; lit star = yellow #e8c76a with a glow, no key = grey outline; the button and row marks update
  live while editing in Перемещение (paintTransform).

## Маска DONE in code 2026-12-01 (not built)
- item.mask {type line|mirror|circle|rect|heart|star|pen, x,y (parts of the layer box from its centre), w,h (parts of the
  box's SHORT side so a circle stays round; mirror h = part of box height), rot, feather 0-100, round 0-100, invert, pts}.
  Drawn in layers.js (maskPath/applyMask: layer painted apart, destination-in, blur = feather). Keyed via the star
  (mask.* in baseKeyProps; pen points keyable since the MASK TODO pass). Window = #sheet-pick mask-mode (backdrop lets touches through):
  shapes row, Инверсия, ✓, tabs Положение/Поворот/Растушёвка/Размер/Скругление with sliders; on the picture an SVG frame
  #mask-ov: drag = move, two fingers = size+turn, side dots = width/height, arrow = feather; Перо: tap adds a point,
  drag moves, double tap removes. Main-track clips still show Маска «скоро» (layers only).

- **Mask window = variant A (owner chose, mockup scratch mask_variants.html):** thin shape icons with a sand dot,
  chips with values (X, Y, Ширина, Высота, Поворот, Растушёвка, Скругление, Расширение, Прозрачность), one ruler dial
  (#mk-dial, 4 px per unit, ticks every 5), copy / paste / invert icons by ✓. Added: Прозрачность (op 0-100, how hard
  the mask hides), Расширение (exp -100..100, scales the shape), copy/paste (maskClip, while the app is open).
- **MASK TODO DONE in code 2026-12-01 (not built; owner picked the recommended option for each):** several masks = item.mask
  (first) + item.masks (rest), props mask.x / mask1.x / ... (keyframes.js maskProp/maskOf/maskPre, removeMask renumbers keys);
  chips «Маска 1 · Маска 2 · +» above the shapes (hold = delete), mode buttons Добавить/Вычесть/Пересечь (m.mode, layers.js
  applyMasks); other masks drawn faint on the picture. Маска слоем = tile «Слой» -> list of layers -> l.matte {id, by alpha|luma,
  invert}; matte layer is hidden itself (matteIds), drawn via drawMatted in preview and export. Pen with Bezier: m.bz=1,
  pts [x,y,ox,oy] (in handle mirrored); tap = sharp point, tap+pull = smooth, double tap toggles, trash in the head deletes
  the chosen point, two fingers = Расширение + turn; old pens converted exactly (penToBezier). Pen points on keys: «mask.pts»
  is keyable (array values interpolate point by point, penPointsEdit keeps the count equal across keys).
  Checked in Playwright (circle minus pen, picture inside «ERAJ»). Mask follows object = with «Захват объекта» later.

## Plan agreed 2026-12-01 (no neural nets until the end)
Mask (now) -> effects screen (+ live fog/snow overlays, transitions) -> chroma key -> keys for curves/HSL -> reverse,
classic tracker, motion blur, beats, presets. **Project file export/import (.eframe) like Alight's XML** (owner explained:
the file carries the whole project - cuts, effects, keys; others open it and edit as their own, swapping their media).
Alight .xml import: partial (only effects we have); needs a sample .xml from the owner. Silhouette from his tutorial =
Remove BG (neural, later) + white bg via curves + black person + fog (screen blend) + inverted mirror mask with feather.

## Done 2026-12-01 - BUILT as 0.20.9 (versionCode 68) and sent; waiting for the owner's phone test
- **Star key «на всех»** (owner): the main-panel quick key (item.bk) now looks like the LOGO star (8 rays, a bit fuller)
  and is also a button in Перемещение (left column under ◆+, #tf-star). It keys EVERY section at once: x, y, size,
  rotation, opacity, z, skew X/Y, 3D X/Y, width/height + all Настроить values. Row marks: star keys = logo stars
  (.kf-star), section keys = diamonds, both visible in every section; ‹ › jump over both; dragging a star moves the star key.
  Old-project migration (splitBaseKeys) keeps the old prop list.
- **Sound bug fixed:** a refused play() (AbortError after the end on Android) used to mute a video row forever
  (_noSound); now only NotAllowedError mutes, other refusals retry, and every ▶ resets it. pause() pauses AUDIO too.
- **Glue row (owner 2026-12-01):** ← and → replaced by 🧲 Магнит (all pieces cut from one object back end to end in
  source order, each on its own row like right after a split; family = `fam` set on split, old projects: same mediaId;
  copies drop fam) and «по линии» (glueN: line in the right half of the piece = glue to the right neighbour, left half = left;
  pieces of the same video first). Сверху/снизу unchanged (work from any distance).
- **Background (owner 2026-12-01):** leaving the app (visibilitychange, pagehide, Capacitor App appStateChange/pause) stops
  playback, the + panel listening and any preview; coming back = paused at the same place.
- Also waiting in 0.20.9: Настроить row restyle, no pause on tool taps, clean ✓ close.

## Where we are
- **Настроить like CapCut (in code, not built):** step 1 done - 19 settings in a round-icon row with one slider (css filter for
  brightness/contrast/saturation/hue/blur/bw/sepia, own WebGL shader `js/glfx.js` for vibrance, sharpen, clarity, highlights,
  shadows, whites, blacks, temp, tint, fade, vignette, grain; preview + export), Сброс, Применить ко всем (same kind),
  sheet without dimming. Кривые DONE (RGB + R/G/B, monotone cubic LUT in glfx.js, not keyable),
  compact sheet with ✓ on top (owner: buttons were too big, wanted a close tick). HSL DONE (8 colours x hue/sat/light, weights normalised in the shader). NEXT: Умная ретушь (auto).
  Careful: id `cv-graph` belongs to the transform curve panel; the adjust graph is `adj-graph`.
- **After 0.20.7 (in code, not built yet):** + panel tabs are built once into their own panes and only shown/hidden
  (owner: switching Медиа/Звук redrew the whole gallery); text and shapes got Фильтры + Настроить (filterOf in drawLayer).
  Owner confused shape tools with video tools: shapes have 15 buttons, video 23; nothing was removed.
- **0.20.8 (versionCode 67) built 2026-11-30 and sent:** + panel panes, filters/adjust for text+shapes, Настроить (19 + Кривые + HSL), no-redraw fixes, + menu icons all brand sand. Before it **0.20.7 (66):** delete fix, pinch fix (4th error), colour roles (`css/palette.css`,
  linked after app.css, owner said «ставь все цвета»). Waiting for his phone test; next he wants FILTERS (Фильтры) set up.
- Last APK: **0.20.6** (versionCode 65), built 2026-11-30 and sent to the owner. Branch `claude/eframe-editor-corrections-np1lr5`
  in `erajmodz-design/eraj-edits`; everything is committed and pushed.
- **SIGNING (bit us 2026-11-30, owner saw «подписи несовместимы»):** before building ALWAYS
  `cp apps/eraj/signing/eraj-debug.keystore ~/.android/debug.keystore` and check with `apksigner verify --print-certs`:
  SHA-256 must start 239803dd. The setup script now copies it.
- Build: Android SDK `/opt/android-sdk`; in `apps/eraj`: `npx cap sync android`, then
  `cd android && ./gradlew assembleDebug --no-daemon --max-workers=1`. Bump the version in three places:
  `VERSION` in `www/js/app.js`, `versionCode`/`versionName` in `android/app/build.gradle`, `version` in `package.json`.
- Test in a browser: `python3 -m http.server 8765` in `apps/eraj/www`, Playwright scripts (viewport 393×873).
  Owner's screen recordings: analyse frame by frame (ffmpeg fps=2-8, crops); transcribe speech with faster-whisper.

## Done in 0.20.4 → 0.20.6 (this chat)
- **Keys**
  - The quick key (star) is stored apart (`item.bk`). Each «Перемещение» section shows only its own keys.
  - A change made while the line is on a key goes into that key only. An unkeyed setting gets keys at every key
    time with its old value. This works for all 15 settings; speed has its own keys.
  - **Key zone without a magnet:** within 14 px of a key the line "holds" the key. Edits go into it and it is lit;
    the line is never pulled. A finger catches a key only within 12 px, so swipes near keys scroll.
  - The key grows softly ×1.25 in its zone (0.22 s). No ring, no sudden zoom.
  - Key drag follows the finger 1:1 (Emil's gestures rule), with a frame snap on release.
  - While a key is held, a hollow mark stays at its origin; lifting the finger up switches to the precise mode ×0.2.
- **Panel head**
  - Wide «Перемещение» pill on top, with copy, delete and done.
  - Below it one row: speed, cut before, split, cut after, mute, key, then **4 glue buttons**:
    - ← ends where the neighbour starts;
    - → starts where the neighbour ends;
    - сверху / снизу: starts where the neighbour ends, on the row right above / below it.
  - The «Прилепить» tile was removed.
  - The panel's entrance animation plays only when it opens, not after copy or delete.
- **Timeline**
  - A swipe on the selected bar scrolls; hold it 0.28 s to move it.
  - New music goes to the bottom row.
  - Smooth cuts: the cut-away part fades out, split rows glide.
- **Picture:** two-finger pinch on the selected object works anywhere on the picture, so shrinking a small star
  works. Rotation starts only after a 12° twist, the scale is smoothed, and it redraws once per frame.
- **Curves**
  - Same controls as before, own look: sand curve `#e2c99c` on a quiet grid, white handles, key diamonds.
  - The panel does not blink; the type row keeps its place and never picks a type on a swipe.
  - Elastic is shown whole.
- **Colours (owner's palettes):** see CLAUDE.md «COLOURS». Warm sand accent and cream confirm, warm white text,
  warm greys, row colours by type, no neon or glows. Content colours stay.
- Skills added to the repo: `.claude/skills/emil-gestures`, `.claude/skills/emil-improve-animations` (MIT).
- Plans written: `docs/eframe/effects-plan.md`. It covers our own effect code (motion blur along the key path,
  Kawase blur, networks only for Twixtor, background removal and upscaling) and «Колдовать» = eye glow in one tap,
  with a manual mask with handles, brush and keyable curves.

## Open / next
0. **FIRST, the owner's own requests (2026-11-30, still open):**
   - **Delete bug FIXED in the web code 2026-11-30 (next chat), not yet in an APK.** Measured before: +121 px jump up at 0.23 s,
     then 174 px down at 0.42 s, picture 234→166→264 px wide. Now: has-sel stays until the panel is gone (`closeObjPanel`),
     the row folds with a CSS transition (`.row-gone`; `.lrow` height is !important so animations cannot change it),
     rows below glide up, then one FLIP (`relayoutSmooth`) glides picture, transport and timeline 0.28 s. Same path for
     any deselect. Old note: **Delete button bug, NOT fixed.** Pressing «Удалить» still redraws the whole interface. The copy fix in
     0.20.6 does not cover delete: delete folds the row (`row-out`), closes the panel (`closing`), deselects, and the
     editor re-lays out (`fitStage` + `renderTimeline` when `has-sel` changes, preview resizes). He wants delete to
     remove only that row smoothly, with the rest of the interface staying still. Reproduce in a browser and check
     frame by frame before saying it is fixed.
   - **Colours: proposal in `apps/eraj/www/css/palette.css` (NOT linked in index.html yet; charts in `docs/eframe/colors/`).**
     Roles: green Sage = create/add, sand = chosen/brand, blue = templates/info, copper = XML/NEW/magic, red = delete.
     Sent before/after screenshots; link it (after app.css) only on the owner's yes.
   - **Use MORE of his colours, not only gold/sand.** He sent many charts: warm whites, blues, oranges, reds, deep
     blues, dark greys, greens. Pick roles from them, all muted. His examples: the «+» import-from-gallery tiles in the
     new-project / gallery screen and the «+» inside the editor could be **green** (from his green chart: Sage
     `#adbf8a`, Leaf, Asparagus, Lilly Pad, darkened if needed). Other actions can take other muted hues from the
     charts. Keep the rule «nothing bright»; show a picture of the colour roles first.
     The charts were 7 attachments (23159-23165) in the 13:07 message of the old chat; they were never opened, so
     they cannot be recovered from the transcript: ask the owner to send them again.
1. Owner's phone test of 0.20.6. Fix what he records, one by one: picture first, APK only on his «да».
2. **4th error FIXED in code (2026-11-30):** pinch to shrink a small star failed because the fingers start beside the
   narrow picture (234 of 393 px) and only #stage listened; now .stage-wrap listens, picking is limited to the frame, and
   another object under the first finger is picked only by a tap or a one-finger drag. Old note: He mentioned 4 errors in his last video and named three (copy re-animation, key zone, key zoom). The fourth
   («дай подумай») is still unknown, so ask him.
3. Possible open item: rows jump up and down when the panel opens or closes, because the preview resizes. Not
   confirmed by the owner.
4. «Замер» (speed baseline) is not built yet; ask before building. See CLAUDE.md.
5. `improve-animations` audit (Emil) is not run; it is heavy, so warn about the limit first.
6. Later: the effects screen (after «Замер»), «Колдовать», «Настроить» like CapCut, filters redesign, groups.

## Owner's rules that bit this chat
- **Playback (owner 2026-11-30):** nothing stops the video except ▶, catching the line on the timeline, really dragging/pinching
  the picture or a bar, the transform/key/speed screens, adding media, undo/redo. Tool buttons and taps never pause.
- Never build an APK without his explicit «да»; show a picture first.
- Change exactly what he asks: no new layouts or names when he says «only the look» (he rejected the ring handles,
  the icon type row and the gradients).
- Short Russian, blunt tone with light swearing allowed; tell him the measured numbers.

## 2026-12-03: смаз на паузе, LUT, Сетка, шрифты (в коде, APK не собран — ждёт «да»)
- Моушн-блюр «Скорость» на паузе: настоящие соседние кадры видео (js/mbframes.js, CanvasSink ≤960 px, кэш 3), при ⮊ — лёгкий след.
- Импорт LUT: Фильтры → вкладка «LUT» → «Загрузить .cube» (js/luts.js: строгий разбор чисел, 3D до 64, хранится в IndexedDB
  атласом N*N×N, список в localStorage eraj.luts; удержание плитки = убрать из списка). adjust.cube {id,name} + adj.cubeAmt (ключи).
  Шейдер glfx.js: TEXTURE2, трилинейно, перед Кривыми. Экспорт ждёт preloadCubes. gcMedia хранит LUT-файлы.
- Сетка (media-ряды): 2 верх/низ, 2 бок о бок, 3 полосы, 4; тап по части = scale cover + rect-маска (mask.grid), зазор 0/4/8/16,
  «Сброс» возвращает it.grid.prev.
- Шрифты с засечками: Playfair (+курсив), Cormorant, Lora, PT Serif (@fontsource, кириллица) — ряд «Шрифт» в Стиль текста (l.font),
  и в маске-тексте.

## 0.21.3 (vc74, 2026-12-03)
- Моушн-блюр «Внутри» (js/flowblur.js): block matching на сером 112 px (блок 6, поиск ±7), сглаживание, WebGL-смаз 14 сэмплов
  вдоль движения пикселя, сила = mb.amt × затвор/360. Только пауза + экспорт (кадр t и t+1/fps). «Внутри» выключает «Скорость».
- Блюр при ⮊ и перемотке выключен (лаги на телефоне), полный через 0.2 с после остановки.
- Реверс: при «Decoding error» читает через <video> (viaPlayer, ~4-5× медленнее), с места ошибки.
- Сетка компактная. Видео владельца повернуто на 90° самим файлом — не баг.

## Моушн-блюр v2 (2026-12-03, после экспорта владельца с Годжо: призраки, мерцание, смаз не туда) — в коде, APK не собран
- «Скорость» (смешивание кадров) убрана: давала двойные картинки на аниме. Один режим «Видео» = flowBlur (js/flowblur.js).
- Аниме: берутся кадр t + 3 вперёд, движение до первого ОТЛИЧАЮЩЕГОСЯ кадра / число кадров до него → ровный смаз.
- Плохое совпадение блока (err/px > 16) = 0 смаза. Окно: вкладки Смаз / Точность: Макс. смаз (% ширины), Детали (блок 10..4),
  Сглаживание 0-4, Стрелки (только превью), Кисть/Ластик/Очистить «не смазывать» (mblur.protect [[u,v,r]]).
- БАГ 0.21.3: mbOn не учитывал inner → «Внутри» без «Ключей» не работал вообще. Исправлено.
- Экспорт: одно окно из 4 кадров скользит по одному потоку (flowQ), каждый кадр декодируется один раз.
