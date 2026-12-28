function disposeMedia(el,url){
  if(el?.tagName==='VIDEO'){el.pause();detachMedia(el);el.removeAttribute('src');el.load();}
  el?.remove();if(url)URL.revokeObjectURL(url);
}
let cancelSceneTransition=null;
function cancelTransition(){
  const cancel=cancelSceneTransition;cancelSceneTransition=null;cancel?.();
  visualGeneration++;
  if(fadeComposition){if(hint.parentNode===fadeComposition)stage.insertBefore(hint,stage.firstChild);fadeComposition.remove();fadeComposition=null;}
  hint.style.opacity=initialVisual?'0':'1';hint.style.zIndex='';if(currentMedia&&hint.parentNode===stage)hint.remove();
  transitionLayer?.remove();transitionLayer=null;
  if(pendingMedia){const p=pendingMedia;pendingMedia=null;p.cancelAssets?.();p.abort?.();disposeMedia(p.el,p.url);}
}
function filterMedia(el){if(el)el.style.filter=`brightness(${visualSettings.brightness}%) contrast(${visualSettings.contrast}%) saturate(${visualSettings.saturation}%)`;}
function applyVisual(){filterMedia(currentMedia);filterMedia(pendingMedia?.el);}
function prepareMedia(file,kind,name,hold=false){
  const el=document.createElement(kind==='image'?'img':'video');
  const url=mediaURL(file);
  const p={el,url,abort:null};
  p.ready=new Promise((resolve,reject)=>{
    let timer;
    const done=(error)=>{clearTimeout(timer);el.removeEventListener('error',fail);el.removeEventListener('loadeddata',loaded);p.abort=null;error?reject(error):resolve();};
    const fail=()=>done(new Error('Не удалось загрузить медиафайл'+(el.error?' (код '+el.error.code+': '+el.error.message+')':'')));
    const loaded=()=>done();
    p.abort=()=>done(new Error('Отменено'));
    timer=setTimeout(fail,30000);
    el.addEventListener('error',fail,{once:true});
    if(kind==='video'){
      el.controls=false;el.disablePictureInPicture=true;el.disableRemotePlayback=true;el.addEventListener("contextmenu",e=>e.preventDefault());el.autoplay=false;el.playsInline=true;el.loop=true;el.preload='auto';if(window.stagebornNetwork?.token)el.muted=true;
      el.addEventListener('loadeddata',loaded,{once:true});el.src=url;el.load();if(window.stagebornNetwork?.token&&!hold)el.play().catch(()=>{});
      if(el.readyState>=2)loaded();
    }else{el.alt=name||'';el.src=url;el.decode().then(loaded,fail);}
  });
  return p;
}
function commitMedia(p,kind,name,strict=false){
  if(kind!=='battlemap')freezeBattlemap(false);
  disposeBattlemap();
  const old=currentMedia,oldURL=currentURL;
  initialVisual=false;currentMedia=p.el;currentURL=p.url;pendingMedia=null;
  p.el.style.opacity='';p.el.style.zIndex='';
  if(p.el.parentNode!==stage)stage.insertBefore(p.el,stage.firstChild);
  if(old)disposeMedia(old,oldURL);
  hint.remove();
  if(imageFrame.parentNode!==stage)stage.append(imageFrame);
  if(cv.parentNode!==stage)stage.append(cv);
  applyVisual();applyFrame();syncAtmosphere();
  if(kind==='video'){
    const el=p.el;
    el.addEventListener('error',()=>{if(currentMedia===el)report('Ошибка воспроизведения видео');});
    el.addEventListener('playing',()=>{if(currentMedia===el)report(name ? 'Воспроизведение: '+name : 'Воспроизводится видео.');});
    el.addEventListener('pause',()=>{if(currentMedia===el)report('Видео на паузе');});
    return routeMedia(el).then(()=>{if(currentMedia===el)return el.play();}).catch(error=>{if(strict)throw error;if(currentMedia!==el)return;el.muted=true;el.play().catch(()=>report('Нажмите на экран для запуска видео'));report('Видео: автоматический запуск со звуком заблокирован');});
  }else report(name ? 'Изображение открыто: '+name : 'Изображение открыто.');
}
async function transitionFile(file,kind,name,profile){
  if(!file||!['image','video'].includes(kind))return;
  cancelTransition();const token=visualGeneration;
  const nextSettings=profile?{...visualSettings,...profile.visualSettings}:visualSettings;const nextFrame=profile?.frameId||frameTheme;
  const mode=nextSettings.transition;
  const p=prepareMedia(file,kind,name);pendingMedia=p;
  try{await p.ready;}catch(e){if(token===visualGeneration){cancelTransition();report(e.message);}return;}
  if(token!==visualGeneration)return;
  p.el.style.filter=`brightness(${nextSettings.brightness}%) contrast(${nextSettings.contrast}%) saturate(${nextSettings.saturation}%)`;
  await preloadFrame(nextFrame);if(token!==visualGeneration)return;
  const commit=()=>{visualSettings=nextSettings;frameTheme=nextFrame;commitMedia(p,kind,name);};
  if(mode==='none'){commit();return;}
  animateVisual(mode,token,p.el,commit,nextFrame,nextSettings.duration);
}
function commitPlaceholder(){
  freezeBattlemap(false);disposeBattlemap();const old=currentMedia,oldURL=currentURL;stopAtmosphere();currentMedia=null;currentURL=null;if(old)disposeMedia(old,oldURL);++seq;img=null;cv.style.display='none';imageFrame.style.display='none';initialVisual=false;hint.style.opacity='1';hint.style.zIndex='';if(hint.parentNode!==stage)stage.insertBefore(hint,stage.firstChild);report('Экран очищен. Музыка продолжает играть.');
}
function transitionPlaceholder(){
  cancelTransition();const token=visualGeneration;const mode=visualSettings.transition;
  if(mode==='none'){clearScreen(true);return;}
  const commit=commitPlaceholder;
  if(!currentMedia&&!initialVisual){commit();return;}
  animateVisual(mode,token,hint,commit);
}
/* Mist is the only transition that needs animated cloud particles. */
function createTransitionClouds(mode, random = Math.random) {
  if (mode === 'shadow' || mode === 'radiance' || mode === 'sunblind') return [];
  return Array.from({length:32},()=>({
    x:random()*600-60,
    y:random()*350-40,
    r:65+random()*100,
    v:10+random()*40
  }));
}

function animateVisual(mode,token,incoming,commit,incomingFrame=frameTheme,seconds=visualSettings.duration,onComplete=()=>{}){
  const duration=Math.max(500,Number(seconds)*1000||3000);
  const start=performance.now();let swapped=false;
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  if(mode==='fade'){
    const group=document.createElement('div');group.className='fade-composition';fadeComposition=group;group.style.opacity='0';
    // Keep the old composition intact until the incoming one is fully visible.
    incoming.style.opacity='1';
    group.append(incoming);stage.append(group);
    if(incoming!==hint){
      if(incomingFrame==='original'){const f=imageFrame.cloneNode(true);f.style.display='block';group.append(f);}
      else if(loadedFrames.has(incomingFrame)){const f=document.createElement('canvas');f.className='artistic-frame';f.style.display='block';group.append(f);paintFrame(f,loadedFrames.get(incomingFrame));}
    }
    function fade(now){if(token!==visualGeneration)return;const t=Math.min(1,(now-start)/duration);group.style.opacity=String(smooth(t));if(t<1)requestAnimationFrame(fade);else{stage.insertBefore(incoming,stage.firstChild);commit();group.remove();fadeComposition=null;onComplete();}}
    requestAnimationFrame(fade);return;
  }
  const layer=document.createElement('canvas');transitionLayer=layer;
  layer.width=480;layer.height=270;layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:8;pointer-events:none';stage.append(layer);
  const ctx=layer.getContext('2d');
  if(!ctx){
    layer.remove();
    if(transitionLayer===layer)transitionLayer=null;
    commit();onComplete();
    return;
  }
  const clouds=createTransitionClouds(mode);
  function fill(color,alpha){ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.fillRect(0,0,480,270);ctx.globalAlpha=1;}
  const sunPeak=.5;
  function tick(now){
    if(token!==visualGeneration)return;
    const t=Math.min(1,(now-start)/duration);const a=smooth(t<.5?t*2:(1-t)*2);
    ctx.clearRect(0,0,480,270);
    if(mode==='sunblind'){
      // Свет входит чуть левее центра сверху, под углом вправо.
      const w=layer.width,h=layer.height,cx=w*.30,cy=-h*.06;
      const rising=t<sunPeak;
      const q=rising?Math.max(0,t/sunPeak):1;
      const recovery=rising?1:1-smooth((t-sunPeak)/(1-sunPeak));
      const spread=smooth(q);
      const radius=h*(.12+spread*2.3);
      const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,radius);
      glow.addColorStop(0,'rgba(255,255,255,1)');
      glow.addColorStop(.22,'rgba(255,255,250,.98)');
      glow.addColorStop(.55,'rgba(255,249,228,.58)');
      glow.addColorStop(1,'rgba(255,249,228,0)');
      ctx.globalAlpha=recovery*Math.min(1,q*5);
      ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      // Мягкий расходящийся луч, без резких границ.
      ctx.save();ctx.translate(cx,cy);ctx.rotate(-32*Math.PI/180);ctx.scale(.19+spread*.40,2.65);
      const beam=ctx.createRadialGradient(0,0,0,0,0,h*(.22+spread));
      beam.addColorStop(0,'rgba(255,255,255,.95)');
      beam.addColorStop(.35,'rgba(255,252,238,.65)');
      beam.addColorStop(1,'rgba(255,252,238,0)');
      ctx.fillStyle=beam;ctx.fillRect(-w*2,-h,w*4,h*3);ctx.restore();
      ctx.globalAlpha=1;
      // Полная белая засветка достигается только на пике перехода.
      fill('#fff',rising?smooth((q-.35)/.65):recovery);
    }else if(mode==='shadow'||mode==='radiance')fill(mode==='shadow'?'#000':'#fff1cf',a);
    else{
      fill('#c4c7cd',a);
      for(const c of clouds){const x=((c.x+t*c.v+180)%780)-180;const g=ctx.createRadialGradient(x,c.y,0,x,c.y,c.r);g.addColorStop(0,`rgba(220,225,230,${a*.65})`);g.addColorStop(1,'rgba(220,225,230,0)');ctx.fillStyle=g;ctx.fillRect(x-c.r,c.y-c.r,c.r*2,c.r*2);}
    }
    const midpoint=.5;
    if(t>=midpoint&&!swapped){
      // Гарантируем непрозрачный кадр в момент смены даже при пропуске кадров.
      fill(mode==='shadow'?'#000':mode==='sunblind'?'#fff':mode==='radiance'?'#fff1cf':'#c4c7cd',1);
      swapped=true;commit();
    }
    if(t<1||!swapped)requestAnimationFrame(tick);else{layer.remove();if(transitionLayer===layer)transitionLayer=null;onComplete();}
  }
  requestAnimationFrame(tick);
}

/* Управление видео */



// Prepare independently of the live presentation. A scene starts its configured
// transition at the shared deadline, never while its assets are loading.
async function prepareSceneCue(data,signal){
  const scene=data.scene||{},kind=scene.kind;
  let pending=null,committed=false;
  const dispose=()=>{
    if(!pending||committed)return;
    const p=pending;pending=null;
    if(kind==='map')p.dispose();
    else{p.abort?.();disposeMedia(p.el,p.url);}
  };
  signal.addEventListener('abort',dispose,{once:true});
  try{
    if(kind==='map'){
      if(window.stagebornNetwork?.token||!scene.map)throw Error('invalid map cue');
      pending=await openBattlemap(data.file,scene.map.document,scene.map.layerFiles,scene.map.kind,signal);
      if(!pending)throw Error('map not ready');
    }else if(kind==='image'||kind==='video'){
      if(!data.file)throw Error('missing visual');
      pending=prepareMedia(data.file,kind,data.file.name,true);
      await pending.ready;
      if(signal.aborted)throw Error('cancelled');
      if(kind==='video'){await routeMedia(pending.el);if(!routeOK||mixer?.ctx.state!=='running')throw Error('audio not ready');}
    }else if(kind!=='clear')throw Error('invalid scene cue');
    const frame=scene.frameId||'original';
    await preloadFrame(frame);
    if(signal.aborted)throw Error('cancelled');
    return {dispose,commit(){
      if(signal.aborted)return Promise.reject(Error('cancelled'));
      cancelTransition();
      const token=visualGeneration,settings={...visualSettings,...scene.settings};
      const incoming=kind==='clear'?hint:pending.el;
      // A frozen map is still the old composition; place it beneath the
      // transition overlay rather than exposing the editor's live changes.
      if(battlemapFrozenFrame)battlemapFrozenFrame.style.zIndex='6';
      if(kind!=='clear')incoming.style.filter=`brightness(${settings.brightness}%) contrast(${settings.contrast}%) saturate(${settings.saturation}%)`;
      return new Promise((resolve,reject)=>{
        let playback;
        const cleanup=()=>{signal.removeEventListener('abort',abort);cancelSceneTransition=null;};
        const cancel=()=>{signal.removeEventListener('abort',abort);if(battlemapFrozenFrame)battlemapFrozenFrame.style.zIndex='9000';dispose();reject(Error('cancelled'));};
        const abort=()=>{if(token===visualGeneration)cancelTransition();};
        cancelSceneTransition=cancel;
        signal.addEventListener('abort',abort,{once:true});
        const swap=()=>{
          try{
            if(currentMedia!==incoming){freezeBattlemap(false);showBattlemapRuler(false);}
            visualSettings=settings;frameTheme=frame;
            committed=true;
            const result=kind==='clear'?commitPlaceholder():kind==='map'?pending.commit():commitMedia(pending,kind,data.file.name,true);
            playback=Promise.resolve(result).then(()=>null,error=>error);
          }catch(error){playback=Promise.resolve(error);}
        };
        const done=()=>{
          Promise.resolve(playback).then(error=>{
            if(token!==visualGeneration)return;
            cleanup();if(error)reject(error);else resolve();
          });
        };
        try{
          if(settings.transition==='none'||(kind==='clear'&&!currentMedia&&!initialVisual)){swap();done();}
          else animateVisual(settings.transition,token,incoming,swap,kind==='map'||kind==='clear'?'none':frame,settings.duration,done);
        }catch(error){cancelTransition();reject(error);}
      });
    }};
  }catch(error){dispose();throw error;}
}
