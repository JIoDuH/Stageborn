  // Groups are playback targets, never synthetic screens or replacements for personal playlists.
  const screenGroups=new Map(), overlays=new Map();
  const groupFor=id=>screenGroups.get(id);
  const targetFor=id=>screens.get(id)||groupFor(id);
  const groupOfScreen=id=>[...screenGroups.values()].find(group=>group.ids.includes(id));
  const childGroups=group=>group?.kind==='scene'?group.children||[]:[];
  const groupTargetIds=group=>[...group.ids,...childGroups(group).flatMap(child=>child.ids)];
  const parentScene=group=>[...screenGroups.values()].find(scene=>childGroups(scene).includes(group));
  const ownerScene=group=>group?.kind==='scene'?group:parentScene(group);
  function makeGroup(name,ids,config={},register=true){
    const group={id:crypto.randomUUID(),name,kind:'group',autoplay:true,ids:[...ids],ready:true,playlist:[],shuffleBag:[],playlistMode:'sequence',
      playing:false,paused:false,currentTrackId:null,frameId:'original',visualSettings:{...visualDefaults},...config};
    if(group.kind==='scene')group.children=[];else if(!group.groupKey||register&&[...screenGroups.values()].some(g=>g.groupKey===group.groupKey))group.groupKey=crypto.randomUUID();
    if(register)screenGroups.set(group.id,group);return group;
  }
  // Scene appearance is independent of the material's saved profile and individual screen overrides.
  function scenePresentation(group){
    return {frameId:group.frameId||'original',visualSettings:{...visualDefaults,...group.visualSettings}};
  }
  function syncAvailable(id){
    const screen=screens.get(id);
    return !!screen?.ready&&!screen.window?.closed&&!screen.remote?.closed&&(!screen.remote||screen.audioGate==='Звук активен');
  }
  const syncPlayer=createSyncPlayer({
    send:sendToScreen,available:syncAvailable,uuid:()=>crypto.randomUUID(),now:()=>performance.now(),
    setTimer:setTimeout,clearTimer:clearTimeout
  });
  function startShared(ids,file,bus,done,options){
    const unavailable=ids.filter(id=>!syncAvailable(id));
    if(options?.allowPartial)ids=ids.filter(id=>syncAvailable(id));
    if(!ids.length){say(t('Сначала выберите экраны'));return null;}
    if(unavailable.length&&!options?.allowPartial){say(t('Экран или звук не готов')+' · '+unavailable.map(getScreenName).join(', '));return null;}
    if(!files.includes(file)||file.missing||!isAudio(file)){say(t('Выберите доступный аудиофайл'));return null;}
    return syncPlayer.start(ids,file,bus,error=>{
      if(error&&error!=='stop')say(t(error)+' · '+file.name);
      done(error);
    },options);
  }
  function playOverlay(ids,file,bus='effects',options={}){
    const item={ids:[...ids],file,bus,pad:options.id,owner:options.owner||activeScreenId,volume:options.volume??100};
    item.run=startShared(ids,file,bus,()=>{
      overlays.delete(item.run);
      if(item.pad)renderEffects();
      renderPlaylist();renderOverlayControls();
    },{...options,volume:item.volume*groupGain(groupFor(item.owner),bus)/100});
    if(item.run){
      overlays.set(item.run,item);
      if(item.pad)renderEffects();
    }
    renderPlaylist();renderOverlayControls();
  }
  function sharedPad(id){
    return [...overlays.values()].find(item=>item.pad===id);
  }
  function togglePad(item,running){
    const overlay=sharedPad(item.id);
    if(overlay)return syncPlayer.stop(overlay.run);
    if(running)return sendToScreen(activeScreenId,{type:'STOP_EFFECT',effectId:item.id});
    const ids=visualTargets();
    if(groupFor(activeScreenId)||ids.length>1)return playOverlay(ids,item.file,'effects',item);
    sendToScreen(activeScreenId,{type:'PLAY_EFFECT',effectId:item.id,file:item.file,volume:item.volume,loop:item.loop});
  }
  function stopSelectedEffects(){
    const ids=activeScreenId==='controller'?['controller']:visualTargets();
    for(const item of overlays.values()){
      if(item.bus==='effects'&&(groupFor(activeScreenId)?item.owner===activeScreenId:item.owner===activeScreenId||(!groupFor(item.owner)&&item.ids.every(id=>ids.includes(id)))))syncPlayer.stop(item.run);
    }
    if(!groupFor(activeScreenId))for(const id of ids)sendToScreen(id,{type:'STOP_EFFECTS'});
  }
  function groupGain(group,bus){
    if(!group)return 100;
    const a=audioSettings(group.id,group),c=a.channels[bus];
    return a.muted||c.muted?0:a.volume*c.volume/100;
  }
  function stopGroupMusic(group,reset=true){
    const run=group.run;group.run=null;
    if(run)syncPlayer.stop(run);
    group.playing=false;group.paused=false;
    if(reset){group.currentTrackId=null;group.musicTime=null;group.offset=0;}
  }
  function synchronizedTrackSpec(target,ids,track,offset=0,group=groupFor(target.id)===target){
    const spec={ids,file:track.file,bus:'music',options:{volume:group?groupGain(target,'music'):100,offset,...(group?{audience:ids}:{})},
      done:error=>{
        const live=spec.target;
        if(!spec.run||live?.run!==spec.run)return;
        live.run=null;live.playing=false;live.paused=false;
        if(!error){if(group)playGroup(live,getNextTrack(live),0,true);else playNextTrack(ids[0]);}
        else{live.currentTrackId=null;live.musicTime=null;renderPlaylist();}
      }};
    return spec;
  }
  function bindSynchronizedTrack(target,track,spec,run,offset=0){
    spec.target=target;spec.run=run;target.run=run;target.offset=offset;
    target.currentTrackId=run?track.id:null;target.playing=!!run;target.paused=false;
    target.shuffleBag=target.shuffleBag.filter(id=>id!==track.id);
  }
  function playSynchronizedTrack(target,ids,track,offset=0,allowPartial=false){
    stopGroupMusic(target);
    if(!track||!target.playlist.includes(track))return renderPlaylist();
    const spec=synchronizedTrackSpec(target,ids,track,offset);
    const run=startShared(ids,track.file,'music',spec.done,{...spec.options,allowPartial});
    bindSynchronizedTrack(target,track,spec,run,offset);
    renderPlaylist();
  }
  function playGroup(group,track,offset=0,allowPartial=false){return playSynchronizedTrack(group,groupTargetIds(group),track,offset,allowPartial);}
  function playSceneTrack(id,screen,track,offset=0){return playSynchronizedTrack(screen,[id],track,offset);}
  function groupMusicCommand(group,message,personalId=null){
    if(message.type==='STOP_AUDIO'){stopGroupMusic(group);return;}
    if(message.type==='PAUSE_AUDIO'){
      const time=syncPlayer.position(group.run);
      group.musicTime=time?{...time,trackId:group.currentTrackId}:null;
      group.offset=time?.position??group.offset??0;
      stopGroupMusic(group,false);group.paused=true;return;
    }
    const track=group.playlist.find(t=>t.id===group.currentTrackId);
    const play=(offset)=>personalId?playSceneTrack(personalId,group,track,offset):playGroup(group,track,offset);
    if(message.type==='RESUME_AUDIO')return play(group.offset||0);
    if(message.type==='SEEK_AUDIO'){
      if(group.paused){group.offset=message.position;if(group.musicTime)group.musicTime.position=message.position;return;}
      return play(message.position);
    }
  }
  function cancelSceneLaunch(group){
    const launch=group.launch;if(launch?.committed)return;group.launch=null;
    if(launch)for(const run of launch.runs||[])syncPlayer.stop(run);
    renderScreens();renderPlaylist();
  }
  // Both launching a live scene and opening a saved scene use one barrier.
  // The latter supplies detached configurations and installs them only at commit.
  function retireScenePlayback(ids,runs){
    syncPlayer.retire(ids,runs);
    const moved=new Set(ids);
    for(const item of overlays.values())item.ids=item.ids.filter(id=>!moved.has(id));
    renderOverlayControls();
  }
  function launchScene(group){
    if(group.kind!=='scene'||!screenGroups.has(group.id)||!groupTargetIds(group).length)return;
    if(group.launch)return cancelSceneLaunch(group);
    if(sessionRestoring)return;
    const ids=groupTargetIds(group);
    return startScenePlayback(group,ids.map(id=>({id,screen:screens.get(id)})),runs=>{
      retireScenePlayback(ids,runs);
      for(const target of [group,...childGroups(group)])stopGroupMusic(target);
      for(const id of ids){const screen=screens.get(id);stopGroupMusic(screen);screen.sceneMusic=false;}
    });
  }
  function startScenePlayback(group,members,commit,signal){
    if(signal?.aborted)return Promise.resolve(false);
    const unavailable=members.filter(({id})=>!syncAvailable(id));
    const reject=message=>{say(message);return Promise.resolve(false);};
    if(unavailable.length)return reject(t('Сцена не готова: ')+unavailable.map(({id})=>getScreenName(id)).join(', '));
    const appearance=scenePresentation(group);
    const specs=[],bindings=[],launch={runs:[],remaining:members.length,committed:false};
    for(const {id,screen} of members){
      const map=screen.battlemap&&!screen.battlemapWorld;
      const file=map?screen.battlemap.file:screen.visualFile;
      if(map&&(!file||screen.remote))return reject(t('Сцена не готова: ')+getScreenName(id));
      if(file?.missing||file&&!files.includes(file))return reject(t('Оригинальный файл недоступен: ')+file.name);
      const kind=map?'map':file?mediaKind(file):'clear';
      if(!['map','image','video','clear'].includes(kind))return reject(t('Сцена не готова: ')+getScreenName(id));
      specs.push({ids:[id],file,bus:'scene',options:{scene:{kind,replaceAudio:true,audio:{output:'default',...audioSettings(id,screen)},settings:{...appearance.visualSettings},frameId:appearance.frameId,...(map?{map:{document:screen.battlemap.doc,layerFiles:screen.battlemap.layerFiles||[],kind:screen.battlemap.kind||'image'}}:{})}},done:error=>{
        if(group.launch!==launch||!launch.committed)return;
        if(error){launch.failed=true;if(error!=='stop')say(t('Не удалось запустить сцену: ')+group.name);}
        const live=screens.get(id);if(live?.sceneCue===launch){
          delete live.sceneCue;
          live.sceneAtmospherePending=false;live.sceneVisualPending=false;if(map&&!error)live.battlemapConfirmed=true;
        }
        if(!--launch.remaining){group.launch=null;renderScreens();renderPlaylist();if(!launch.failed)say(t('Сцена запущена: ')+group.name);}
      }});
    }
    const containers=[group,...childGroups(group)];
    for(const [target,ids] of [...containers.map(g=>[g,groupTargetIds(g)]),...members.map(({id,screen})=>[screen,[id]])]){
      if(!ids.length||containers.includes(target)&&target.autoplay===false)continue;
      const track=target.playlistMode==='shuffle'?null:target.playlist.find(t=>!t.file.missing);
      const candidates=target.playlist.filter(t=>!t.file.missing&&files.includes(t.file)&&isAudio(t.file));
      if(target.playlist.length&&!candidates.length)return reject(t('Выберите доступный аудиофайл'));
      const chosen=candidates.includes(track)?track:target.playlistMode==='shuffle'?candidates[Math.floor(Math.random()*candidates.length)]:candidates[0];
      if(!chosen)continue;
      const spec=synchronizedTrackSpec(target,ids,chosen,0,containers.includes(target));
      const done=spec.done;spec.done=error=>{
        done(error);
        // Once committed, a playlist is an independent playback target. A
        // manual stop must not cancel other tracks or an ongoing transition.
        if(error&&error!=='stop'&&launch.committed)say(t(error)+' · '+chosen.file.name);
      };
      bindings.push({target,ids,chosen,spec,index:specs.length});specs.push(spec);
    }
    return new Promise(resolve=>{
      group.launch=launch;
      const abort=()=>cancelSceneLaunch(group);
      const settle=(error)=>{
        signal?.removeEventListener('abort',abort);
        if(error){if(group.launch===launch)group.launch=null;renderScreens();renderPlaylist();if(error!=='stop')say(t('Не удалось запустить сцену: ')+group.name);}
        resolve(!error);
      };
      const runs=syncPlayer.startBatch(specs,settle,runs=>{
        if(signal?.aborted||group.launch!==launch)throw Error('stop');
        commit(runs);
        for(const {id} of members){const live=screens.get(id);if(live)Object.assign(live,{sceneCue:launch,frameId:appearance.frameId,visualSettings:{...appearance.visualSettings}});}
        launch.committed=true;group.started=true;
        for(const {target,ids,chosen,spec,index} of bindings){
          const live=containers.includes(target)?target:screens.get(ids[0]);
          if(!containers.includes(target))live.sceneMusic=true;
          bindSynchronizedTrack(live,chosen,spec,runs[index]);
        }
        renderScreens();renderPlaylist();
      });
      if(!runs){settle('stop');return say(t('Сцена не готова: ')+group.name);}
      launch.runs=runs;
      signal?.addEventListener('abort',abort,{once:true});
      renderScreens();renderPlaylist();say(t('Подготовка сцены: ')+group.name);
    });
  }
  function updateGroupAudio(group){
    if(group.run)syncPlayer.volume(group.run,groupGain(group,'music'));
    for(const item of overlays.values())if(item.owner===group.id)syncPlayer.volume(item.run,item.volume*groupGain(group,item.bus)/100);
  }
  function fullyReplacedScenes(ids){
    const moved=new Set(ids);
    return [...screenGroups.values()].filter(g=>g.kind==='scene'&&groupTargetIds(g).length&&groupTargetIds(g).every(id=>moved.has(id)));
  }
  function removeGroupMember(id,retired=false){
    const group=groupOfScreen(id);
    if(group){
      const scene=ownerScene(group);
      group.ids=group.ids.filter(member=>member!==id);
      for(const container of new Set([group,scene].filter(Boolean))){
        if(!retired)updateContainerAudience(container);
        if(!groupTargetIds(container).length)stopGroupMusic(container);
      }
      syncGroupSelection();
    }
    if(!retired)syncPlayer.lost(id);
  }
  function releaseSceneVisual(id){
    const screen=screens.get(id);if(!screen?.sceneVisualPending)return;
    screen.sceneVisualPending=false;
    if(!screen.ready)return;
    visualSettings(id,screen);sendToScreen(id,{type:'SET_FRAME',frameId:screen.frameId||'original'});
    restoreScreenPresentation(id,screen);
  }
  function stopContainerPlayback(group){
    if(group.launch)cancelSceneLaunch(group);
    stopGroupMusic(group);
    for(const item of overlays.values())if(item.owner===group.id)syncPlayer.stop(item.run);
  }
  function updateContainerAudience(group){
    if(group.launch&&!group.launch.committed)cancelSceneLaunch(group);
    if(group.run)syncPlayer.updateMembers(group.run,groupTargetIds(group));
  }
  function moveGroupToScene(group,scene,target=null,after=false){
    if(group?.kind!=='group'||screenGroups.get(group.id)!==group||scene&&(scene.kind!=='scene'||screenGroups.get(scene.id)!==scene)||target===group)return false;
    const old=parentScene(group);
    if(old===scene){if(scene&&target)scene.children=insertScreen(scene.children,group,target,after);return true;}
    if(old){old.children=old.children.filter(child=>child!==group);updateContainerAudience(old);}
    if(scene){scene.children=insertScreen(scene.children,group,target,after);updateContainerAudience(scene);}
    else if(!old?.launch?.committed)for(const id of group.ids)releaseSceneVisual(id);
    syncGroupSelection();return true;
  }
  function deleteGroup(group){
    const committed=ownerScene(group)?.launch?.committed;
    if(group.kind==='group'&&parentScene(group))moveGroupToScene(group,null);
    if(group.launch)cancelSceneLaunch(group);
    if(!committed)for(const id of groupTargetIds(group))releaseSceneVisual(id);
    if(group.kind==='scene')group.children=[];
    stopGroupMusic(group);
    for(const item of overlays.values())if(item.owner===group.id)syncPlayer.stop(item.run);
    screenGroups.delete(group.id);
    forgetScreenEffects(group.id);forgetScreenPlaylistState(group.id);
    if(activeScreenId===group.id){activeScreenId=[...selectedScreenIds].find(id=>screens.has(id))||'controller';selectMusicTarget(activeScreenId);}
    syncGroupSelection();
  }
  function insertScreen(ids,id,target,after=false){
    const order=ids.filter(x=>x!==id),index=order.indexOf(target);
    order.splice(index<0?order.length:index+Number(after),0,id);return order;
  }
  function orderedScreenIds(){
    return [...[...screens.keys()].filter(id=>id!=='controller'&&!groupOfScreen(id)),...[...screenGroups.values()].filter(g=>!parentScene(g)).flatMap(groupTargetIds)];
  }
  function moveGroupMember(id,group,target=null,after=false){
    if(!screens.has(id)||id==='controller'||id===target||group&&screenGroups.get(group.id)!==group)return;
    const old=groupOfScreen(id);
    if(old===group&&group){group.ids=insertScreen(group.ids,id,target,after);syncGroupSelection();return;}
    if(!old&&!group&&!target)return;
    const oldScene=old&&ownerScene(old),newScene=group&&ownerScene(group);
    if(old&&old!==group&&!newScene&&!oldScene?.launch?.committed)releaseSceneVisual(id);
    if(old)old.ids=old.ids.filter(x=>x!==id);
    if(group)group.ids=insertScreen(group.ids,id,target,after);
    else{
      const ordered=insertScreen([...screens.keys()],id,target,after),entries=ordered.map(key=>[key,screens.get(key)]);
      screens.clear();for(const [key,screen] of entries)screens.set(key,screen);
    }
    for(const scene of new Set([oldScene,newScene].filter(Boolean)))if(scene.launch&&!scene.launch.committed)cancelSceneLaunch(scene);
    // Update each affected audience once, after the whole membership change.
    for(const container of new Set([old,group,...(oldScene!==newScene?[oldScene,newScene]:[])].filter(Boolean)))updateContainerAudience(container);
    syncGroupSelection();
  }
  function syncGroupSelection(){const group=groupFor(activeScreenId);if(group){selectedScreenIds.clear();for(const id of groupTargetIds(group))selectedScreenIds.add(id);}}
  function selectGroup(group){
    if(!group||!screenGroups.has(group.id))return;
    selectedScreenIds.clear();for(const id of groupTargetIds(group))selectedScreenIds.add(id);
    activeScreenId=group.id;screenAnchor=groupTargetIds(group)[0]||null;
    selectMusicTarget(group.id);inspectorTab='atmosphere';
    renderScreens();renderPlaylist();
  }
  // Creation never takes members away from another group or scene. Moving is explicit.
  function freeCreationTargets(ids=visualTargets()){
    return [...new Set(ids)].filter(id=>id!=='controller'&&screens.has(id)&&!screens.get(id).window?.closed&&!screens.get(id).remote?.closed&&!screens.get(id).webBusy&&!groupOfScreen(id));
  }
  async function createGroup(ids=visualTargets()){
    ids=freeCreationTargets(ids);
    const name=(await askDialog('Название группы','','Сохранить'))?.trim();
    if(!name)return;
    const group=makeGroup(name,[]);
    for(const id of freeCreationTargets(ids))moveGroupMember(id,group);
    selectGroup(group);
  }
  function captureGroupRows(groups,order,trackKeys,pads=()=>[]){
    return groups.map(g=>{
      const parent=groups.findIndex(scene=>childGroups(scene).includes(g));
      return {name:g.name,kind:g.kind,members:g.ids.map(id=>order.indexOf(id)),...(parent>=0?{parent,position:childGroups(groups[parent]).indexOf(g)}:{}),
        tracks:trackKeys(g.playlist),effects:pads(g.id),playlistMode:g.playlistMode,sceneId:g.sceneId,groupKey:g.groupKey,autoplay:g.autoplay!==false,
        audio:g.audioSettings,frameId:g.frameId,visualSettings:g.visualSettings,collapsed:!!g.collapsed};
    });
  }
  function captureGroups(trackKeys,pads=()=>[]){
    const order=[...screens.keys()].filter(id=>id!=='controller');
    return captureGroupRows([...screenGroups.values()],order,trackKeys,pads);
  }
  function restoredGroupConfig(row,resolveTracks){
    const kind=row.kind==='group'?'group':row.kind==='scene'||row.sceneId?'scene':'group';
    return {kind,sceneId:row.sceneId,groupKey:typeof row.groupKey==='string'&&row.groupKey?row.groupKey:undefined,collapsed:!!row.collapsed,autoplay:row.autoplay!==false,
      audioSettings:row.audio&&typeof row.audio==='object'&&!Array.isArray(row.audio)?JSON.parse(JSON.stringify(row.audio)):undefined,frameId:row.frameId||'original',visualSettings:{...visualDefaults,...row.visualSettings},
      playlistMode:['shuffle','sequence','single'].includes(row.playlistMode)?row.playlistMode:'sequence',
      playlist:resolveTracks(row.tracks).map(file=>({id:nextTrackId++,file,name:file.name}))};
  }
  function restoreGroups(saved,opened,resolveTracks,append=false,resolvePads=()=>[]){
    if(!append){
      for(const g of [...screenGroups.values()])deleteGroup(g);
      for(const id of [...overlays.keys()])syncPlayer.stop(id);
    }
    const rows=Array.isArray(saved)?saved:[],result=[];
    for(const row of rows){
      if(typeof row?.name!=='string'||!Array.isArray(row.members)||!Array.isArray(row.tracks)){result.push(null);continue;}
      const ids=[...new Set(row.members.filter(Number.isInteger).map(i=>opened[i]).filter(id=>id&&!groupOfScreen(id)))];
      if(!ids.length&&row.members.length){result.push(null);continue;}
      const config=restoredGroupConfig(row,resolveTracks),kind=config.kind;
      // Reopen the same saved template in its empty live container, never in an
      // unrelated container or a still-occupied instance of that template.
      const candidates=append?[...screenGroups.values()].filter(g=>g.kind===kind&&!groupTargetIds(g).length&&!parentScene(g)&&
        (kind==='group'&&row.groupKey?g.groupKey===row.groupKey:row.sceneId&&g.sceneId===row.sceneId)):[];
      const group=candidates.length===1?candidates[0]:makeGroup(row.name,ids,config);
      if(candidates.length===1){stopGroupMusic(group);if(kind==='scene')group.children=[];const key=group.groupKey;Object.assign(group,config,{name:row.name,ids:[...ids],shuffleBag:[]});if(kind==='group')group.groupKey=key||group.groupKey||crypto.randomUUID();}
      const pads=resolvePads(row.effects||[]);
      for(const file of resolveTracks(row.sounds||[]))pads.push({id:'effect-'+(++effectSerial),file,name:file.name,icon:effectIcons[0],volume:80,loop:false});
      effects.set(group.id,pads);result.push(group);
    }
    rows.map((row,i)=>({row,i})).sort((a,b)=>(a.row?.position??a.i)-(b.row?.position??b.i)).forEach(({row,i})=>{
      const child=result[i],parent=Number.isInteger(row?.parent)?result[row.parent]:null;
      if(child?.kind==='group'&&parent?.kind==='scene'&&!parentScene(child))parent.children.push(child);
    });
    return result;
  }
  const screenDragType='application/x-stageborn-screen',groupDragType='application/x-stageborn-group';
  const groupTools=(event,group)=>popupMenu(event,[
    [['edit','Переименовать',async()=>{const name=(await askDialog(group.kind==='scene'?'Название сцены':'Название группы',group.name,'Сохранить'))?.trim();if(name){group.name=name;renderScreens();renderPlaylist();}}],
     ['folder','Добавить выбранные экраны',()=>{for(const id of visualTargets())if(!groupTargetIds(group).includes(id))moveGroupMember(id,group);selectGroup(group);}],
     ['edit',group.kind==='scene'?'Сохранить сцену':'Сохранить группу',()=>saveScene(group,false)],
     ['edit',group.kind==='scene'?'Сохранить копию сцены':'Сохранить копию группы',()=>saveScene(group,true)]],
    ...(group.kind==='group'?[[...[...screenGroups.values()].filter(scene=>scene.kind==='scene'&&scene!==parentScene(group)).map(scene=>['folder',t('Добавить в сцену: ')+scene.name,()=>{moveGroupToScene(group,scene);renderScreens();renderPlaylist();}]),
      ['close','Исключить из сцены',()=>{moveGroupToScene(group,null);renderScreens();renderPlaylist();},!parentScene(group)]]]:[]),
    [['trash','Расформировать группу',()=>{deleteGroup(group);renderScreens();renderPlaylist();}]]
  ]);
  function acceptScreenDrop(node,group,target=null){
    const after=event=>{const r=node.getBoundingClientRect();return event.clientX>r.left+r.width/2;};
    const clear=()=>node.classList.remove('groupDrop','screenDropBefore','screenDropAfter');
    node.addEventListener('dragover',event=>{
      if(!event.dataTransfer.types.includes(screenDragType))return;
      event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='move';clear();
      node.classList.add(target?(after(event)?'screenDropAfter':'screenDropBefore'):'groupDrop');
    });
    node.addEventListener('dragleave',event=>{if(!node.contains(event.relatedTarget))clear();});
    node.addEventListener('drop',event=>{
      if(!event.dataTransfer.types.includes(screenDragType))return;
      event.preventDefault();event.stopPropagation();clear();
      moveGroupMember(event.dataTransfer.getData(screenDragType),group,target,target?after(event):false);renderScreens();renderPlaylist();
    });
  }
  function acceptGroupDrop(node,scene,target=null){
    node.addEventListener('dragover',event=>{
      if(!event.dataTransfer.types.includes(groupDragType))return;
      event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='move';node.classList.add('groupDrop');
    });
    node.addEventListener('dragleave',event=>{if(!node.contains(event.relatedTarget))node.classList.remove('groupDrop');});
    node.addEventListener('drop',event=>{
      if(!event.dataTransfer.types.includes(groupDragType))return;
      event.preventDefault();event.stopPropagation();node.classList.remove('groupDrop');
      const r=node.getBoundingClientRect();
      if(moveGroupToScene(groupFor(event.dataTransfer.getData(groupDragType)),scene,target,event.clientY>r.top+r.height/2)){renderScreens();renderPlaylist();}
    });
  }
  function arrangeScreenGroups(){
    const cards=new Map([...screenSelector.querySelectorAll('[data-drop-screen]')].map(node=>[node.dataset.dropScreen,node]));
    const clearDrop=()=>{for(const node of screenSelector.querySelectorAll('.groupDrop,.screenDropBefore,.screenDropAfter'))node.classList.remove('groupDrop','screenDropBefore','screenDropAfter');};
    function sectionFor(group){
      const section=document.createElement('section');section.className='screenGroup';
      section.classList.toggle('activeGroup',activeScreenId===group.id);
      section.classList.toggle('nestedGroup',!!parentScene(group));
      const header=document.createElement('div');header.className='screenGroupHeader';
      const collapse=document.createElement('button');collapse.textContent=group.collapsed?'▸':'▾';collapse.setAttribute('aria-expanded',String(!group.collapsed));collapse.title=t('Свернуть или развернуть группу');
      collapse.onclick=()=>{group.collapsed=!group.collapsed;renderScreens();};
      const label=document.createElement('button');label.className='screenGroupName';label.textContent=(group.kind==='scene'?'▣ ':'▦ ')+group.name+' · '+groupTargetIds(group).length;label.title=t(group.kind==='scene'?'Сцена':'Группа');label.setAttribute('aria-pressed',String(activeScreenId===group.id));label.onclick=()=>selectGroup(group);
      if(group.kind==='group'){
        label.draggable=true;label.ondragstart=e=>{e.dataTransfer.setData(groupDragType,group.id);e.dataTransfer.effectAllowed='move';};label.ondragend=clearDrop;
        const parent=parentScene(group);if(parent)acceptGroupDrop(section,parent,group);
      }else acceptGroupDrop(section,group);
      const save=document.createElement('button');save.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 3h13l4 4v14H3V3zm3 0v7h10V3M7 21v-7h10v7"/></svg>';save.title=t(group.kind==='scene'?'Сохранить сцену':'Сохранить группу');save.setAttribute('aria-label',save.title);save.onclick=()=>saveScene(group,false);
      const menu=document.createElement('button');menu.textContent='⋯';menu.title=t('Управление группой');menu.onclick=()=>{const r=menu.getBoundingClientRect();groupTools({clientX:r.left,clientY:r.bottom},group);};
      header.append(collapse,label,save,menu);section.append(header);
      if(group.kind==='scene'){const launch=document.createElement('button');launch.type='button';launch.className='sceneLaunch';launch.textContent=t(group.launch?.committed?'Сцена запущена':group.launch?'Отменить запуск сцены':group.started?'Перезапустить сцену':'Запустить сцену').trim();launch.disabled=!!group.launch?.committed||!groupTargetIds(group).length;launch.onclick=()=>launchScene(group);section.append(launch);}
      const content=document.createElement('div');content.className='screenGroupMembers';content.hidden=!!group.collapsed;
      for(const id of group.ids){const card=cards.get(id);if(card)content.append(card);}
      for(const child of childGroups(group))content.append(sectionFor(child));
      if(!group.ids.length&&!childGroups(group).length){const empty=document.createElement('div');empty.className='emptyGroupDrop';empty.textContent=t(group.kind==='scene'?'Перетащите сюда экраны или группы':'Перетащите сюда экраны');content.append(empty);}
      section.append(content);acceptScreenDrop(section,group);return section;
    }
    for(const group of screenGroups.values())if(!parentScene(group))screenSelector.append(sectionFor(group));
    for(const [id,card] of cards){
      card.draggable=true;for(const img of card.querySelectorAll('img'))img.draggable=false;card.ondragend=clearDrop;card.ondragstart=e=>{e.dataTransfer.setData(screenDragType,id);e.dataTransfer.effectAllowed='move';};
      card.oncontextmenu=e=>{e.preventDefault();if(!selectedScreenIds.has(id))selectScreen(id);
        popupMenu(e,[[['folder','Создать группу',()=>createGroup()],...([...screenGroups.values()].filter(g=>g!==groupOfScreen(id)).map(g=>['folder',g.name,()=>{moveGroupMember(id,g);selectGroup(g);}]))],[['close','Исключить из группы',()=>{moveGroupMember(id,null);renderScreens();renderPlaylist();},!groupOfScreen(id)]]]);};
      acceptScreenDrop(card,groupOfScreen(id),id);
    }
    if(screenGroups.size){const free=document.createElement('div');free.className='ungroupDrop';free.textContent=t('Перетащите сюда экран или группу, чтобы исключить из контейнера');screenSelector.append(free);acceptScreenDrop(free,null);acceptGroupDrop(free,null);}
  }
  document.querySelector('#createGroup').onclick=()=>createGroup();
  document.querySelector('#createScene').onclick=()=>createScene();

  function renderOverlayControls(){
    const node=document.querySelector('#overlayControls');if(!node)return;
    node.replaceChildren();node.hidden=!overlays.size;
    for(const item of overlays.values()){
      const button=document.createElement('button');button.type='button';button.textContent='■ '+item.file.name+' · '+item.ids.map(getScreenName).join(', ');
      button.title=t('Остановить');button.onclick=()=>syncPlayer.stop(item.run);node.append(button);
    }
  }
