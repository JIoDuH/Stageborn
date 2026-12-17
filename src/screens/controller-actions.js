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

