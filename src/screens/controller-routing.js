  /* Отправка команды экрану */

  function sendRemoteCommand(remote, message) {
    if (remote.closed) return;
    const network = window.stagebornNetwork;
    const direct = !(message.file instanceof Blob) &&
      ['SET_VISUAL', 'SET_FRAME', 'SET_AUDIO_OUTPUT'].includes(message.type);

    if (direct) {
      network.request(network.endpoint('/network/send', remote.token), message)
        .catch(error => { if (!remote.closed) say(error.message); });
      return;
    }

    remote.queue = remote.queue.catch(() => {}).then(async () => {
      if (remote.closed) return;
      const encoded = await network.encode(message, remote.token);
      if (remote.closed) return;
      return network.request(network.endpoint('/network/send', remote.token), encoded);
    }).catch(error => { if (!remote.closed) say(error.message); });
  }

  function sendToScreen(screenId, message) {
    const group=typeof groupFor==='function'?groupFor(screenId):null;
    if(group){
      if(['STOP_AUDIO','PAUSE_AUDIO','RESUME_AUDIO','SEEK_AUDIO'].includes(message.type))return groupMusicCommand(group,message);
      if(message.type==='STOP_EFFECT'){const item=sharedPad(message.effectId);if(item)syncPlayer.stop(item.run);return;}
      if(message.type==='TEST_ATMOSPHERE')for(const id of groupTargetIds(group))sendToScreen(id,message);
      return;
    }
    const target=screens.get(screenId);
    if(target?.sceneMusic&&['STOP_AUDIO','PAUSE_AUDIO','RESUME_AUDIO','SEEK_AUDIO'].includes(message.type))return groupMusicCommand(target,message,screenId);
    if (['OPEN_BATTLEMAP','UPDATE_BATTLEMAP','BATTLEMAP_RULER','BATTLEMAP_TOOL','BATTLEMAP_FREEZE','BATTLEMAP_VIEWPORT_REQUEST'].includes(message.type)) {
      if(screenId==='controller'||!target?.ready||target.remote||target.window?.closed)return;
    } else if (target && ['OPEN_FILE','CLEAR_SCREEN'].includes(message.type)) {
      if(target.sceneVisualPending)target.sceneVisualPending=false;
      if(typeof battlemapCommands!=='undefined')battlemapCommands?.invalidate(screenId);
      if(typeof battlemapFreezeCommands!=='undefined')battlemapFreezeCommands?.invalidate(screenId);
      delete target.battlemapConfirmed;
      if(!target.battlemapWorld&&typeof battlemapEdit!=='undefined'&&battlemapEdit?.id===screenId){target.battlemapWorld=true;battlemapEdit.thawRequested=false;battlemapEdit.closeRequested=false;}
      if(!target.battlemapWorld)delete target.battlemap;
    }
    if (screenId === 'controller') {
      localAudio(message);
      return;
    }

    const remote = screens.get(screenId)?.remote;
    if (remote) {
      sendRemoteCommand(remote, message);
      return;
    }

    channel.postMessage({ ...message, screenId });
  }

  /* Освобождение состояния экрана принадлежит профильным модулям. */

  function releaseScreenState(screenId,retired=false) {
    if(typeof removeGroupMember==='function')removeGroupMember(screenId,retired);
    if(typeof releaseWebDock==='function')releaseWebDock(screenId);
    if(typeof discardBattlemapEditor==='function')discardBattlemapEditor(screenId);
    if(typeof battlemapCommands!=='undefined')battlemapCommands?.invalidate(screenId);
      if(typeof battlemapFreezeCommands!=='undefined')battlemapFreezeCommands?.invalidate(screenId);
    forgetScreenSelection(screenId);
    forgetScreenPlaylistState(screenId);
    forgetScreenEffects(screenId);
  }

  /* Нормализуем синхронное и асинхронное закрытие окна. */

  function closeScreenWindow(screen) {
    if (screen?.remote) screen.remote.closed = true;
    try {
      return Promise.resolve(screen?.window?.close?.());
    } catch (error) {
      return Promise.reject(error);
    }
  }

  /* Учёт закрытых окон экранов */

  function pruneClosedScreens() {
    let changed = false;

    for (const [screenId, screen] of screens) {
      if (screen.window && screen.window.closed) {
        releaseScreenState(screenId);
        screens.delete(screenId);
        changed = true;
      }
    }

    if (changed) {
      renderScreens();
      renderPlaylist();
      say(screens.size === 0 ? 'Все экраны закрыты.' : 'Список экранов обновлён.');
    }
  }

