  /* Кнопки управления */

  playButton.addEventListener('click', sendSelected);
  clearScreenButton.addEventListener('click', clearActiveScreen);

  addToPlaylistButton.addEventListener('click', addSelectedToPlaylist);
  startPlaylistButton.addEventListener('click', startPlaylist);
  pausePlaylistButton.addEventListener('click', () => getMusicScreen()?.paused ? resumePlaylist() : pausePlaylist());
  stopPlaylistButton.addEventListener('click', stopPlaylist);
  shufflePlaylistButton.addEventListener('click', shufflePlaylist);
  removeFromPlaylistButton.addEventListener('click', removePlaylistTrack);
  clearPlaylistButton.addEventListener('click', clearPlaylist);

  /* Пауза / продолжение */

  document.querySelector('#playlistMode').onchange=e=>{
    const screen=getConnectedMusicScreen(); if(!screen)return;
    screen.playlistMode=e.target.value; screen.shuffleBag=[]; renderPlaylist();
  };
  function skipTrack(delta){
    const screen=getConnectedMusicScreen(); if(!screen||!screen.playlist.length)return;
    const i=screen.playlist.findIndex(t=>t.id===screen.currentTrackId);
    if(delta===1 && screen.playlistMode==='shuffle') return playNextTrack(musicId);
    const n=screen.playlist.length;
    playNextTrack(musicId,screen.playlist[i<0?0:(i+delta+n)%n]);
  }
  function moveTrack(delta){
    const screen=getConnectedMusicScreen(); if(!screen)return;
    const i=selectedPlaylistIndex,j=i+delta;
    if(i<0||j<0||i>=screen.playlist.length||j>=screen.playlist.length)return;
    [screen.playlist[i],screen.playlist[j]]=[screen.playlist[j],screen.playlist[i]];
    selectedPlaylistIndex=j;renderPlaylist();
  }
  document.querySelector('#prevTrack').onclick=()=>skipTrack(-1);
  document.querySelector('#nextTrack').onclick=()=>skipTrack(1);
  document.querySelector('#moveTrackUp').onclick=()=>moveTrack(-1);
  document.querySelector('#moveTrackDown').onclick=()=>moveTrack(1);

  /* Удалить выбранный файл из медиатеки */

  document.querySelector('#remove').addEventListener('click', () => {
    const removed=chosenFiles();if(!removed.length)return;
    const removedSet=new Set(removed);
    changeLibrary(store=>{for(const file of removed)if(fileKeys.has(file))store.delete(fileKeys.get(file));},()=>{for(const f of removed)delete catalog.meta[keyFor(f)];saveCatalog();files=files.filter(f=>!removedSet.has(f));selection.clear();selected=-1;anchor=null;},t('Удалено: ')+removed.length);
  });

  /* Очистить медиатеку */

  document.querySelector('#clear').addEventListener('click', async () => {
    if(!await askDialog('Очистить медиатеку? Оригиналы останутся на диске.',null,'Очистить'))return;
    changeLibrary(store => store.clear(), () => {
      files = [];catalog.meta={};saveCatalog();
      selected = -1;selection.clear();anchor=null;
    }, 'Медиатека очищена. Уже добавленные в плейлисты треки сохраняются.');
  });

