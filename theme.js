// SPDX-License-Identifier: AGPL-3.0-only
(function(root){
  'use strict';
  const english = {
  "Настройки": "Settings",
  "Оформление": "Theme",
  "Язык": "Language",
  "ИСКУССТВО ОЖИВЛЯТЬ ИСТОРИИ": "THE ART OF BRINGING STORIES TO LIFE",
  "Игровые сессии": "Game sessions",
  "Управление сессией": "Manage session",
  "Сохранить": "Save",
  "Сохранить как…": "Save as…",
  "Восстановить": "Restore",
  "Удалить сессию": "Delete session",
  "Экраны": "Screens",
  "Выберите экран для управления.": "Select a screen to control.",
  "＋ Добавить экран": "＋ Add screen",
  "＋ Добавить сетевой экран": "＋ Add network screen",
  "Микшер": "Mixer",
  "Медиатека": "Media library",
  "Иллюстрации, видео и музыка для вашей истории.": "Images, video and music for your story.",
  "＋ Файлы": "＋ Files",
  "＋ Папка": "＋ Folder",
  "＋ Коллекция": "＋ Collection",
  "▶ Отправить": "▶ Send",
  "◇ Очистить экран": "◇ Clear screen",
  "Все": "All",
  "Изображения": "Images",
  "Видео": "Video",
  "Музыка": "Music",
  "Настройки экрана": "Screen settings",
  "Изображение": "Image",
  "Атмосфера": "Atmosphere",
  "Звуки": "Sounds",
  "＋ Добавить звук": "＋ Add sound",
  "■ Все": "■ All",
  "Музыкальный плейлист": "Music playlist",
  "Музыкальное сопровождение выбранного экрана.": "Music for the selected screen.",
  "＋ Добавить выбранное": "＋ Add selected",
  "Отмена": "Cancel",
  "Исходный код": "Source code",
  "Поиск по имени или #тегу…": "Search by name or #tag…",
  "Поиск материалов": "Search media",
  "Свернуть": "Minimize",
  "Развернуть / восстановить": "Maximize / restore",
  "Закрыть": "Close",
  "Stageborn — Пульт": "Stageborn — Controller",
  "Игровая сессия": "Game session",
  "Управление экранами": "Screen controls",
  "Коллекции": "Collections",
  "Предыдущий трек": "Previous track",
  "Следующий трек": "Next track",
  "Воспроизведение": "Play",
  "Стоп": "Stop",
  "Громкость музыки": "Music volume",
  "Перемотка музыки": "Seek music",
  "Открыть плейлист": "Open playlist",
  "Очистить плейлист": "Clear playlist",
  "Удалить трек": "Remove track",
  "Переместить выше": "Move up",
  "Переместить ниже": "Move down",
  "Последовательное воспроизведение": "Sequential playback",
  "Случайное воспроизведение": "Shuffle playback",
  "Одиночное воспроизведение": "Single playback",
  "Добавить выбранное в плейлист": "Add selected to playlist",
  "Перемешать порядок треков": "Shuffle track order",
  "Свернуть свойства экрана": "Collapse screen properties",
  "Контейнеры плейлистов": "Playlist targets",
  "Название": "Name",
  "Подтвердить": "Confirm",
  "Очистить": "Clear",
  "Удалить": "Delete",
  "Пульт": "Controller",
  "Экран ": "Screen ",
  "Изображение и переходы": "Image and transitions",
  "Растворение": "Fade",
  "Тьма": "Darkness",
  "Выцветание": "Radiance",
  "Завеса тумана": "Mist",
  "Ослепление": "Sunblind",
  "Мгновенно": "Instant",
  "Переход": "Transition",
  "Длительность, сек.": "Duration, sec.",
  "Яркость, %": "Brightness, %",
  "Контрастность, %": "Contrast, %",
  "Насыщенность, %": "Saturation, %",
  "Звуковая атмосфера": "Sound atmosphere",
  "Живые обои": "Live wallpapers",
  "Без эффекта": "No effect",
  "Дождь": "Rain",
  "Гроза": "Storm",
  "Снег": "Snow",
  "Стелющийся туман": "Ground fog",
  "Светлячки": "Fireflies",
  "Искры и угольки": "Sparks and embers",
  "Опадающие листья": "Falling leaves",
  "Магические частицы": "Magic particles",
  "Интенсивность": "Intensity",
  "Скорость": "Speed",
  "Громкость атмосферы": "Atmosphere volume",
  " Звуки атмосферы": " Atmosphere sounds",
  "Проверить звук атмосферы": "Test atmosphere sound",
  "Выберите атмосферу": "Select atmosphere",
  "Web Source: адрес": "Web Source: address",
  "Бой → Мир": "Battle → World",
  "Мир → Бой": "World → Battle",
  "Переподключить Web Source": "Reconnect Web Source",
  "Управление Web Source": "Web Source controls",
  "Адрес веб-клиента (HTTP/HTTPS):": "Web client address (HTTP/HTTPS):",
  "Недопустимый адрес Web Source": "Invalid Web Source address",
  "Web Source подключён": "Web Source connected",
  "Развернуть свойства экрана": "Expand screen properties",
  "Нет визуального материала": "No visual media",
  "Выберите или добавьте экран.": "Select or add a screen.",
  "Нет открытых экранов": "No open screens",
  "Выбрать Пульт": "Select controller",
  "Локальный звук": "Local audio",
  "Выбрать экран": "Select screen",
  "Подключён": "Connected",
  "Соединение потеряно": "Connection lost",
  "Ожидание подключения": "Waiting for connection",
  "Звук активен": "Audio active",
  "Звук заблокирован": "Audio blocked",
  "Переименовать экран": "Rename screen",
  "Закрыть экран": "Close screen",
  "Рамка экрана": "Screen frame",
  "Оригинальная": "Original",
  "Дварфийская": "Dwarven",
  "Готическая": "Gothic",
  "Янтарная": "Amber",
  "Имперская": "Imperial",
  "Без рамки": "No frame",
  "Показать ссылки подключения": "Show connection links",
  "Рамка": "Frame",
  "Аудиовыход": "Audio output",
  "Аудиовыход ": "Audio output ",
  "По умолчанию": "Default",
  "Web — звук вкладки": "Web — tab audio",
  "Сохранённое устройство (недоступно)": "Saved device (unavailable)",
  "Обновить список аудиоустройств": "Refresh audio devices",
  "Разрешить аудиовыход": "Allow audio output",
  "Общая громкость": "Master volume",
  "Громкость ": "Volume ",
  "Без звука": "Mute",
  "Без звука: ": "Mute: ",
  "Отправить на выбранные экраны": "Send to selected screens",
  "Отправить на экран": "Send to screen",
  "▶ Продолжить": "▶ Resume",
  "Ⅱ Пауза": "Ⅱ Pause",
  "Выбрано: ": "Selected: ",
  "Музыка не играет": "No music playing",
  "Пауза": "Pause",
  "Продолжить": "Resume",
  "Экран не выбран": "No screen selected",
  "Сначала открой экран телевизора и выбери его.": "Open and select a display first.",
  "Выберите экран, чтобы настроить его музыкальное сопровождение.": "Select a screen to configure its music.",
  "Плейлист пуст. Выбери аудиофайл в медиатеке и добавь его сюда.": "Playlist is empty. Select audio in the library and add it here.",
  "♫ играет": "♫ playing",
  "Ⅱ пауза": "Ⅱ paused",
  "♫ Сейчас играет: ": "♫ Now playing: ",
  "♫ Музыка воспроизводится.": "♫ Music is playing.",
  "Пауза: ": "Paused: ",
  "Воспроизведение приостановлено.": "Playback paused.",
  "Готов к воспроизведению.": "Ready to play.",
  "Плейлист пуст.": "Playlist is empty.",
  "Сначала добавь музыку в плейлист.": "Add music to the playlist first.",
  "Музыка приостановлена.": "Music paused.",
  "Воспроизведение продолжено.": "Playback resumed.",
  "Случайный порядок плейлиста обновлён.": "Shuffle order refreshed.",
  "Плейлист очищен.": "Playlist cleared.",
  "Очистить музыкальный плейлист этого экрана?": "Clear this screen's music playlist?",
  "Новое название экрана:": "New screen name:",
  "Название экрана не может быть пустым.": "Screen name cannot be empty.",
  "Экраны не выбраны.": "No screens selected.",
  "Дождись завершения записи медиатеки.": "Wait for the library write to finish.",
  "Закрыть Stageborn и завершить трансляции?": "Close Stageborn and end broadcasts?",
  "Добавьте материалы в медиатеку и откройте экран, чтобы начать историю.": "Add media to the library and open a screen to begin the story.",
  "ЛКМ — запуск / стоп · ПКМ — настройки": "Left click — play / stop · Right click — settings",
  "Очистить медиатеку": "Clear media library",
  "Коллекции ▾": "Collections ▾",
  "Коллекции ▸": "Collections ▸",
  "Двойной щелчок — запуск трека. Перетащите треки для изменения порядка.": "Double-click to play. Drag tracks to reorder.",
  "Поддержать автора": "Support the author",
  "Случайный": "Shuffle",
  "Последовательный": "Sequential",
  "Одиночный": "Single",
  "▶ Старт": "▶ Start",
  "■ Стоп": "■ Stop",
  "⏮ Предыдущий": "⏮ Previous",
  "⏭ Следующий": "⏭ Next",
  "Режим воспроизведения": "Playback mode",
  "Если Stageborn помогает оживлять ваши истории, вы можете поддержать её автора на Boosty.": "If Stageborn helps bring your stories to life, you can support its author on Boosty.",
  "Настройка звука": "Sound settings",
  "Аудиофайл": "Audio file",
  "Пиктограмма": "Icon",
  "Громкость, %": "Volume, %",
  "Зацикливание": "Loop",
  "Выберите отдельный звуковой файл": "Choose a separate audio file",
  " · ПКМ: настройки": " · Right click: settings",
  "Добавлено: ": "Added: ",
  "Наблюдение за файлом недоступно: ": "File monitoring unavailable: ",
  "Недоступных оригиналов: ": "Unavailable originals: ",
  "Восстановлено оригиналов: ": "Restored originals: ",
  "Недоступно наблюдение за файлами: ": "Files without monitoring: ",
  "Оригинальный файл восстановлен: ": "Original file restored: ",
  "Оригинальный файл недоступен: ": "Original file unavailable: ",
  "Запущен плейлист: ": "Playlist started: ",
  "Плейлист остановлен на ": "Playlist stopped on ",
  "Удалено из плейлиста: ": "Removed from playlist: ",
  "Хроники приключений": "Adventure chronicles",
  "История ждёт своего начала": "The story awaits its beginning",
  "Экран отключён. Ведущий завершил трансляцию. Ожидание восстановления соединения…": "Screen disconnected. The host ended the broadcast. Waiting for reconnection…",
  "Выбрано: 0": "Selected: 0"
};
  const keys={theme:'stageborn-ui-theme',language:'stageborn-ui-language'};
  function normalizeTheme(value){return value==='relic'?'relic':'classic';}
  function normalizeLanguage(value){return value==='en'?'en':'ru';}
  function readSettings(storage){
    const read=key=>{try{return storage.getItem(key);}catch{return null;}};
    return {theme:normalizeTheme(read(keys.theme)),language:normalizeLanguage(read(keys.language))};
  }
  function translate(value,language){
    return language==='en'&&Object.hasOwn(english,value)?english[value]:value;
  }
  function mount(document,storage){
    const settings=readSettings(storage);
    const theme=document.getElementById('uiTheme'), language=document.getElementById('uiLanguage');
    const attributes=[];
    for(const element of document.querySelectorAll('[title],[aria-label],[placeholder]')){
      for(const name of ['title','aria-label','placeholder']){
        const value=element.getAttribute(name);
        if(value&&Object.hasOwn(english,value))attributes.push({element,name,value});
      }
    }
    function apply(){
      document.documentElement.dataset.theme=settings.theme;
      document.documentElement.lang=settings.language;
      if(theme&&language)document.title=translate('Stageborn — Пульт',settings.language);
      if(theme)theme.value=settings.theme;
      if(language)language.value=settings.language;
      for(const element of document.querySelectorAll('[data-i18n]'))element.textContent=translate(element.dataset.i18n,settings.language);
      for(const {element,name,value} of attributes)element.setAttribute(name,translate(value,settings.language));
    }
    const listeners=new Set();
    const ui={t:value=>translate(value,settings.language),get language(){return settings.language;},setLanguage(value){change('language',value);},onLanguageChange(listener){listeners.add(listener);return ()=>listeners.delete(listener);}};
    function change(key,value){
      settings[key]=key==='theme'?normalizeTheme(value):normalizeLanguage(value);
      apply();
      try{storage.setItem(keys[key],settings[key]);}catch(error){console.warn('Unable to save UI preference',error);}
      if(key==='language')for(const listener of listeners)listener();
    }
    theme?.addEventListener('change',()=>change('theme',theme.value));
    language?.addEventListener('change',()=>change('language',language.value));
    apply();
    return ui;
  }
  const api={readSettings,translate,normalizeTheme,normalizeLanguage,mount};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.stagebornUI=mount(root.document,root.localStorage);
})(typeof window==='undefined'?globalThis:window);
