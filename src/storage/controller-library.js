  // Постоянная медиатека: ссылки на оригиналы и устаревшие Blob-записи в IndexedDB.
  let libraryDB;
  let libraryReady = false;
  let pendingWrites = 0;
  const fileKeys = new WeakMap();
  function syncMediaWatch(){
    window.stagebornFiles?.watch?.([...new Set(files.map(file=>file.path).filter(Boolean))]).then(failed=>{for(const path of failed)reportMediaBatch('watch',path);}).catch(console.warn);
  }
  const mediaStateVersions=new WeakMap();
  async function applyMediaState(state,report=reportMediaState){
    if(state.watchUnavailable){if(files.some(file=>file.path===state.path))report('watch',state.path);return;}
    const file=files.find(file=>file.path===state.path);
    if(!file)return;
    const version=(mediaStateVersions.get(file)||0)+1;
    mediaStateVersions.set(file,version);
    if(state.missing){if(file.missing)return;file.missing=true;}
    else if(file.missing){
      try{
        const ref=await window.stagebornFiles.restore(state.path,file.type);
        if(!ref||!files.includes(file)||file.path!==state.path||mediaStateVersions.get(file)!==version)return;
        Object.assign(file,ref,{sourceId:ref.id,missing:false});
      }catch{return;}
    }else{file.size=state.size;file.lastModified=state.lastModified;return;}
    report(file.missing?'missing':'restored',file.name,file.path);
  }
  function reportMediaState(kind,name){
    if(kind!=='watch'){invalidateMediaCatalogIndex();render();renderScreens();renderPlaylist();}
    say(t(kind==='watch'?'Наблюдение за файлом недоступно: ':kind==='missing'?'Оригинальный файл недоступен: ':'Оригинальный файл восстановлен: ')+name);
  }
  function createMediaStateReporter({delay=150,schedule=setTimeout}={}){
    let timer=null;
    const pending=new Map();
    return (kind,name,identity=name)=>{
      if(!pending.has(kind))pending.set(kind,new Set());
      pending.get(kind).add(identity);
      if(timer!==null)return;
      timer=schedule(()=>{
        timer=null;
        const groups=[...pending];pending.clear();
        if(groups.some(([kind])=>kind!=='watch')){invalidateMediaCatalogIndex();render();renderScreens();renderPlaylist();}
        const labels={missing:'Недоступных оригиналов: ',restored:'Восстановлено оригиналов: ',watch:'Недоступно наблюдение за файлами: '};
        say(groups.map(([kind,names])=>t(labels[kind])+names.size).join(' · '));
      },delay);
    };
  }
  const reportMediaBatch=createMediaStateReporter();
  window.stagebornFiles?.onState?.(state=>{applyMediaState(state,reportMediaBatch).catch(console.error);});
  function mediaRecord(file) {
    if(file.path) return {name:file.name,mime:file.type,path:file.path,size:file.size,lastModified:file.lastModified,kind:mediaKind(file)};
    return { name: file.name, mime: file.type, lastModified: file.lastModified,
      kind: mediaKind(file), data: file.slice(0, file.size, file.type) };
  }
  async function restoreFile(record) {
    if(record.path){try{const ref=await window.stagebornFiles.restore(record.path,record.mime);return {...record,...ref,sourceId:ref.id};}catch(e){return {...record,type:record.mime,missing:true,url:"/network/local-media?id=missing"};}}
    if (record instanceof File) return record;
    if (!(record.data instanceof Blob)) throw new Error('Некорректная запись медиатеки');
    const file = new File([record.data], record.name, {type: record.mime || '', lastModified: record.lastModified});
    if (['audio','image','video'].includes(record.kind)) mediaKinds.set(file, record.kind);
    return file;
  }
  function openLibrary() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('stageborn-library', 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        const old = db.objectStoreNames.contains('library')
          ? req.transaction.objectStore('library') : db.createObjectStore('library');
        const store = db.createObjectStore('media', {autoIncrement: true});
        const read = old.get('files');
        read.onsuccess = () => {
          for (const file of Array.isArray(read.result) ? read.result : []) {
            store.add(file);
          }
          old.delete('files');
        };
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => say('Закрой другие вкладки пульта для обновления медиатеки.');
    });
  }
  function libraryTransaction(mode, action) {
    return new Promise((resolve, reject) => {
      const tx = libraryDB.transaction('media', mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error('Запись отменена'));
      try { result = action(tx.objectStore('media')); }
      catch (error) { tx.abort(); reject(error); }
    });
  }
  window.addEventListener('beforeunload', event => {
    if (pendingWrites) { event.preventDefault(); event.returnValue = ''; }
  });
  async function restoreFilesBounded(records, restore, concurrency=8) {
    const restored=new Array(records.length);
    let next=0;
    async function worker(){
      while(next<records.length){
        const index=next++;
        restored[index]=await restore(records[index]);
      }
    }
    await Promise.all(Array.from({length:Math.min(concurrency,records.length)},worker));
    return restored;
  }
  async function restoreLibrary() {
    try {
      libraryDB = await openLibrary();
      const result = await libraryTransaction('readonly', store => ({files: store.getAll(), keys: store.getAllKeys()}));
      files = await restoreFilesBounded(result.files.result, restoreFile);
      files.forEach((file, i) => fileKeys.set(file, result.keys.result[i]));
      selected = -1;
      libraryReady = true;
      syncMediaWatch();
      say(t('Восстановлено файлов: ') + files.length + t(' (изображения: ') + files.filter(isImage).length + t(', видео: ') + files.filter(isVideo).length + t(', музыка: ') + files.filter(isAudio).length + ')');
    } catch (error) {
      console.error(error);
      say(t('Не удалось открыть постоянную медиатеку: ') + error.message);
    }
    render();
  }
  async function changeLibrary(action, apply, message) {
    if (!libraryReady || pendingWrites) return say('Дождись завершения операции с медиатекой.');
    pendingWrites++;
    say('Сохранение медиатеки…');
    try {
      const result = await libraryTransaction('readwrite', action);
      apply(result);
      syncMediaWatch();
      render();
      say(message);
    } catch (error) {
      console.error(error);
      say(t('Не удалось сохранить медиатеку: ') + error.message);
    } finally { pendingWrites--; }
  }
  async function addFiles(added, folderImport=false, dropTarget=collectionId, scanned=null) {
    if (!added.length && !scanned?.folders.length) return say('Поддерживаемые файлы не выбраны.');
    if(!libraryReady || pendingWrites)return say('Дождись завершения операции с медиатекой.');
    const persistent=[];const importedFolders=new Map();let skipped=scanned?.skipped||0;const existingByPath = new Map();
    for (const file of files) {
      if (file.path && !existingByPath.has(file.path)) existingByPath.set(file.path, file);
    }
    const paths = new Set(existingByPath.keys());
    pendingWrites++;
    const base=catalog.folders.some(f=>f.id===dropTarget)?dropTarget:null;
    const makePath=parts=>parts.reduce((parent,part)=>ensureFolder(part,parent),base);
    for(const parts of scanned?.folders||[])makePath(parts);
    try {for(const file of added){try{const ref=scanned?await window.stagebornFiles.restore(file.path,''):await window.stagebornNetwork.register(file);if(!ref){skipped++;continue;}let target=scanned?makePath(file.parts):base;if(folderImport){target=null;for(const part of (file.webkitRelativePath||file.name).split('/').slice(0,-1))target=ensureFolder(part,target);}if(paths.has(ref.path)){const existing=existingByPath.get(ref.path);if(existing&&target){const m=metaFor(existing);m.folders=[...new Set([...m.folders,target])];catalog.meta[keyFor(existing)]=m;}if(!existing&&target){const prior=importedFolders.get(ref.path)||[];importedFolders.set(ref.path,[...new Set([...prior,target])]);}skipped++;continue;}importedFolders.set(ref.path,target?[target]:[]);paths.add(ref.path);persistent.push({...ref,sourceId:ref.id,name:file.name,type:ref.type});}catch(e){skipped++;console.warn(e);}}}finally{pendingWrites--;}
    if(!persistent.length){saveCatalog();render();return say(t('Импорт завершён. Новых файлов: 0 · Пропущено: ')+skipped);}
    return changeLibrary(store => persistent.map(file => store.add(mediaRecord(file))), requests => {
      persistent.forEach((file, i) => {fileKeys.set(file, requests[i].result);const target=importedFolders.get(file.path);catalog.meta[keyFor(file)]={folders:target||[],tags:[],favorite:false};});saveCatalog();
      files = files.concat(persistent);
      selected = files.length - 1;selection.clear();if(files[selected])selection.add(files[selected]);
    }, t('Добавлено файлов: ') + persistent.length + t(' · Пропущено: ')+skipped);
  }


  // Relink a missing disk reference without changing its persistent library key.
  async function recoverMaterial(file, replacement) {
    if (!libraryReady || pendingWrites || !files.includes(file) || !file.missing || !file.path) return false;
    if (!replacement || !['image','audio','video'].includes(mediaKind(file)) || mediaKind(replacement) !== mediaKind(file)) { say('Выбери файл того же типа.'); return false; }
    pendingWrites++;
    try {
      const ref = await window.stagebornFiles.register(replacement);
      if (!ref || !ref.path || files.some(f => f !== file && f.path === ref.path)) {
        say('Файл недоступен или уже есть в медиатеке.'); return false;
      }
      const key = fileKeys.get(file);
      if (key == null) throw new Error('Missing library key');
      const next = {...ref, name: replacement.name, sourceId: ref.id, missing: false};
      if (mediaKind(next) !== mediaKind(file)) { say('Тип оригинала не совпадает.'); return false; }
      await libraryTransaction('readwrite', store => store.put(mediaRecord(next), key));
      Object.assign(file, next);
      syncMediaWatch();
      invalidateMediaCatalogIndex();
      try {
        for (const screen of screens.values()) for (const track of screen.playlist || []) if (track.file === file) track.name = file.name;
        render(); renderScreens(); renderPlaylist();
      } catch (error) { console.error(error); say('Оригинал сохранён. Обнови интерфейс перезапуском приложения.'); return true; }
      say(t('Оригинал восстановлен: ') + file.name + t('. При необходимости отправь материал на экран повторно.'));
      return true;
    } catch (error) {
      say(t('Не удалось восстановить оригинал: ') + error.message);
      return false;
    } finally { pendingWrites--; }
  }
  function chooseRecoveryFile(file) {
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = mediaKind(file) + '/*';
    picker.addEventListener('change', () => {
      if (picker.files[0]) recoverMaterial(file, picker.files[0]);
    }, {once:true});
    picker.click();
  }

  // Reuse the library's normal import and disk registration for layer originals.
  async function importBattlemapLayer(file){return importSessionMedia(file);}
  async function importSessionMedia(file){
    if(!libraryReady||pendingWrites)throw Error('library busy');
    const ref=await window.stagebornNetwork.register(file);
    if(!ref?.path)throw Error('media unavailable');
    const existing=files.find(f=>f.path===ref.path&&!f.missing);
    if(existing)return existing;
    if(files.some(f=>f.path===ref.path))throw Error('recover original first');
    if(pendingWrites)throw Error('library busy');
    const material={...ref,sourceId:ref.id,name:file.name,type:ref.type};
    pendingWrites++;
    try{
      const req=await libraryTransaction('readwrite',store=>store.add(mediaRecord(material)));
      fileKeys.set(material,req.result);files=files.concat(material);
      syncMediaWatch();invalidateMediaCatalogIndex();render();
      return material;
    }finally{pendingWrites--;}
  }
