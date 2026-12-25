  // Groups are playback targets, never synthetic screens or replacements for personal playlists.
  const screenGroups=new Map(), overlays=new Map();
  const groupPanel=document.querySelector('#screenGroups');
  const groupSelect=groupPanel.querySelector('select');
  const currentGroup=()=>screenGroups.get(groupSelect.value);
  function syncAvailable(id){
    const screen=screens.get(id);
    return !!screen?.ready&&!screen.window?.closed&&(!screen.remote||screen.audioGate==='Звук активен');
  }
  const syncPlayer=createSyncPlayer({
    send:sendToScreen,available:syncAvailable,uuid:()=>crypto.randomUUID(),now:()=>performance.now(),
    setTimer:setTimeout,clearTimer:clearTimeout
  });
  function startShared(ids,file,bus,done,options){
    const unavailable=ids.filter(id=>!syncAvailable(id));
    if(!ids.length){say(t('Сначала выберите экраны'));return null;}
    if(unavailable.length){say(t('Экран или звук не готов')+' · '+unavailable.map(getScreenName).join(', '));return null;}
    if(!files.includes(file)||file.missing||!isAudio(file)){say(t('Выберите доступный аудиофайл'));return null;}
    return syncPlayer.start(ids,file,bus,error=>{
      if(error&&error!=='stop')say(t(error)+' · '+file.name);
      done(error);
    },options);
  }
  function playOverlay(ids,file,bus='effects',options={}){
    const item={ids,file,bus,pad:options.id};
    item.run=startShared(ids,file,bus,()=>{
      overlays.delete(item.run);
      if(item.pad)renderEffects();
      renderGroupPanel();
    },options);
    if(item.run){
      overlays.set(item.run,item);
      if(item.pad)renderEffects();
    }
    renderGroupPanel();
  }
  function sharedPad(id){
    return [...overlays.values()].find(item=>item.pad===id);
  }
  function togglePad(item,running){
    const overlay=sharedPad(item.id);
    if(overlay)return syncPlayer.stop(overlay.run);
    if(running)return sendToScreen(activeScreenId,{type:'STOP_EFFECT',effectId:item.id});
    const ids=visualTargets();
    if(ids.length>1)return playOverlay(ids,item.file,'effects',item);
    sendToScreen(activeScreenId,{type:'PLAY_EFFECT',effectId:item.id,file:item.file,volume:item.volume,loop:item.loop});
  }
  function stopSelectedEffects(){
    const ids=activeScreenId==='controller'?['controller']:visualTargets();
    for(const item of overlays.values()){
      if(item.bus==='effects'&&item.ids.some(id=>ids.includes(id)))syncPlayer.stop(item.run);
    }
    for(const id of ids)sendToScreen(id,{type:'STOP_EFFECTS'});
  }
  function playGroup(group,index){
    if(group.run)syncPlayer.stop(group.run);
    if(!group.tracks.length)return;
    group.index=index%group.tracks.length;
    group.run=startShared(group.ids,group.tracks[group.index],'music',error=>{
      group.run=null;
      if(!error&&group.tracks.length)playGroup(group,group.index+1);
      else renderGroupPanel();
    });
    renderGroupPanel();
  }
  function removeGroupMember(id){
    syncPlayer.lost(id);
    for(const [key,group] of screenGroups){
      group.ids=group.ids.filter(member=>member!==id);
      if(!group.ids.length)screenGroups.delete(key);
    }
    renderGroupPanel();
  }
  function selectGroup(group){
    selectedScreenIds.clear();
    for(const id of group.ids)selectedScreenIds.add(id);
    activeScreenId=screenAnchor=group.ids[0];
    selectMusicTarget(activeScreenId);
    renderScreens();renderPlaylist();renderGroupPanel();
  }
  function captureGroups(trackKeys){
    const order=[...screens.keys()].filter(id=>id!=='controller');
    return [...screenGroups.values()].map(g=>({name:g.name,members:g.ids.map(id=>order.indexOf(id)),
      tracks:trackKeys(g.tracks.map(file=>({file}))),sounds:trackKeys(g.sounds.map(file=>({file})))}));
  }
  function restoreGroups(saved,opened,resolveTracks){
    for(const g of screenGroups.values())if(g.run)syncPlayer.stop(g.run);
    for(const id of overlays.keys())syncPlayer.stop(id);
    screenGroups.clear();
    for(const row of Array.isArray(saved)?saved:[]){
      if(typeof row?.name!=='string'||!Array.isArray(row.members)||!Array.isArray(row.tracks))continue;
      const ids=[...new Set(row.members.filter(Number.isInteger).map(i=>opened[i]).filter(Boolean))];
      if(!ids.length)continue;
      screenGroups.set(crypto.randomUUID(),{name:row.name,ids,tracks:resolveTracks(row.tracks),
        sounds:resolveTracks(Array.isArray(row.sounds)?row.sounds:[]),index:0});
    }
    renderGroupPanel();
  }
  function renderGroupPanel(){
    const selected=groupSelect.value;
    groupSelect.replaceChildren();
    for(const [id,g] of screenGroups)groupSelect.add(new Option(g.name+' · '+g.ids.length,id));
    if(screenGroups.has(selected))groupSelect.value=selected;
    const group=currentGroup();
    groupSelect.hidden=!group;
    const body=groupPanel.querySelector('.groupBody');
    body.replaceChildren();
    function line(label){
      const node=document.createElement('div');node.textContent=label;body.append(node);return node;
    }
    function action(parent,label,fn,disabled=false){
      const button=document.createElement('button');
      button.type='button';button.textContent=label;button.disabled=disabled;button.onclick=fn;
      parent.append(button);return button;
    }
    function addTracks(target){
      const audio=chosenFiles().filter(f=>isAudio(f)&&!f.missing);
      if(!audio.length)return say(t('Выберите доступный аудиофайл'));
      target.push(...audio);renderGroupPanel();
    }
    if(group){
      line(group.ids.map(getScreenName).join(' · '));
      const tools=line('');
      action(tools,t('Выбрать группу'),()=>selectGroup(group));
      action(tools,t('Изменить состав'),async()=>{
        const ids=visualTargets();
        if(!ids.length)return say(t('Сначала выберите экраны'));
        if(!await askDialog(t('Заменить состав группы?')+' '+ids.map(getScreenName).join(', '),null,'Сохранить'))return;
        if(ids.some(id=>!screens.has(id)))return;
        if(group.run)syncPlayer.stop(group.run);
        group.ids=ids;renderGroupPanel();
      });
      action(tools,t('Удалить'),async()=>{
        const key=groupSelect.value;
        if(!await askDialog(t('Удалить группу?')+' '+group.name,null,'Удалить'))return;
        if(group.run)syncPlayer.stop(group.run);
        screenGroups.delete(key);renderGroupPanel();
      });
      action(line(''),t('Атмосфера активного экрана → группе'),()=>{
        const source=screens.get(activeScreenId);
        if(!source||activeScreenId==='controller')return say(t('Сначала выберите экраны'));
        for(const id of group.ids){
          const screen=screens.get(id);
          for(const key of Object.keys(visualDefaults))if(key.startsWith('atmosphere'))
            screen.visualSettings[key]=source.visualSettings[key]??visualDefaults[key];
          visualSettings(id,screen);
        }
        renderScreens();
      });
      const playlist=line(t('Плейлист группы')+' · '+group.tracks.length);
      action(playlist,'＋ '+t('Из медиатеки'),()=>addTracks(group.tracks));
      action(playlist,'＋ '+t('Из активного плейлиста'),()=>{
        const tracks=screens.get(musicId)?.playlist||[];
        group.tracks.push(...tracks.map(track=>track.file).filter(file=>files.includes(file)&&!file.missing));
        renderGroupPanel();
      },!screens.get(musicId)?.playlist.length);
      action(playlist,group.run?'■ '+t('Стоп'):'▶ '+t('Пуск'),()=>group.run?syncPlayer.stop(group.run):playGroup(group,group.index),!group.tracks.length);
      action(playlist,'▶|',()=>playGroup(group,group.index+1),!group.tracks.length).title=t('Следующий трек');
      function rows(items,music){
        const list=line('');list.className='groupTracks';
        items.forEach((file,i)=>{
          const row=document.createElement('div');list.append(row);
          const button=action(row,file.name,()=>music?playGroup(group,i):playOverlay(group.ids,file));
          button.title=file.name;
          button.setAttribute('aria-pressed',String(!!(music&&group.run&&i===group.index)));
          action(row,'×',()=>{
            if(music&&group.run&&i===group.index)syncPlayer.stop(group.run);
            items.splice(i,1);
            if(music&&i<group.index)group.index--;
            if(group.index>=group.tracks.length)group.index=0;
            renderGroupPanel();
          }).title=t('Удалить');
        });
      }
      rows(group.tracks,true);
      action(line(''),'＋ '+t('Звуки группы'),()=>addTracks(group.sounds));
      rows(group.sounds,false);
    }
    const targets=visualTargets();
    const cue=line(t('Поверх фона')+' · '+(targets.map(getScreenName).join(', ')||'—'));
    for(const [bus,label] of [['effects','Звук'],['music','Музыка']]){
      action(cue,'▶ '+t(label),()=>{
        const chosen=chosenFiles();
        if(chosen.length!==1||!isAudio(chosen[0]))return say(t('Выберите один аудиофайл'));
        playOverlay(visualTargets(),chosen[0],bus);
      },!targets.length);
    }
    for(const item of overlays.values())action(line(''),'■ '+item.file.name+' · '+item.ids.map(getScreenName).join(', '),()=>syncPlayer.stop(item.run));
  }
  groupSelect.onchange=()=>selectGroup(currentGroup());
  groupPanel.ontoggle=()=>{if(groupPanel.open)renderGroupPanel();};
  groupPanel.querySelector('button').onclick=async()=>{
    const ids=visualTargets();
    if(!ids.length)return say(t('Сначала выберите экраны'));
    const name=(await askDialog('Название группы','','Сохранить'))?.trim();
    if(!name||ids.some(id=>!screens.has(id)))return;
    const key=crypto.randomUUID();
    screenGroups.set(key,{name,ids,tracks:[],sounds:[],index:0});
    renderGroupPanel();groupSelect.value=key;renderGroupPanel();
  };
