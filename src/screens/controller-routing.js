  /* Отправка команды экрану */

  function sendRemoteCommand(remote, message) {
    const network = window.stagebornNetwork;
    const direct = !(message.file instanceof Blob) &&
      ['SET_VISUAL', 'SET_FRAME', 'SET_AUDIO_OUTPUT'].includes(message.type);

    if (direct) {
      network.request(network.endpoint('/network/send', remote.token), message)
        .catch(error => say(error.message));
      return;
    }

    remote.queue = remote.queue.catch(() => {}).then(async () =>
      network.request(
        network.endpoint('/network/send', remote.token),
        await network.encode(message, remote.token)
      )
    ).catch(error => say(error.message));
  }

  function sendToScreen(screenId, message) {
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

  function releaseScreenState(screenId) {
    forgetScreenSelection(screenId);
    forgetScreenPlaylistState(screenId);
    forgetScreenEffects(screenId);
  }

  /* Нормализуем синхронное и асинхронное закрытие окна. */

  function closeScreenWindow(screen) {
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

