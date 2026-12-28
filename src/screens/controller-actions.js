  const selectedScreenIds=new Set();let screenAnchor=null;
  function forgetScreenSelection(screenId) {
    selectedScreenIds.delete(screenId);
    if (screenAnchor === screenId) screenAnchor = null;
    if (activeScreenId === screenId) activeScreenId = 'controller';
  }

  function screenSelection(order, current, anchor, id, event = {}) {
    const ids = new Set([...current].filter(value => order.includes(value)));
    if (id === 'controller') {
      return { ids: new Set(), anchor: null, active: 'controller' };
    }
    if (!order.includes(id)) {
      return { ids, anchor, active: [...ids].at(-1) || 'controller' };
    }

    if (event.shiftKey) {
      const first = order.indexOf(anchor);
      const last = order.indexOf(id);
      if (!event.ctrlKey) ids.clear();
      const range = first < 0
        ? [id]
        : order.slice(Math.min(first, last), Math.max(first, last) + 1);
      for (const value of range) ids.add(value);
      if (first < 0) anchor = id;
    } else if (event.ctrlKey) {
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      anchor = id;
    } else {
      ids.clear();
      ids.add(id);
      anchor = id;
    }

    return { ids, anchor, active: ids.has(id) ? id : [...ids].at(-1) || 'controller' };
  }
  function visualTargets(){return [...selectedScreenIds].filter(id=>id!=='controller'&&screens.has(id)&&!screens.get(id).window?.closed);}
  function sendLabel(){return visualTargets().length>1?'Отправить на выбранные экраны':'Отправить на экран';}
  function readyVisualTargets(){return visualTargets().filter(id=>screens.get(id).ready);}
  function assignableVisualTargets(){return visualTargets().filter(id=>screens.get(id).ready||(typeof groupOfScreen==='function'&&groupOfScreen(id)));}
  /* Выбранный экран */

  function getConnectedActiveScreen() {
    pruneClosedScreens();

    const screen = getActiveScreen();

    if (!screen) {
      say('Сначала открой экран телевизора и выбери его.');
      updateButtons();
      return null;
    }

    if (!screen.ready && !(typeof groupOfScreen==='function'&&groupOfScreen(activeScreenId))) {
      say(getScreenName(activeScreenId) + t(' ещё не подключён.'));
      updateButtons();
      return null;
    }

    return screen;
  }

  /* Очистка визуального содержимого */

  function clearActiveScreen() {
    if(activeScreenId==='controller')return;
    const screen = getConnectedActiveScreen();
    if (!screen) return;

    const ids=typeof groupFor==='function'&&groupFor(activeScreenId)?visualTargets():[activeScreenId];
    for(const id of ids){const device=screens.get(id);if(!device)continue;device.visualFile=null;delete device.battlemap;if(device.ready)sendToScreen(id,{type:'CLEAR_SCREEN'});}
    renderScreens();

    say(getScreenName(activeScreenId) + t(' очищен. Музыка продолжает играть.'));
  }

