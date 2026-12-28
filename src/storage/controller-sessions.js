  const sessionSelect = document.querySelector('#sessionSelect');
  const sessionKey = 'stageborn.sessions.v1';
  let sessions = [],sessionReadError=null,sessionSnapshot=null;
  try {
    sessionSnapshot=localStorage.getItem(sessionKey);
    const parsed=JSON.parse(sessionSnapshot??'[]');
    if(!Array.isArray(parsed))throw Error('invalid session storage');
    const ids=new Set();
    sessions=parsed.filter(item=>{
      if(!item||typeof item.id!=='string'||typeof item.name!=='string'||!Array.isArray(item.screens)||!item.screens.every(screen=>screen&&Array.isArray(screen.tracks))||!(item.controller==null||(typeof item.controller==='object'&&Array.isArray(item.controller.tracks)))||ids.has(item.id))return false;
      ids.add(item.id);return true;
    });
    if(sessions.length!==parsed.length)sessionReadError=Error('invalid session entries; original storage preserved');
  }catch(error){sessionReadError=error;}
  function renderSessions(id = sessionSelect.value) {
    sessionSelect.replaceChildren(new Option(t('Выбери сессию'), ''));
    for (const item of sessions) sessionSelect.add(new Option(item.name,item.id));
    sessionSelect.value = sessions.some(x=>x.id===id) ? id : '';
  }
  function commitSessions(next,id) {
    try {
      if(sessionReadError)throw sessionReadError;
      if(localStorage.getItem(sessionKey)!==sessionSnapshot)throw Error('session storage changed; reopen before editing');
      const encoded=JSON.stringify(next);
      localStorage.setItem(sessionKey,encoded);sessionSnapshot=encoded;
    }
    catch(e) { say(t('Не удалось сохранить сессии: ')+e.message); return false; }
    sessions=next; renderSessions(id); return true;
  }
  async function saveSession(asNew) {
    if (!libraryReady || pendingWrites) return say(t('Дождись готовности медиатеки.'));
    pruneClosedScreens();

    const existing = !asNew && sessions.find(x=>x.id===sessionSelect.value);
    const name = existing ? existing.name : await askDialog(t('Название игровой сессии:'),sessionName(),'Сохранить');
    if (!name?.trim()) return;
    const id = existing ? existing.id : crypto.randomUUID();
    return storeSession(id,name);
  }
  function captureSession(onlyGroup=null){
    const libraryFiles=new Set(files);
    const key = file => libraryFiles.has(file) ? fileKeys.get(file) : null;
    let missing=0;
    const trackKeys=playlist=>playlist.map(t=>key(t.file)).filter(k=>{if(k==null)missing++;return k!=null;});
    const pads=id=>(effects.get(id)||[]).flatMap(pad=>{
      const file=key(pad.file);
      if(file==null){missing++;return [];}
      return [{file,name:pad.name,icon:pad.icon,volume:pad.volume,loop:pad.loop}];
    });
    const saveMap=screen=>{if(!screen.battlemap||screen.battlemapWorld)return undefined;try{return globalThis.stagebornBattlemapPersistence.serialize(screen.battlemap,key);}catch{missing++;return undefined;}};
    const scope=onlyGroup?[onlyGroup,...(onlyGroup.kind==='scene'?onlyGroup.children||[]:[])]:null;
    const scopedIds=scope?.flatMap(g=>g.ids);
    const saved = (onlyGroup?scopedIds.map(id=>[id,screens.get(id)]).filter(([,s])=>!!s):[...screens].filter(([id])=>id!=='controller')).map(([sid,screen])=>({name:getScreenName(sid),effects:pads(sid),type:screen.remote?'network':'window',token:screen.remote?.token,alias:screen.remote?.alias,frameId:screen.frameId||'original',audio:{...audioSettings(sid,screen)},
      visualSettings:{...visualDefaults,...screen.visualSettings},
      webSource:!screen.remote&&screen.webURL?{url:screen.webURL}:undefined,
      visual:screen.battlemap&&!screen.battlemapWorld?null:screen.visualFile ? key(screen.visualFile) : null,
      battlemap:!screen.remote?saveMap(screen):undefined,
      playlistMode:screen.playlistMode, tracks:trackKeys(screen.playlist)}));
    for (const screen of (onlyGroup?scopedIds.map(id=>screens.get(id)).filter(Boolean):screens.values())) if(screen.visualFile && key(screen.visualFile)==null) missing++;
    if(onlyGroup){
      const ids=scopedIds.filter(id=>screens.has(id));
      const groups=captureGroupRows(scope,ids,trackKeys,pads);
      return {missing,screens:saved.map(({token,alias,...row})=>row),groups,active:0};
    }
    const local=screens.get('controller');const controller={effects:pads('controller'),audio:audioSettings('controller',local),visualSettings:local.visualSettings,playlistMode:local.playlistMode,tracks:trackKeys(local.playlist)};
    const groups=typeof captureGroups==='function'?captureGroups(trackKeys,pads):[];
    return {missing,controller,screens:saved,groups,playlistOrder:typeof captureMusicTargetOrder==='function'?captureMusicTargetOrder():undefined,activeGroup:typeof screenGroups!=='undefined'?[...screenGroups.keys()].indexOf(activeScreenId):-1,active:[...screens.keys()].filter(id=>id!=='controller').indexOf(activeScreenId)};
  }
  async function storeSession(id,name){
    const {missing,...state}=captureSession();
    const baseline=JSON.stringify({missing,...state});
    const item=JSON.parse(JSON.stringify({id,name:name.trim(),...state}));
    if(missing && !await askDialog(t('Некоторые файлы удалены из медиатеки (')+missing+t('). Сохранить без них?'),null,'Сохранить')) return false;
    if(!commitSessions([...sessions.filter(x=>x.id!==id),item],id))return false;
    rememberSession(item,baseline);
    say(t('Сессия сохранена: ')+item.name);
    return true;
  }
  document.querySelector('#sessionSave').onclick=()=>saveSession(false);
  document.querySelector('#sessionNew').onclick=()=>saveSession(true);
  document.querySelector('#sessionDelete').onclick=async()=>{
    const item=sessions.find(x=>x.id===sessionSelect.value);
    if(item && await askDialog(t('Удалить сессию «')+item.name+t('»?'),null,'Удалить')) if(commitSessions(sessions.filter(x=>x!==item),'')){forgetSession(item.id);say(t('Сессия удалена. Медиатека сохранена.'));}
  };
  // Reuse only an unambiguous, live local screen with the same configured URL.
  function reusableWebScreen(old,saved,opened){
    if(saved.type!=='window'||typeof saved.webSource?.url!=='string')return null;
    let url;try{url=new URL(saved.webSource.url).href;}catch{return null;}
    const matches=old.filter(([id,screen])=>!opened.includes(id)&&!screen.remote&&screen.ready&&!screen.window?.closed&&!screen.webBusy&&screen.webURL===url&&getScreenName(id)===saved.name);
    return matches.length===1?matches[0]:null;
  }
  function validSceneAssignments(slots,assignments){
    if(!Array.isArray(assignments)||assignments.length!==slots.length)return false;
    const used=new Set();
    return assignments.every((id,i)=>{
      if(id===null)return true;
      const screen=screens.get(id);
      if(id==='controller'||!screen||screen.window?.closed||screen.remote?.closed||screen.webBusy||used.has(id)||
         (screen.remote?'network':'window')!==slots[i].type)return false;
      used.add(id);return true;
    });
  }
  // Resolve a scene against a physical device without changing its live state.
  function sceneScreenState(screen,config){
    const physicalOutput=screen.audioSettings?.output||'default';
    const state={frameId:config.frameId||'original',visualFile:config.visual,visualSettings:{...visualDefaults,...config.visualSettings},
      audioSettings:{volume:100,muted:false,...config.audio,output:physicalOutput,channels:JSON.parse(JSON.stringify(config.audio?.channels||{}))},
      playlist:config.tracks.map(file=>({id:nextTrackId++,file,name:file.name})),playlistMode:['shuffle','sequence','single'].includes(config.playlistMode)?config.playlistMode:'shuffle',
      playing:false,paused:false,currentTrackId:null,shuffleBag:[],sceneVisualPending:true,sceneAtmospherePending:!!config.sceneAtmospherePending,sceneMusic:false,
      battlemap:config.battlemap||undefined};
    if(!screen.remote){
      state.webMode='world';state.webURL=undefined;
      if(window.stagebornWebSource&&typeof config.webSource?.url==='string'){
        try{const u=new URL(config.webSource.url);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&u.port!=='8765')state.webURL=u.href;}catch{}
      }
    }
    return state;
  }
  function installSceneScreen(id,screen,state,synchronized=false){
    releaseScreenState(id,synchronized);
    stopGroupMusic(screen);
    screen.sceneMusic=false;
    if(!synchronized&&screen.ready){sendToScreen(id,{type:'STOP_AUDIO'});sendToScreen(id,{type:'STOP_EFFECTS'});}
    delete screen.battlemap;delete screen.battlemapConfirmed;delete screen.battlemapWorld;
    delete screen.musicTime;delete screen.atmosphereStatus;
    Object.assign(screen,state);
    // Synchronized receivers apply these settings in their own cue at the deadline.
    if(!synchronized&&screen.ready){sendAudioSettings(id,screen);restoreScreenPresentation(id,screen);}
  }
  function applySceneToExistingScreen(id,screen,config){
    installSceneScreen(id,screen,sceneScreenState(screen,config));
  }
  // Local windows connect asynchronously; a new network screen must be paired
  // and its audio gate unlocked. Wait without interrupting the existing scene.
  async function waitForSceneScreens(members,signal){
    const deadline=performance.now()+120000;
    while(!signal?.aborted){
      if(members.some(({id,device})=>screens.get(id)!==device||device.window?.closed||device.remote?.closed))return false;
      const waiting=members.filter(({id})=>!syncAvailable(id));
      if(!waiting.length)return true;
      if(performance.now()>=deadline)return false;
      say(t('Ожидание экранов: ')+waiting.map(({id})=>getScreenName(id)).join(', '));
      await new Promise(resolve=>setTimeout(resolve,200));
    }
    return false;
  }
  function sceneContainerPads(row,resolveTracks,lookup,missing){
    const pads=resolveEffectPads(row.effects||[],lookup,missing);
    for(const file of resolveTracks(row.sounds||[]))pads.push({id:'effect-'+(++effectSerial),file,name:file.name,icon:effectIcons[0],volume:80,loop:false});
    return pads;
  }
  async function switchPreparedScene(item,opened,reused,resolveTracks,lookup,hasMissing,missing,signal){
    const byId=new Map(reused.map(entry=>[entry.id,entry]));
    const members=opened.map(id=>{
      const device=screens.get(id),entry=byId.get(id);
      return {id,device,screen:entry?{remote:device.remote,...sceneScreenState(device,entry.config)}:device};
    });
    const root={...item.groups[0],kind:'scene',sceneId:item.id};
    const group=makeGroup(root.name,root.members.map(i=>opened[i]),restoredGroupConfig(root,resolveTracks),false);
    const stages=[{target:group,pads:sceneContainerPads(root,resolveTracks,lookup,missing)}];
    for(const row of item.groups.slice(1)){
      const child=makeGroup(row.name,row.members.map(i=>opened[i]),restoredGroupConfig({...row,kind:'group'},resolveTracks),false);
      group.children.push(child);stages.push({target:child,pads:sceneContainerPads(row,resolveTracks,lookup,missing)});
    }
    // A group template retains a stable identity across scenes. Never repurpose a
    // group with unrelated displays; an unambiguous exact or empty match is safe.
    for(const stage of stages.slice(1)){
      const child=stage.target,available=[...screenGroups.values()].filter(g=>g.kind==='group'&&g.groupKey===child.groupKey&&g.ids.every(id=>opened.includes(id)));
      const exact=available.filter(g=>g.ids.length===child.ids.length&&g.ids.every(id=>child.ids.includes(id)));
      if(exact.length===1)stage.reuse=exact[0];
      else if(!exact.length&&available.length===1)stage.reuse=available[0];
    }
    const screenPads=item.screens.map(saved=>resolveEffectPads(saved.effects,lookup,missing));
    if(hasMissing()){say(t('Сцена не запущена: отсутствуют файлы.'));return false;}
    if(!await waitForSceneScreens(members,signal)){say(t('Запуск сцены отменён: экраны не готовы.'));return false;}
    return startScenePlayback(group,members,runs=>{
      // Do not retire an active instance until every new cue is armed.
      if(members.some(({id,device})=>screens.get(id)!==device||!syncAvailable(id)))throw Error('Назначенный экран больше недоступен.');
      const replaced=fullyReplacedScenes(opened);
      if(typeof retireScenePlayback==='function')retireScenePlayback(opened,runs);else syncPlayer.retire(opened,runs);
      for(const {id,device,screen} of members){
        if(byId.has(id)){
          // The external native webpage is not part of the staged visual cue.
          // Return it to World at the deadline; its authenticated page survives.
          if(!device.remote&&window.stagebornWebSource){
            if(typeof webDock!=='undefined'&&webDock?.id===id)window.stagebornWebSource.command(id,'control-close').catch(error=>say(error.message));
            if(device.webMode==='battle')window.stagebornWebSource.command(id,'world',device.webURL,{transition:'none',duration:0}).catch(error=>say(error.message));
          }
          const {remote,...state}=screen;
          installSceneScreen(id,device,state,true);
        }else{
          releaseScreenState(id,true);stopGroupMusic(device);device.sceneMusic=false;
        }
      }
      for(const old of replaced)if(!groupTargetIds(old).length)deleteGroup(old);
      const empty=[...screenGroups.values()].filter(g=>g.kind==='scene'&&g.sceneId===item.id&&!groupTargetIds(g).length);
      if(empty.length===1){group.id=empty[0].id;deleteGroup(empty[0]);}
      // Reuse the logical group ID (playlist target, tab order) but install the
      // staged snapshot only at the shared deadline. Old partially used groups
      // remain independent; their members are never overwritten.
      for(const stage of stages){
        const {target,pads,reuse}=stage;
        if(reuse&&screenGroups.get(reuse.id)===reuse&&!reuse.ids.length){
          const parent=parentScene(reuse);if(parent)parent.children=parent.children.filter(child=>child!==reuse);
          stopContainerPlayback(reuse);target.id=reuse.id;forgetScreenEffects(reuse.id);forgetScreenPlaylistState(reuse.id);
        }
        else if(target.kind==='group'&&[...screenGroups.values()].some(g=>g.groupKey===target.groupKey))target.groupKey=crypto.randomUUID();
        screenGroups.set(target.id,target);effects.set(target.id,pads);
      }
      opened.forEach((id,i)=>{effects.set(id,screenPads[i]);activeEffects.delete(id);effectPages.delete(id);});
      selectGroup(group);render();
    },signal);
  }
  let sessionRestoring=false;
  document.querySelector('#sessionLoad').onclick=()=>restoreSession();
  async function restoreSession(recovery=null,fromDraft=false,appendScene=false,sceneAssignments=null,signal=null){
    if(sessionRestoring)return;
    sessionRestoring=true;
    try{
    if(!libraryReady || pendingWrites) return say(t('Дождись готовности медиатеки.'));
    const item=recovery||sessions.find(x=>x.id===sessionSelect.value);
    if(!item) return say(t('Выбери сессию.'));
    if(sceneAssignments&&(!appendScene||!validSceneAssignments(item.screens,sceneAssignments)))return say(t('Назначенный экран больше недоступен.'));
    if(!recovery && screens.size && !await askDialog(t('Заменить текущие экраны сохранённой сессией?'),null,'Восстановить')) return;
    const lookup=new Map(files.map(f=>[fileKeys.get(f),f]));
    const old=appendScene?[]:[...screens].filter(([id])=>id!=='controller'); const opened=[], reusedWeb=[], reusedNetwork=[], reusedScene=[]; let missing=0;
    const previousActive=activeScreenId,previousSelected=[...selectedScreenIds],previousAnchor=screenAnchor,previousMusic=musicId;
    function discardOpened(){
      for(const sid of opened){
        if(old.some(([oid])=>oid===sid)||reusedScene.some(entry=>entry.id===sid))continue;
        const screen=screens.get(sid);if(!screen)continue;
        closeScreenWindow(screen).catch(error=>say(t('Не удалось закрыть временный экран: ')+error.message));
        releaseScreenState(sid);screens.delete(sid);
      }
      activeScreenId=(screens.has(previousActive)||(typeof groupFor==='function'&&groupFor(previousActive)))?previousActive:'controller';
      selectedScreenIds.clear();previousSelected.filter(id=>screens.has(id)).forEach(id=>selectedScreenIds.add(id));screenAnchor=previousAnchor;musicId=previousMusic;renderScreens();renderPlaylist();
    }
    const resolveTracks=keys=>keys.map(k=>lookup.get(k)).filter(f=>{if(!f||f.missing)missing++;return !!f;});
    for(const [index,saved] of item.screens.entries()) {
      // A saved battlemap must not fall back to an unmasked original.
      const visual=saved.battlemap?null:lookup.get(saved.visual)||null;
      if(!saved.battlemap&&saved.visual!=null && (!visual||visual.missing)) missing++;
      const tracks=resolveTracks(saved.tracks);
      let battlemap=null;
      if(saved.battlemap){if(saved.type==='window'){try{battlemap=globalThis.stagebornBattlemapPersistence.resolve(saved.battlemap,lookup,mediaKind);}catch{missing++;}}else missing++;}
      const config={...saved,visual,tracks,battlemap,visualSettings:saved.visualSettings,sceneAtmospherePending:appendScene&&!!saved.visualSettings?.atmosphereSound,sceneVisualPending:appendScene&&item.kind!=='group'};if(appendScene){delete config.token;delete config.alias;}
      if(saved.battlemap){delete config.webSource;}
      const assigned=sceneAssignments?.[index];
      if(assigned){
        const screen=screens.get(assigned);
        if(!screen){discardOpened();return say(t('Назначенный экран больше недоступен.'));}
        reusedScene.push({id:assigned,screen,config});opened.push(assigned);continue;
      }
      let id;try{const reusable=!saved.battlemap&&window.stagebornWebSource&&reusableWebScreen(old,saved,opened);if(reusable){id=reusable[0];reusedWeb.push({id,screen:reusable[1],saved,visual,tracks});}else{const existing=old.find(([sid,s])=>!opened.includes(sid)&&s.remote&&!s.window?.closed&&!s.remote.closed&&(saved.type==='network'||!saved.type)&&(saved.token?s.remote.token===saved.token:!saved.type&&getScreenName(sid)===saved.name));if(existing){const [sid,s]=existing;id=sid;reusedNetwork.push({id:sid,screen:s,saved,visual,tracks});}else if(saved.type==='network'||(!saved.type&&/^Сетевой экран /i.test(saved.name)))id=await openNetwork(config);else id=openScreen(config);}}catch(e){say(e.message);}
      if(!id) {
        discardOpened();
        return say(t('Восстановление отменено: разреши всплывающие окна и повтори.'));
      }
      opened.push(id);
    }
    if(sceneAssignments&&(!validSceneAssignments(item.screens,sceneAssignments)||reusedScene.some(({id,screen})=>screens.get(id)!==screen))){
      discardOpened();return say(t('Назначенный экран больше недоступен.'));
    }
    // Non-empty prepared scenes open AND launch as one operation. Ordinary
    // groups and empty editable templates retain their existing restore flow.
    if(appendScene&&item.kind!=='group'&&opened.length){
      try{
        const launched=await switchPreparedScene(item,opened,reusedScene,resolveTracks,lookup,()=>missing>0,()=>missing++,signal);
        if(!launched)discardOpened();
        return launched;
      }catch(error){discardOpened();say(t('Восстановление отменено: ')+error.message);return false;}
    }
    // Open additional windows first. Only then detach reused screens from their old scenes.
    for(const {id,screen} of reusedScene){
      if(!screen.remote&&window.stagebornWebSource){
        try{
          if(typeof webDock!=='undefined'&&webDock?.id===id)await closeWebDock();
          if(screen.webMode==='battle'){await window.stagebornWebSource.command(id,'world',screen.webURL,{transition:'none',duration:0});screen.webMode='world';}
        }catch(error){discardOpened();return say(t('Восстановление отменено: ')+error.message);}
      }
    }
    if(sceneAssignments&&(!validSceneAssignments(item.screens,sceneAssignments)||reusedScene.some(({id,screen})=>screens.get(id)!==screen))){
      discardOpened();return say(t('Назначенный экран больше недоступен.'));
    }
    // An explicit scene switch retires fully replaced live scenes, not saved
    // templates, ordinary groups, or partially occupied scenes.
    const replaced=typeof fullyReplacedScenes==='function'&&item.kind!=='group'?fullyReplacedScenes(reusedScene.map(entry=>entry.id)):[];
    for(const {id,screen,config} of reusedScene)applySceneToExistingScreen(id,screen,config);
    for(const group of replaced)if(!groupTargetIds(group).length)deleteGroup(group);
    // Switch reused views to World without destroying the authenticated page.
    for(const {id,screen,saved,visual,tracks} of reusedWeb){
      try{await window.stagebornWebSource.command(id,'world',screen.webURL,{transition:'none'});}
      catch(e){
        discardOpened();return say(t('Восстановление отменено: ')+e.message);
      }
      screen.webMode='world';
    }
    for(const {id,screen,saved,visual,tracks} of reusedNetwork){
      delete screen.battlemap;delete screen.battlemapConfirmed;Object.assign(screen,{name:saved.name,frameId:saved.frameId,visualFile:visual,visualSettings:{...visualDefaults,...saved.visualSettings},audioSettings:saved.audio,playlist:tracks.map(file=>({id:nextTrackId++,file,name:file.name})),playlistMode:saved.playlistMode,playing:false,paused:false,currentTrackId:null,shuffleBag:[]});sendToScreen(id,{type:'STOP_AUDIO'});handleMessage({type:'READY',screenId:id});
    }
    for(const {id,screen,saved,visual,tracks} of reusedWeb){
      delete screen.battlemap;delete screen.battlemapConfirmed;Object.assign(screen,{name:saved.name,frameId:saved.frameId||'original',visualFile:visual,visualSettings:{...visualDefaults,...saved.visualSettings},audioSettings:saved.audio,playlist:tracks.map(file=>({id:nextTrackId++,file,name:file.name})),playlistMode:saved.playlistMode,playing:false,paused:false,currentTrackId:null,shuffleBag:[]});
      sendToScreen(id,{type:'STOP_AUDIO'});sendToScreen(id,{type:'STOP_EFFECTS'});handleMessage({type:'READY',screenId:id});
    }
    for(const [id,screen] of old){
      if(opened.includes(id))continue;
      closeScreenWindow(screen).catch(error=>say(t('Не удалось завершить старый экран: ')+error.message));
      releaseScreenState(id);
      screens.delete(id);
    }
    if(appendScene){
      const groups=restoreGroups(item.groups.map((row,i)=>i===0?{...row,sceneId:item.id,kind:item.kind==='group'?'group':'scene'}:row),opened,resolveTracks,true,pads=>resolveEffectPads(pads,lookup,()=>missing++));
      restoreSessionEffects(item,opened,lookup,()=>missing++,true);
      if(groups.length){selectGroup(groups[0]);}
      render();renderScreens();renderPlaylist();say(t(item.kind==='group'?'Группа восстановлена: ':'Сцена восстановлена: ')+item.name+(missing?t(' — отсутствует файлов: ')+missing:''));return true;
    }
    const local=screens.get('controller');sendToScreen('controller',{type:'STOP_AUDIO'});sendToScreen('controller',{type:'STOP_EFFECTS'});local.playing=false;local.paused=false;local.currentTrackId=null;local.shuffleBag=[];local.playlist=resolveTracks(item.controller?.tracks||[]).map(file=>({id:nextTrackId++,file,name:file.name}));local.playlistMode=item.controller?.playlistMode||'shuffle';local.visualSettings={...visualDefaults,...item.controller?.visualSettings,atmosphereSound:false};if(item.controller?.audio)local.audioSettings=item.controller.audio;sendAudioSettings('controller',local);visualSettings('controller',local);musicId='controller';
    activeScreenId=opened[item.active]||'controller';selectedScreenIds.clear();screenAnchor=null;if(activeScreenId!=='controller'){selectedScreenIds.add(activeScreenId);screenAnchor=activeScreenId;} selected=-1;selectedPlaylistIndex=-1;
    const restoredGroups=typeof restoreGroups==='function'?restoreGroups(item.groups,opened,resolveTracks,false,pads=>resolveEffectPads(pads,lookup,()=>missing++)):[];
    if(typeof restoreSessionEffects==='function'){
      restoreSessionEffects(item,opened,lookup,()=>missing++);
      renderEffects();
    }
    if(typeof restoreMusicTargetOrder==='function')restoreMusicTargetOrder(item.playlistOrder,opened,restoredGroups||[]);
    if(restoredGroups?.[item.activeGroup])selectGroup(restoredGroups[item.activeGroup]);
    render();renderScreens();renderPlaylist();
    if(typeof rememberSession==='function'&&!fromDraft)rememberSession(item);

    say(t('Сессия восстановлена: ')+item.name+(missing?t(' — отсутствует файлов: ')+missing:''));
    return true;
    }finally{sessionRestoring=false;}
  };
  renderSessions();

