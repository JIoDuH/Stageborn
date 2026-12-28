function ackBattlemap(data,ok){
  if(!window.stagebornNetwork?.token&&typeof data.requestId==='string')channel.postMessage({type:'BATTLEMAP_ACK',screenId,requestId:data.requestId,ok});
}

/* Сообщения от панели управления */

function unlockBattlemapAudio(){
 try{const m=ensureMixer();if(!routeEpoch)routeOutput();if(m.ctx.state!=='running')m.ctx.resume().catch(()=>{});}catch{}
}
document.addEventListener('pointerdown',unlockBattlemapAudio,{once:true});
document.addEventListener('keydown',unlockBattlemapAudio,{once:true});
channel.onmessage = event => {
  const data = event.data;

  if (!data || !data.type) return;
  if(data.type==='DISCONNECTED'){syncReceiver.clear();setSceneHold(false);networkAudioGate?.reset();freezeBattlemap(false);showBattlemapRuler(false);clearScreen(true);stopAudio(false,false);for(const a of [...effectPlayers])a.effectCleanup();hint.textContent=window.stagebornUI.t("Экран отключён. Ведущий завершил трансляцию. Ожидание восстановления соединения…");return;}
  if (data.screenId !== screenId) return;
  if(typeof data.type==='string'&&data.type.startsWith('SYNC_'))return syncReceiver.receive(data);
  // Battlemap commands are local-only, including transient tools and overlays.
  if(window.stagebornNetwork?.token&&['OPEN_BATTLEMAP','UPDATE_BATTLEMAP','BATTLEMAP_TOOL','BATTLEMAP_FREEZE','BATTLEMAP_RULER','BATTLEMAP_VIEWPORT_REQUEST'].includes(data.type))return;

  switch (data.type) {
    case 'SCENE_HOLD': setSceneHold(true);break;
    case 'SCENE_RELEASE': setSceneHold(false);battlemapPresentation?.video?.play().catch(()=>{});break;

    case 'BATTLEMAP_VIEWPORT_REQUEST':
      if(!window.stagebornNetwork?.token)channel.postMessage({type:'BATTLEMAP_VIEWPORT',screenId,width:stage.clientWidth,height:stage.clientHeight});
      break;
    case 'SET_THEME':
      window.stagebornUI.applyScreenTheme(data.theme);
      break;
    case 'SET_LANGUAGE':
      setScreenLanguage(data.language);
      break;

    case 'SET_AUDIO_OUTPUT':
      updateAudioOutput(window.stagebornNetwork?.token ? {...data.settings,output:'default'} : data.settings);
      networkAudioGate?.publish(true);
      break;

    case 'SET_FRAME':
      if (['original','dwarven','gothic','amber','imperial','none'].includes(data.frameId)) { frameTheme=data.frameId; applyFrame(); }
      break;

    case 'TEST_ATMOSPHERE':
      if(!visualSettings.atmosphereSound)atmosphereStatus('Включите звуки атмосферы');else if(!currentMedia)atmosphereStatus('Сначала выведите изображение или видео');else if(atmosphereMode==='none')atmosphereStatus('Выберите атмосферу и интенсивность выше нуля');else syncAmbient();break;
    case 'SET_VISUAL':
      visualSettings={...visualSettings,...data.settings}; applyVisual(); syncAtmosphere(); break;
    case 'BATTLEMAP_TOOL':
      battlemapPointerSoundGate?.(data.pointerSound,data.pointerSoundEventId);
      setBattlemapTool(data.mapId,data.tool);
      break;
    case 'BATTLEMAP_FREEZE':
      {const acknowledge=ok=>{if(typeof data.requestId==='string'&&!window.stagebornNetwork?.token)channel.postMessage({type:'BATTLEMAP_FREEZE_ACK',screenId,requestId:data.requestId,ok:ok===true,frozen:battlemapFrozen});};
      try{if(typeof data.show!=='boolean')acknowledge(false);else if(data.show)acknowledge(freezeBattlemap(true));else if(typeof data.requestId!=='string')freezeBattlemap(false);else Promise.resolve(thawBattlemap(true)).then(acknowledge,()=>acknowledge(false));}catch{acknowledge(false);}}
      break;
    case 'BATTLEMAP_RULER':
      showBattlemapRuler(data.show===true);
      break;
    case 'OPEN_BATTLEMAP':
      Promise.resolve().then(()=>openBattlemap(data.file,data.document,data.layerFiles,data.kind)).then(ok=>ackBattlemap(data,ok===true),()=>ackBattlemap(data,false));
      break;
    case 'UPDATE_BATTLEMAP':
      Promise.resolve().then(()=>updateBattlemap(data.document)).then(ok=>ackBattlemap(data,ok===true),()=>ackBattlemap(data,false));
      break;
    case 'OPEN_FILE':
      setSceneHold(false);
      freezeBattlemap(false);
      showBattlemapRuler(false);
      transitionFile(data.file, data.kind, data.name,data.profile);
      break;

    case 'PLAY_EFFECT': {
      if([...effectPlayers].some(a=>a.effectId===data.effectId))break;
      const url=mediaURL(data.file),a=new Audio(url);a.effectId=data.effectId;a.effectVolume=clampVolume(data.volume);a.loop=!!data.loop;effectPlayers.add(a);
      const status=playing=>channel.postMessage({type:'EFFECT_STATUS',screenId,effectId:a.effectId,playing});
      const cleanup=()=>{if(!effectPlayers.delete(a))return;a.pause();detachMedia(a);a.removeAttribute('src');a.load();URL.revokeObjectURL(url);status(false);};a.effectCleanup=cleanup;a.addEventListener('ended',cleanup,{once:true});a.addEventListener('error',cleanup,{once:true});status(true);routeMedia(a).then(()=>{if(effectPlayers.has(a))a.play().catch(cleanup);});break;
    }
    case 'STOP_EFFECT': for(const a of [...effectPlayers])if(a.effectId===data.effectId)a.effectCleanup();break;
    case 'STOP_EFFECTS': for(const a of [...effectPlayers])a.effectCleanup();break;
    case 'SEEK_AUDIO': if(currentAudio&&currentAudioTrackId===data.trackId&&Number.isFinite(currentAudio.duration))currentAudio.currentTime=Math.max(0,Math.min(currentAudio.duration,Number(data.position)||0));break;
    case 'PLAY_AUDIO':
      playAudio(data.file, data.name, data.trackId);
      break;

    case 'PAUSE_AUDIO':
      pauseAudio();
      break;

    case 'RESUME_AUDIO':
      resumeAudio();
      break;

    case 'STOP_AUDIO':
      stopAudio(true);
      break;

    case 'CLEAR_SCREEN':
      setSceneHold(false);
      freezeBattlemap(false);
      showBattlemapRuler(false);
      clearScreen();
      break;

    case 'RENAME_SCREEN':
      if (typeof data.name === 'string' && data.name.trim()) {
        customScreenName=!Number.isSafeInteger(data.defaultNumber);
        if(!customScreenName)displayNumber=data.defaultNumber;
        screenName = data.name.trim();
        document.title = 'Stageborn — ' + screenName;
      }
      break;

    case 'TOGGLE_PLAY':
      togglePlay();
      break;

    case 'TOGGLE_MUTE':
      toggleMute();
      break;

    case 'FULLSCREEN':
      toggleFullscreen();
      break;
  }
};

/* Горячие клавиши */

document.addEventListener('keydown', event => {
  if(networkAudioGate&&!networkAudioGate.unlocked)return;
  if (event.key.toLowerCase() === 'f') {
    toggleFullscreen();
  }

  if (event.key === 'Escape' && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }

  if (event.code === 'Space') event.preventDefault();
});

/* Освобождение медиаресурсов при закрытии окна экрана */

window.addEventListener('beforeunload', () => {
  syncReceiver.clear();
  freezeBattlemap(false);
  showBattlemapRuler(false);
  disposeBattlemap();
  stopAtmosphere();
  cancelTransition();
  stopAudio(false, false);

  if (currentMedia && currentMedia.tagName === 'VIDEO') {
    currentMedia.pause();
  }

  revokeCurrentURL();
});

/* Initialize local screen audio before the first playback command, without a click. */
if(!window.stagebornNetwork?.token)unlockBattlemapAudio();

/* Сообщаем панели о готовности */
setTimeout(()=>{if(initialVisual&&!pendingMedia&&visualGeneration===0)transitionPlaceholder();},2000);

if(window.stagebornNetwork?.token){const q=new URLSearchParams(location.search);if(q.get("debug")==="1"){const panel=document.createElement("pre");panel.style.cssText="position:fixed;top:8px;left:8px;z-index:9999;background:var(--leather);color:var(--gold-light);padding:8px;font:12px monospace;pointer-events:none";document.body.append(panel);setInterval(async()=>{const t=performance.now();try{await window.stagebornNetwork.request(window.stagebornNetwork.endpoint("/remote/ping",window.stagebornNetwork.token));panel.textContent=`HTTP RTT: ${Math.round(performance.now()-t)} ms\nEffect FPS: ${Math.round(window.stagebornEffectFPS||0)}\nQuality: ${q.get("quality")||"auto"}`;}catch{panel.textContent="Disconnected";}},2000);}}
if(!window.stagebornNetwork?.token){channel.postMessage({type:'READY',screenId});if(typeof ResizeObserver==='function'&&typeof stage!=='undefined'){new ResizeObserver(()=>channel.postMessage({type:'BATTLEMAP_VIEWPORT',screenId,width:stage.clientWidth,height:stage.clientHeight})).observe(stage);}}
