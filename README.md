<p align="center">
  <img src="assets/branding/official.png" alt="Stageborn — Tabletop Atmosphere Studio" width="720">
</p>

<h1 align="center">Stageborn</h1>

<p align="center"><strong>Tabletop Atmosphere Studio (TAS)</strong><br>
Режиссёрский пульт для настольных ролевых игр.</p>
<p align="center"><em>Every world deserves a stage.</em></p>
<p align="center"><a href="https://github.com/JIoDuH/Stageborn/releases/latest"><strong>Скачать Stageborn</strong></a> · <a href="ROADMAP.md">Дорожная карта</a> · <a href="https://boosty.to/jioduh">Поддержать проект</a></p>

<p align="center">
  <a href="https://github.com/JIoDuH/Stageborn/releases"><img alt="Releases" src="https://img.shields.io/github/v/release/JIoDuH/Stageborn?label=release"></a>
  <a href="https://github.com/JIoDuH/Stageborn/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/JIoDuH/Stageborn/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="AGPL-3.0-only" src="https://img.shields.io/badge/license-AGPL--3.0--only-blue"></a>
</p>

Stageborn объединяет изображения, видео, музыку, звуковые эффекты и динамическую атмосферу в одном локальном приложении. Ведущий управляет окружением игрового мира, а игроки видят его на отдельных экранах.

Stageborn — бесплатное приложение с открытым исходным кодом. TAS (Tabletop Atmosphere Studio) — обозначение концепции управления атмосферой настольных игр: в отличие от VTT, Stageborn сосредоточен на визуальном и звуковом окружении, а не на игровых правилах.

## Возможности

| Модуль | Возможности |
| --- | --- |
| Экраны | Независимый вывод изображений и зацикленных видео на несколько локальных и сетевых экранов; множественное выделение Ctrl/Shift. |
| Web Source | Веб-источник на локальном экране, включая клиент игрока Foundry VTT; переключение Мир / Бой. |
| Визуальное оформление | Переходы, декоративные рамки, цветокоррекция. |
| Атмосфера | Дождь, гроза, снег, туман, светлячки, угли, листья и магические частицы с настройками и звуковым сопровождением. |
| Аудио | Микшер, независимые и синхронные плейлисты, случайное и последовательное воспроизведение, звуковая панель. |
| Сцены и группы | Вложенные группы, переиспользование экранов, сохранение и запуск подготовленных сцен, согласованные визуальные переходы и музыка. |
| Battlemap Engine | Локальный редактор статических и анимированных карт, сетки, слои, туман войны, калибровка, миникарта и каталог карт. |
| Медиатека | Импорт перетаскиванием, сохранение ссылок на локальные файлы, восстановление отсутствующих оригиналов и конфигураций сессий. |
| Интерфейс | Темы Classic и Relic. |

## Установка

**Stageborn 1.2.0 — Battlemap Engine & Synchronized Scenes.** [Примечания к версии 1.2.0](docs/releases/1.2.0.md). Готовые пакеты доступны после публикации версии в Releases; до этого пользуйтесь предыдущим стабильным релизом. [Последний опубликованный релиз](https://github.com/JIoDuH/Stageborn/releases/latest).

| Платформа | Скачать |
| --- | --- |
| Windows x64 | [Установщик](https://github.com/JIoDuH/Stageborn/releases/download/v1.2.0/Stageborn-Setup-1.2.0.exe) · [Portable](https://github.com/JIoDuH/Stageborn/releases/download/v1.2.0/Stageborn-Portable-1.2.0.exe) |
| Debian 13 / 12, amd64 | [DEB](https://github.com/JIoDuH/Stageborn/releases/download/v1.2.0/stageborn_1.2.0_amd64.deb) · [AppImage](https://github.com/JIoDuH/Stageborn/releases/download/v1.2.0/Stageborn-1.2.0-x86_64.AppImage) |

[Контрольные суммы SHA-256](https://github.com/JIoDuH/Stageborn/releases/download/v1.2.0/SHA256SUMS.txt) · [Все релизы](https://github.com/JIoDuH/Stageborn/releases)

Для готовых пакетов не требуется отдельно устанавливать Node.js, npm, Python или Chromium.

Скачайте подходящий пакет из Releases. На Windows запустите EXE. На Debian установите DEB через графический менеджер пакетов или командой:

```bash
sudo apt install ./stageborn_1.2.0_amd64.deb
```

Для AppImage предоставьте разрешение на выполнение и запустите файл:

```bash
chmod +x Stageborn-1.2.0-x86_64.AppImage
./Stageborn-1.2.0-x86_64.AppImage
```

AppImage может требовать поддержки FUSE в системе. Пакеты пока не подписаны. Код версии 1.2.0 прошёл 541 автотест на каждой из Windows / Debian 12 / Debian 13; ведущий разработчик подтвердил работу принятой тестовой сборки на своём оборудовании. Это не полная матрица ручных проверок всех ОС и пакетов.

## Быстрый старт

1. Добавьте экран и переместите его на нужный монитор.
2. Импортируйте изображения, видео или аудио в медиатеку.
3. Выберите экран (или несколько через Ctrl/Shift) и визуальный материал, нажмите «Отправить на экран» или «Отправить на выбранные экраны».
4. Настройте визуальное оформление и атмосферу.
5. Выберите аудиоцель, запустите плейлист и настройте громкость в микшере.

### Группы экранов в ветке разработки

1. Выделите экраны с Ctrl или Shift. В разделе «Группы экранов» нажмите «＋ Группа из выбранных» и задайте имя.
2. Добавьте музыку из медиатеки или скопируйте активный плейлист. «Пуск» запускает общий список по кругу. Личные плейлисты остаются независимыми.
3. Для реплики поверх музыки выберите один или несколько экранов и аудиофайл. В блоке «Поверх фона» нажмите «Звук» или «Музыка». Название кнопки определяет канал микшера. Кнопка ■ рядом с именем файла останавливает эту реплику. При множественном выборе кнопки звуковой панели тоже запускают звук синхронно.
4. «Звуки группы» добавляет выбранное аудио для быстрого запуска на всей группе. «Выбрать группу» возвращает выделение всех участников для отправки изображения или видео. Настройки атмосферы копируются с активного экрана по отдельной команде. Состав меняется только по команде «Изменить состав» или при удалении экрана.

Нажатие «Открыть» в медиатеке автоматически готовит и запускает сохранённую сцену, без второй команды. При необходимости один раз назначьте экраны, подключите их и разрешите звук на сетевых устройствах. Пульт сохраняет прежнее изображение и музыку, предварительно загружает новые медиаматериалы, сверяет часы и назначает общее время смены изображения, карты, видео, общего (если включён «Автозапуск со сценой») и личных плейлистов. До общего дедлайна подготовку можно отменить; при неготовности экранов или отсутствии файлов прежняя сцена не заменяется. Кнопка запуска на карточке группы остаётся для ручного запуска или перезапуска. Автозапуск общего плейлиста включён по умолчанию и сохраняется вместе со сценой. Кнопки звуков остаются ручными. Видео и атмосфера зависят от планировщика и декодера устройства; непрерывной коррекции дрейфа нет.

Сессия сохраняет группы, списки и звуки. Воспроизведение после восстановления запускается вручную. На сетевых экранах сначала разрешите звук. Перед общим стартом каждый экран декодирует весь трек в память. Для длинных записей это требует значительного объёма памяти. Сверка часов выполняется перед каждым треком. Для общего плейлиста нескольких экранов часы перепроверяются каждые 10 секунд, а Web Audio плавно корректирует скорость до ±1%. Это не гарантирует точной аппаратной синхронизации и не устраняет паузу на подготовку следующего трека.

Клавиша **F** в окне экрана переключает полноэкранный режим. Видео воспроизводится циклически. Звуковые кнопки настраиваются правым щелчком и запускаются левым.

Web Source предназначен для доверенных HTTP(S)-источников на локальных экранах. После полного перезапуска может потребоваться повторный вход. Подробнее: [Web Source](WEB-SOURCE.md).

## Сетевые экраны и данные

Для выделенного сетевого компьютера доступен режим приёмника без требования нажатия на экран. Передайте адрес сетевого экрана из пульта при запуске Stageborn:

```bash
./Stageborn-1.2.0-x86_64.AppImage --receiver 'http://192.168.1.10:8766/s/screen-1'
```

На Windows аналогично запустите EXE с аргументом `--receiver` и полным адресом. Приёмник использует существующую сетевую страницу в Electron, без запуска пульта и локального HTTP-сервера. Используйте только доверенный адрес ведущего. Обычные браузеры остаются поддерживаемыми, но их политика автовоспроизведения может требовать отдельного разрешения.

- При создании сетевого экрана укажите уникальный адрес после /s/ (например, screen-1 или tavern-tv; 1–20 латинских букв, цифр и дефисов). Пульт формирует полный адрес по реальному IP и порту 8766 и QR-код. Карандаш внутри поля ссылки позволяет изменить имя адреса без отключения открытого экрана; для нового входа используйте новый адрес и подтвердите подключение. Первое подключение по именованному адресу подтверждает ведущий; браузер получает подписанный допуск на 30 дней. Секретный токен не показывается в адресной строке. Сохранённая сессия сохраняет имя адреса и токен, сцены не меняют физическое подключение. Старые длинные и десятисимвольные ссылки продолжают работать. Если IP изменился, обновите начало ссылки.
- Сетевые экраны предназначены только для доверенной локальной сети: HTTP, порт 8766, без TLS. Локальный пульт использует порт 8765.
- Медиатека сохраняет ссылки на оригиналы; не перемещайте исходные файлы. Удаление записи из медиатеки не удаляет оригинал.
- Настройки и сессии хранятся в профиле Electron. Сохраняйте резервные копии профиля. Не все параметры воспроизведения и окон восстанавливаются при загрузке сессии.
- Поддержка медиаформатов зависит от кодеков принимающего браузера. Нативный Chromecast пока не реализован.

Stageborn не является VTT: он дополняет игровой стол атмосферой, а не заменяет игровые правила или виртуальную карту.

## План развития

Internationalization & Reliability Update, Battlemap Engine и базовые подготовленные сцены интегрированы в Stageborn 1.2.0: интерфейс поддерживает русский и английский языки.

Далее: распространение в каталогах Linux, развитие Scene Director, модульная архитектура, Atmosphere Engine, Cinematic Engine, Chromecast Engine, Player Companion и Stageborn Workshop. Это планы, а не доступные функции или обещания сроков. [Полная дорожная карта](ROADMAP.md).

## Сообщество

[Техно-Анархизм — ВКонтакте](https://vk.ru/techno_anarchism) · [Boosty](https://boosty.to/jioduh) · [Обратная связь](https://github.com/JIoDuH/Stageborn/issues)

## Разработка

Для запуска из исходников нужны Node.js 22 и npm; на Linux также bash и unzip.

```bash
git clone https://github.com/JIoDuH/Stageborn.git
cd Stageborn
npm ci
npm start
```

Проверки: `npm run build:renderers` и `npm test`. Сборка пакетов: `npm run dist:win` или `npm run dist:linux` на соответствующей платформе.

[Архитектура](ARCHITECTURE.md) · [Дорожная карта](ROADMAP.md) · [Участие в разработке](CONTRIBUTING.md) · [Безопасность](SECURITY.md) · [История изменений](CHANGELOG.md) · [Windows 10](WINDOWS-10.md) · [Compatibility](COMPATIBILITY.md) · [Development workflow](DEVELOPMENT-WORKFLOW.md)

## Автор и лицензия

Copyright © 2026 JIoDuH. Исходный код распространяется по [GNU AGPL v3.0 only](LICENSE). Условия сторонних компонентов и ресурсов описаны в [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), использование бренда — в [TRADEMARKS.md](TRADEMARKS.md).

[Сообщить об ошибке](https://github.com/JIoDuH/Stageborn/issues) · [Поддержать разработку на Boosty](https://boosty.to/jioduh)

### Screen groups and prepared scenes (1.2.0)

- Select screens with Ctrl/Shift, then use **＋ Group** or their context menu. Each screen has exactly one direct location: ungrouped, in an ordinary group, or directly in a scene. A scene can contain ordinary groups as well as direct screens; nested groups cannot contain other groups or scenes. Creating a group or scene uses only selected ungrouped screens; if there are none, an empty container is created. Empty containers keep their names, types, playlists and settings and can be filled by dragging screens into them; moving or closing the last screen does not delete the container. Empty templates can be saved; replacing a previously populated saved template with an empty one requires confirmation. Reopening a scene reuses its unique empty live container when available. Drag screen cards between outlined groups or onto the ungrouping area. Drop on the left or right half of a card to place it before or after that screen, within a group or among ungrouped screens. Reordering does not interrupt synchronized playback. Disbanding a group does not close its screens. Drag an ordinary group by its name into a scene, onto another nested group to reorder it, or onto the ungrouping area to detach it; the group menu also provides scene assignment and removal. Disbanding a scene leaves its nested groups intact as standalone groups. Moving a group or individual screen between containers changes only affected playlist audiences, without restarting playback on unaffected screens. Moving a whole group also preserves its own playlist. Ready incoming screens join the current scene track at its synchronized playhead; departing screens leave only that scene's track. If no screens remain, the current track's clock continues silently until its end. An unavailable or very late receiver cannot interrupt existing playback; it may miss the current track. On reconnect after the audio gate is ready, it can join the current track again. Automatic playlist advancement continues on available members.
- Click a scene header to select every direct and nested screen, or a child group header to select only its members. Each container has its own playlist, soundboard, frame, visual/atmosphere settings and mixer. Group playlists and sound pads are independent from individual playlists; synchronized tracks use the existing clock-probed Web Audio path. Group volume/mute controls the shared music and sound runs. The atmosphere controls apply the group's settings to its members.
- Select one or more member screens for independent playback; the audio material context menu can launch a synchronized one-shot music or effect over the background. Active overlays have individual stop controls.
- **＋ Scene** creates a scene container using selected existing local/network screens and optionally creates additional screens. Existing physical windows and network links remain unchanged. Assign individual visuals, maps, playlists and sound pads as usual. Use the save icon in the header or its context menu to save a scene or a copy; ordinary groups save separately as group templates. A scene snapshot also stores its child groups, their order, playlists, pads, mixers and appearance. A reusable group has a stable logical key independent of screen IDs; opening a scene restores its snapshot and reuses an unambiguous compatible existing group without touching unassigned devices. Network screen credentials and live window IDs are excluded.
- Select the scene header to set its shared frame, image adjustments, transition and atmosphere. These settings are saved with the scene and take precedence over individual material profiles when sending to or launching the scene, across all direct and nested screens, even for a single-member scene. Selecting a nested group for a live operation uses that group's own settings instead; the next scene launch reapplies the global scene settings. Group snapshots and saved material profiles remain independent. “No frame” and “No effect” are explicit choices, not inheritance. Sending a material directly to one screen still uses its own stored profile; it does not rewrite the scene or the material profile. Battlemap rendering retains its existing frame rules. Older templates without a scene-level frame use the original frame by default.
- The **Groups** and **Scenes** media categories support collection membership (via the context menu or drag and drop), favorites, and read-only previews with saved screen thumbnails and collapsible group/individual playlists. The first opening of a scene with existing screens displays an assignment dialog: matching reusable-group members, screen names and types are preselected, remaining compatible screens are suggested, manual assignments are remembered for the current controller session (subsequent Open needs no extra dialog; use Assign screens in the context menu to remap), and new screens are created only for positions explicitly set to create a new screen. Reassigned displays leave their former live groups without closing their windows or changing their network links, names or physical audio outputs. Switching to another prepared scene retires any fully replaced occupied live scene; ordinary groups, intentionally empty containers and partially occupied scenes remain. Saved templates are unchanged. Ordinary group templates still add screens alongside existing screens. Opening a non-empty prepared scene automatically prepares and launches it, with no second click. Connect all screens and unlock network audio if necessary. The previous scene keeps its presentation and playback while the controller stages visuals (including local battlemaps), mixer settings, and scene/group/personal playlists, probes device clocks, and schedules one common start time for configured transitions and audio. Old runs retire only on reassigned devices at the deadline, not during preparation; unaffected receivers keep their tracks and explicit overlays. After commit, a failed visual cue is isolated from other cues and audio; missing files or an aborted preparation leave the old scene in place. The catalog button can cancel the pending launch. The live scene retains a manual launch/restart control. Empty templates and ordinary groups remain editable without automatic playback. Temporary network interruptions preserve the current presentation and the browser audio activation; a genuine page reload still requires a new click. Sound pads remain manual. Video and atmosphere timing depends on the device scheduler and decoder; continuous drift correction is not implemented. Ordinary groups retain their independent controls. New network screens have fresh connection links; local audio devices may need remapping on another computer.
- Legacy, untyped templates remain scenes by default; use their context menu to move a mistakenly saved group into Groups. On startup, recovery of a previous session takes priority. Otherwise choose a prepared scene, create a new one or continue without a scene. Disable this prompt in Settings. The mixer expands upward from its header above the player (collapsed by default, remembered between launches). The playlist drawer overlays the mixer without changing layout. Its scene/group and individual-screen tabs have separate drag-reorderable rows; the tab order is stored with the session without moving physical screens. Screen previews reuse decoded thumbnail canvases instead of flashing a broken image. The scene and nested group playlists' Autoplay with scene option is enabled by default and saved in the template. Shared multi-screen music probes clocks every ten seconds and gently adjusts playback rate within one percent; visual/video/atmosphere drift and inter-track preparation gaps remain. Sound pads resize to fill every available row, including partially filled pages.
- Group synchronization coordinates starts and seeks; continuous drift correction is limited to shared multi-screen music. Interactive battle maps remain local-screen only. Network browser audio still requires the user's activation gesture.
