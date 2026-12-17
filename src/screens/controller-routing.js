  /* Отправка команды экрану */

  function sendToScreen(screenId, message) {
    if(screenId==='controller') localAudio(message); else if(screens.get(screenId)?.remote){const r=screens.get(screenId).remote;if(!(message.file instanceof Blob)&&["SET_VISUAL","SET_FRAME","SET_AUDIO_OUTPUT"].includes(message.type)){window.stagebornNetwork.request(window.stagebornNetwork.endpoint("/network/send",r.token),message).catch(e=>say(e.message));return;}r.queue=r.queue.catch(()=>{}).then(async()=>window.stagebornNetwork.request(window.stagebornNetwork.endpoint('/network/send',r.token),await window.stagebornNetwork.encode(message,r.token))).catch(e=>say(e.message));} else channel.postMessage({ ...message, screenId });
  }

  /* Учёт закрытых окон экранов */

  function pruneClosedScreens() {
    let changed = false;

    for (const [screenId, screen] of screens) {
      if (screen.window && screen.window.closed) {
        screens.delete(screenId);
        changed = true;

        if (activeScreenId === screenId) {
          activeScreenId = 'controller';
        }
      }
    }

    if (changed) {
      renderScreens();
      renderPlaylist();
      say(screens.size === 0 ? 'Все экраны закрыты.' : 'Список экранов обновлён.');
    }
  }

