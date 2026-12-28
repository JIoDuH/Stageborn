// Local-only static and animated map presentation. Existing media and audio remain independent.
let battlemapPresentation=null;
let battlemapFrozen=false,battlemapFrozenFrame=null,battlemapThawAnimation=null;
function cancelBattlemapThaw(){
  const animation=battlemapThawAnimation;battlemapThawAnimation=null;
  animation?.cancel();
}
function thawBattlemap(animate=false){
  const frame=battlemapFrozenFrame;
  if(!frame)return true;
  if(!animate||typeof frame.animate!=='function'||!battlemapPresentation||visualSettings.transition==='none'){freezeBattlemap(false);return true;}
  cancelBattlemapThaw();
  const duration=Math.max(500,Math.min(8000,(Number(visualSettings.duration)||3)*1000));
  const animation=frame.animate([{opacity:1},{opacity:0}],{duration,easing:'ease-in-out',fill:'forwards'});
  battlemapThawAnimation=animation;
  return animation.finished.then(()=>{if(battlemapThawAnimation!==animation)return false;battlemapThawAnimation=null;freezeBattlemap(false);return true;},()=>false);
}
function freezeBattlemap(show){
  if(window.stagebornNetwork?.token)return;
  if(!show){cancelBattlemapThaw();battlemapFrozen=false;battlemapFrozenFrame?.remove();battlemapFrozenFrame=null;return true;}
  if(battlemapFrozen){cancelBattlemapThaw();return true;}
  if(!battlemapPresentation||pendingMedia)return false;
  const source=battlemapPresentation.canvas;
  if(!source.width||!source.height)return false;
  const frame=document.createElement('canvas');frame.width=source.width;frame.height=source.height;
  const ctx=frame.getContext('2d');if(!ctx)return false;
  try{ctx.drawImage(source,0,0);}catch{return false;}
  frame.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:9000;pointer-events:none';
  frame.style.filter=source.style.filter||'';
  stage.append(frame);battlemapFrozenFrame=frame;battlemapFrozen=true;return true;
}
function stopBattlemapToolAnimation(p){if(p.toolFrame!=null){cancelAnimationFrame(p.toolFrame);p.toolFrame=null;}}
function animateBattlemapTool(p){
  stopBattlemapToolAnimation(p);
  if(!globalThis.stagebornBattlemapTools.pointerAnimating(p.tool)||typeof requestAnimationFrame!=='function')return;
  const tick=()=>{p.toolFrame=null;if(battlemapPresentation!==p||p.tool?.kind!=='pointer')return;try{p.redraw();}catch{return;}if(globalThis.stagebornBattlemapTools.pointerAnimating(p.tool))p.toolFrame=requestAnimationFrame(tick);};
  p.toolFrame=requestAnimationFrame(tick);
}
let battlemapPendingPointerSound=null,battlemapAudioUnlockButton=null;
function requestBattlemapAudioUnlock(sound){
  battlemapPendingPointerSound=sound;
  if(battlemapAudioUnlockButton?.isConnected)return;
  const button=document.createElement('button');button.id='battlemapAudioUnlock';button.type='button';
  button.textContent=window.stagebornUI?.t?.('Включить звук указателя')||'Включить звук указателя';
  button.setAttribute('aria-label',button.textContent);
  button.addEventListener('click',async()=>{
    const m=ensureMixer();if(!routeEpoch)routeOutput();
    const resume=m.ctx.state==='running'?Promise.resolve():m.ctx.resume();
    try{await routing;await resume;}catch(error){console.warn('Battlemap audio unlock failed',error);}
    if(m.ctx.state!=='running')return;
    const pending=battlemapPendingPointerSound;battlemapPendingPointerSound=null;button.remove();battlemapAudioUnlockButton=null;
    if(pending)window.stagebornBattlemapPointerSound?.play(m.ctx,m.channels.effects,pending);
  });
  document.body.append(button);battlemapAudioUnlockButton=button;
}
function playBattlemapPointerSound(sound){
  try{
    const m=ensureMixer();if(!routeEpoch)routeOutput();
    const start=async()=>{
      try{
        if(m.ctx.state!=='running'){const resume=m.ctx.resume();await Promise.race([resume,new Promise(resolve=>setTimeout(resolve,180))]);}
        if(m.ctx.state!=='running'){requestBattlemapAudioUnlock(sound);return false;}
        return window.stagebornBattlemapPointerSound?.play(m.ctx,m.channels.effects,sound)===true;
      }catch(error){console.warn('Battlemap pointer sound unavailable',error);requestBattlemapAudioUnlock(sound);return false;}
    };
    routing.then(start,start);
  }catch(error){console.warn('Battlemap pointer sound unavailable',error);requestBattlemapAudioUnlock(sound);}
}
const battlemapPointerSoundGate=window.stagebornBattlemapPointerSound?.createGate(playBattlemapPointerSound);
function setBattlemapTool(id,tool){
  const p=battlemapPresentation;if(window.stagebornNetwork?.token||!p||pendingMedia||p.doc.id!==id)return;
  const previous=p.tool;
  try{p.tool=globalThis.stagebornBattlemapTools.normalize(tool,p.doc);p.redraw();animateBattlemapTool(p);}
  catch{p.tool=previous;try{p.redraw();}catch{}}
}
function cleanupBattlemap(...actions){
  for(const action of actions){try{action();}catch(error){console.error('Battlemap cleanup failed',error);}}
}
function releaseBattlemapLayers(images){
  for(const bitmap of images.values()){try{bitmap.close();}catch(error){console.error('Battlemap bitmap cleanup failed',error);}}
  images.clear();
}
function disposeBattlemap(){
  if(!battlemapPresentation)return;
  const p=battlemapPresentation;battlemapPresentation=null;
  cleanupBattlemap(()=>p.observer?.disconnect(),()=>{if(p.fogFrame!=null)cancelAnimationFrame(p.fogFrame);},()=>stopBattlemapToolAnimation(p),()=>p.stopVideo?.(),()=>releaseBattlemapLayers(p.layerImages));
}
function battlemapAllowed(doc){
  return !window.stagebornNetwork?.token &&
    globalThis.stagebornBattlemapDocument.validateMapDocument(doc).valid;
}
async function openBattlemap(file,doc,layerFiles=[],kind='image',sceneSignal=null){
  if(!globalThis.stagebornBattlemapAssets.available(file)||!battlemapAllowed(doc)||!['image','video'].includes(kind))return;
  const snapshot=globalThis.stagebornBattlemapDocument.normalizeMapDocument(doc);
  if(!Array.isArray(layerFiles)||layerFiles.length!==snapshot.layers.length)return;
  const assets=new Map();
  for(const item of layerFiles){if(!item||!globalThis.stagebornBattlemapAssets.available(item.file)||assets.has(item.id)||!snapshot.layers.some(l=>l.id===item.id))return;assets.set(item.id,item.file);}
  const layerImages=new Map();
  if(!sceneSignal)cancelTransition();
  const token=visualGeneration;
  const valid=()=>sceneSignal?!sceneSignal.aborted:token===visualGeneration;
  const pending=prepareMedia(file,kind,'',!!sceneSignal);
  const abort=new AbortController();
  pending.cancelAssets=()=>abort.abort();
  if(kind==='video')pending.el.muted=true;
  const abortPreparation=()=>{abort.abort();pending.abort?.();};
  if(sceneSignal)sceneSignal.addEventListener('abort',abortPreparation,{once:true});
  else pendingMedia=pending;
  const discard=()=>{releaseBattlemapLayers(layerImages);if(sceneSignal)disposeMedia(pending.el,pending.url);else if(valid())cancelTransition();};
  try{await pending.ready;
    for(const [id,blob] of assets){
      if(!valid())break;
      const bitmap=await globalThis.stagebornBattlemapAssets.bitmap(blob,undefined,undefined,abort.signal);
      if(!valid()){bitmap.close();break;}
      try{globalThis.stagebornBattlemapAssets.checkBudget(layerImages.values(),bitmap);}catch(error){bitmap.close();throw error;}
      layerImages.set(id,bitmap);
    }
  }catch{discard();return;}finally{sceneSignal?.removeEventListener('abort',abortPreparation);}
  if(!valid()){discard();return;}
  const canvas=document.createElement('canvas');
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const ctx=canvas.getContext('2d');
  if(!ctx){discard();return;}
  const image=pending.el;
  const mask=document.createElement('canvas');
  const transitionMask=document.createElement('canvas');
  const presentation={doc:snapshot,observer:null,redraw:null,layerImages,canvas,tool:null};
  if(kind==='video')presentation.video=image;
  if(kind==='video')presentation.stopVideo=()=>cleanupBattlemap(()=>stopFrames?.(),()=>image.pause(),()=>image.removeAttribute('src'),()=>image.load());
  let stopFrames=null;
  presentation.redraw=()=>{
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!width||!height)throw Error('display has no drawable area');
    const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(16777216/(width*height)));
    const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    globalThis.stagebornBattlemapPainter.paint(ctx,image,presentation.doc,{width,height},{mask,layerImages,tool:presentation.tool,fogTransition:presentation.fogTransition,transitionMask,language:window.stagebornUI?.language||'en'});
  };
  try{presentation.redraw();}catch{discard();return;}
  const commit=()=>{
  disposeBattlemap();
  pendingMedia=null;
  commitMedia({el:canvas,url:pending.url},'battlemap',snapshot.name);
  battlemapPresentation=presentation;
  let failed=false;
  const redrawSafely=()=>{
    if(battlemapPresentation!==presentation||!stage.clientWidth||!stage.clientHeight)return;
    try{presentation.redraw();failed=false;}
    catch(error){if(!failed){failed=true;console.error('Battlemap rendering failed',error);report('Ошибка отрисовки карты.');}}
  };
  presentation.observer=new ResizeObserver(redrawSafely);
  presentation.observer.observe(stage);
  if(kind==='video'){
    stopFrames=globalThis.stagebornBattlemapVideo.watch(image,redrawSafely);
    const play=image.play();
    if(sceneSignal)return play;
    play.catch(()=>{if(battlemapPresentation===presentation)report('Не удалось запустить видео');});
  }
  };
  if(sceneSignal)return {el:canvas,commit,dispose(){discard();canvas.remove();}};
  if(typeof animateVisual!=='function'||typeof visualSettings==='undefined'||visualSettings.transition==='none'||battlemapFrozen){commit();return true;}
  return new Promise(resolve=>{
    const cancel=pending.cancelAssets;
    pending.cancelAssets=()=>{cancel?.();releaseBattlemapLayers(layerImages);canvas.remove();resolve(false);};
    try{animateVisual(visualSettings.transition,token,canvas,()=>{commit();resolve(true);},'none',visualSettings.duration);}
    catch{cancelTransition();resolve(false);}
  });
}
function updateBattlemap(doc){
  const p=battlemapPresentation;
  if(!p||pendingMedia||!battlemapAllowed(doc)||doc.id!==p.doc.id||
    doc.map.assetId!==p.doc.map.assetId||doc.map.width!==p.doc.map.width||doc.map.height!==p.doc.map.height)return;
  if(doc.layers.length!==p.doc.layers.length||doc.layers.some(l=>!p.doc.layers.some(old=>old.id===l.id&&old.assetId===l.assetId)))return;
  const previous=p.doc,tool=p.tool;
  const previousTransition=p.fogTransition;
  p.doc=globalThis.stagebornBattlemapDocument.normalizeMapDocument(doc);
  // Tool coordinates belong to the map, not its camera or fog state.
  // Keep the current tool and animation when updating the same map.
  const fog=globalThis.stagebornBattlemapFog;
  const kind=fog?fog.transitionKind(previous.fog,p.doc.fog):'replace';
  try{
  if(kind!=='unchanged'){
    if(p.fogFrame!=null){cancelAnimationFrame(p.fogFrame);p.fogFrame=null;}
    p.fogTransition=null;
    if(fog&&typeof requestAnimationFrame==='function'){
      const start=performance.now();
      const from=fog.blendStates(previousTransition,previous.fog);
      p.fogTransition={from,progress:0};
      const tick=now=>{
        p.fogFrame=null;if(battlemapPresentation!==p)return;
        const progress=fog.transitionProgress(now-start);
        p.fogTransition=progress===1?null:{from,progress};
        try{p.redraw();}catch(error){p.fogTransition=null;try{p.redraw();}catch{}console.error('Fog transition failed',error);report('Ошибка отрисовки карты.');return;}
        if(progress<1)p.fogFrame=requestAnimationFrame(tick);
      };
      p.fogFrame=requestAnimationFrame(tick);
    }
  }
  p.redraw();return true;
  }catch{cleanupBattlemap(()=>{if(p.fogFrame!=null)cancelAnimationFrame(p.fogFrame);});p.fogFrame=null;p.fogTransition=null;p.doc=previous;p.tool=tool;try{p.redraw();animateBattlemapTool(p);}catch{}return false;}
}

let battlemapRuler=null;
function showBattlemapRuler(show){
  if(window.stagebornNetwork?.token||show&&battlemapFrozen)return;
  if(!show){battlemapRuler?.remove();battlemapRuler=null;return;}
  if(battlemapRuler)return;
  if(stage.clientWidth<420)return;
  const ruler=document.createElement('div');
  ruler.style.cssText='position:fixed;inset:0;z-index:10000;background:#000e;display:grid;place-content:center;justify-items:center;gap:24px;color:white;pointer-events:none;font:20px system-ui';
  const line=document.createElement('div');
  line.style.cssText='width:400px;height:24px;border:2px solid white;border-top:0;box-sizing:border-box;background:linear-gradient(white,white) center bottom/100% 2px no-repeat';
  const label=document.createElement('div');label.textContent='400 CSS px';
  ruler.append(line,label);document.body.append(ruler);battlemapRuler=ruler;
}
