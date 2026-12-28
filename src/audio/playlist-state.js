  function getActiveScreen() {
    return activeScreenId ? (typeof targetFor==='function'?targetFor(activeScreenId):screens.get(activeScreenId)) : null;
  }

  function getMusicScreen(){return typeof targetFor==='function'?targetFor(musicId):screens.get(musicId);}
  function getConnectedMusicScreen(){const screen=getMusicScreen();return screen&&(screen.ready||(typeof groupOfScreen==='function'&&groupOfScreen(musicId)))?screen:null;}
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
    const ids = screen.playlist.filter(track=>!track.file?.missing).map(track => track.id);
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
      for(let offset=1;offset<=screen.playlist.length;offset++){
        const track=screen.playlist[(i+offset)%screen.playlist.length];
        if(!track.file?.missing)return track;
      }
      return null;
    }
    if (screen.playlistMode === 'single') return null;

    const takeQueuedTrack = () => {
      while (screen.shuffleBag.length) {
        const id = screen.shuffleBag.shift();
        const track = screen.playlist.find(item => item.id === id);
        if (track&&!track.file?.missing) return track;
      }
      return null;
    };

    const queued = takeQueuedTrack();
    if (queued) return queued;

    makeShuffleBag(screen);
    return takeQueuedTrack();
  }

