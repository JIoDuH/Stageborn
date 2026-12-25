function report(text) {
  channel.postMessage({
    type: 'STATUS',
    screenId,
    text
  });
}

function reportAudio(type, extra = {}) {
  channel.postMessage({
    type,
    screenId,
    trackId: currentAudioTrackId,
    ...extra
  });
}

function revokeCurrentURL() {
  if (currentURL) {
    URL.revokeObjectURL(currentURL);
    currentURL = null;
  }
}

/* Остановка и освобождение аудио */

function stopAudio(sendStatus = true, notifyController = true) {
  const stoppedName = currentAudioName;
  const hadAudio = !!currentAudio;

  if (currentAudio) {
    currentAudio.pause();
    detachMedia(currentAudio);
    currentAudio.removeAttribute('src');
    currentAudio.load();
    currentAudio = null;
  }

  if (currentAudioURL) {
    URL.revokeObjectURL(currentAudioURL);
    currentAudioURL = null;
  }

  currentAudioName = '';
  currentAudioTrackId = null;

  if (notifyController) {
    channel.postMessage({
      type: 'AUDIO_STOPPED',
      screenId
    });
  }

  if (sendStatus && hadAudio) {
    report(stoppedName ? 'Музыка остановлена: ' + stoppedName : 'Музыка остановлена.');
  }
}

/* Воспроизведение композиции */

let outputSettings={output:'default',volume:100,muted:false,channels:{}};
const buses=['music','atmosphere','effects','video'];
let mixer=null, routing=Promise.resolve(), routeEpoch=0, routeOK=false;
const effectPlayers=new Set();
const nodes=new WeakMap(), videoMutes=new WeakSet();
const clampVolume=v=>Math.max(0,Math.min(100,Number.isFinite(Number(v))?Number(v):100))/100;
function outputStatus(text){channel.postMessage({type:'AUDIO_OUTPUT_STATUS',screenId,text});}
function smoothGain(node,value){node.gain.setTargetAtTime(value,mixer.ctx.currentTime,.015);}
function ensureMixer(){
 if(mixer)return mixer;
 const ctx=new AudioContext(), master=ctx.createGain(), channels={};
 master.gain.value=0;master.connect(ctx.destination);
 for(const name of buses){channels[name]=ctx.createGain();channels[name].connect(master);}
 mixer={ctx,master,channels};
 if(networkAudioGate)ctx.addEventListener('statechange',()=>{
   if(networkAudioGate.unlocked&&ctx.state!=='running')networkAudioGate.reset();
   else networkAudioGate.publish();
 });
 ctx.addEventListener('statechange',()=>{if(ctx.state==='running')outputStatus(routeOK?'Микшер активен':'Ожидание аудиовыхода');});
 return mixer;
}
function refreshGains(){
 if(!mixer)return;
 for(const name of buses){const c=outputSettings.channels?.[name]||{};smoothGain(mixer.channels[name],c.muted?0:clampVolume(c.volume??100));}
 smoothGain(mixer.master,routeOK&&(!networkAudioGate||networkAudioGate.unlocked)&&!outputSettings.muted?clampVolume(outputSettings.volume):0);
}
function mediaGain(media){
 const node=nodes.get(media);if(!node)return;
 const weather=node.bus==='atmosphere'||media===thunderAudio;
 smoothGain(node.gain,(videoMutes.has(media)?0:1)*(ambientGains.get(media)??1)*(weather?clampVolume(visualSettings.atmosphereVolume):1)*(media.effectVolume??1));
}
function detachMedia(media){const n=nodes.get(media);if(n){n.source.disconnect();n.gain.disconnect();nodes.delete(media);}}
function routeMedia(media){
 if(!media||!['AUDIO','VIDEO'].includes(media.tagName))return Promise.resolve();
 try{
 const m=ensureMixer();
 if(!routeEpoch)routeOutput();
 if(!nodes.has(media)){
 const bus=media.tagName==='VIDEO'?'video':(media===thunderAudio||effectPlayers.has(media))?'effects':ambientDecks.includes(media)?'atmosphere':'music';
 const source=m.ctx.createMediaElementSource(media), gain=m.ctx.createGain();gain.gain.value=0;source.connect(gain);gain.connect(m.channels[bus]);nodes.set(media,{source,gain,bus});media.volume=1;media.muted=false;
 }
 mediaGain(media);refreshGains();
 if(m.ctx.state!=='running')m.ctx.resume().catch(()=>{});
 return routing;
 }catch(e){media.muted=true;outputStatus('Ошибка микшера: '+e.message);return Promise.resolve();}
}
function routeOutput(){
 const epoch=++routeEpoch;routeOK=false;
 try{ensureMixer();}catch(e){outputStatus('Web Audio недоступен: '+e.message);return;}
 mixer.master.gain.cancelScheduledValues(mixer.ctx.currentTime);mixer.master.gain.setValueAtTime(0,mixer.ctx.currentTime);
 routing=routing.catch(()=>{}).then(async()=>{
  if(epoch!==routeEpoch)return;
  const output=outputSettings.output,sink=output==='default'||output==='cast'?'':output;
  const canSelect=typeof mixer.ctx.setSinkId==='function';
  const activate=text=>{
   routeOK=true;refreshGains();
   if(mixer.ctx.state!=='running')mixer.ctx.resume().catch(()=>{});
   outputStatus(text);
  };
  try{
   if(canSelect){if(mixer.ctx.sinkId!==sink)await mixer.ctx.setSinkId(sink);}
   else if(sink)throw new Error('Web Audio не поддерживает выбор устройства в этом Chromium');
   if(epoch!==routeEpoch)return;
   activate(output==='cast'?'Web: звук вкладки':'Аудиовыход применён');
  }catch(error){
   if(epoch!==routeEpoch)return;
   if(!sink){outputStatus('Звук отключён: '+error.message);return;}
   try{
    if(canSelect&&mixer.ctx.sinkId!=='')await mixer.ctx.setSinkId('');
    if(epoch!==routeEpoch)return;
    activate('Выбранное устройство недоступно. Используется выход по умолчанию.');
   }catch(fallbackError){
    if(epoch===routeEpoch)outputStatus('Звук отключён: '+fallbackError.message);
   }
  }
 });
}
function updateAudioOutput(settings){
 if(!settings||typeof settings.output!=='string')return;
 const changed=!mixer||settings.output!==outputSettings.output;
 outputSettings={output:settings.output,volume:settings.volume??100,muted:!!settings.muted,channels:settings.channels||{}};
 if(changed)routeOutput();else refreshGains();
 [currentAudio,currentMedia,thunderAudio,...ambientDecks].forEach(routeMedia);
}
navigator.mediaDevices?.addEventListener('devicechange',routeOutput);
window.addEventListener('pointerdown',()=>{if(mixer?.ctx.state==='suspended')mixer.ctx.resume().catch(()=>{});});
function playAudio(file, name, trackId) {
  if (!file) return;

  stopAudio(false, false);

  currentAudioURL = mediaURL(file);
  currentAudioName = name || '';
  currentAudioTrackId = trackId ?? null;

  const audio = new Audio(currentAudioURL);
  currentAudio = audio;

  audio.loop = false;
  audio.preload = 'auto';
  const sendTime=()=>{if(currentAudio===audio)channel.postMessage({type:'MUSIC_TIME',screenId,trackId:currentAudioTrackId,position:audio.currentTime,duration:audio.duration});};
  for(const event of ['timeupdate','loadedmetadata','seeked'])audio.addEventListener(event,sendTime);

  audio.addEventListener('playing', () => {
    if (currentAudio !== audio) return;

    reportAudio('AUDIO_PLAYING');

    report(currentAudioName ? '♫ Музыка играет: ' + currentAudioName : '♫ Музыка играет.');
  });

  audio.addEventListener('pause', () => {
    if (currentAudio !== audio) return;
    if (audio.ended) return;

    reportAudio('AUDIO_PAUSED');
  });

  audio.addEventListener('ended', () => {
    if (currentAudio !== audio) return;

    const finishedTrackId = currentAudioTrackId;
    const finishedName = currentAudioName;

    stopAudio(false, false);

    channel.postMessage({
      type: 'AUDIO_ENDED',
      screenId,
      trackId: finishedTrackId
    });

    report(finishedName ? 'Композиция завершена: ' + finishedName : 'Композиция завершена.');
  });

  audio.addEventListener('error', () => {
    if (currentAudio !== audio) return;

    const failedName = currentAudioName;
    const failedTrackId = currentAudioTrackId;

    stopAudio(false, false);

    channel.postMessage({
      type: 'AUDIO_ERROR',
      screenId,
      trackId: failedTrackId,
      text: failedName ? 'Ошибка воспроизведения аудио: ' + failedName : 'Ошибка воспроизведения аудио.'
    });
  });

  routeMedia(audio).then(()=>{
    if(currentAudio!==audio)return;
    if(networkAudioGate&&!networkAudioGate.unlocked){audio.stagebornPending=true;return;}
    return audio.play();
  }).catch(error => {
    if (currentAudio !== audio) return;

    if(networkAudioGate&&error.name==='NotAllowedError'){
      audio.stagebornPending=true;
      if(networkAudioGate.unlocked)networkAudioGate.reset(true);
    }
    reportAudio('AUDIO_BLOCKED');

    report(
      'Браузер заблокировал запуск музыки. ' +
      'Разреши автовоспроизведение звука для Stageborn. ' +
      'После этого нажми «Старт» ещё раз.'
    );
  });
}

/* Пауза */

function pauseAudio() {
  if(currentAudio)currentAudio.stagebornPending=false;
  if (!currentAudio || currentAudio.paused) return;

  currentAudio.pause();
}

/* Продолжение */

function resumeAudio() {
  if (!currentAudio || !currentAudio.paused) return;

  if(networkAudioGate&&!networkAudioGate.unlocked){currentAudio.stagebornPending=true;return;}
  const audio=currentAudio;
  audio.play().catch(error => {
    if(audio!==currentAudio)return;
    if(networkAudioGate&&error.name==='NotAllowedError'){
      audio.stagebornPending=true;
      networkAudioGate.reset(true);
    }
    report(
      'Не удалось продолжить музыку. ' +
      'Проверь разрешение на воспроизведение звука.'
    );
  });
}

/* Очистка визуального содержимого */

