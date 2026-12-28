  /* Сообщения от экранов */

  function sendScreenTheme(id){
    sendToScreen(id,{type:'SET_THEME',theme:window.stagebornUI.theme});
  }

  function sendScreenLanguage(id){
    if(id!=='controller')sendToScreen(id,{type:'SET_LANGUAGE',language:window.stagebornUI.language});
  }

  function restoreScreenPresentation(id,screen){
    // Restore only content explicitly assigned to this screen, never library selection.
    screen.restoring = false;
    const file = screen.visualFile;
    if(screen.sceneVisualPending)return file;
    if (screen.battlemap && !screen.battlemapWorld && !screen.remote) {
      screen.battlemapConfirmed=false;
      submitBattlemap(id,screen,{...screen.battlemap,layerFiles:screen.battlemap.layerFiles||[],kind:screen.battlemap.kind||'image'},ok=>{if(!ok)say('Экран не подтвердил карту. Повтори применение.');},true);
    } else if (file && !file.missing) {
      sendToScreen(id,{type:'OPEN_FILE',file,kind:mediaKind(file),name:file.name});
    } else {
      sendToScreen(id,{type:'CLEAR_SCREEN'});
      if (file?.missing) say(t('Оригинальный файл недоступен: ')+file.name);
    }
    return file;
  }

  function handleMessage(data) {

    if (!data || !data.type || !data.screenId) return;

    const screen = screens.get(data.screenId);
    if (!screen) return;

    if(data.type==='BATTLEMAP_VIEWPORT'){if(!screen.remote&&!screen.window?.closed&&Number.isFinite(data.width)&&Number.isFinite(data.height)&&data.width>0&&data.height>0&&data.width<=32768&&data.height<=32768){screen.battlemapViewport={width:data.width,height:data.height};if(typeof redrawBattlemapPreview==='function')redrawBattlemapPreview();}return;}
    if(data.type==='BATTLEMAP_FREEZE_ACK'){if(!screen.remote&&!screen.window?.closed&&typeof data.ok==='boolean'&&typeof data.frozen==='boolean'&&typeof battlemapFreezeCommands!=='undefined')battlemapFreezeCommands?.accept(data.screenId,data.requestId,data.ok);return;}
    if(data.type==='BATTLEMAP_ACK'){if(!screen.remote&&!screen.window?.closed&&typeof battlemapCommands!=='undefined')battlemapCommands?.accept(data.screenId,data.requestId,data.ok);return;}
    if(typeof data.type==='string'&&data.type.startsWith('SYNC_'))return syncPlayer.receive(data);
    if(typeof syncPlayer!=='undefined'&&(data.type==='READY'||(data.type==='NETWORK_PRESENCE'&&!data.online)||(data.type==='AUDIO_GATE'&&data.state!=='running')))syncPlayer.lost(data.screenId);
    if(data.type==='NETWORK_PAIR_REQUEST'){if(screen.remote)approveNetworkConnection(data.screenId,screen,data);return;}
    if(data.type==='NETWORK_PRESENCE'){if(!data.online){screen.ready=false;screen.audioGate='';renderScreens();renderPlaylist();}return;}
    if(data.type==='NETWORK_RESUMED'){if(screen.remote){if(!screen.everReady)return handleMessage({...data,type:'READY'});screen.ready=true;sendToScreen(data.screenId,{type:'AUDIO_GATE_QUERY'});renderScreens();renderPlaylist();}return;}
    if(data.type==='AUDIO_GATE'){screen.audioGate=data.state==='running'?'Звук активен':'Звук заблокирован';if(data.state==='running')syncPlayer.rejoin(data.screenId);renderScreens();return;}
    // The retired HTML audio player may report its STOP after a scene run is bound.
    if(screen.sceneMusic&&['MUSIC_TIME','AUDIO_ENDED','AUDIO_INTERRUPTED','AUDIO_BLOCKED','AUDIO_ERROR','AUDIO_PLAYING','AUDIO_PAUSED','AUDIO_STOPPED'].includes(data.type))return;
    if(data.type==='MUSIC_TIME'){screen.musicTime=data;if(data.screenId===musicId)updateMusicTime();return;}
    if(data.type==='EFFECT_STATUS'){let set=activeEffects.get(data.screenId);if(!set)activeEffects.set(data.screenId,set=new Set());if(data.playing)set.add(data.effectId);else set.delete(data.effectId);if(data.screenId===activeScreenId)renderEffects();return;}
    if(data.type==='ATMOSPHERE_STATUS'){screen.atmosphereStatus=data.text;for(const node of document.querySelectorAll('[data-atmosphere-status]'))if(node.dataset.atmosphereStatus===data.screenId)node.textContent=window.stagebornUI.status(data.text);return;}
    if (data.type === 'AUDIO_OUTPUT_STATUS') {
      screen.audioStatus=data.text;
      for(const node of document.querySelectorAll('[data-audio-status]')) if(node.dataset.audioStatus===data.screenId){const raw=audioDeviceError||data.text;node.textContent=window.stagebornUI.status(raw);node.hidden=!raw||raw==='Микшер активен';}
      return;
    }
    if (data.type === 'READY') {
      if(screen.remote)screen.audioGate='Звук заблокирован';
      if(!screen.remote&&screen.everReady){
        if(typeof battlemapFreezeCommands!=='undefined')battlemapFreezeCommands?.invalidate(data.screenId);
        if(typeof battlemapCommands!=='undefined')battlemapCommands?.invalidate(data.screenId);
        if(typeof battlemapEdit!=='undefined'&&battlemapEdit?.id===data.screenId){
          battlemapFreezeActive=false;battlemapEdit.thawRequested=false;battlemapEdit.closeRequested=false;battlemapEdit.liveFailed=false;
          freezeButton?.setAttribute('aria-pressed','false');
        }
      }
      screen.everReady=true;
      sendAudioSettings(data.screenId,screen);
      screen.ready = true;
      if(!screen.remote)syncPlayer.rejoin(data.screenId);
      sendScreenLanguage(data.screenId);
      sendScreenTheme(data.screenId);
      visualSettings(data.screenId,screen);
      if(!screen.sceneVisualPending)sendToScreen(data.screenId,{type:"SET_FRAME",frameId:screen.frameId || "original"});

      if (screen.name || screen.displayNumber) {
        sendToScreen(data.screenId, {
          type: 'RENAME_SCREEN',
          name: screen.name || getScreenName(data.screenId),
          defaultNumber: screen.name ? null : screen.displayNumber
        });
      }

      renderScreens();renderPlaylist();
      const file=restoreScreenPresentation(data.screenId,screen);
      if (data.screenId === activeScreenId && !file?.missing) {
        say(getScreenName(data.screenId) + t(' подключён.'));
      }

      return;
    }

    if (data.type === 'AUDIO_ENDED') {
      if (screen.playing && screen.currentTrackId === data.trackId) {
        playNextTrack(data.screenId);
      }
      return;
    }

    if (data.type === 'AUDIO_INTERRUPTED') {
      resetPlaybackState(screen);
      screen.shuffleBag = [];

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
        say('Музыка остановлена: на экран запущено видео.');
      }
      return;
    }

    if (data.type === 'AUDIO_BLOCKED') {
      screen.playing = false;
      screen.paused = true;

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
      }
      return;
    }

    if (data.type === 'AUDIO_ERROR') {
      screen.playing = false;
      screen.paused = false;

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
        say(window.stagebornUI.status(data.text || 'Ошибка воспроизведения музыки.'));
      }
      return;
    }

    if (data.type === 'AUDIO_PLAYING') {
      screen.playing = true;
      screen.paused = false;

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
      }
      return;
    }

    if (data.type === 'AUDIO_PAUSED') {
      screen.playing = false;
      screen.paused = true;

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
      }
      return;
    }

    if (data.type === 'AUDIO_STOPPED') {
      resetPlaybackState(screen);

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
      }
      return;
    }

    if (data.type === 'STATUS' && data.screenId === activeScreenId) {
      say(data.text);
    }
  }
  channel.addEventListener('message',event=>handleMessage(event.data));
  const localAudio=window.createLocalAudio(handleMessage);

