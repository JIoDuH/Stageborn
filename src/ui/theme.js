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
  "Название": "Name"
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
      document.title=translate('Stageborn — Пульт',settings.language);
      theme.value=settings.theme;
      language.value=settings.language;
      for(const element of document.querySelectorAll('[data-i18n]'))element.textContent=translate(element.dataset.i18n,settings.language);
      for(const {element,name,value} of attributes)element.setAttribute(name,translate(value,settings.language));
    }
    function change(key,value){
      settings[key]=key==='theme'?normalizeTheme(value):normalizeLanguage(value);
      apply();
      try{storage.setItem(keys[key],settings[key]);}catch(error){console.warn('Unable to save UI preference',error);}
    }
    theme.addEventListener('change',()=>change('theme',theme.value));
    language.addEventListener('change',()=>change('language',language.value));
    apply();
  }
  const api={readSettings,translate,normalizeTheme,normalizeLanguage,mount};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else mount(root.document,root.localStorage);
})(typeof window==='undefined'?globalThis:window);
