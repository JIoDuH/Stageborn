  /* Отправка изображения или видео */

  async function sendSelected() {
    const group=typeof groupFor==='function'?groupFor(activeScreenId):null;
    return sendVisualFile(selectedVisualFile(),visualTargets(),group?.kind==='scene'?group:null);
  }

  async function sendVisualFile(file,targets,scene=null) {
    pruneClosedScreens();
    const ready=targets.filter(id=>id!=='controller'&&(screens.get(id)?.ready||(typeof groupOfScreen==='function'&&groupOfScreen(id)))&&!screens.get(id).window?.closed);
    if(!ready.length)return say('Нет подключённых выбранных экранов.');

    if(!file)return;
    if(file.missing)return say(t('Оригинальный файл недоступен: ')+file.name);

    if (isAudio(file)) {
      say('Музыку нужно добавлять в плейлист выбранного экрана.');
      return;
    }

    if (!isImage(file) && !isVideo(file)) {
      say('Этот тип файла не поддерживается.');
      return;
    }

    let sent=0;
    for(const id of ready){const screen=screens.get(id);
    if(!screen||screen.window?.closed)continue;
    if(screen.webBusy)continue;
    if(screen.webMode==='battle'){
      screen.webBusy=true;
      try{
        if(typeof webDock!=='undefined'&&webDock?.id===id)await closeWebDock();
        await window.stagebornWebSource.command(id,'world',screen.webURL,{transition:'none',duration:0});
        screen.webMode='world';
      }catch(error){console.warn('Web Source:',error);continue;}
      finally{screen.webBusy=false;}
      if(screens.get(id)!==screen||screen.window?.closed||!screen.ready)continue;
    }
    screen.visualFile = file;
    if(scene)Object.assign(screen,scenePresentation(scene));
    else if(targets.length===1)applyProfile(screen,file);
    if(!screen.ready){delete screen.battlemap;delete screen.battlemapConfirmed;sent++;continue;}
    sendToScreen(id, {
      type: 'OPEN_FILE',
      file,
      kind: isImage(file) ? 'image' : 'video',
      name: file.name, profile:{frameId:screen.frameId,visualSettings:{...screen.visualSettings}}
    });
    sent++;
    }
    renderScreens();
    say(t('Отправлено на экраны: ')+sent+t(' из ')+targets.length+' · '+file.name);
  }

  function supportedMediaFiles(items) {
    return Array.from(items || []).filter(file => mediaKind(file) !== 'unknown');
  }

  /* Выбор файлов */

  input.addEventListener('change', () => {
    const added = supportedMediaFiles(input.files);

    addFiles(added);

    input.value = '';
  });

  document.querySelector('#folderImport').onchange=e=>{const added=supportedMediaFiles(e.target.files);addFiles(added,true);e.target.value='';};
  /* Импорт изображений, видео и аудио перетаскиванием */

  let scanningDrop=false;
  async function importDrop(event,target){
    const dropped=Array.from(event.dataTransfer.files||[]);
    if(!dropped.length||scanningDrop||pendingWrites)return;
    scanningDrop=true;say('Сканирование каталогов…');
    try{const scanned=await window.stagebornFiles.scan(dropped);const supported=supportedMediaFiles(scanned.entries);scanned.skipped+=scanned.entries.length-supported.length;await addFiles(supported,false,target,scanned);}catch(e){say(t('Ошибка импорта: ')+e.message);}finally{scanningDrop=false;}
  }
  mediaPanel.addEventListener('dragover',event=>{if(!event.dataTransfer.types.includes('Files'))return;event.preventDefault();event.dataTransfer.dropEffect='copy';mediaPanel.classList.add('drag-over');});
  mediaPanel.addEventListener('dragleave',event=>{if(!mediaPanel.contains(event.relatedTarget))mediaPanel.classList.remove('drag-over');});
  mediaPanel.addEventListener('drop',event=>{if(!event.dataTransfer.types.includes('Files'))return;event.preventDefault();mediaPanel.classList.remove('drag-over');importDrop(event,collectionId);});
  window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});
  window.addEventListener('drop',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});

