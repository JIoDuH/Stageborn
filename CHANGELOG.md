# 1.1.0 — Web Source & Multi-Screen Selection — 2026-12-18

- Recover missing media references without replacing library identity.
- Display trusted local Web Sources, including Foundry VTT player clients, on local screens; switch between World and Battle with cinematic transitions.
- Control the existing Web Source from the controller; detach inactive views to reduce background rendering.
- Preserve matching live Web Source clients during session restoration; signing in again after a full restart may be necessary.
- Select multiple local and network screens with Ctrl/Shift and send visual media using existing controls.
- Fix transition layering and reduce switching flicker; guard SSE writes during network shutdown.
- Display the application version dynamically through Electron.
- Add regression tests and streamline development builds.

Validation: Windows and Debian 12/13 automated checks passed (CI run 50314546670). Full Windows and Linux packages and checksum generation succeeded (Native packages run 50314832781, commit b2117e1). The maintainer reported 4/4 final smoke checks passed: Linux launch, Classic and Relic version display, and Windows launch. Not every OS/package combination was manually tested. Published on 2026-12-18. All four binary SHA-256 checks passed; production npm audit reported zero findings. Tag-triggered workflow 50334250093 passed all five jobs and preserved the original release assets. This is not a full security or platform validation.

# 1.0.0 — First Public Release — 2026-12-17

- Prepare Windows NSIS and portable packages, Debian DEB and AppImage packages.
- Add cross-platform package build workflow and checksum artifacts.
- No intentional application feature changes.


## Internal development history

# 1.1.14.1 — Video Control Rollback

- Remove experimental video transport UI and state polling.
- Restore per-screen video volume and mute in the mixer.
- Retain automatic looping, player-side input restrictions and Electron installation repair.

## 1.1.14-fix

Compact video controls, shared slider styles, single video volume and mute control, explicit video state queries and event-based reports. Added controller and renderer unit tests. Actual Electron playback and Windows launch remain unverified.

# 1.1.14 — Video Control & Reliability

- Per-screen video transport, seek, loop and mixer volume.
- Disable player-side PiP and spacebar playback.
- Explicit Electron repair with platform diagnostics.
- Dependency audit and cross-platform runtime validation pending.

# 1.1.13 — Modular Architecture

- Extract renderer HTML, CSS and ordered source sections; assemble deterministic runtime bundles.
- Move Electron entry point, preload, audio and network code into src.
- Extract HTTP JSON, SSE and media range streaming modules.
- Preserve existing URLs, storage keys and dependencies. Add development launchers and network smoke test.
- Full GUI and hardware regression testing pending.

## 1.1.12 — Workspace Polish

- Версия отображается только в нижней строке пульта.
- Сворачивание свойств экрана освобождает место для звуковой панели; состояние сохраняется локально.
- Выбранная вкладка сохраняется при сворачивании; сетевые и локальные экраны используют одинаковую компоновку.

## 1.1.11 — Stageborn Connect

- Relic: plain red buttons and parchment context menu.
- Network session type and access key persistence, reconnect, short URLs and local QR dialog.
- Broom icon for library clearing.

## 1.1.10 — Media Profiles

- Постоянные профили оформления материалов, независимые временные настройки экранов.
- Прямая кнопка очистки медиатеки с подтверждением.

## 1.1.9 — Media Engine / Media Preview

- Локальный предпросмотр изображений, видео и музыки через ПКМ или двойной щелчок.
- Свойства материала, масштабирование изображений, управление воспроизведением.
- Убрана подпись имени файла на экранах.

## 1.1.8 — Media Engine

- Компактное меню с выравниванием слева.
- Скрытый запуск локального экрана, рамка заглушки по краям.
- Совместное проявление рамки и изображения при переходах.

## 1.1.7 — Media Engine

- Компактная медиатека и контекстное меню с SVG-значками.
- Растворение по умолчанию; переходы к заглушке и от неё.
- Инструкция Windows 10.

## 1.1.6 — Media Engine

- Импорт файлов и деревьев папок через Drag & Drop.
- Контекстные массовые действия и отображаемые названия.

## 1.1.5 — Media Engine

- Независимое раскрытие веток и выбор коллекций.
- Удаление коллекций и деревьев с выбором сохранения материалов; оригиналы и общие материалы защищены.
- Естественная числовая сортировка имён.

## 1.1.4 — Media Engine

- Увеличены кнопки материалов; поиск #тегов; сворачиваемые коллекции.
- Ленивые миниатюры 320 px с последовательной генерацией и Cache API.

## 1.1.3 — Media Engine

- Виртуальные коллекции, вложенность, теги, избранное, импорт каталогов.
- Метаданные коллекций сохраняются отдельно от оригиналов.

## Media Engine 1.1.2 — Screen Fix

- READY не отправляет выделенный материал медиатеки.
- Новый экран получает CLEAR_SCREEN; восстановление использует только назначенный экрану материал.
- Недоступный оригинал не отправляется.

## Media Engine Preview 1 — Persistent Library

- Постоянные ссылки на оригиналы без порога 512 МиБ.
- Потоковое чтение локальных и сетевых материалов, HTTP Range.
- Сохранение старых записей и ключей сессий.

## Foundation Preview 10 — Screen Cards

- Цветные индикаторы состояния экранов, подсказки и двухстрочные названия.
- Отдельная фиксированная область кнопок управления.

## Foundation Preview 9 — Native Identity

- Собственный заголовок пульта и стилизованные диалоги подтверждения и ввода.
- Нативные окна экранов и выбор файлов сохранены.

## Foundation Preview 8 — Interface Refinements

- Русские названия сетевых экранов, Web вместо Chromecast в аудиовыходах.
- Компактное обновление аудиоустройств, скрытие статуса «Микшер активен», удаление повторного заголовка.
- Повторное открытие актуальных ссылок с прежним токеном.

## Foundation Preview 7 — Network Interfaces

- Подписи сетевых IPv4-интерфейсов и отдельные кнопки копирования.
- Ethernet и Wi-Fi в начале списка; виртуальные интерфейсы сохранены.
- Тип определяется по имени адаптера и признаку Wi-Fi в Linux.

## Foundation Preview 4

- Electron postinstall verification and repair; removed legacy launchers.
- Reduced remote effect canvas and fog resolution, disabled wet-glass pass in Auto/Performance.
- Remote video autoplay fallback and media error details.

## Foundation Preview 1

- Экспериментальная оболочка Electron и локальный Node.js сервер.
- Сохранён браузерный режим для Chromecast.
- Конфигурация упаковки Linux/Windows; бинарные пакеты не собраны.

# История изменений Stageborn

## Development Build - Branding

- Утверждённая эмблема с тремя рубиновыми зеркалами.
- Обновлены логотип пульта, экран ожидания, иконки и README.

## Development Build

- Начальная сборка новой линейки разработки.
- Самостоятельная идентичность, документация и ресурсы бренда.
- Независимый профиль браузера и пространство локальных данных.
- Лицензия AGPL-3.0-only.

## Foundation Preview 2

- Экспериментальные сетевые экраны, HTTP-очередь команд и токены.
- Скрипт восстановления Electron Linux x64 из кэша.

## Foundation Preview 3

- SSE transport, binary media uploads, HTTP Range, remote effect quality and diagnostics, Linux prestart recovery.

## Foundation Preview 5
- Direct disk references for newly imported media, HTTP Range; large files (>512 MiB) session-only.
- SSE disconnect notification and media cleanup.
- Electron allowScripts configuration; metadata-based video readiness.

## Foundation Preview 6
- SSE presence and 2-second heartbeat, 15-second timeout.
- Reconnect restores visual scene; audio context status and gesture retry.
