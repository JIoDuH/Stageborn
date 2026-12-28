  let effectSerial=0;const effectPages=new Map(), activeEffects=new Map();
  let renderedEffectsScreen=null;
  function forgetScreenEffects(screenId) {
    effects.delete(screenId);
    activeEffects.delete(screenId);
    effectPages.delete(screenId);
    if (renderedEffectsScreen?.id === screenId) renderedEffectsScreen = null;
  }

  function renderEffectsForScreen(screenId){
    const screen=(typeof targetFor==='function'?targetFor(screenId):screens.get(screenId));
    const ready=!!screen?.ready;
    const closed=!!screen?.window?.closed;
    if(renderedEffectsScreen?.id===screenId&&renderedEffectsScreen.ready===ready&&renderedEffectsScreen.closed===closed)return false;
    renderEffects();
    renderedEffectsScreen={id:screenId,ready,closed};
    return true;
  }
  function renderEffects(){
    const list=document.querySelector('#effectList'), items=effects.get(activeScreenId)||[], running=activeEffects.get(activeScreenId)||new Set();
    const screen=typeof targetFor==='function'?targetFor(activeScreenId):screens.get(activeScreenId);
    const connected=!!screen?.ready&&!screen.window?.closed;
    const w=list.clientWidth||220,h=Math.max(180,Math.round(w*0.8));const maxCols=Math.max(1,Math.floor((w+4)/64)),maxRows=Math.max(1,Math.floor((h+4)/48)),cap=maxCols*maxRows;
    const pages=Math.max(1,Math.ceil(items.length/cap)),page=Math.max(0,Math.min(effectPages.get(activeScreenId)||0,pages-1));effectPages.set(activeScreenId,page);
    const shown=items.slice(page*cap,(page+1)*cap),count=shown.length;
    // Choose a sensible aspect ratio, never reserve more columns than visible pads.
    // Balance the row lengths, then use shared grid tracks so every row fills the width.
    const cols=Math.max(1,Math.min(maxCols,count,count<=3?count:Math.max(Math.ceil(Math.sqrt(count*w/h)),Math.ceil(count/maxRows))));
    const rows=Math.max(1,Math.ceil(count/cols)),base=Math.max(1,Math.floor(count/rows)),extra=count%rows;
    const tracks=extra?base*(base+1):base;
    list.style.gridTemplateColumns=`repeat(${tracks},minmax(0,1fr))`;
    list.style.gridTemplateRows=`repeat(${rows},${Math.max(48,Math.min(160,Math.floor((h-4*(rows-1))/rows)))}px)`;
    let row=0,used=0;
    list.replaceChildren();for(const item of shown){
      const rowLength=base+Number(row<extra);
      const b=document.createElement('button');b.style.gridColumn=`span ${tracks/rowLength}`;
      if(++used===rowLength){row++;used=0;}
      b.className='effectPad';b.dataset&&(b.dataset.effectId=item.id);b.draggable=connected;b.classList.toggle('effectActive',running.has(item.id)||(typeof sharedPad==='function'&&!!sharedPad(item.id)));b.title=item.name+t(' · ПКМ: настройки');b.disabled=!connected;const icon=effectGlyph(item.icon);const name=document.createElement('span');name.textContent=item.name;b.append(icon,name);b.onclick=()=>togglePad(item,running.has(item.id));b.oncontextmenu=e=>{e.preventDefault();editEffect(item);};b.onkeydown=e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();editEffect(item);}};list.append(b);}
    document.querySelector('#effectPage').textContent=`${page+1} / ${pages}`;document.querySelector('#effectPrev').disabled=page===0;document.querySelector('#effectNext').disabled=page===pages-1;
  }
  function editEffect(item){const id=activeScreenId;if(!getConnectedActiveScreen())return;const d=document.createElement('dialog');d.className='effectDialog';d.innerHTML=`<form method="dialog"><h2>${t('Настройка звука')}</h2><label>${t('Название')}<input name="name" required></label><label>${t('Аудиофайл')}<button type="button" class="pickEffectFile">${t(item?'Заменить файл':'Выбрать файл')}</button><input class="effectFileInput" tabindex="-1" name="file" type="file" accept="audio/*,.mp3,.ogg,.wav,.flac,.m4a,.opus"></label><small class="fileName"></small><fieldset><legend>${t('Пиктограмма')}</legend><input type="hidden" name="icon"><div class="effectIcons"></div></fieldset><label>${t('Громкость, %')}<input name="volume" type="number" min="0" max="100" required></label><label><input name="loop" type="checkbox"> ${t('Зацикливание')}</label><div class="effectTools"><button value="save">${t('Сохранить')}</button><button value="cancel" formnovalidate>${t('Отмена')}</button><button value="delete" formnovalidate>${t('Удалить')}</button></div></form>`;document.body.append(d);const f=d.querySelector('form'),fields=f.elements;fields.name.value=item?.name||'';fields.volume.value=item?.volume??80;fields.loop.checked=item?.loop||false;
    const grid=d.querySelector('.effectIcons');
    function chooseIcon(value){
      fields.icon.value=value;
      for(const b of grid.children)b.setAttribute('aria-pressed',String(b.dataset.icon===value));
    }
    for(const icon of effectIcons){
      const b=document.createElement('button');
      b.type='button';b.title=t(effectArt[icon].label);b.setAttribute('aria-label',b.title);
      b.dataset.icon=icon;b.append(effectGlyph(icon));b.onclick=()=>chooseIcon(icon);grid.append(b);
    }
    chooseIcon(item?.icon||effectIcons[0]);
    d.querySelector('.fileName').textContent=item?.file.name||t('Выберите отдельный звуковой файл');fields.file.required=!item;
    fields.file.addEventListener('invalid',event=>{event.preventDefault();d.querySelector('.pickEffectFile').focus();});
    d.querySelector('.pickEffectFile').onclick=()=>fields.file.click();
    fields.file.onchange=()=>{
      d.querySelector('.fileName').textContent=fields.file.files[0]?.name||item?.file.name||t('Выберите отдельный звуковой файл');
      if(!fields.name.value)fields.name.value=fields.file.files[0]?.name.replace(/\.[^.]+$/,'')||'';};f.querySelector('[value=delete]').hidden=!item;d.addEventListener('close',async()=>{
      if(d.returnValue==='save'&&(typeof targetFor==='function'?targetFor(id):screens.has(id))){
        let file=item?.file;
        if(fields.file.files[0]){
          try{file=await importSessionMedia(fields.file.files[0]);}
          catch(error){say(t('Не удалось добавить звук: ')+error.message);d.showModal();return;}
        }
        if(file&&(typeof targetFor==='function'?targetFor(id):screens.has(id))){const next={id:item?.id||'effect-'+(++effectSerial),name:fields.name.value.trim()||file.name,file,icon:fields.icon.value,volume:Number(fields.volume.value),loop:fields.loop.checked};if(item)sendToScreen(id,{type:'STOP_EFFECT',effectId:item.id});effects.set(id,item?(effects.get(id)||[]).map(x=>x===item?next:x):[...(effects.get(id)||[]),next]);}}else if(d.returnValue==='delete'&&item){sendToScreen(id,{type:'STOP_EFFECT',effectId:item.id});effects.set(id,(effects.get(id)||[]).filter(x=>x!==item));}d.remove();renderEffects();});d.showModal();
    grid.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }
  document.querySelector('#addEffect').onclick=()=>editEffect(null);
  document.querySelector('#stopEffects').onclick=()=>stopSelectedEffects();
  for(const [id,delta] of [['effectPrev',-1],['effectNext',1]])document.getElementById(id).onclick=()=>{effectPages.set(activeScreenId,(effectPages.get(activeScreenId)||0)+delta);renderEffects();};
  const effectGrid=document.querySelector('#effectList');let effectGridWidth=effectGrid.clientWidth;
  new ResizeObserver(()=>{const width=effectGrid.clientWidth;if(width!==effectGridWidth){effectGridWidth=width;renderEffects();}}).observe(effectGrid);
  document.querySelector('.authorSupport > [aria-hidden]')?.replaceWith(effectGlyph('heart'));
  function syncMiniVolume(){
    const screen=getMusicScreen(),v=document.querySelector('#miniVolume'),mute=document.querySelector('#miniMute');
    v.disabled=mute.disabled=!screen?.ready;
    const settings=screen?audioSettings(musicId,screen):null,music=settings?.channels.music;
    if(music){v.value=music.volume;document.querySelector('#miniVolumeValue').textContent=v.value+'%';}
    mute.setAttribute('aria-pressed',String(!!music?.muted));
    const level=music?.volume??0;
    const waves=music?.muted||settings?.muted?'M16 9l6 6m0-6-6 6':
      !level?'':level<35?'M16 10q2 2 0 4':level<70?'M16 8a6 6 0 010 8':
      'M16 8a6 6 0 010 8M19 5a10 10 0 010 14';
    mute.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z'+waves+'"/></svg>';
    mute.title=t('Без звука: ')+t('Музыка')+' — '+getScreenName(musicId);
    mute.setAttribute('aria-label',mute.title);
  }
  document.querySelector('#miniMute').onclick=()=>{
    const screen=getConnectedMusicScreen();if(!screen)return;
    const music=audioSettings(musicId,screen).channels.music;music.muted=!music.muted;
    sendAudioSettings(musicId,screen);syncMiniVolume();
    const check=document.querySelector('#mixerDock input[data-audio-mute="music"]');
    if(check&&musicId===activeScreenId)check.checked=music.muted;
  };
  document.querySelector('#miniVolume').oninput=e=>{const screen=getConnectedMusicScreen();if(!screen)return;audioSettings(musicId,screen).channels.music.volume=Number(e.target.value);sendAudioSettings(musicId,screen);syncMiniVolume();const slider=document.querySelector('#mixerDock input[data-audio-channel="music"]');if(slider&&musicId===activeScreenId){slider.value=e.target.value;slider.nextElementSibling.textContent=e.target.value+'%';}};
  for(const mode of ['sequence','shuffle','single'])document.getElementById('mode'+mode[0].toUpperCase()+mode.slice(1)).onclick=()=>{const select=document.querySelector('#playlistMode');select.value=mode;select.dispatchEvent(new Event('change'));};
  document.querySelector('#quickAdd').onclick=()=>{addSelectedToPlaylist();showPlaylistDrawer();};
  function updateMusicTime(){const screen=getMusicScreen();if(typeof syncPlayer!=='undefined'&&screen?.run){const time=syncPlayer.position(screen.run);screen.musicTime=time?{...time,trackId:screen.currentTrackId}:null;}const t=screen?.musicTime,valid=t&&t.trackId===screen.currentTrackId&&Number.isFinite(t.duration)&&t.duration>0;const seek=document.querySelector('#musicSeek');seek.disabled=!valid;if(!seek.matches(':active'))seek.value=valid?Math.round(t.position/t.duration*1000):0;const fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');document.querySelector('#musicTime').textContent=valid?fmt(t.position)+' / '+fmt(t.duration):'0:00 / 0:00';}
  document.querySelector('#musicSeek').onchange=e=>{const screen=getMusicScreen();if(screen?.musicTime)sendToScreen(musicId,{type:'SEEK_AUDIO',trackId:screen.currentTrackId,position:Number(e.target.value)/1000*screen.musicTime.duration});};
  for(const [a,b] of [['miniPrev','prevTrack'],['miniNext','nextTrack'],['miniStop','stopPlaylist']])document.getElementById(a).onclick=()=>document.getElementById(b).click();
  document.querySelector('#miniPlay').onclick=()=> (getMusicScreen()?.playing||getMusicScreen()?.paused?pausePlaylistButton:startPlaylistButton).click();
  document.querySelector('#playlistDrawerClose').onclick=()=>document.querySelector('#togglePlaylist').click();
  document.querySelector('#togglePlaylist').onclick=e=>{const panel=document.querySelector('#inspectorPlaylist');panel.hidden=!panel.hidden;e.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));updateButtons();};

  // Internal library drags carry stable media keys, not copies of the files.
  const libraryDragType='application/x-stageborn-items', mapDragType='application/x-stageborn-map-items';
  let libraryDrag=null;
  function beginLibraryDrag(kind,keys){libraryDrag={kind,keys:[...keys]};}
  function clearLibraryDrag(){libraryDrag=null;for(const target of document.querySelectorAll('.audioDropTarget'))target.classList.remove('audioDropTarget');}
  window.addEventListener('dragend',clearLibraryDrag);
  window.addEventListener('drop',()=>queueMicrotask(clearLibraryDrag),true);
  window.addEventListener('keydown',event=>{if(event.key==='Escape')clearLibraryDrag();});
  function draggedMedia(keys){return selectFilesByKeys(files,keys,keyFor).filter(file=>!file.missing);}
  function dragKeys(event,type){try{const keys=JSON.parse(event.dataTransfer.getData(type));return Array.isArray(keys)&&keys.every(key=>typeof key==='string')?keys:[];}catch{return [];}}
  function readyDropScreen(id){const screen=typeof targetFor==='function'?targetFor(id):screens.get(id);return screen&&(screen.ready||(typeof groupOfScreen==='function'&&groupOfScreen(id)))&&!screen.window?.closed?screen:null;}
  function screenDropKind(id,drag){const screen=readyDropScreen(id);if(!screen||!drag||drag.keys.length!==1)return null;
    if(drag.kind==='map')return screen.ready&&!screen.remote&&screen.webMode!=='battle'&&mapCatalog.get(drag.keys[0])?'map':null;
    const media=draggedMedia(drag.keys);return media.length===1&&(isImage(media[0])||isVideo(media[0]))?'media':null;
  }
  function bindLibraryAudioDrop(target,accept,apply,onHover){
    target.addEventListener('dragover',event=>{
      if(!event.dataTransfer.types.includes(libraryDragType)||!accept(event)||libraryDrag?.kind!=='media'||!draggedMedia(libraryDrag.keys).some(isAudio))return;
      event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='copy';target.classList.add('audioDropTarget');onHover?.(event);
    });
    target.addEventListener('dragleave',event=>{if(!target.contains(event.relatedTarget))target.classList.remove('audioDropTarget');});
    target.addEventListener('drop',event=>{
      target.classList.remove('audioDropTarget');
      if(!event.dataTransfer.types.includes(libraryDragType)||!accept(event))return;
      event.preventDefault();event.stopPropagation();
      const audio=draggedMedia(dragKeys(event,libraryDragType)).filter(isAudio);
      if(audio.length)apply(audio,event);
    });
    window.addEventListener('dragend',()=>target.classList.remove('audioDropTarget'));
  }
  function showPlaylistDrawer(){
    document.querySelector('#inspectorPlaylist').hidden=false;
    document.querySelector('#togglePlaylist').setAttribute('aria-expanded','true');
    updateButtons();
  }
  bindLibraryAudioDrop(document.querySelector('#miniPlayer'),()=>!!readyDropScreen(musicId),audio=>{addFilesToPlaylist(audio);showPlaylistDrawer();},()=>{if(document.querySelector('#inspectorPlaylist').hidden)showPlaylistDrawer();});
  const playlistDropId = event => event.target.closest('#musicTargets button')?.musicTarget ?? musicId;
  function followPlaylistTab(event) {
    const id = playlistDropId(event);
    if (id !== musicId) selectScreen(id);
  }
  bindLibraryAudioDrop(document.querySelector('#inspectorPlaylist'),
    event => !!readyDropScreen(playlistDropId(event)),
    (audio,event) => {
      const id = playlistDropId(event);
      followPlaylistTab(event);
      if (musicId === id) addFilesToPlaylist(audio);
    }, followPlaylistTab);
  bindLibraryAudioDrop(document.querySelector('#soundboard'),()=>!!readyDropScreen(activeScreenId),audio=>{
    const id=activeScreenId;
    const items=audio.map(file=>({id:'effect-'+(++effectSerial),name:file.name.replace(/\.[^.]+$/,''),file,icon:effectIcons[0],volume:80,loop:false}));
    effects.set(id,[...(effects.get(id)||[]),...items]);renderEffects();say(t('Добавлено: ')+items.length);
  });

  // Delegate to the screen list: cards are replaced by renderScreens().
  screenSelector.addEventListener('dragover',event=>{
    const card=event.target.closest('[data-drop-screen]');
    if(!card||!libraryDrag||!event.dataTransfer.types.includes(libraryDrag.kind==='map'?mapDragType:libraryDragType)||!screenDropKind(card.dataset.dropScreen,libraryDrag))return;
    event.preventDefault();event.dataTransfer.dropEffect='copy';card.classList.add('audioDropTarget');
  });
  screenSelector.addEventListener('dragleave',event=>{
    const card=event.target.closest('[data-drop-screen]');
    if(card&&!card.contains(event.relatedTarget))card.classList.remove('audioDropTarget');
  });
  screenSelector.addEventListener('drop',event=>{
    const card=event.target.closest('[data-drop-screen]');if(!card)return;
    card.classList.remove('audioDropTarget');
    const id=card.dataset.dropScreen,screen=readyDropScreen(id);
    if(!event.dataTransfer.types.includes(mapDragType)&&!event.dataTransfer.types.includes(libraryDragType))return;
    const kind=event.dataTransfer.types.includes(mapDragType)?'map':'media';
    const keys=dragKeys(event,kind==='map'?mapDragType:libraryDragType);
    if(!screenDropKind(id,{kind,keys}))return;
    event.preventDefault();event.stopPropagation();clearLibraryDrag();
    if(kind==='map')launchPreparedBattlemap(id,screen,keys[0]).catch(console.warn);
    else sendVisualFile(draggedMedia(keys)[0],[id]).catch(console.warn);
  });
  // Reordering is local to the soundboard and never starts or stops playback.
  function reorderEffects(items,fromId,toId){
    const from=items.findIndex(item=>item.id===fromId),to=items.findIndex(item=>item.id===toId);
    if(from<0||to<0||from===to)return false;
    items.splice(to,0,items.splice(from,1)[0]);return true;
  }
  const effectDragType='application/x-stageborn-effect';
  const effectListDrop=document.querySelector('#effectList');
  effectListDrop.addEventListener('dragstart',event=>{
    const pad=event.target.closest('[data-effect-id]');if(!pad||pad.disabled)return;
    event.dataTransfer.setData(effectDragType,JSON.stringify([activeScreenId,pad.dataset.effectId]));event.dataTransfer.effectAllowed='move';
  });
  effectListDrop.addEventListener('dragover',event=>{
    const pad=event.target.closest('[data-effect-id]');if(!pad||pad.disabled||!event.dataTransfer.types.includes(effectDragType))return;
    event.preventDefault();event.dataTransfer.dropEffect='move';pad.classList.add('audioDropTarget');
  });
  effectListDrop.addEventListener('dragleave',event=>{
    const pad=event.target.closest('[data-effect-id]');if(pad&&!pad.contains(event.relatedTarget))pad.classList.remove('audioDropTarget');
  });
  effectListDrop.addEventListener('drop',event=>{
    const pad=event.target.closest('[data-effect-id]');if(!pad||pad.disabled||!event.dataTransfer.types.includes(effectDragType))return;
    event.preventDefault();event.stopPropagation();pad.classList.remove('audioDropTarget');
    const [id,from]=dragKeys(event,effectDragType);if(id!==activeScreenId)return;
    const items=effects.get(id)||[];if(reorderEffects(items,from,pad.dataset.effectId))renderEffects();
  });

  setInterval(()=>{if(getMusicScreen()?.run)updateMusicTime();},500);
