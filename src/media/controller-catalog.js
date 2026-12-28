  let mediaCategory='all',selectedMapId=null;const selectedMapIds=new Set();let mapAnchor=null;
  const collectionStorage='stageborn-collections-v1';
  let catalog={folders:[],meta:{},collapsed:false};
  let catalogRevision=0;
  try{const saved=JSON.parse(localStorage.getItem(collectionStorage)||'null');if(saved&&Array.isArray(saved.folders)&&saved.meta)catalog=saved;}catch(e){console.warn(e);}
  let collectionId='all';
  const keyFor=f=>String(fileKeys.get(f));
  function metaFor(f){return catalog.meta[keyFor(f)]||{folders:[],tags:[],favorite:false};}
  function invalidateMediaCatalogIndex(){catalogRevision++;}
  function saveCatalog(){invalidateMediaCatalogIndex();try{localStorage.setItem(collectionStorage,JSON.stringify(catalog));return true;}catch(e){say('Не удалось сохранить коллекции: '+e.message);return false;}}
  function createFolderPathResolver(folders) {
    const byId = new Map(folders.map(folder => [folder.id, folder]));
    const cache = new Map();

    return function folderPath(id) {
      if (cache.has(id)) return cache.get(id);

      const names = [];
      const seen = new Set();
      let current = id;
      while (current && !seen.has(current)) {
        seen.add(current);
        const folder = byId.get(current);
        if (!folder) break;
        names.unshift(folder.name);
        current = folder.parent;
      }

      const result = names.join(' / ');
      cache.set(id, result);
      return result;
    };
  }

  function selectFilesByKeys(files, keys, keyFor) {
    const selectedKeys = new Set(keys);
    return files.filter(file => selectedKeys.has(keyFor(file)));
  }

  function ensureFolder(name,parent=null){let f=catalog.folders.find(x=>x.name===name&&x.parent===parent);if(!f){f={id:crypto.randomUUID(),name,parent};catalog.folders.push(f);}return f.id;}
  function switchCollection(id){collectionId=id;selection.clear();selectedMapIds.clear();selectedMapId=null;mapAnchor=null;selected=-1;anchor=null;renderTree();filterMedia();}
  function assignFiles(items,id){if(!catalog.folders.some(f=>f.id===id))return;for(const f of items){const m=metaFor(f);m.folders=[...new Set([...m.folders,id])];catalog.meta[keyFor(f)]=m;}saveCatalog();render();}
  function assignMaps(ids,id){if(!catalog.folders.some(f=>f.id===id))return;const wanted=new Set(ids),batch=mapCatalog.list().filter(item=>wanted.has(item.id)).map(item=>({...item,folders:[...new Set([...(item.folders||[]),id])]}));if(!batch.length)return;mapCatalog.saveMany(batch);render();}
  function createMediaCatalogIndex(files,isAudio,isImage,isVideo,metaFor,naturalOrder){
    const columns={audio:[],image:[],video:[]};
    for(let index=0;index<files.length;index++){
      const file=files[index];
      const meta=metaFor(file);
      const item={file,index,meta,name:meta.alias||file.name};
      if(isAudio(file))columns.audio.push(item);
      if(isImage(file))columns.image.push(item);
      if(isVideo(file))columns.video.push(item);
    }
    for(const items of Object.values(columns)){
      items.sort((a,b)=>naturalOrder.compare(a.name,b.name));
    }
    return columns;
  }

  function createMediaCatalogIndexCache(){
    let cachedFiles=null,cachedRevision=-1,cachedIndex=null;
    return function getIndex(files,revision,isAudio,isImage,isVideo,metaFor,naturalOrder){
      if(cachedFiles===files&&cachedRevision===revision)return cachedIndex;
      cachedIndex=createMediaCatalogIndex(files,isAudio,isImage,isVideo,metaFor,naturalOrder);
      cachedFiles=files;
      cachedRevision=revision;
      return cachedIndex;
    };
  }

  const mediaCatalogIndex=createMediaCatalogIndexCache();
  const naturalOrder=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
  function collectionDeletion(id, mode) {
    const ids = new Set([id]);
    if (mode !== 'single') {
      const children = new Map();
      for (const folder of catalog.folders) {
        if (!children.has(folder.parent)) children.set(folder.parent, []);
        children.get(folder.parent).push(folder.id);
      }
      const pending = [id];
      while (pending.length) {
        for (const child of children.get(pending.pop()) || []) {
          if (ids.has(child)) continue;
          ids.add(child);
          pending.push(child);
        }
      }
    }
    const removed = mode === 'all' ? files.filter(file => {
      const folders = metaFor(file).folders;
      return folders.some(id => ids.has(id)) && folders.every(id => ids.has(id));
    }) : [];
    return { ids, removed };
  }
  function deleteCollection(id){
    const folder=catalog.folders.find(f=>f.id===id);if(!folder)return;
    const branch=catalog.folders.some(f=>f.parent===id);
    const d=document.createElement('dialog');d.className='effectDialog';
    const form=document.createElement('form');form.method='dialog';
    const h=document.createElement('h2');h.textContent=t('Удаление: ')+folder.name;form.append(h);
    const note=document.createElement('p');note.textContent=t('Оригиналы на диске и материалы других коллекций сохраняются.');form.append(note);
    const options=branch?[['single','Только выбранную коллекцию (вложенные сохраняются)'],['tree','Всё дерево коллекций, без удаления материалов'],['all','Всё дерево вместе с содержимым']]:[['single','Только коллекцию'],['all','Коллекцию вместе с содержимым']];
    for(const [value,label] of options){const l=document.createElement('label'),r=document.createElement('input');r.type='radio';r.name='mode';r.value=value;r.checked=value==='single';l.append(r,document.createTextNode(t(label)));form.append(l);}
    for(const [value,label] of [['cancel','Отмена'],['delete','Удалить']]){const b=document.createElement('button');b.value=value;b.textContent=t(label);form.append(b);}
    d.append(form);document.body.append(d);d.returnValue='cancel';
    d.onclose=()=>{const mode=form.elements.mode.value;const confirmed=d.returnValue==='delete';d.remove();if(!confirmed||!catalog.folders.includes(folder))return;
      const {ids,removed}=collectionDeletion(id,mode);
      const apply=()=>{if(mode==='single')for(const f of catalog.folders)if(f.parent===id)f.parent=folder.parent;
        catalog.folders=catalog.folders.filter(f=>!ids.has(f.id));catalog.closed=(catalog.closed||[]).filter(x=>!ids.has(x));
        for(const m of Object.values(catalog.meta))m.folders=m.folders.filter(x=>!ids.has(x));
        const affected=mapCatalog.list().filter(item=>(item.folders||[]).some(x=>ids.has(x))).map(item=>({...item,folders:item.folders.filter(x=>!ids.has(x))}));if(affected.length)mapCatalog.saveMany(affected);
        for(const f of removed)delete catalog.meta[keyFor(f)];const removedSet=new Set(removed);files=files.filter(f=>!removedSet.has(f));
        if(ids.has(collectionId))collectionId='all';selection.clear();selected=-1;anchor=null;
        if(saveCatalog()&&typeof unlinkSceneCollections==='function')unlinkSceneCollections(ids);};
      if(removed.length)changeLibrary(store=>{for(const f of removed)if(fileKeys.has(f))store.delete(fileKeys.get(f));},apply,'Коллекция и материалы удалены из медиатеки.');else{apply();render();}
    };d.showModal();
  }
  function renderTree(){
    const root=document.querySelector('#collectionTree');root.hidden=catalog.collapsed;document.querySelector('#toggleCollections').textContent=t(catalog.collapsed?'Коллекции ▸':'Коллекции ▾');root.replaceChildren();
    const byId=new Map(),children=new Map(),closedIds=new Set(catalog.closed||[]);
    for(const folder of catalog.folders){byId.set(folder.id,folder);if(!children.has(folder.parent))children.set(folder.parent,[]);children.get(folder.parent).push(folder);}
    const add=(id,name,depth=0)=>{
      const folder=byId.get(id),branch=!!folder&&children.has(id),closed=closedIds.has(id);
      const row=document.createElement('div');row.className='collectionRow';row.style.marginLeft=depth*10+'px';row.dataset.selected=String(collectionId===id);
      if(folder){const toggle=document.createElement('button');toggle.className='collectionToggle';toggle.textContent=branch?(closed?'▸':'▾'):'•';toggle.disabled=!branch;toggle.title=t(closed?'Развернуть':'Свернуть');if(branch)toggle.setAttribute('aria-expanded',String(!closed));toggle.onclick=()=>{catalog.closed=closed?(catalog.closed||[]).filter(x=>x!==id):[...(catalog.closed||[]),id];saveCatalog();renderTree();};row.append(toggle);}
      const b=document.createElement('button');b.className='collectionName';b.textContent=name;b.title=name;b.setAttribute('aria-pressed',String(collectionId===id));b.onclick=()=>switchCollection(id);row.append(b);
      if(folder){const del=document.createElement('button');del.className='collectionDelete';del.title=t('Удалить коллекцию');del.setAttribute('aria-label',t('Удалить коллекцию ') + name);del.innerHTML='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>';del.onclick=()=>deleteCollection(id);row.append(del);
        b.draggable=true;b.ondragstart=e=>{e.dataTransfer.setData('application/x-stageborn-folder',id);e.dataTransfer.effectAllowed='move';};
        row.ondragover=e=>{if(['Files','application/x-stageborn-items','application/x-stageborn-map-items','application/x-stageborn-scene-items','application/x-stageborn-folder'].some(t=>e.dataTransfer.types.includes(t))){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect=e.dataTransfer.types.includes('application/x-stageborn-folder')?'move':'copy';row.style.outline='2px solid var(--gold)';}};
        row.ondragleave=e=>{if(!row.contains(e.relatedTarget))row.style.outline='';};
        row.ondrop=e=>{e.preventDefault();e.stopPropagation();row.style.outline='';mediaPanel.classList.remove('drag-over');if(e.dataTransfer.types.includes('Files'))return importDrop(e,id);const moving=e.dataTransfer.getData('application/x-stageborn-folder');if(moving){const f=catalog.folders.find(x=>x.id===moving);if(!f||collectionDeletion(moving,'tree').ids.has(id))return say('Нельзя переместить коллекцию внутрь себя.');f.parent=id;saveCatalog();renderTree();return;}try{const sceneData=e.dataTransfer.getData('application/x-stageborn-scene-items');if(sceneData){assignScenes(JSON.parse(sceneData),id);return;}const mapData=e.dataTransfer.getData('application/x-stageborn-map-items');if(mapData){assignMaps(JSON.parse(mapData),id);return;}const keys=JSON.parse(e.dataTransfer.getData('application/x-stageborn-items'));assignFiles(selectFilesByKeys(files,keys,keyFor),id);}catch(err){console.warn(err);}};
        b.oncontextmenu=async e=>{e.preventDefault();const name=await askDialog('Переименовать коллекцию',folder.name,'Сохранить');if(name?.trim()){folder.name=name.trim();saveCatalog();renderTree();}};
      }root.append(row);
    };
    add('all',t('Все материалы'));add('favorite',t('★ Избранное'));add('recent',t('Недавние'));
    const walk=(parent,depth)=>{for(const f of (children.get(parent)||[]).sort((a,b)=>naturalOrder.compare(a.name,b.name))){add(f.id,f.name,depth);if(!closedIds.has(f.id))walk(f.id,depth+1);}};walk(null,0);
  }
  document.querySelector('#toggleCollections').onclick=()=>{catalog.collapsed=!catalog.collapsed;saveCatalog();renderTree();};
  document.querySelector('#newCollection').onclick=async()=>{const name=await askDialog('Название коллекции (внутри выбранной коллекции, если она выбрана)','', 'Создать');if(!name?.trim())return;const parent=catalog.folders.some(f=>f.id===collectionId)?collectionId:null;const id=ensureFolder(name.trim(),parent);saveCatalog();switchCollection(id);};
  function matchesMediaSearch(file, meta, terms) {
    if(!terms.length)return true;
    const name = file.name.toLocaleLowerCase();
    const alias = (meta.alias || file.name).toLocaleLowerCase();
    return terms.every(term => term.startsWith('#')
      ? meta.tags.some(tag => normalizeTag(tag).includes(normalizeTag(term)))
      : alias.includes(term) || name.includes(term));
  }

  let convertingMaps=false;
  async function convertMediaToMaps(items){
    if(convertingMaps||!libraryReady||pendingWrites||!items.length||!items.every(f=>files.includes(f)&&(isImage(f)||isVideo(f))&&!f.missing))return;
    convertingMaps=true;
    try{
      const batch=[],targets=visualTargets(),viewport=targets.length===1?battlemapLocalTarget(targets[0])?.battlemapViewport:undefined;
      for(const file of items){
        const bitmap=await openMapSource(file);
        try{const doc=defaultBattlemapDocument(file,bitmap.width,bitmap.height,viewport);
          batch.push({id:crypto.randomUUID(),name:(metaFor(file).alias||doc.name).slice(0,120),converted:true,favorite:!!metaFor(file).favorite,tags:[...metaFor(file).tags],folders:[...metaFor(file).folders],map:globalThis.stagebornBattlemapPersistence.serialize({file,doc,kind:mediaKind(file),layerFiles:[]},f=>files.includes(f)?fileKeys.get(f):null)});
        }finally{bitmap.close();}
      }
      if(items.some(f=>!files.includes(f)||f.missing)||pendingWrites)throw Error('library changed');
      mapCatalog.saveMany(batch);selection.clear();selected=-1;anchor=null;mediaCategory='map';selectedMapIds.clear();for(const entry of batch)selectedMapIds.add(entry.id);mapAnchor=batch[0].id;selectedMapId=batch[0].id;collectionId='all';
      document.querySelectorAll('#mediaTabs button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.category==='map')));render();say(t('Карты созданы: ')+batch.length);
    }catch(error){console.warn(error);say('Не удалось преобразовать файлы в карты.');}finally{convertingMaps=false;}
  }
  function mapMaterialMenu(item,event){
    if(!selectedMapIds.has(item.id)){
      selection.clear();selected=-1;anchor=null;selectedMapIds.clear();selectedMapIds.add(item.id);mapAnchor=item.id;selectedMapId=item.id;syncSelection();updateButtons();
    }
    const items=mapCatalog.list().filter(entry=>selectedMapIds.has(entry.id));
    if(!items.length)return;
    const single=items.length===1?items[0]:null,base=single?files.find(f=>fileKeys.get(f)===single.map.base):null;
    const refresh=()=>filterMedia();
    const updateMany=patch=>{try{mapCatalog.saveMany(items.map(entry=>({...entry,...patch(entry)})));refresh();}catch(error){console.warn(error);say('Не удалось сохранить каталог карт.');}};
    const targets=visualTargets(),id=targets.length===1?targets[0]:null,screen=id?battlemapLocalTarget(id):null;
    const primary=[];
    if(single){
      primary.push(['send','Запустить боевую карту',()=>launchPreparedBattlemap(id,screen,single.id),!screen||screen.webMode==='battle'||!!(battlemapEdit&&battlemapEdit.screen!==screen)]);
      primary.push(['edit','Редактировать карту',()=>loadPreparedBattlemap(single.id,id)]);
      primary.push(['preview','Предпросмотр',()=>previewMaterial(base),!base||base.missing]);
      if(base?.missing&&base.path)primary.unshift(['folder','Восстановить оригинал…',()=>chooseRecoveryFile(base)]);
      primary.push(['send',sendLabel(),sendSelected,playButton.disabled]);
      primary.push(['edit','Сохранить копию карты',()=>{try{mapCatalog.save({...single,id:crypto.randomUUID(),converted:false,name:(single.name+' — '+t('Копия')).slice(0,120)});refresh();}catch{say('Не удалось сохранить копию карты.');}}]);
      primary.push(['edit','Переименовать',async()=>{const name=await askDialog('Название',single.name,'Сохранить');if(name?.trim())updateMany(entry=>entry.id===single.id?{name:name.trim().slice(0,120)}:{});}]);
    }else{
      primary.push(['edit','Сохранить копии карт',()=>{try{mapCatalog.saveMany(items.map(entry=>({...entry,id:crypto.randomUUID(),converted:false,name:(entry.name+' — '+t('Копия')).slice(0,120)})));refresh();}catch{say('Не удалось сохранить копии карт.');}}]);
    }
    const allFavorite=items.every(entry=>entry.favorite);
    const tagsAction=async()=>{
      if(single){const value=await askDialog('Теги через запятую',(single.tags||[]).join(', '),'Сохранить');if(value!==null)updateMany(()=>({tags:[...new Set(value.split(',').map(normalizeTag).filter(Boolean))]}));}
      else{const value=await askDialog('Добавить теги через запятую','','Добавить');if(value!==null){const additions=value.split(',').map(normalizeTag).filter(Boolean);updateMany(entry=>({tags:[...new Set([...(entry.tags||[]),...additions])]}));}}
    };
    const foldersAction=()=>{
      const d=document.createElement('dialog');d.className='effectDialog';const form=document.createElement('form');form.method='dialog';
      const checks=[],path=createFolderPathResolver(catalog.folders);
      for(const folder of catalog.folders){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=items.some(entry=>(entry.folders||[]).includes(folder.id));checks.push([input,folder.id]);label.append(input,document.createTextNode(path(folder.id)));form.append(label);}
      for(const [value,label] of [['save','Сохранить'],['cancel','Отмена']]){const button=document.createElement('button');button.value=value;button.textContent=t(label);form.append(button);}
      d.append(form);document.body.append(d);d.onclose=()=>{if(d.returnValue==='save')updateMany(()=>({folders:checks.filter(([input])=>input.checked).map(([,folderId])=>folderId)}));d.remove();};d.showModal();
    };
    const removeAction=async()=>{
      if(!await askDialog('Удалить подготовленные карты: '+items.length+'?',null,'Удалить'))return;
      try{mapCatalog.removeMany(items.map(entry=>entry.id));selectedMapIds.clear();selectedMapId=null;mapAnchor=null;refresh();say('Записи карт удалены. Оригиналы сохранены.');}
      catch{say('Не удалось удалить записи карт.');}
    };
    popupMenu(event,[primary,[['star',allFavorite?'Убрать из избранного':'Добавить в избранное',()=>updateMany(()=>({favorite:!allFavorite}))],['tag','Управление тегами',tagsAction],['folder','Добавить в коллекции',foldersAction]],[['trash','Удалить записи карт',removeAction]]]);
  }
  let missingOnly=false;
  function mapMissing(item){return !files.some(f=>fileKeys.get(f)===item.map.base&&!f.missing);}
  function markUnavailable(row,thumb){
    row.classList.add('missingMaterial');
    const wrapper=document.createElement('div');wrapper.className='missingThumb';
    thumb.replaceWith(wrapper);wrapper.append(thumb);
    const icon=document.createElement('span');icon.className='missingIcon';icon.textContent='⚠';icon.setAttribute('aria-hidden','true');wrapper.append(icon);
    const warning=document.createElement('strong');warning.className='missingWarning';warning.textContent=t('Файл недоступен');row.append(warning);
  }
  function mediaCaption(label,size){
    const kind=document.createElement('div');
    kind.className='kind';
    kind.textContent=t(label)+(Number.isFinite(size)?' · '+(size/1048576).toFixed(1)+t(' МБ'):'');
    return kind;
  }
  function preparedMapCard(item,observer){
      const row=document.createElement('div');row.tabIndex=0;row.setAttribute('role','button');row.className='item preparedMapItem';row.dataset.mapId=item.id;
      const base=files.find(f=>fileKeys.get(f)===item.map.base);
      const thumb=document.createElement(base&&(isImage(base)||isVideo(base))?'img':'div');thumb.className='thumb';
      if(base&&(isImage(base)||isVideo(base))){thumb.alt='';thumb.loading='lazy';thumb.decoding='async';thumbFiles.set(thumb,base);observer.observe(thumb);}
      else{thumb.textContent='▧';thumb.style.cssText='display:grid;place-items:center;font-size:32px;color:var(--gold-light)';}
      const name=document.createElement('div');name.textContent=item.name;
      const info=document.createElement('div');info.className='name';
      info.append(name,mediaCaption('Карта',base?.size));
      row.append(thumb,info);if(mapMissing(item))markUnavailable(row,thumb);
      if(item.favorite){const star=document.createElement('span');star.className='favoriteMark';star.textContent='★';star.title=t('Избранное');row.append(star);}
      return row;
  }
  function renderPreparedMaps(terms){
    const list=document.querySelector('#filesMaps');if(!list)return;
    list.parentElement.hidden=!['all','map'].includes(mediaCategory);list.replaceChildren();
    if(!['all','map'].includes(mediaCategory)){selectedMapIds.clear();selectedMapId=null;mapAnchor=null;return;}
    const all=mapCatalog.list(),recent=new Set(all.slice(-30).map(item=>item.id));
    const items=all.filter(item=>(!missingOnly||mapMissing(item))&&(collectionId==='all'||collectionId==='favorite'&&item.favorite||collectionId==='recent'&&recent.has(item.id)||(item.folders||[]).includes(collectionId))&&matchesMediaSearch({name:item.name},{alias:item.name,tags:item.tags||[]},terms)).sort((a,b)=>naturalOrder.compare(a.name,b.name));
    globalThis.stagebornMediaSelection.prune(selectedMapIds,items.map(item=>item.id));
    if(!selectedMapIds.size)mapAnchor=null;
    selectedMapId=[...selectedMapIds].at(-1)??null;
    for(const item of items){
      const row=preparedMapCard(item,thumbObserver);
      row.setAttribute('aria-pressed',String(selectedMapIds.has(item.id)));
      row.classList.toggle('selected',selectedMapIds.has(item.id));
      row.onclick=event=>{
        selection.clear();selected=-1;anchor=null;
        mapAnchor=globalThis.stagebornMediaSelection.applyGesture(selectedMapIds,items.map(entry=>entry.id),item.id,event,mapAnchor).anchor;
        selectedMapId=selectedMapIds.has(item.id)?item.id:[...selectedMapIds].at(-1)??null;
        syncSelection();updateButtons();renderScreens();
      };
      row.ondblclick=()=>{const targets=visualTargets(),id=targets.length===1?targets[0]:null,screen=id?battlemapLocalTarget(id):null;if(screen)launchPreparedBattlemap(id,screen,item.id);else loadPreparedBattlemap(item.id);};
      row.oncontextmenu=e=>{e.preventDefault();mapMaterialMenu(item,e);};
      row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.onclick(e);return;}if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'){e.preventDefault();const r=row.getBoundingClientRect();mapMaterialMenu(item,{clientX:r.left,clientY:r.bottom});}};
      row.draggable=true;
      row.ondragstart=e=>{const ids=selectedMapIds.has(item.id)?[...selectedMapIds]:[item.id];beginLibraryDrag('map',ids);e.dataTransfer.setData('application/x-stageborn-map-items',JSON.stringify(ids));e.dataTransfer.effectAllowed='copy';};
      list.append(row);
    }
    if(!items.length){const empty=document.createElement('div');empty.className='library-empty';empty.textContent=t('Подготовленных карт пока нет.');list.append(empty);}
  }
  function filterMedia() {
    const query = document.querySelector('#mediaSearch').value.trim().toLocaleLowerCase();
    const terms = query.split(/\s+/).filter(Boolean);
    const recent = new Set(files.slice(-30));
    const converted=new Set(mapCatalog.list().filter(item=>item.converted).map(item=>item.map.base));
    for (const [id, category] of [['filesAudio','audio'], ['filesImages','image'], ['filesVideo','video']]) {
      const list = document.getElementById(id);
      list.parentElement.hidden = mediaCategory !== 'all' && mediaCategory !== category;
      for (const item of list.querySelectorAll('.item')) {
        const file = files[Number(item.dataset.index)];
        const meta = metaFor(file);
        const inCollection = collectionId === 'all' ||
          collectionId === 'favorite' && meta.favorite ||
          collectionId === 'recent' && recent.has(file) ||
          meta.folders.includes(collectionId);
        item.hidden = (missingOnly&&!file.missing) || converted.has(fileKeys.get(file)) || !inCollection || !matchesMediaSearch(file, meta, terms);
        if (item.hidden) selection.delete(file);
      }
    }
    const missingCount=files.filter(f=>f.missing&&!converted.has(fileKeys.get(f))).length+mapCatalog.list().filter(mapMissing).length;
    const missingFilter=document.querySelector('#missingMediaFilter');
    missingFilter.textContent=t('Файл недоступен')+': '+missingCount;
    missingFilter.setAttribute('aria-pressed',String(missingOnly));missingFilter.hidden=!missingCount&&!missingOnly;
    renderPreparedMaps(terms);
    if(typeof renderScenesCatalog==='function')renderScenesCatalog(terms);
    if(['map','group','scene'].includes(mediaCategory)){selection.clear();anchor=null;}
    selected = files.indexOf([...selection].at(-1));
    syncSelection();
    updateButtons();
  }
  const normalizeTag=t=>t.trim().replace(/^#+/,'').toLocaleLowerCase();
  const menuIcons={preview:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',send:'M3 3l18 9-18 9 4-9-4-9m4 9h14',star:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',tag:'M3 3h8l10 10-8 8L3 11z M7 7h.01',folder:'M3 6h7l2 2h9v12H3z',edit:'M4 16L16 4l4 4L8 20H4z',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',close:'M6 6l12 12M18 6L6 18'};
  function popupMenu(event,groups){document.querySelector('.materialPopup')?.remove();const d=document.createElement('div');d.className='materialPopup';d.setAttribute('role','menu');for(const group of groups){if(d.childElementCount)d.append(document.createElement('hr'));for(const [icon,label,fn,disabled] of group){const b=document.createElement('button');b.type='button';b.disabled=!!disabled;b.setAttribute('role','menuitem');b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${menuIcons[icon]}"/></svg>`;b.dataset.action=icon;const labelEl=document.createElement("span");labelEl.textContent=t(label);b.append(labelEl);b.onclick=()=>{dismiss();fn();};d.append(b);}}document.body.append(d);const rect=d.getBoundingClientRect();d.style.left=Math.max(4,Math.min(event.clientX,innerWidth-rect.width-4))+'px';d.style.top=Math.max(4,Math.min(event.clientY,innerHeight-rect.height-4))+'px';function dismiss(){d.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);window.removeEventListener('blur',dismiss);}function outside(e){if(!d.contains(e.target))dismiss();}function escape(e){if(e.key==='Escape'){e.stopPropagation();dismiss();}}document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape,true);window.addEventListener('blur',dismiss);d.querySelector('button:not(:disabled)')?.focus();}
  function previewMaterial(file){
    if(file.missing){say(t('Оригинальный файл недоступен: ')+file.name);return;}
    document.querySelector('.mediaPreview')?.close();
    const d=document.createElement('dialog');d.className='mediaPreview effectDialog';
    const h=document.createElement('h2');h.textContent=metaFor(file).alias||file.name;
    const stage=document.createElement('div');stage.className='mediaPreviewStage';
    const info=document.createElement('div');info.className='mediaPreviewInfo';
    const base=[file.name,file.type||'Тип неизвестен',(file.size/1048576).toFixed(1)+' МБ'];
    const details=(...extra)=>{info.textContent=[...base,...extra].join(' · ');};details();
    const media=document.createElement(isImage(file)?'img':isAudio(file)?'audio':'video');
    const url=file.url||URL.createObjectURL(file);const owned=!file.url;
    const tools=document.createElement('div');tools.className='mediaPreviewTools';
    const close=document.createElement('button');close.textContent=t('Закрыть');close.onclick=()=>d.close();
    if(isImage(file)){media.alt=file.name;media.onload=()=>details(media.naturalWidth+' × '+media.naturalHeight);media.onclick=()=>media.classList.toggle('zoomed');}
    else{media.controls=true;media.preload='metadata';media.volume=0.5;media.onloadedmetadata=()=>{const t=Number.isFinite(media.duration)?Math.floor(media.duration):null;details(...(isVideo(file)?[media.videoWidth+' × '+media.videoHeight]:[]),...(t===null?[]:[Math.floor(t/60)+':'+String(t%60).padStart(2,'0')]));};}
    media.onerror=()=>{details('Не удалось открыть материал: формат или кодек не поддерживается, либо файл недоступен');};
    if(!isAudio(file)){const send=document.createElement('button');send.textContent=t(sendLabel());send.disabled=!readyVisualTargets().length;send.onclick=()=>{selectedMapIds.clear();selectedMapId=null;mapAnchor=null;selection.clear();selection.add(file);selected=files.indexOf(file);anchor=selected;syncSelection();updateButtons();d.close();sendSelected();};tools.append(send);}
    tools.append(close);stage.append(media);d.append(h,stage,info,tools);document.body.append(d);
    d.addEventListener('close',()=>{if(media instanceof HTMLMediaElement){media.pause();media.removeAttribute('src');media.load();}else media.removeAttribute('src');if(owned)URL.revokeObjectURL(url);d.remove();},{once:true});
    d.showModal();media.src=url;
  }
  function materialProfile(file){const p=metaFor(file).profile||{};return {frameId:p.frameId||'original',visualSettings:{...visualDefaults,...p.visualSettings}};}
  function applyProfile(screen,file){const p=materialProfile(file);screen.frameId=p.frameId;screen.visualSettings=p.visualSettings;}
  function storeProfile(file,screen){if(!files.includes(file))return false;const m=metaFor(file);m.profile={frameId:screen.frameId,visualSettings:{...screen.visualSettings}};catalog.meta[keyFor(file)]=m;return saveCatalog();}
  function editProfile(file){const draft=materialProfile(file);const d=document.createElement('dialog');d.className='effectDialog';const h=document.createElement('h2');h.textContent=t('Оформление: ')+file.name;const label=document.createElement('label');label.className='frameField';const select=document.createElement('select');for(const [v,labelText] of [['original','Оригинальная'],['dwarven','Дварфийская'],['gothic','Готическая'],['amber','Янтарная'],['imperial','Имперская'],['none','Без рамки']])select.add(new Option(t(labelText),v));select.value=draft.frameId;select.onchange=()=>draft.frameId=select.value;label.append(t('Рамка'),select);const visual=visualPanel('profile',draft,true),atmosphere=atmospherePanel('profile',draft,true);visual.open=true;atmosphere.open=true;const tools=document.createElement('div');tools.className='effectTools';for(const [labelText,save] of [['Сохранить',true],['Отмена',false]]){const b=document.createElement('button');b.textContent=t(labelText);b.onclick=()=>{if(save&&!storeProfile(file,draft))return;d.close();};tools.append(b);}d.append(h,label,visual,atmosphere,tools);document.body.append(d);d.onclose=()=>d.remove();d.showModal();}
  function profileButtons(id,screen){const box=document.createElement('div');box.className='effectTools';const file=screen.visualFile;for(const [labelText,fn] of [['Восстановить профиль',()=>{applyProfile(screen,file);visualSettings(id,screen);sendToScreen(id,{type:'SET_FRAME',frameId:screen.frameId});renderScreens();}],['Сохранить в профиль',async()=>{if(await askDialog('Сохранить текущее оформление в профиль материала?',null,'Сохранить')&&screen.visualFile===file)storeProfile(file,screen);}]]){const b=document.createElement('button');b.textContent=t(labelText);b.disabled=!file||!files.includes(file);b.onclick=fn;box.append(b);}return box;}
  function materialMenu(file,event){if(selectedMapIds.size){selectedMapIds.clear();selectedMapId=null;mapAnchor=null;syncSelection();}if(!selection.has(file)){selection.clear();selection.add(file);selected=files.indexOf(file);anchor=selected;syncSelection();updateButtons();}const items=chosenFiles();const update=fn=>{for(const f of items){const m=metaFor(f);fn(m);catalog.meta[keyFor(f)]=m;}saveCatalog();render();};const allFav=items.every(f=>metaFor(f).favorite);const groups=[[['preview','Предпросмотр',()=>previewMaterial(file),items.length!==1||file.missing],['send',sendLabel(),sendSelected,playButton.disabled],['edit','Настроить оформление',()=>editProfile(file),items.length!==1||isAudio(file)]],[['star',allFav?'Убрать из избранного':'Добавить в избранное',()=>update(m=>m.favorite=!allFav)],['tag','Управление тегами',async()=>{if(items.length===1)return editMaterial(file);const t=await askDialog('Добавить теги через запятую','','Добавить');if(t!==null)update(m=>m.tags=[...new Set([...m.tags,...t.split(',').map(normalizeTag).filter(Boolean)])]);}],['folder','Добавить в коллекции',()=>{if(items.length===1)return chooseCollections(file);const c=document.createElement('dialog');c.className='effectDialog';const getFolderPath=createFolderPathResolver(catalog.folders);for(const folder of catalog.folders){const b=document.createElement('button');b.textContent=getFolderPath(folder.id);b.onclick=()=>{assignFiles(items,folder.id);c.close();};c.append(b);}const b=document.createElement('button');b.textContent=t('Отмена');b.onclick=()=>c.close();c.append(b);c.onclose=()=>c.remove();document.body.append(c);c.showModal();}]]];if(items.length===1&&isAudio(file)&&!file.missing)groups.unshift([['send','Воспроизвести поверх фона',()=>playOverlay(visualTargets().length?visualTargets():[activeScreenId],file,'music'),!visualTargets().length],['send','Воспроизвести как звук',()=>playOverlay(visualTargets(),file,'effects'),!visualTargets().length]]);if(items.length===1&&file.missing&&file.path)groups.push([['folder','Восстановить оригинал…',()=>chooseRecoveryFile(file)]]);if(items.length===1)groups.push([['edit','Переименовать',async()=>{const n=await askDialog('Название',metaFor(file).alias||file.name,'Сохранить');if(n!==null)update(m=>m.alias=n.trim());}],['folder','Открыть расположение файла',()=>window.stagebornFiles.reveal(file.path),!file.path]]);if(items.length&&items.every(f=>(isImage(f)||isVideo(f))&&!f.missing))groups.splice(1,0,[['edit',items.length===1?'Сделать боевой картой':'Сделать боевыми картами',()=>convertMediaToMaps(items),convertingMaps]]);groups.push([['trash','Удалить из медиатеки',()=>document.querySelector('#remove').click()]]);popupMenu(event,groups);}
  async function editMaterial(f){const m=metaFor(f);const tags=await askDialog('Теги через запятую',m.tags.join(', '),'Сохранить');if(tags===null)return;m.tags=[...new Set(tags.split(',').map(x=>x.trim().replace(/^#+/,'')).filter(Boolean))];catalog.meta[keyFor(f)]=m;saveCatalog();render();}
  async function chooseCollections(f){const d=document.createElement('dialog');d.className='effectDialog';const form=document.createElement('form');form.method='dialog';const h=document.createElement('h2');h.textContent=t('Коллекции: ')+f.name;form.append(h);const m=metaFor(f);const checks=[];const getFolderPath=createFolderPathResolver(catalog.folders);for(const folder of catalog.folders){const label=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=m.folders.includes(folder.id);checks.push([c,folder.id]);label.append(c,document.createTextNode(getFolderPath(folder.id)));form.append(label);}for(const [v,labelText] of [['save','Сохранить'],['cancel','Отмена']]){const b=document.createElement('button');b.value=v;b.textContent=t(labelText);form.append(b);}d.append(form);document.body.append(d);d.onclose=()=>{if(d.returnValue==='save'){m.folders=checks.filter(([c])=>c.checked).map(([,id])=>id);catalog.meta[keyFor(f)]=m;saveCatalog();render();}d.remove();};d.showModal();}

  document.querySelector('#missingMediaFilter').addEventListener('click',()=>{missingOnly=!missingOnly;filterMedia();});
  document.querySelector('#mediaSearch').addEventListener('input',filterMedia);
  document.querySelector('#mediaTabs').addEventListener('click',e=>{const b=e.target.closest('button[data-category]');if(!b)return;mediaCategory=b.dataset.category;selectedMapId=null;selectedMapIds.clear();mapAnchor=null;selection.clear();selected=-1;anchor=null;document.querySelectorAll('#mediaTabs button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));filterMedia();});
  const thumbQueue=[];
  let thumbBusy=false;
  const thumbObserver=new IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting){thumbObserver.unobserve(e.target);thumbQueue.push(e.target);}}runThumbQueue();},{root:document.querySelector('.library-columns'),rootMargin:'150px'});
  const thumbFiles=new WeakMap();
  // Screen cards are rebuilt by renderScreens, but their decoded previews
  // survive the rebuild. Canvas draws synchronously; no empty/broken <img>.
  const screenPreviewCache=new Map(),screenPreviewLast=new WeakMap();
  let screenPreviewTail=Promise.resolve();
  function screenPreviewFile(screen){return screen.battlemap&&!screen.battlemapWorld?screen.battlemap.file:screen.visualFile;}
  function paintScreenPreview(canvas,image){
    canvas.width=image.width;canvas.height=image.height;
    canvas.getContext('2d').drawImage(image,0,0);
  }
  function cachedScreenPreview(file){
    let entry=screenPreviewCache.get(file);
    if(entry){screenPreviewCache.delete(file);screenPreviewCache.set(file,entry);return entry;}
    entry={image:null,promise:null,settled:false};screenPreviewCache.set(file,entry);
    entry.promise=screenPreviewTail.then(async()=>{
      const blob=await thumbnailBlob(file,{isConnected:true});
      if(!blob)return null;
      const bitmap=await createImageBitmap(blob);
      try{
        const canvas=document.createElement('canvas');paintScreenPreview(canvas,bitmap);
        entry.image=canvas;return canvas;
      }finally{bitmap.close();}
    }).catch(error=>{console.warn('Screen preview:',error);return null;}).finally(()=>{
      entry.settled=true;
      for(const [key,value] of screenPreviewCache){if(screenPreviewCache.size<=96)break;if(value.settled)screenPreviewCache.delete(key);}
    });
    screenPreviewTail=entry.promise.then(()=>{});
    return entry;
  }
  function attachScreenPreview(button,screen){
    const web=screen.webMode==='battle',file=screenPreviewFile(screen);
    if(web||!file||file.missing){
      screenPreviewLast.delete(screen);
      const badge=document.createElement('span');badge.className='screenPreview';
      badge.textContent=web?'Web Source':file?'⚠':'—';button.append(badge);return;
    }
    const canvas=document.createElement('canvas');canvas.className='screenPreview';
    canvas.width=320;canvas.height=180;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',file.name);canvas.draggable=false;
    const entry=cachedScreenPreview(file),previous=entry.image||screenPreviewLast.get(screen);
    if(previous)paintScreenPreview(canvas,previous);
    button.append(canvas);
    if(entry.image){screenPreviewLast.set(screen,entry.image);return;}
    entry.promise.then(image=>{
      if(!image||screenPreviewFile(screen)!==file||screen.webMode==='battle')return;
      screenPreviewLast.set(screen,image);if(canvas.isConnected)paintScreenPreview(canvas,image);
    });
  }
  async function runThumbQueue(){
    if(thumbBusy)return;
    thumbBusy=true;
    try{
      while(thumbQueue.length){
        const img=thumbQueue.shift(),file=thumbFiles.get(img);
        if(!img.isConnected||!file)continue;
        try{
          const blob=await thumbnailBlob(file,img);
          if(!blob||!img.isConnected)continue;
          const url=URL.createObjectURL(blob);
          if(img.className==='screenPreview'||img.closest?.('.mapPicker')){
            img.onload=img.onerror=()=>URL.revokeObjectURL(url);
          }else thumbnailURLs.push(url);
          img.src=url;
        }catch(error){
          img.alt=file.name;
          console.warn('Thumbnail:',error);
        }
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }finally{thumbBusy=false;}
  }
  async function thumbnailBlob(file,img){
    const cacheKey=new URL('/__stageborn_thumbnail_v1/'+encodeURIComponent(JSON.stringify(
      [keyFor(file),file.path||file.name,file.size,file.lastModified])),location.origin).href;
    let cache;
    try{
      cache=await caches.open('stageborn-thumbnails-v1');
      const hit=await cache.match(cacheKey);
      if(hit)return hit.blob();
    }catch{}
    if(!img.isConnected||file.missing)return null;
    let source,video,original;
    try{
      if(isVideo(file)){
        video=await globalThis.stagebornBattlemapVideo.preview(file,document,URL,4000);
        source=video.image;
      }else{
        original=file.url||URL.createObjectURL(file);
        source=new Image();
        source.src=original;
        await source.decode();
      }
      if(!img.isConnected)return null;
      const width=video?.width||source.naturalWidth,height=video?.height||source.naturalHeight;
      const scale=Math.min(1,320/Math.max(width,height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(width*scale));
      canvas.height=Math.max(1,Math.round(height*scale));
      canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.8));
      if(blob&&cache&&img.isConnected)try{await cache.put(cacheKey,new Response(blob));}catch{}
      return blob;
    }finally{
      if(video)video.close();
      else if(source)source.src='';
      if(original&&!file.url)URL.revokeObjectURL(original);
    }
  }
  function render() {
    thumbObserver.disconnect();
    for(let i=thumbQueue.length-1;i>=0;i--){
      if(thumbQueue[i].className!=='screenPreview')thumbQueue.splice(i,1);
    }
    thumbnailURLs.forEach(url => URL.revokeObjectURL(url));
    thumbnailURLs = [];

    audioList.replaceChildren();
    imageList.replaceChildren();
    videoList.replaceChildren();

    const indexed=mediaCatalogIndex(files,catalogRevision,isAudio,isImage,isVideo,metaFor,naturalOrder);
    const columns = [
      {element:audioList,items:indexed.audio,kind:'audio',empty:'Музыки пока нет.'},
      {element:imageList,items:indexed.image,kind:'image',empty:'Изображений пока нет.'},
      {element:videoList,items:indexed.video,kind:'video',empty:'Видео пока нет.'}
    ];

    columns.forEach(column => {
      const columnFiles=column.items;

      if (!columnFiles.length) {
        const empty = document.createElement('div');
        empty.className = 'library-empty';
        empty.textContent = t(column.empty);
        column.element.append(empty);
        return;
      }

      columnFiles.forEach(({file,index,meta,name:displayName}) => {
        const row = document.createElement('div');

        row.dataset.index=index;row.className = 'item';
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.setAttribute('aria-pressed','false');

        const thumb = document.createElement(column.kind!=='audio' ? 'img' : 'div');
        thumb.className = 'thumb';

        if (column.kind!=='audio') {
          thumb.alt = '';thumb.loading="lazy";thumb.decoding="async";
          thumbFiles.set(thumb,file);thumbObserver.observe(thumb);
        } else {
          thumb.textContent = '♫';
          thumb.style.display = 'grid';
          thumb.style.placeItems = 'center';
          thumb.style.fontSize = '23px';
          thumb.style.color = 'var(--gold-light)';
        }

        const info = document.createElement('div');
        info.className = 'name';

        const name = document.createElement('div');
        name.textContent = displayName;

        const kind=mediaCaption(column.kind==='image'?'Изображение':column.kind==='audio'?'Музыка':'Видео',file.size);
        info.append(name, kind);
        row.append(thumb, info);if(file.missing)markUnavailable(row,thumb);
        const m=meta, tags=document.createElement('div');tags.className='collectionTags';tags.textContent=m.tags.map(t=>'#'+t.replace(/^#+/,'')).join(' ');info.append(tags);
        if(m.favorite){const star=document.createElement('span');star.className='favoriteMark';star.textContent='★';star.title=t('Избранное');row.append(star);}row.oncontextmenu=e=>{e.preventDefault();materialMenu(file,e);};row.draggable=true;row.ondragstart=e=>{const keys=(selection.has(file)?chosenFiles():[file]).map(keyFor);beginLibraryDrag('media',keys);e.dataTransfer.setData('application/x-stageborn-items',JSON.stringify(keys));e.dataTransfer.effectAllowed='copy';};

        const choose = (event={}) => {
          selectedMapIds.clear();selectedMapId=null;mapAnchor=null;
          anchor=globalThis.stagebornMediaSelection.applyGesture(selection,visibleIndices().map(i=>files[i]),file,event,anchor).anchor;
          selected=files.indexOf([...selection].at(-1));syncSelection();updateButtons();
        };
        row.addEventListener('click', choose);
        row.addEventListener('keydown', event => {
          if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();const r=row.getBoundingClientRect();materialMenu(file,{clientX:r.left,clientY:r.bottom});return;}
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            choose();
          }
        });

        column.element.append(row);
      });
    });

    renderTree();filterMedia();
  }

