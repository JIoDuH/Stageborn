  /* Список экранов */

  let audioDevices = [];
  let audioDeviceError = '';
  let audioPreferences = {};
  try { audioPreferences = JSON.parse(localStorage.getItem('stageborn.audio.v1') || '{}') || {}; } catch (_) {}
  function audioSettings(id, screen) {
    const settings=screen.audioSettings ||= {output:'default', volume:100, muted:false, ...audioPreferences[id]};
    settings.channels ||= {};
    for(const name of ['music','atmosphere','effects','video']) settings.channels[name] ||= {volume:100,muted:false};
    return settings;
  }
  function sendAudioSettings(id, screen) {
    const settings = audioSettings(id, screen);
    if(typeof groupFor==='function'&&groupFor(id))return updateGroupAudio(screen);
    audioPreferences[id] = {...settings};
    try { localStorage.setItem('stageborn.audio.v1', JSON.stringify(audioPreferences)); } catch (_) {}
    sendToScreen(id, {type:'SET_AUDIO_OUTPUT', settings:{...settings}});
  }
  let audioDeviceRefreshEpoch = 0;
  async function refreshAudioDevices() {
    const epoch = ++audioDeviceRefreshEpoch;
    let devices = [], error = '';

    try {
      if (!navigator.mediaDevices?.enumerateDevices) throw new Error('API аудиоустройств недоступен');
      devices = (await navigator.mediaDevices.enumerateDevices())
        .filter(device => device.kind === 'audiooutput' && device.deviceId && device.deviceId !== 'default');
    } catch (cause) {
      error = cause.message;
    }

    // A newer refresh owns the UI; stale results must not overwrite it.
    if (epoch !== audioDeviceRefreshEpoch) return;
    audioDevices = devices;
    audioDeviceError = error;
    renderScreens();
  }
  navigator.mediaDevices?.addEventListener('devicechange', refreshAudioDevices);
  function renderAudioPanel(id, screen) {
    const settings=audioSettings(id,screen), panel=document.createElement('div'); panel.className='audioPanel';panel.dataset.mixerTarget=id;
    const target=document.createElement('strong');target.className='mixerTarget';target.textContent=getScreenName(id);panel.append(target);
    const label=document.createElement('label'); label.textContent=t('Аудиовыход');
    const select=document.createElement('select'); select.setAttribute('aria-label',t('Аудиовыход ')+getScreenName(id));
    const options=[['default',t('По умолчанию')],...(id==='controller'?[]:[['cast',t('Web — звук вкладки')]]),...audioDevices.map((d,i)=>[d.deviceId,d.label||t('Аудиовыход ')+(i+1)])];
    if(!options.some(o=>o[0]===settings.output)) options.push([settings.output,t('Сохранённое устройство (недоступно)')]);
    for(const [value,text] of options) select.add(new Option(text,value));
    select.value=settings.output; select.onchange=()=>{settings.output=select.value;sendAudioSettings(id,screen);};
    const refresh=document.createElement('button'); refresh.type='button';refresh.textContent='↻';refresh.title=t('Обновить список аудиоустройств');refresh.setAttribute('aria-label',refresh.title);refresh.onclick=refreshAudioDevices;
    const permit=document.createElement('button');permit.type='button';permit.textContent=t('Разрешить аудиовыход');
    permit.hidden=typeof navigator.mediaDevices?.selectAudioOutput!=='function';
    permit.onclick=async()=>{
      try {
        const device = await navigator.mediaDevices.selectAudioOutput();
        if (screens.get(id) !== screen) return;
        audioSettings(id, screen).output = device.deviceId;
        sendAudioSettings(id, screen);
        await refreshAudioDevices();
      } catch (error) {
        if (screens.get(id) !== screen) return;
        status.textContent = error.message;
        status.hidden = false;
      }
    };
    const volume=document.createElement('label');volume.textContent=t('Общая громкость');
    const range=document.createElement('input');range.type='range';range.min=0;range.max=100;range.value=settings.volume;range.setAttribute('aria-label',t('Громкость ')+getScreenName(id));
    const value=document.createElement('span');value.textContent=range.value+'%';range.oninput=()=>{settings.volume=Number(range.value);value.textContent=range.value+'%';sendAudioSettings(id,screen);};volume.append(range,value);
    const mute=document.createElement('label'), check=document.createElement('input');check.type='checkbox';check.checked=settings.muted;check.onchange=()=>{settings.muted=check.checked;sendAudioSettings(id,screen);if(id===musicId)syncMiniVolume();};mute.append(check,t('Без звука'));
    const status=document.createElement('small');status.dataset.audioStatus=id;const raw=audioDeviceError||screen.audioStatus||'';status.textContent=window.stagebornUI.status(raw);status.hidden=!raw||raw==='Микшер активен';
    const tools=document.createElement("div");tools.className="audioTools";tools.append(permit);tools.hidden=permit.hidden;
    const outputRow=document.createElement('div');outputRow.className='audioOutputRow';outputRow.append(select,refresh);
    if(typeof groupFor==='function'&&groupFor(id))panel.append(volume,mute);else panel.append(label,outputRow,volume,mute,tools,status);
    for(const [key,name] of [['music','Музыка'],['atmosphere','Атмосфера'],['effects','Звуки'],['video','Видео']]){
      if((id==='controller'||(typeof groupFor==='function'&&groupFor(id)))&&(key==='video'||key==='atmosphere'))continue;const c=settings.channels[key], group=document.createElement('div');group.className='mixerChannel';
      const row=document.createElement('label'), title=document.createElement('strong');title.textContent=t(name);
      const mute=document.createElement('input');mute.type='checkbox';mute.checked=c.muted;mute.setAttribute('aria-label',t('Без звука: ')+t(name));mute.dataset.audioMute=key;mute.onchange=()=>{c.muted=mute.checked;sendAudioSettings(id,screen);if(key==='music'&&id===musicId)syncMiniVolume();};row.append(title,mute,t('Без звука'));
      const line=document.createElement('label'), slider=document.createElement('input'), value=document.createElement('span');slider.type='range';slider.min=0;slider.max=100;slider.step=5;slider.value=c.volume;slider.setAttribute('aria-label',t(name));slider.dataset.audioChannel=key;value.textContent=slider.value+'%';slider.oninput=()=>{c.volume=Number(slider.value);value.textContent=slider.value+'%';sendAudioSettings(id,screen);if(key==='music'&&id===musicId)syncMiniVolume();};line.append(slider,value);group.append(row,line);panel.append(group);
    }return panel;
  }
