/*
Copyright (c) 2026 JIoDuH
SPDX-License-Identifier: AGPL-3.0-only
Distributed under GNU AGPL version 3 only, without warranty. See LICENSE.
*/
window.createLocalAudio = function(emit) { const screenId='controller'; const channel={postMessage: data=>queueMicrotask(()=>emit(data))}; let currentMedia=null;
let currentAudio = null;
let currentAudioURL = null;
let currentAudioName = '';
let currentAudioTrackId = null;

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
    const old=currentAudio;currentAudio=null;old.pause();
    detachMedia(old);
    old.removeAttribute('src');
    old.load();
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
 ctx.addEventListener('statechange',()=>{if(ctx.state==='running')outputStatus(routeOK?'Микшер активен':'Ожидание аудиовыхода');});
 return mixer;
}
function refreshGains(){
 if(!mixer)return;
 for(const name of buses){const c=outputSettings.channels?.[name]||{};smoothGain(mixer.channels[name],c.muted?0:clampVolume(c.volume??100));}
 smoothGain(mixer.master,routeOK&&!outputSettings.muted?clampVolume(outputSettings.volume):0);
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
 try{
 if(typeof mixer.ctx.setSinkId==='function'){if(mixer.ctx.sinkId!==sink)await mixer.ctx.setSinkId(sink);}
 else if(sink)throw new Error('Web Audio не поддерживает выбор устройства в этом Chromium');
 if(epoch!==routeEpoch)return;
 routeOK=true;refreshGains();outputStatus(output==='cast'?'Web: звук вкладки':'Аудиовыход применён');
 }catch(e){if(epoch===routeEpoch)outputStatus('Звук отключён: '+e.message);}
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

  currentAudioURL = (file.url || URL.createObjectURL(file));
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

  routeMedia(audio).then(()=>{if(currentAudio===audio)return audio.play();}).catch(() => {
    if (currentAudio !== audio) return;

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
  if (!currentAudio || currentAudio.paused) return;

  currentAudio.pause();
}

/* Продолжение */

function resumeAudio() {
  if (!currentAudio || !currentAudio.paused) return;

  currentAudio.play().catch(() => {
    report(
      'Не удалось продолжить музыку. ' +
      'Проверь разрешение на воспроизведение звука.'
    );
  });
}

let visualSettings={transition:'fade',duration:3,brightness:100,contrast:100,saturation:100,atmosphere:'none',atmosphereIntensity:50,atmosphereSpeed:100,atmosphereSound:false,atmosphereVolume:40};
let visualGeneration=0;
let transitionLayer=null;
let pendingMedia=null;
// Независимый атмосферный слой. Не перехватывает контекстное меню Chromecast.
let atmosphereCanvas=null, atmosphereRAF=0, atmosphereMode='none', particles=[], lastAtmosphere=0, stormNext=0, flash=0;
let thunderAudio=null, ambientAudio=null, thunderTimer=0;
function atmosphereStatus(text){channel.postMessage({type:'ATMOSPHERE_STATUS',screenId,text});}
let ambientDecks=[], ambientGains=new WeakMap(), ambientTick=0, ambientEpoch=0, ambientLast=-1, ambientFade=null, ambientBusy=false;
function gain(a,g){ambientGains.set(a,g);mediaGain(a);}
async function startAtmosphereAudio(audio){
 if(!audio||!visualSettings.atmosphereSound)return false;
 try{await routeMedia(audio);if(!visualSettings.atmosphereSound||(!ambientDecks.includes(audio)&&audio!==thunderAudio))return false;await audio.play();atmosphereStatus(audio.muted?'Атмосфера: звук отключён':'Атмосфера воспроизводится');return true;}
 catch(e){atmosphereStatus('Ошибка звука: '+e.message);return false;}
}
function prepareDeck(a){let k;do{k=Math.floor(Math.random()*3);}while(k===ambientLast);ambientLast=k;a.src=`assets/audio/${atmosphereMode}-${k}.ogg`;a.load();}
function stopAmbient(){ambientEpoch++;clearInterval(ambientTick);ambientTick=0;ambientFade=null;ambientBusy=false;for(const a of ambientDecks){a.pause();detachMedia(a);a.removeAttribute('src');a.load();}ambientDecks=[];ambientAudio=null;ambientLast=-1;}
function syncAmbient(){
 if(!visualSettings.atmosphereSound||atmosphereMode==='none'){stopAmbient();thunderAudio?.pause();clearTimeout(thunderTimer);atmosphereStatus('Звуки атмосферы отключены');return;}
 if(!ambientDecks.length){ambientDecks=[new Audio(),new Audio()];for(const a of ambientDecks){a.preload='auto';a.addEventListener('error',()=>{if(ambientDecks.includes(a))atmosphereStatus('Ошибка загрузки: '+a.src);});}ambientAudio=ambientDecks[0];gain(ambientAudio,1);gain(ambientDecks[1],0);prepareDeck(ambientAudio);prepareDeck(ambientDecks[1]);startAtmosphereAudio(ambientAudio);ambientTick=setInterval(tickAmbient,40);}
 else {ambientDecks.forEach(routeMedia);if(ambientAudio.paused&&!ambientBusy&&!ambientFade)startAtmosphereAudio(ambientAudio);}routeMedia(thunderAudio);
}
async function tickAmbient(){
 if(!ambientAudio||ambientBusy)return;
 if(ambientFade){const {from,to,start}=ambientFade;const f=Math.min(1,(performance.now()-start)/4000);gain(from,Math.cos(f*Math.PI/2));gain(to,Math.sin(f*Math.PI/2));if(f>=1){from.pause();gain(from,0);ambientAudio=to;ambientFade=null;prepareDeck(from);}return;}
 const from=ambientAudio;if(!Number.isFinite(from.duration)||from.duration-from.currentTime>4.3||from.paused&&!from.ended)return;
 const to=ambientDecks.find(a=>a!==from);const epoch=ambientEpoch;ambientBusy=true;gain(to,0);const ok=await startAtmosphereAudio(to);if(epoch!==ambientEpoch)return;ambientBusy=false;if(ok)ambientFade={from,to,start:performance.now()};
}
function playThunder(){if(!thunderAudio||atmosphereMode!=='storm'||!visualSettings.atmosphereSound)return;const audio=thunderAudio;audio.pause();audio.src=`assets/audio/thunder-${Math.floor(Math.random()*3)}.ogg`;startAtmosphereAudio(audio);}
window.addEventListener('pointerdown',()=>{if(ambientAudio?.paused&&visualSettings.atmosphereSound)startAtmosphereAudio(ambientAudio);});
function stopAtmosphere(){clearTimeout(thunderTimer);thunderTimer=0;stopAmbient();if(thunderAudio){thunderAudio.pause();detachMedia(thunderAudio);thunderAudio.removeAttribute('src');thunderAudio.load();thunderAudio=null;}cancelAnimationFrame(atmosphereRAF);atmosphereRAF=0;atmosphereCanvas?.remove();atmosphereCanvas=null;particles=[];atmosphereMode='none';}
function syncAtmosphere(){const mode=visualSettings.atmosphere;if(mode==='none'||!visualSettings.atmosphereSound){stopAtmosphere();return;}if(mode!==atmosphereMode){stopAtmosphere();atmosphereMode=mode;}syncAmbient();if(mode==='storm'&&!thunderTimer){thunderAudio=new Audio();const tick=()=>{playThunder();thunderTimer=setTimeout(tick,25000+Math.random()*25000);};thunderTimer=setTimeout(tick,25000+Math.random()*25000);}}
return data=>{switch(data.type){case 'SET_VISUAL':visualSettings={...visualSettings,...data.settings};syncAtmosphere();break;case 'TEST_ATMOSPHERE':syncAtmosphere();break;
    case 'SET_AUDIO_OUTPUT':
      updateAudioOutput(data.settings);
      break;

    case 'PLAY_EFFECT': {
      if([...effectPlayers].some(a=>a.effectId===data.effectId))break;
      const url=data.file.url || URL.createObjectURL(data.file),a=new Audio(url);a.effectId=data.effectId;a.effectVolume=clampVolume(data.volume);a.loop=!!data.loop;effectPlayers.add(a);
      const status=playing=>channel.postMessage({type:'EFFECT_STATUS',screenId,effectId:a.effectId,playing});
      const cleanup=()=>{if(!effectPlayers.delete(a))return;a.pause();detachMedia(a);a.removeAttribute('src');a.load();if(!data.file.url)URL.revokeObjectURL(url);status(false);};a.effectCleanup=cleanup;a.addEventListener('ended',cleanup,{once:true});a.addEventListener('error',cleanup,{once:true});status(true);routeMedia(a).then(()=>{if(effectPlayers.has(a))a.play().catch(cleanup);});break;
    }
    case 'STOP_EFFECT': for(const a of [...effectPlayers])if(a.effectId===data.effectId)a.effectCleanup();break;
    case 'STOP_EFFECTS': for(const a of [...effectPlayers])a.effectCleanup();break;
    case 'SEEK_AUDIO': if(currentAudio&&currentAudioTrackId===data.trackId&&Number.isFinite(currentAudio.duration))currentAudio.currentTime=Math.max(0,Math.min(currentAudio.duration,Number(data.position)||0));break;
    case 'PLAY_AUDIO':
      playAudio(data.file, data.name, data.trackId);
      break;

    case 'PAUSE_AUDIO':
      pauseAudio();
      break;

    case 'RESUME_AUDIO':
      resumeAudio();
      break;

    case 'STOP_AUDIO':
      stopAudio(true);
      break;

}};};
