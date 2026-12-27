  /* Кнопки */

  function updateButtons() {
    const chosen=chosenFiles();const has = chosen.length>0;
    const selectedFile = selectedVisualFile();
    const visual=getActiveScreen(); const visualConnected=!!visual&&(visual.ready||(typeof groupOfScreen==='function'&&groupOfScreen(activeScreenId)))&&activeScreenId!=='controller';
    const screen = getMusicScreen();
    const connected = !!screen && (screen.ready||(typeof groupOfScreen==='function'&&!!groupOfScreen(musicId)));
    const playlist = screen ? screen.playlist : [];
    const hasPlaylist = playlist.length > 0;

    playButton.textContent=t(sendLabel());
    playButton.disabled =
      !(typeof assignableVisualTargets==='function'?assignableVisualTargets():readyVisualTargets()).length || !selectedFile || selectedFile.missing || isAudio(selectedFile);

    clearScreenButton.disabled = !visualConnected;

    document.querySelector('#remove').disabled = !has;
    document.querySelector('#clear').disabled = !files.length;

    addToPlaylistButton.disabled =
      !connected || !chosen.some(f=>isAudio(f)&&!f.missing);

    startPlaylistButton.disabled =
      !connected || !hasPlaylist || screen.playing;

    pausePlaylistButton.disabled =
      !connected || !screen || (!screen.playing && !screen.paused);
    pausePlaylistButton.textContent=screen?.paused ? t('▶ Продолжить') : t('Ⅱ Пауза');

    stopPlaylistButton.disabled =
      !connected || !screen || (!screen.playing && !screen.currentTrackId);

    shufflePlaylistButton.disabled = !connected || playlist.length < 2;
    document.querySelector('#playlistMode').disabled=!connected;
    document.querySelector('#playlistMode').value=screen?.playlistMode || 'shuffle';
    for(const id of ['prevTrack','nextTrack']) document.querySelector('#'+id).disabled=!connected||!hasPlaylist;
    document.querySelector('#moveTrackUp').disabled=!connected||selectedPlaylistIndex<=0;
    document.querySelector('#moveTrackDown').disabled=!connected||selectedPlaylistIndex<0||selectedPlaylistIndex>=playlist.length-1;

    removeFromPlaylistButton.disabled =
      !connected || selectedPlaylistIndex < 0 ||
      !playlist[selectedPlaylistIndex];

    clearPlaylistButton.disabled = !connected || !hasPlaylist;
    document.querySelector('#selectionCount').textContent=t('Выбрано: ')+ (chosen.length+(typeof selectedMapIds!=='undefined'?selectedMapIds.size:0));
    document.querySelector('#miniTrack').textContent=(screen?getScreenName(musicId)+' · ':'')+(getActiveTrack()?.name||t('Музыка не играет'));
    for(const [a,b] of [['miniPrev','prevTrack'],['miniNext','nextTrack'],['miniStop','stopPlaylist']])document.getElementById(a).disabled=document.getElementById(b).disabled;
    document.querySelector('#miniPlay').disabled=screen?.playing||screen?.paused?pausePlaylistButton.disabled:startPlaylistButton.disabled;
    const mp=document.querySelector('#miniPlay');mp.innerHTML=screen?.playing?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg>';mp.title=t(screen?.playing?'Пауза':screen?.paused?'Продолжить':'Воспроизведение');mp.setAttribute('aria-label',mp.title);for(const mode of ['sequence','shuffle','single']){const b=document.getElementById('mode'+mode[0].toUpperCase()+mode.slice(1));b.disabled=!connected;b.setAttribute('aria-pressed',String(screen?.playlistMode===mode));}syncMiniVolume();
    document.querySelector('#addEffect').disabled=!visual?.ready;document.querySelector('#quickAdd').disabled=addToPlaylistButton.disabled;document.querySelector('#playlistCount').textContent=playlist.length;updateMusicTime();
    document.querySelector('#stopEffects').disabled=!visual?.ready;
  }

