  const selectedScreenIds=new Set();let screenAnchor=null;
  function screenSelection(order,current,anchor,id,event={}){
    const ids=new Set([...current].filter(x=>order.includes(x)));
    if(id==='controller')return {ids:new Set(),anchor:null,active:'controller'};
    if(!order.includes(id))return {ids,anchor,active:[...ids].at(-1)||'controller'};
    if(event.shiftKey){const a=order.indexOf(anchor),b=order.indexOf(id);if(!event.ctrlKey)ids.clear();for(const x of a<0?[id]:order.slice(Math.min(a,b),Math.max(a,b)+1))ids.add(x);if(a<0)anchor=id;}
    else if(event.ctrlKey){if(ids.has(id))ids.delete(id);else ids.add(id);anchor=id;}
    else{ids.clear();ids.add(id);anchor=id;}
    return {ids,anchor,active:ids.has(id)?id:[...ids].at(-1)||'controller'};
  }
  function visualTargets(){return [...selectedScreenIds].filter(id=>id!=='controller'&&screens.has(id)&&!screens.get(id).window?.closed);}
  function sendLabel(){return visualTargets().length>1?'Отправить на выбранные экраны':'Отправить на экран';}
  function readyVisualTargets(){return visualTargets().filter(id=>screens.get(id).ready);}
  /* Выбранный экран */

  function getConnectedActiveScreen() {
    pruneClosedScreens();

    const screen = getActiveScreen();

    if (!screen) {
      say('Сначала открой экран телевизора и выбери его.');
      updateButtons();
      return null;
    }

    if (!screen.ready) {
      say(getScreenName(activeScreenId) + ' ещё не подключён.');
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

    screen.visualFile = null;renderScreens();
    sendToScreen(activeScreenId, { type: 'CLEAR_SCREEN' });

    say(getScreenName(activeScreenId) + ' очищен. Музыка продолжает играть.');
  }

