  /* Отправка изображения или видео */

  function sendSelected() {
    pruneClosedScreens();
    const targets=visualTargets(),ready=readyVisualTargets();
    if(!ready.length)return say('Нет подключённых выбранных экранов.');

    if (chosenFiles().length!==1 || selected < 0 || !files[selected]) return;

    const file = files[selected];
    if(file.missing)return say("Оригинальный файл недоступен: "+file.name);

    if (isAudio(file)) {
      say('Музыку нужно добавлять в плейлист выбранного экрана.');
      return;
    }

    if (!isImage(file) && !isVideo(file)) {
      say('Этот тип файла не поддерживается.');
      return;
    }

    for(const id of ready){const screen=screens.get(id);
    screen.visualFile = file;if(targets.length===1)applyProfile(screen,file);
    sendToScreen(id, {
      type: 'OPEN_FILE',
      file,
      kind: isImage(file) ? 'image' : 'video',
      name: file.name, profile:{frameId:screen.frameId,visualSettings:{...screen.visualSettings}}
    });

    }
    renderScreens();
    say('Отправлено на экраны: '+ready.length+' из '+targets.length+' · '+file.name+(ready.length<targets.length?' (неподключённые пропущены)':''));
  }

  /* Выбор файлов */

  input.addEventListener('change', () => {
    const added = Array.from(input.files || [])
      .filter(file => isImage(file) || isVideo(file) || isAudio(file));

    addFiles(added);

    input.value = '';
  });

  document.querySelector('#folderImport').onchange=e=>{const added=Array.from(e.target.files).filter(f=>isImage(f)||isVideo(f)||isAudio(f));addFiles(added,true);e.target.value='';};
  /* Импорт изображений, видео и аудио перетаскиванием */

  let scanningDrop=false;
  async function importDrop(event,target){
    const dropped=Array.from(event.dataTransfer.files||[]);
    if(!dropped.length||scanningDrop||pendingWrites)return;
    scanningDrop=true;say('Сканирование каталогов…');
    try{const scanned=await window.stagebornFiles.scan(dropped);const supported=scanned.entries.filter(f=>isImage(f)||isVideo(f)||isAudio(f));scanned.skipped+=scanned.entries.length-supported.length;await addFiles(supported,false,target,scanned);}catch(e){say('Ошибка импорта: '+e.message);}finally{scanningDrop=false;}
  }
  mediaPanel.addEventListener('dragover',event=>{if(!event.dataTransfer.types.includes('Files'))return;event.preventDefault();event.dataTransfer.dropEffect='copy';mediaPanel.classList.add('drag-over');});
  mediaPanel.addEventListener('dragleave',event=>{if(!mediaPanel.contains(event.relatedTarget))mediaPanel.classList.remove('drag-over');});
  mediaPanel.addEventListener('drop',event=>{if(!event.dataTransfer.types.includes('Files'))return;event.preventDefault();mediaPanel.classList.remove('drag-over');importDrop(event,collectionId);});
  window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});
  window.addEventListener('drop',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});

