  let effectSerial=0;const effectPages=new Map(), activeEffects=new Map();
  let renderedEffectsScreen=null;
  function forgetScreenEffects(screenId) {
    effects.delete(screenId);
    activeEffects.delete(screenId);
    effectPages.delete(screenId);
    if (renderedEffectsScreen?.id === screenId) renderedEffectsScreen = null;
  }

  function renderEffectsForScreen(screenId){
    const screen=screens.get(screenId);
    const ready=!!screen?.ready;
    const closed=!!screen?.window?.closed;
    if(renderedEffectsScreen?.id===screenId&&renderedEffectsScreen.ready===ready&&renderedEffectsScreen.closed===closed)return false;
    renderEffects();
    renderedEffectsScreen={id:screenId,ready,closed};
    return true;
  }
  const effectIcons=['♫','ϟ','✦','♬','☄','♟','☁','⚔'];
  function renderEffects(){
    const list=document.querySelector('#effectList'), items=effects.get(activeScreenId)||[], running=activeEffects.get(activeScreenId)||new Set();
    const screen=screens.get(activeScreenId);
    const connected=!!screen?.ready&&!screen.window?.closed;
    const w=list.clientWidth||220,h=list.clientHeight||180;const maxCols=Math.max(1,Math.floor((w+4)/64)),maxRows=Math.max(1,Math.floor((h+4)/48)),cap=maxCols*maxRows;
    const pages=Math.max(1,Math.ceil(items.length/cap)),page=Math.min(effectPages.get(activeScreenId)||0,pages-1);effectPages.set(activeScreenId,page);
    const shown=items.slice(page*cap,(page+1)*cap),cols=Math.min(maxCols,Math.max(1,Math.ceil(Math.sqrt(shown.length*w/h))));
    const actualCols=Math.max(cols,Math.ceil(shown.length/maxRows));list.style.gridTemplateColumns=`repeat(${actualCols},minmax(0,1fr))`;list.style.gridTemplateRows=`repeat(${Math.max(1,Math.ceil(shown.length/actualCols))},minmax(0,1fr))`;
    list.replaceChildren();for(const item of shown){const b=document.createElement('button');b.className='effectPad';b.classList.toggle('effectActive',running.has(item.id));b.title=item.name+t(' · ПКМ: настройки');b.disabled=!connected;const icon=document.createElement('span');icon.textContent=item.icon;const name=document.createElement('span');name.textContent=item.name;b.append(icon,name);b.onclick=()=>sendToScreen(activeScreenId,running.has(item.id)?{type:'STOP_EFFECT',effectId:item.id}:{type:'PLAY_EFFECT',effectId:item.id,file:item.file,volume:item.volume,loop:item.loop});b.oncontextmenu=e=>{e.preventDefault();editEffect(item);};b.onkeydown=e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();editEffect(item);}};list.append(b);}
    document.querySelector('#effectPage').textContent=`${page+1} / ${pages}`;document.querySelector('#effectPrev').disabled=page===0;document.querySelector('#effectNext').disabled=page===pages-1;
  }
  function editEffect(item){const id=activeScreenId;if(!getConnectedActiveScreen())return;const d=document.createElement('dialog');d.className='effectDialog';d.innerHTML=`<form method="dialog"><h2>${t('Настройка звука')}</h2><label>${t('Название')}<input name="name" required></label><label>${t('Аудиофайл')}<input name="file" type="file" accept="audio/*,.mp3,.ogg,.wav,.flac,.m4a,.opus"></label><small class="fileName"></small><label>${t('Пиктограмма')}<select name="icon"></select></label><label>${t('Громкость, %')}<input name="volume" type="number" min="0" max="100" required></label><label><input name="loop" type="checkbox"> ${t('Зацикливание')}</label><div class="effectTools"><button value="save">${t('Сохранить')}</button><button value="cancel" formnovalidate>${t('Отмена')}</button><button value="delete" formnovalidate>${t('Удалить')}</button></div></form>`;document.body.append(d);const f=d.querySelector('form'),fields=f.elements;fields.name.value=item?.name||'';fields.volume.value=item?.volume??80;fields.loop.checked=item?.loop||false;for(const icon of effectIcons)fields.icon.add(new Option(icon,icon));fields.icon.value=item?.icon||effectIcons[0];d.querySelector('.fileName').textContent=item?.file.name||t('Выберите отдельный звуковой файл');fields.file.required=!item;fields.file.onchange=()=>{if(!fields.name.value)fields.name.value=fields.file.files[0]?.name.replace(/\.[^.]+$/,'')||'';};f.querySelector('[value=delete]').hidden=!item;d.addEventListener('close',()=>{if(d.returnValue==='save'&&screens.has(id)){const file=fields.file.files[0]||item?.file;if(file){const next={id:item?.id||'effect-'+(++effectSerial),name:fields.name.value.trim()||file.name,file,icon:fields.icon.value,volume:Number(fields.volume.value),loop:fields.loop.checked};if(item)sendToScreen(id,{type:'STOP_EFFECT',effectId:item.id});effects.set(id,item?(effects.get(id)||[]).map(x=>x===item?next:x):[...(effects.get(id)||[]),next]);}}else if(d.returnValue==='delete'&&item){sendToScreen(id,{type:'STOP_EFFECT',effectId:item.id});effects.set(id,(effects.get(id)||[]).filter(x=>x!==item));}d.remove();renderEffects();});d.showModal();}
  document.querySelector('#addEffect').onclick=()=>editEffect(null);
  document.querySelector('#stopEffects').onclick=()=>sendToScreen(activeScreenId,{type:'STOP_EFFECTS'});
  for(const [id,delta] of [['effectPrev',-1],['effectNext',1]])document.getElementById(id).onclick=()=>{effectPages.set(activeScreenId,(effectPages.get(activeScreenId)||0)+delta);renderEffects();};
  new ResizeObserver(renderEffects).observe(document.querySelector('#effectList'));
  function syncMiniVolume(){
    const screen=getMusicScreen(),v=document.querySelector('#miniVolume'),mute=document.querySelector('#miniMute');
    v.disabled=mute.disabled=!screen?.ready;
    const settings=screen?audioSettings(musicId,screen):null,music=settings?.channels.music;
    if(music){v.value=music.volume;document.querySelector('#miniVolumeValue').textContent=v.value+'%';}
    mute.setAttribute('aria-pressed',String(!!music?.muted));mute.textContent=music?.muted||settings?.muted?'🔇':'♪';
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
  function updateMusicTime(){const screen=getMusicScreen(),t=screen?.musicTime,valid=t&&t.trackId===screen.currentTrackId&&Number.isFinite(t.duration)&&t.duration>0;const seek=document.querySelector('#musicSeek');seek.disabled=!valid;if(!seek.matches(':active'))seek.value=valid?Math.round(t.position/t.duration*1000):0;const fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');document.querySelector('#musicTime').textContent=valid?fmt(t.position)+' / '+fmt(t.duration):'0:00 / 0:00';}
  document.querySelector('#musicSeek').onchange=e=>{const screen=getMusicScreen();if(screen?.musicTime)sendToScreen(musicId,{type:'SEEK_AUDIO',trackId:screen.currentTrackId,position:Number(e.target.value)/1000*screen.musicTime.duration});};
  for(const [a,b] of [['miniPrev','prevTrack'],['miniNext','nextTrack'],['miniStop','stopPlaylist']])document.getElementById(a).onclick=()=>document.getElementById(b).click();
  document.querySelector('#miniPlay').onclick=()=> (getMusicScreen()?.playing||getMusicScreen()?.paused?pausePlaylistButton:startPlaylistButton).click();
  document.querySelector('#playlistDrawerClose').onclick=()=>document.querySelector('#togglePlaylist').click();
  document.querySelector('#togglePlaylist').onclick=e=>{const panel=document.querySelector('#inspectorPlaylist');panel.hidden=!panel.hidden;e.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));updateButtons();};

  // Internal library drags carry stable media keys, not copies of the files.
  const libraryDragType='application/x-stageborn-items';
  function bindLibraryAudioDrop(target,accept,apply){
    target.addEventListener('dragover',event=>{
      if(!event.dataTransfer.types.includes(libraryDragType)||!accept())return;
      event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='copy';target.classList.add('audioDropTarget');
    });
    target.addEventListener('dragleave',event=>{if(!target.contains(event.relatedTarget))target.classList.remove('audioDropTarget');});
    target.addEventListener('drop',event=>{
      target.classList.remove('audioDropTarget');
      if(!event.dataTransfer.types.includes(libraryDragType)||!accept())return;
      event.preventDefault();event.stopPropagation();
      let keys;try{keys=JSON.parse(event.dataTransfer.getData(libraryDragType));}catch{return;}
      if(!Array.isArray(keys))return;
      const audio=selectFilesByKeys(files,keys,keyFor).filter(file=>isAudio(file)&&!file.missing);
      if(audio.length)apply(audio);
    });
    window.addEventListener('dragend',()=>target.classList.remove('audioDropTarget'));
  }
  function showPlaylistDrawer(){
    document.querySelector('#inspectorPlaylist').hidden=false;
    document.querySelector('#togglePlaylist').setAttribute('aria-expanded','true');
    updateButtons();
  }
  bindLibraryAudioDrop(document.querySelector('#miniPlayer'),getConnectedMusicScreen,audio=>{addFilesToPlaylist(audio);showPlaylistDrawer();});
  bindLibraryAudioDrop(document.querySelector('#inspectorPlaylist'),getConnectedMusicScreen,addFilesToPlaylist);
  bindLibraryAudioDrop(document.querySelector('#soundboard'),getConnectedActiveScreen,audio=>{
    const id=activeScreenId;
    const items=audio.map(file=>({id:'effect-'+(++effectSerial),name:file.name.replace(/\.[^.]+$/,''),file,icon:effectIcons[0],volume:80,loop:false}));
    effects.set(id,[...(effects.get(id)||[]),...items]);renderEffects();say(t('Добавлено: ')+items.length);
  });
