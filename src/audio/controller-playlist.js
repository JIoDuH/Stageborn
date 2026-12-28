  /* Состояние выбора принадлежит музыкальному экрану. */

  const trackSelections = new WeakMap();
  function playlistSelection(screen) {
    if (!trackSelections.has(screen)) trackSelections.set(screen, { ids: new Set(), anchor: null });
    return trackSelections.get(screen);
  }

  function forgetScreenPlaylistState(screenId) {
    musicSelections.delete(screenId);
    if (musicId === screenId) {
      musicId = 'controller';
      selectedPlaylistIndex = -1;
    }
  }

  /* Отрисовка плейлиста */

  function selectMusicTarget(id){
    if(!(typeof targetFor==='function'?targetFor(id):screens.get(id)))return;
    musicSelections.set(musicId,selectedPlaylistIndex);musicId=id;selectedPlaylistIndex=musicSelections.get(id)??-1;
  }
  const musicTargetOrder={scenes:[],screens:[]};
  const musicTabDrag='application/x-stageborn-playlist-target';
  function orderedMusicTargets(kind,ids){
    const allowed=new Set(ids),seen=new Set();
    const order=[...musicTargetOrder[kind],...ids].filter(id=>allowed.has(id)&&!seen.has(id)&&seen.add(id));
    musicTargetOrder[kind]=order;return order;
  }
  function moveMusicTarget(kind,from,to,after=false){
    const ids=musicTargetOrder[kind];
    if(from===to||!ids.includes(from)||!ids.includes(to))return false;
    const next=ids.filter(id=>id!==from);next.splice(next.indexOf(to)+Number(after),0,from);
    musicTargetOrder[kind]=next;return true;
  }
  function captureMusicTargetOrder(){
    const screenIds=['controller',...[...screens.keys()].filter(id=>id!=='controller')],groupIds=[...screenGroups.keys()];
    return {screens:orderedMusicTargets('screens',screenIds).map(id=>screenIds.indexOf(id)),scenes:orderedMusicTargets('scenes',groupIds).map(id=>groupIds.indexOf(id))};
  }
  function restoreMusicTargetOrder(saved,opened,groups){
    for(const [kind,ids] of [['screens',['controller',...opened]],['scenes',groups.map(g=>g?.id)]]){
      const order=Array.isArray(saved?.[kind])?saved[kind].filter(Number.isInteger).map(i=>ids[i]).filter(Boolean):[];
      musicTargetOrder[kind]=order;orderedMusicTargets(kind,ids.filter(Boolean));
    }
  }
  function renderMusicTargetRow(root,kind,devices){
    const tabs=new Map(),ids=orderedMusicTargets(kind,[...devices.keys()]);
    for(const button of Array.from(root.children)){
      if(devices.has(button.musicTarget))tabs.set(button.musicTarget,button);else button.remove();
    }
    ids.forEach((id,index)=>{
      const device=devices.get(id),current=root.children[index];
      const b=tabs.get(id)||document.createElement('button');
      const title=getScreenName(id)+' ('+device.playlist.length+')'+(device.playing?' ♫':device.paused?' Ⅱ':'');
      b.musicTarget=id;b.draggable=true;b.type='button';
      const parent=typeof parentScene==='function'&&parentScene(device);b.title=parent?parent.name+' / '+title:title;
      if(b.textContent!==title)b.textContent=title;
      b.setAttribute('aria-pressed',String(id===musicId));b.onclick=()=>selectScreen(id);
      b.ondragstart=e=>{e.dataTransfer.setData(musicTabDrag,id);e.dataTransfer.effectAllowed='move';};
      b.ondragover=e=>{if(!e.dataTransfer.types.includes(musicTabDrag))return;e.preventDefault();e.dataTransfer.dropEffect='move';};
      b.ondrop=e=>{
        if(!e.dataTransfer.types.includes(musicTabDrag))return;
        e.preventDefault();e.stopPropagation();
        const bounds=b.getBoundingClientRect();
        if(moveMusicTarget(kind,e.dataTransfer.getData(musicTabDrag),id,e.clientX>bounds.left+bounds.width/2))renderMusicTargets();
      };
      if(b!==current)root.insertBefore(b,current||null);
    });
  }
  function renderMusicTargets(){
    renderMusicTargetRow(document.querySelector('#musicTargetsScenes'),'scenes',typeof screenGroups==='undefined'?new Map():screenGroups);
    renderMusicTargetRow(document.querySelector('#musicTargetsScreens'),'screens',screens);
    const autoplay=document.querySelector('#scenePlaylistAutoplay'),check=document.querySelector('#scenePlaylistAutoplayCheck');
    const group=typeof groupFor==='function'?groupFor(musicId):null;
    autoplay.hidden=!group||group.kind!=='scene'&&!(typeof parentScene==='function'&&parentScene(group));
    check.checked=group?.autoplay!==false;
    check.onchange=()=>{if(group)group.autoplay=check.checked;};
  }
  function renderPlaylist() {
    if(!getMusicScreen()){musicId='controller';selectedPlaylistIndex=-1;}renderMusicTargets();
    playlistElement.replaceChildren();

    const screen = getMusicScreen();
    const playlist = screen ? screen.playlist : [];

    playlistScreenName.textContent = screen
      ? getScreenName(musicId)
      : t('Экран не выбран');

    if (!screen) {
      const empty = document.createElement('div');
      empty.className = 'empty-playlist';
      empty.textContent = t('Сначала открой экран телевизора и выбери его.');
      playlistElement.append(empty);
      playlistState.textContent = t('Выберите экран, чтобы настроить его музыкальное сопровождение.');
      updateButtons();
      return;
    }

    if (!playlist.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-playlist';
      empty.textContent = t('Плейлист пуст. Выбери аудиофайл в медиатеке и добавь его сюда.');
      playlistElement.append(empty);
    }

    const selection = playlistSelection(screen);
    const ids = playlist.map(track => track.id);
    globalThis.stagebornMediaSelection.prune(selection.ids, ids);
    const refreshSelection = () => {
      for (const [i,row] of Array.from(playlistElement.children).entries()) {
        if (!playlist[i]) continue;
        const active = selection.ids.has(ids[i]);
        row.classList.toggle('selected', active);
        row.setAttribute('aria-pressed', String(active));
      }
    };
    playlist.forEach((track, index) => {
      const row = document.createElement('div');
      row.className = 'playlist-item';
      row.tabIndex = 0;
      row.setAttribute('role', 'button');


      const number = document.createElement('span');
      number.className = 'playlist-number';
      number.textContent = String(index + 1);

      const name = document.createElement('span');
      name.className = 'playlist-track-name';
      name.textContent = track.name;

      const state = document.createElement('span');
      state.className = 'playlist-track-state';

      if (screen.currentTrackId === track.id && screen.playing) {
        state.textContent = t('♫ играет');
      } else if (screen.currentTrackId === track.id && screen.paused) {
        state.textContent = t('Ⅱ пауза');
      }

      row.append(number, name, state);

      const choose = event => {
        selection.anchor = globalThis.stagebornMediaSelection.applyGesture(
          selection.ids, ids, track.id, event, selection.anchor
        ).anchor;
        selectedPlaylistIndex = selection.ids.has(track.id) ? index : ids.indexOf([...selection.ids].at(-1));
        refreshSelection();
        updateButtons();
      };

      row.addEventListener('click', choose);
      row.addEventListener('dblclick',()=>{if(screen.ready)playNextTrack(musicId,track);});
      row.draggable=true;row.ondragstart=e=>{e.dataTransfer.setData('application/x-stageborn-track',String(track.id));e.dataTransfer.effectAllowed='move';};row.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-stageborn-track')){e.preventDefault();e.dataTransfer.dropEffect='move';}};row.ondrop=e=>{if(!e.dataTransfer.types.includes('application/x-stageborn-track'))return;e.preventDefault();e.stopPropagation();const from=playlist.findIndex(t=>String(t.id)===e.dataTransfer.getData('application/x-stageborn-track'));if(from<0||from===index)return;playlist.splice(index,0,playlist.splice(from,1)[0]);selection.ids.clear();selection.ids.add(track.id);selection.anchor=track.id;selectedPlaylistIndex=index;renderPlaylist();};
      row.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose(event);
        }
      });

      playlistElement.append(row);
    });

    refreshSelection();
    if (screen.playing) {
      const current = getActiveTrack();
      playlistState.textContent = current
        ? t('♫ Сейчас играет: ') + current.name
        : t('♫ Музыка воспроизводится.');
    } else if (screen.paused) {
      const current = getActiveTrack();
      playlistState.textContent = current
        ? t('Пауза: ') + current.name
        : t('Воспроизведение приостановлено.');
    } else {
      playlistState.textContent = playlist.length
        ? t('Готов к воспроизведению.')
        : t('Плейлист пуст.');
    }

    updateButtons();
  }

  /* Добавить выбранную композицию */

  function addSelectedToPlaylist() { return addFilesToPlaylist(chosenFiles()); }

  function addFilesToPlaylist(filesToAdd) {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    const chosen=filesToAdd.filter(f=>isAudio(f)&&!f.missing);
    for(const file of chosen){const track={id:nextTrackId++,file,name:file.name};screen.playlist.push(track);if(screen.playing)screen.shuffleBag.splice(Math.floor(Math.random()*(screen.shuffleBag.length+1)),0,track.id);}
    if (!chosen.length) return;
    const last = screen.playlist.at(-1).id;
    trackSelections.set(screen, {ids:new Set([last]), anchor:last});
    selectedPlaylistIndex=screen.playlist.length-1;renderPlaylist();say(t('Добавлено: ')+chosen.length);
  }

  /* Старт / следующий трек */

  function resetPlaybackState(screen) {
    screen.playing = false;
    screen.paused = false;
    screen.currentTrackId = null;
  }

  function playNextTrack(screenId, chosen = null) {
    const group=typeof groupFor==='function'?groupFor(screenId):null;
    if(group)return playGroup(group,chosen||getNextTrack(group));
    const screen = screens.get(screenId);
    if (!screen || !screen.ready) return;

    const track = chosen || getNextTrack(screen);

    if (!track) {
      if(screen.playlistMode!=='single'&&screen.playlist.length&&screen.playlist.every(item=>item.file.missing)){
        sendToScreen(screenId,{type:'STOP_AUDIO'});
        say(t('Оригинальный файл недоступен: ')+screen.playlist[0].name);
      }
      else if(screen.playing&&!screen.playlist.length)sendToScreen(screenId,{type:'STOP_AUDIO'});
      resetPlaybackState(screen);
      renderPlaylist();
      return;
    }

    if (track.file.missing) {
      sendToScreen(screenId,{type:'STOP_AUDIO'});
      resetPlaybackState(screen);
      renderPlaylist(); say(t('Оригинальный файл недоступен: ')+track.name); return;
    }
    if(screen.sceneMusic)return playSceneTrack(screenId,screen,track);
    screen.shuffleBag = screen.shuffleBag.filter(id=>id!==track.id);
    screen.currentTrackId = track.id;
    screen.playing = true;
    screen.paused = false;

    sendToScreen(screenId, {
      type: 'PLAY_AUDIO',
      file: track.file,
      name: track.name,
      trackId: track.id
    });

    renderMusicTargets();
    if (screenId === musicId) {
      renderPlaylist();
    }
  }

  function startPlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    if (!screen.playlist.length) {
      say('Сначала добавь музыку в плейлист.');
      return;
    }

    playNextTrack(musicId, screen.playlistMode === 'shuffle' ? null : (screen.playlist[selectedPlaylistIndex] || screen.playlist[0]));
    if (screen.playing) say(t('Запущен плейлист: ') + getScreenName(musicId));
  }

  function pausePlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    if (!screen.playing) return;
    if(typeof groupFor==='function'&&(groupFor(musicId)||screen.sceneMusic)){groupMusicCommand(screen,{type:'PAUSE_AUDIO'},screen.sceneMusic?musicId:null);renderPlaylist();return;}

    sendToScreen(musicId, { type: 'PAUSE_AUDIO' });

    screen.playing = false;
    screen.paused = true;

    renderPlaylist();
    say('Музыка приостановлена.');
  }

  function resumePlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    if (!screen.paused || !screen.currentTrackId) return;
    if(typeof groupFor==='function'&&(groupFor(musicId)||screen.sceneMusic)){groupMusicCommand(screen,{type:'RESUME_AUDIO'},screen.sceneMusic?musicId:null);renderPlaylist();return;}
    const track=screen.playlist.find(item=>item.id===screen.currentTrackId);
    if(!track||track.file.missing){
      sendToScreen(musicId,{type:'STOP_AUDIO'});
      resetPlaybackState(screen);
      renderPlaylist();
      if(track)say(t('Оригинальный файл недоступен: ')+track.name);
      return;
    }

    sendToScreen(musicId, { type: 'RESUME_AUDIO' });

    screen.playing = true;
    screen.paused = false;

    renderPlaylist();
    say('Воспроизведение продолжено.');
  }

  function stopPlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    sendToScreen(musicId, { type: 'STOP_AUDIO' });

    resetPlaybackState(screen);
    screen.shuffleBag = [];

    renderPlaylist();
    say(t('Плейлист остановлен на ') + getScreenName(musicId) + '.');
  }

  function shufflePlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen || screen.playlist.length < 2) return;

    const before = screen.playlist;
    const selected = before[selectedPlaylistIndex];
    const shuffled = shuffleArray(before);
    if (shuffled.every((track,i) => track === before[i])) shuffled.push(shuffled.shift());
    screen.playlist = shuffled;
    selectedPlaylistIndex = shuffled.indexOf(selected);
    // Consume the visible order once, keeping the current track uninterrupted.
    screen.shuffleBag = shuffled
      .filter(track => !track.file.missing && track.id !== screen.currentTrackId)
      .map(track => track.id);

    renderPlaylist();
    say('Случайный порядок плейлиста обновлён.');
  }

  function removePlaylistTrack() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    const {ids} = playlistSelection(screen);
    const removed = screen.playlist.filter(track => ids.has(track.id));
    if (!removed.length) return;
    const wasCurrent = ids.has(screen.currentTrackId);
    screen.playlist = screen.playlist.filter(track => !ids.has(track.id));
    screen.shuffleBag = screen.shuffleBag.filter(id => !ids.has(id));
    trackSelections.delete(screen);
    selectedPlaylistIndex = -1;

    if (wasCurrent) {
      if (screen.playing && screen.playlist.length && screen.playlistMode !== 'single') {
        playNextTrack(musicId);
      } else {
        sendToScreen(musicId, { type: 'STOP_AUDIO' });
        resetPlaybackState(screen);
      }
    }

    renderPlaylist();
    say(t('Удалено из плейлиста: ') + (removed.length===1 ? removed[0].name : removed.length));
  }

  async function clearPlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    const target = musicId;
    if (!await askDialog('Очистить музыкальный плейлист этого экрана?',null,'Очистить')) return;
    if (musicId !== target || (typeof targetFor==='function'?targetFor(target):screens.get(target)) !== screen) return;
    trackSelections.delete(screen);

    sendToScreen(musicId, { type: 'STOP_AUDIO' });

    screen.playlist = [];
    screen.shuffleBag = [];
    resetPlaybackState(screen);

    selectedPlaylistIndex = -1;

    renderPlaylist();
    say('Плейлист очищен.');
  }

