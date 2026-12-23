// Local-only static map presentation. Existing media and audio remain independent.
let battlemapPresentation=null;
function disposeBattlemap(){
  if(!battlemapPresentation)return;
  battlemapPresentation.observer.disconnect();
  for(const bitmap of battlemapPresentation.layerImages?.values()||[])bitmap.close();
  battlemapPresentation=null;
}
function battlemapAllowed(doc){
  return !window.stagebornNetwork?.token &&
    globalThis.stagebornBattlemapDocument.validateMapDocument(doc).valid;
}
async function openBattlemap(file,doc,layerFiles=[]){
  if(!(file instanceof Blob)||!battlemapAllowed(doc))return;
  const snapshot=globalThis.stagebornBattlemapDocument.normalizeMapDocument(doc);
  if(!Array.isArray(layerFiles)||layerFiles.length!==snapshot.layers.length)return;
  const assets=new Map();
  for(const item of layerFiles){if(!item||!(item.file instanceof Blob)||assets.has(item.id)||!snapshot.layers.some(l=>l.id===item.id))return;assets.set(item.id,item.file);}
  const layerImages=new Map();
  cancelTransition();
  const token=visualGeneration;
  const pending=prepareMedia(file,'image','');
  pendingMedia=pending;
  try{await pending.ready;
    for(const [id,blob] of assets){const bitmap=await createImageBitmap(blob);if(token!==visualGeneration){bitmap.close();break;}layerImages.set(id,bitmap);}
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
  const presentation={doc:snapshot,observer:null,redraw:null,layerImages};
  presentation.redraw=()=>{
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!width||!height)return;
    const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(16777216/(width*height)));
    canvas.width=Math.max(1,Math.round(width*dpr));
    canvas.height=Math.max(1,Math.round(height*dpr));
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    globalThis.stagebornBattlemapPainter.paint(ctx,image,presentation.doc,{width,height},{mask,layerImages});
  };
  try{presentation.redraw();}catch{for(const bitmap of layerImages.values())bitmap.close();cancelTransition();return;}
  disposeBattlemap();
  pendingMedia=null;
  commitMedia({el:canvas,url:pending.url},'battlemap',snapshot.name);
  battlemapPresentation=presentation;
  presentation.observer=new ResizeObserver(()=>{if(battlemapPresentation===presentation)presentation.redraw();});
  presentation.observer.observe(stage);
}
function updateBattlemap(doc){
  const p=battlemapPresentation;
  if(!p||pendingMedia||!battlemapAllowed(doc)||doc.id!==p.doc.id||
    doc.map.assetId!==p.doc.map.assetId||doc.map.width!==p.doc.map.width||doc.map.height!==p.doc.map.height)return;
  if(doc.layers.length!==p.doc.layers.length||doc.layers.some(l=>!p.doc.layers.some(old=>old.id===l.id&&old.assetId===l.assetId)))return;
  p.doc=globalThis.stagebornBattlemapDocument.normalizeMapDocument(doc);
  p.redraw();
}

let battlemapRuler=null;
function showBattlemapRuler(show){
  if(window.stagebornNetwork?.token)return;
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
