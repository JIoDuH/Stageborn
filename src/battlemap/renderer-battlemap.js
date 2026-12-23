// Local-only static and animated map presentation. Existing media and audio remain independent.
let battlemapPresentation=null;
let battlemapFrozen=false,battlemapFrozenFrame=null;
function freezeBattlemap(show){
  if(window.stagebornNetwork?.token)return;
  if(!show){battlemapFrozen=false;battlemapFrozenFrame?.remove();battlemapFrozenFrame=null;return true;}
  if(battlemapFrozen)return true;
  if(!battlemapPresentation||pendingMedia)return false;
  const source=battlemapPresentation.canvas;
  if(!source.width||!source.height)return false;
  const frame=document.createElement('canvas');frame.width=source.width;frame.height=source.height;
  const ctx=frame.getContext('2d');if(!ctx)return false;
  try{ctx.drawImage(source,0,0);}catch{return false;}
  frame.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:9000;pointer-events:none';
  stage.append(frame);battlemapFrozenFrame=frame;battlemapFrozen=true;return true;
}
function setBattlemapTool(id,tool){
  const p=battlemapPresentation;if(window.stagebornNetwork?.token||!p||pendingMedia||p.doc.id!==id)return;
  try{p.tool=globalThis.stagebornBattlemapTools.normalize(tool,p.doc);p.redraw();}catch{}
}
function disposeBattlemap(){
  if(!battlemapPresentation)return;
  const p=battlemapPresentation;battlemapPresentation=null;
  p.observer?.disconnect();
  if(p.fogFrame!=null)cancelAnimationFrame(p.fogFrame);
  p.stopVideo?.();
  for(const bitmap of p.layerImages.values())bitmap.close();
  p.layerImages.clear();
}
function battlemapAllowed(doc){
  return !window.stagebornNetwork?.token &&
    globalThis.stagebornBattlemapDocument.validateMapDocument(doc).valid;
}
async function openBattlemap(file,doc,layerFiles=[],kind='image'){
  if(!globalThis.stagebornBattlemapAssets.available(file)||!battlemapAllowed(doc)||!['image','video'].includes(kind))return;
  const snapshot=globalThis.stagebornBattlemapDocument.normalizeMapDocument(doc);
  if(!Array.isArray(layerFiles)||layerFiles.length!==snapshot.layers.length)return;
  const assets=new Map();
  for(const item of layerFiles){if(!item||!globalThis.stagebornBattlemapAssets.available(item.file)||assets.has(item.id)||!snapshot.layers.some(l=>l.id===item.id))return;assets.set(item.id,item.file);}
  const layerImages=new Map();
  cancelTransition();
  const token=visualGeneration;
  const pending=prepareMedia(file,kind,'');
  const abort=new AbortController();
  pending.cancelAssets=()=>abort.abort();
  if(kind==='video')pending.el.muted=true;
  pendingMedia=pending;
  try{await pending.ready;
    for(const [id,blob] of assets){
      if(token!==visualGeneration)break;
      const bitmap=await globalThis.stagebornBattlemapAssets.bitmap(blob,undefined,undefined,abort.signal);
      if(token!==visualGeneration){bitmap.close();break;}
      try{globalThis.stagebornBattlemapAssets.checkBudget(layerImages.values(),bitmap);}catch(error){bitmap.close();throw error;}
      layerImages.set(id,bitmap);
    }
  }catch{for(const bitmap of layerImages.values())bitmap.close();
    if(token===visualGeneration)cancelTransition();
    return;
  }
  if(token!==visualGeneration){for(const bitmap of layerImages.values())bitmap.close();return;}
  const canvas=document.createElement('canvas');
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const ctx=canvas.getContext('2d');
  if(!ctx){for(const bitmap of layerImages.values())bitmap.close();cancelTransition();return;}
  const image=pending.el;
  const mask=document.createElement('canvas');
  const presentation={doc:snapshot,observer:null,redraw:null,layerImages,canvas,tool:null};
  if(kind==='video')presentation.stopVideo=()=>{stopFrames?.();image.pause();image.removeAttribute('src');image.load();};
  let stopFrames=null;
  presentation.redraw=()=>{
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!width||!height)throw Error('display has no drawable area');
    const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(16777216/(width*height)));
    const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    globalThis.stagebornBattlemapPainter.paint(ctx,image,presentation.fogFrom?{...presentation.doc,fog:presentation.fogFrom}:presentation.doc,{width,height},{mask,layerImages,tool:presentation.tool,fogProgress:presentation.fogProgress,fogResetProgress:presentation.fogResetProgress,language:window.stagebornUI?.language||'en'});
  };
  try{presentation.redraw();}catch{for(const bitmap of layerImages.values())bitmap.close();cancelTransition();return;}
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
    image.play().catch(()=>{if(battlemapPresentation===presentation)report('Не удалось запустить видео');});
  }
  return true;
}
function updateBattlemap(doc){
  const p=battlemapPresentation;
  if(!p||pendingMedia||!battlemapAllowed(doc)||doc.id!==p.doc.id||
    doc.map.assetId!==p.doc.map.assetId||doc.map.width!==p.doc.map.width||doc.map.height!==p.doc.map.height)return;
  if(doc.layers.length!==p.doc.layers.length||doc.layers.some(l=>!p.doc.layers.some(old=>old.id===l.id&&old.assetId===l.assetId)))return;
  const previous=p.doc,tool=p.tool;
  p.doc=globalThis.stagebornBattlemapDocument.normalizeMapDocument(doc);
  p.tool=null;
  const fog=globalThis.stagebornBattlemapFog;
  const kind=fog?fog.transitionKind(previous.fog,p.doc.fog):'replace';
  if(kind!=='unchanged'){
    const reversing=p.fogFrame!=null&&((kind==='undo'&&p.fogTransitionKind==='append')||(kind==='append'&&p.fogTransitionKind==='undo'&&JSON.stringify(p.fogFrom)===JSON.stringify(p.doc.fog)));
    const initial=reversing?p.fogProgress:null;
    if(p.fogFrame!=null){cancelAnimationFrame(p.fogFrame);p.fogFrame=null;}
    p.fogProgress=1;p.fogResetProgress=0;p.fogFrom=null;
    if((kind==='append'||kind==='undo'||kind==='reset')&&typeof requestAnimationFrame==='function'){
      const start=performance.now(),undo=kind==='undo',reset=kind==='reset';
      p.fogFrom=undo||reset?previous.fog:null;p.fogProgress=initial??(undo||reset?1:0);
      p.fogTransitionKind=kind;
      const from=p.fogProgress,to=undo?0:1;
      const tick=now=>{
        p.fogFrame=null;if(battlemapPresentation!==p)return;
        const progress=fog.transitionProgress(now-start);
        p.fogProgress=reset?1:from+(to-from)*progress;p.fogResetProgress=reset?progress:0;
        if(progress===1){p.fogFrom=null;p.fogProgress=1;p.fogResetProgress=0;}
        try{p.redraw();}catch(error){p.fogFrom=null;p.fogProgress=1;p.fogResetProgress=0;console.error('Fog transition failed',error);report('Ошибка отрисовки карты.');return;}
        if(progress<1)p.fogFrame=requestAnimationFrame(tick);
      };
      p.fogFrame=requestAnimationFrame(tick);
    }
  }
  try{p.redraw();return true;}catch{if(p.fogFrame!=null)cancelAnimationFrame(p.fogFrame);p.fogFrame=null;p.fogFrom=null;p.fogProgress=1;p.fogResetProgress=0;p.doc=previous;p.tool=tool;try{p.redraw();}catch{}return false;}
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
