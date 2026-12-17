  function getActiveScreen() {
    return activeScreenId ? screens.get(activeScreenId) : null;
  }

  function getMusicScreen(){return screens.get(musicId);}
  function getConnectedMusicScreen(){const screen=getMusicScreen();return screen?.ready?screen:null;}
  function getActivePlaylist() {
    const screen = getMusicScreen();
    return screen ? screen.playlist : [];
  }

  function getActiveTrack() {
    const screen = getMusicScreen();
    if (!screen || !screen.currentTrackId) return null;
    return screen.playlist.find(track => track.id === screen.currentTrackId) || null;
  }

  /* Случайный порядок без повторов */

  function shuffleArray(array) {
    const result = [...array];

    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
  }

  function makeShuffleBag(screen) {
    const ids = screen.playlist.map(track => track.id);
    screen.shuffleBag = shuffleArray(ids);

    if (
      screen.shuffleBag.length > 1 &&
      screen.shuffleBag[0] === screen.currentTrackId
    ) {
      [screen.shuffleBag[0], screen.shuffleBag[1]] =
        [screen.shuffleBag[1], screen.shuffleBag[0]];
    }
  }

  function getNextTrack(screen) {
    if (!screen.playlist.length) return null;
    if (screen.playlistMode === 'sequence') {
      const i=screen.playlist.findIndex(t=>t.id===screen.currentTrackId);
      return screen.playlist[(i+1)%screen.playlist.length];
    }
    if (screen.playlistMode === 'single') return null;

    while (screen.shuffleBag.length) {
      const id = screen.shuffleBag.shift();
      const track = screen.playlist.find(item => item.id === id);
      if (track) return track;
    }

    makeShuffleBag(screen);

    while (screen.shuffleBag.length) {
      const id = screen.shuffleBag.shift();
      const track = screen.playlist.find(item => item.id === id);
      if (track) return track;
    }

    return null;
  }

