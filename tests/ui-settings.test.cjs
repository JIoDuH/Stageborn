const test=require('node:test');
const assert=require('node:assert/strict');
const {readSettings,translate,normalizeTheme,normalizeLanguage}=require('../src/ui/theme.js');
test('legacy theme preference is preserved and English is the default',()=>{
  assert.deepEqual(readSettings({getItem:key=>key==='stageborn-ui-theme'?'relic':null}),{theme:'relic',language:'en'});
});
test('invalid or inaccessible preferences use safe defaults',()=>{
  assert.deepEqual(readSettings({getItem(){throw Error('denied');}}),{theme:'classic',language:'en'});
  assert.equal(normalizeTheme('unknown'),'classic');
  assert.equal(normalizeLanguage('unknown'),'en');
});
test('translations are reversible and unknown strings remain unchanged',()=>{
  assert.equal(translate('Настройки','en'),'Settings');
  assert.equal(translate('Настройки','ru'),'Настройки');
  assert.equal(translate('custom filename.png','en'),'custom filename.png');
  assert.equal(translate('constructor','en'),'constructor');
});

test('language switching updates labels without changing theme or user data',()=>{
  const {mount}=require('../src/ui/theme.js');
  const values=new Map([['stageborn-ui-theme','relic']]);
  const storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  const control=()=>({value:'',handlers:{},addEventListener(name,fn){this.handlers[name]=fn;}});
  const theme=control(),language=control();
  const label={dataset:{i18n:'Настройки'},textContent:''};
  const document={documentElement:{dataset:{}},getElementById:id=>id==='uiTheme'?theme:language,querySelectorAll:selector=>selector==='[data-i18n]'?[label]:[]};
  const ui=mount(document,storage);
  let count=0;const stop=ui.onLanguageChange(()=>count++);
  language.value='en';language.handlers.change();
  assert.equal(label.textContent,'Settings');
  assert.equal(ui.t('Дождь'),'Rain');
  assert.equal(document.documentElement.lang,'en');
  assert.equal(document.documentElement.dataset.theme,'relic');
  assert.equal(values.get('stageborn-ui-language'),'en');
  assert.equal(ui.t('my-file.png'),'my-file.png');
  theme.value='classic';theme.handlers.change();
  assert.equal(count,1);
  stop();language.value='ru';language.handlers.change();
  assert.equal(label.textContent,'Настройки');
  assert.equal(count,1);
});

test('display page can use language service without settings controls',()=>{
 const {mount}=require('../src/ui/theme.js');
 const label={dataset:{i18n:'Хроники приключений'}};
 const document={documentElement:{dataset:{}},getElementById:()=>null,querySelectorAll:s=>s==='[data-i18n]'?[label]:[]};
 const ui=mount(document,{getItem:()=>null,setItem(){}});
 ui.setLanguage('en');
 assert.equal(label.textContent,'Adventure chronicles');
 assert.equal(document.documentElement.lang,'en');
 ui.setLanguage('ru');
 assert.equal(label.textContent,'Хроники приключений');
 ui.setLanguage('invalid');
 assert.equal(label.textContent,'Adventure chronicles');
});

test('screen language changes preserve custom titles and reject invalid values',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require('node:path').join(__dirname,'../src/screens/renderer-bootstrap.js'),'utf8');
 const fn=source.match(/function setScreenLanguage\(language\)\{[\s\S]*?\n\}/)[0];
 let language='ru';const {translate}=require('../src/ui/theme.js');
 const context={window:{stagebornUI:{setLanguage:v=>language=v,t:v=>translate(v,language)}},document:{title:''},screenId:'screen-9',displayNumber:2,customScreenName:false,screenName:'Экран 2'};
 vm.createContext(context);vm.runInContext(fn,context);
 context.setScreenLanguage('en');assert.equal(context.document.title,'Stageborn — Screen 2');
 context.customScreenName=true;context.document.title='Stageborn — Гроза';context.setScreenLanguage('ru');assert.equal(context.document.title,'Stageborn — Гроза');
 context.setScreenLanguage('invalid');assert.equal(language,'ru');
});

test('static localization markers and Russian accessibility labels have English translations',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const {translate}=require('../src/ui/theme.js');
 for(const file of ['index.html','screen.html']){
 const html=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 for(const match of html.matchAll(/(?:data-i18n|title|aria-label|placeholder)="([^"]*[А-Яа-яЁё][^"]*)"/g))assert.notEqual(translate(match[1],'en'),match[1],file+': '+match[1]);
 }
});

test('explicit Russian preference survives restart',()=>{assert.equal(readSettings({getItem:key=>key==='stageborn-ui-language'?'ru':null}).language,'ru');});

test('all marked static labels and accessible attributes round-trip in both languages',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const {mount,translate}=require('../src/ui/theme.js');
 for(const file of ['index.html','screen.html']){
  const html=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  const nodes=[...html.matchAll(/data-i18n="([^"]+)"/g)].map(m=>({dataset:{i18n:m[1]},textContent:m[1]}));
  const attrs=[...html.matchAll(/(title|aria-label|placeholder)="([^"]*[А-Яа-яЁё][^"]*)"/g)].map(m=>{const values={[m[1]]:m[2]};return {key:m[1],original:m[2],getAttribute:k=>values[k],setAttribute:(k,v)=>values[k]=v};});
  const doc={documentElement:{dataset:{}},getElementById:()=>null,querySelectorAll:s=>s==='[data-i18n]'?nodes:attrs};
  const ui=mount(doc,{getItem:()=>null,setItem(){}});
  for(const lang of ['en','ru','en']){
   ui.setLanguage(lang);
   for(const node of nodes)assert.equal(node.textContent,translate(node.dataset.i18n,lang));
   for(const node of attrs)assert.equal(node.getAttribute(node.key),translate(node.original,lang));
   if(lang==='en')for(const node of nodes)assert.doesNotMatch(node.textContent,/[А-Яа-яЁё]/);
  }
 }
});

test('renderer status stays canonical and translates in both directions with opaque details',()=>{
 const {mount}=require('../src/ui/theme.js');
 const ui=mount({documentElement:{dataset:{}},getElementById:()=>null,querySelectorAll:()=>[]},{getItem:()=>null,setItem(){}});
 const raw='Ошибка воспроизведения аудио: Гроза.wav';
 assert.equal(ui.status(raw),'Audio playback error: Гроза.wav');
 assert.equal(ui.status('Микшер активен'),'Mixer active');
 ui.setLanguage('ru');assert.equal(ui.status(raw),raw);
 assert.equal(ui.status('Микшер активен'),'Микшер активен');
 ui.setLanguage('en');assert.equal(ui.status(raw),'Audio playback error: Гроза.wav');
 assert.equal(ui.status(undefined),'');
});

test('audio routing and autoplay status labels are translated without changing canonical values',()=>{
 const {translateStatus}=require('../src/ui/theme.js');
 for(const [raw,expected] of [["Web: звук вкладки","Web: tab audio"],["Аудиовыход применён","Audio output applied"],["Выбранное устройство недоступно. Используется выход по умолчанию.","Selected device unavailable. Using default output."],["API аудиоустройств недоступен","Audio device API unavailable"],["Web Audio не поддерживает выбор устройства в этом Chromium","Web Audio device selection is unsupported in this Chromium"],["Браузер заблокировал запуск музыки. Разреши автовоспроизведение звука для Stageborn. После этого нажми «Старт» ещё раз.","The browser blocked music playback. Allow autoplay for Stageborn, then press Start again."],["Не удалось продолжить музыку. Проверь разрешение на воспроизведение звука.","Could not resume music. Check audio playback permissions."]]){
  assert.equal(translateStatus(raw,'en'),expected);
  assert.equal(translateStatus(raw,'ru'),raw);
 }
});

test('notification boundary translates display reports and preserves file names',()=>{
 const {translateStatus}=require('../src/ui/theme.js');
 for(const [raw,expected] of [["Не удалось сохранить коллекции: Гроза.png","Could not save collections: Гроза.png"],["Нельзя переместить коллекцию внутрь себя.","Cannot move a collection into itself."],["Сетевой экран недоступен: Гроза.png","Network screen unavailable: Гроза.png"],["Разреши всплывающие окна для Stageborn.","Allow pop-ups for Stageborn."],["Все экраны закрыты.","All screens closed."],["Коллекция и материалы удалены из медиатеки.","Collection and media removed from library."],["Не удалось загрузить рамку","Could not load frame"],["Музыка остановлена: Гроза.png","Music stopped: Гроза.png"],["♫ Музыка играет: Гроза.png","♫ Music playing: Гроза.png"],["Композиция завершена: Гроза.png","Track finished: Гроза.png"],["Экран очищен. Музыка продолжает играть.","Screen cleared. Music continues playing."],["Ошибка воспроизведения видео","Video playback error"],["Воспроизведение: Гроза.png","Playing: Гроза.png"],["Видео на паузе","Video paused"],["Нажмите на экран для запуска видео","Click the screen to start video"],["Видео: автоматический запуск со звуком заблокирован","Video: autoplay with sound blocked"],["Изображение открыто: Гроза.png","Image opened: Гроза.png"],["Не удалось запустить видео","Could not start video"],["Звук выключен","Sound off"],["Звук включён","Sound on"],["Включите звуки атмосферы","Enable atmosphere sounds"],["Сначала выведите изображение или видео","Display an image or video first"],["Выберите атмосферу и интенсивность выше нуля","Select an atmosphere and intensity above zero"]]){
  assert.equal(translateStatus(raw,'en'),expected);assert.equal(translateStatus(raw,'ru'),raw);
 }
 assert.equal(translateStatus('Музыка остановлена: на экран запущено видео.','en'),'Music stopped: video is playing on the screen.');
});
test('literal controller notices and renderer report labels have dictionary coverage',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const {translate}=require('../src/ui/theme.js');
 for(const [file,pattern] of [['controller.js',/\bsay\(\s*['"]([^'"\n]*[А-Яа-яЁё][^'"\n]*)['"]/g],['screen.js',/\b(?:report|atmosphereStatus|outputStatus)\(['"]([^'"\n]*[А-Яа-яЁё][^'"\n]*)['"]/g],['src/audio/local-audio.js',/\b(?:report|atmosphereStatus|outputStatus)\(['"]([^'"\n]*[А-Яа-яЁё][^'"\n]*)['"]/g]]){
  const source=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  for(const match of source.matchAll(pattern))assert.notEqual(translate(match[1],'en'),match[1],file+': '+match[1]);
 }
});

test('unnamed media notices are translated without mistaking real names for placeholders',()=>{
 const {translateStatus}=require('../src/ui/theme.js');
 for(const [raw,en] of [["Музыка остановлена.","Music stopped."],["♫ Музыка играет.","♫ Music playing."],["Композиция завершена.","Track finished."],["Ошибка воспроизведения аудио.","Audio playback error."],["Воспроизводится видео.","Video playing."],["Изображение открыто.","Image opened."]]){assert.equal(translateStatus(raw,'en'),en);assert.equal(translateStatus(raw,'ru'),raw);}
 assert.equal(translateStatus('Изображение открыто: без названия','en'),'Image opened: без названия');
 assert.equal(translateStatus('♫ Музыка играет: Без названия','en'),'♫ Music playing: Без названия');
});

test('remote display theme is validated without changing local preferences or echoing',()=>{
  const {mount}=require('../src/ui/theme.js');
  const document={documentElement:{dataset:{}},getElementById:()=>null,querySelectorAll:()=>[]};
  const ui=mount(document,{getItem:()=>null,setItem:()=>assert.fail('unexpected preference write')});
  ui.onThemeChange(()=>assert.fail('unexpected echo'));
  ui.applyScreenTheme('relic');
  assert.equal(document.documentElement.dataset.theme,'relic');
  ui.applyScreenTheme('unknown');
  assert.equal(ui.theme,'classic');
});

test('both renderers start with Classic and Relic cannot replace its palette',()=>{
  const manifest=require('../scripts/renderer-manifest.json');
  for(const bundle of ['controller.css','screen.css']){
    assert.equal(manifest[bundle][0],'src/ui/classic.css');
  }
  const fs=require('node:fs');
  const read=name=>fs.readFileSync(require.resolve('../src/ui/'+name+'.css'),'utf8');
  const relic=read('relic');
  assert.doesNotMatch(relic,/(?:^|[;{])\s*(?:color|background(?:-color)?|border-color)\s*:/m);
  for(const [,key] of read('classic').matchAll(/(--[\w-]+):/g)){
    assert.ok(!relic.includes(key+':'),key);
  }
  assert.doesNotMatch(read('controller'),/data-theme=relic/);
});
