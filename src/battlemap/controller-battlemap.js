  // Transient editor; existing session formats are unchanged.
  const battlemapCommands=globalThis.stagebornBattlemapCommand?.tracker();
  function submitBattlemap(id,screen,assignment,done,forceOpen=false){
    const api=globalThis.stagebornBattlemapCommand;
    if(!battlemapCommands||battlemapLocalTarget(id)!==screen)return false;
    const requestId=crypto.randomUUID();
    const update=!forceOpen&&!battlemapCommands.has(id)&&screen.battlemapConfirmed&&api.canUpdate(screen.battlemap,assignment);
    battlemapCommands.start(id,requestId,assignment,(ok,reason,value)=>{
      if(screens.get(id)!==screen)return;
      if(ok&&!screen.battlemapWorld){screen.battlemap=value;screen.battlemapConfirmed=true;renderScreens();
        if(battlemapEdit?.screen===screen&&battlemapEdit.doc.id===value.doc.id&&!battlemapFreezeActive&&battlemapTool)sendToScreen(id,battlemapToolMessage(value.doc.id));}
      else if(reason!=='superseded')screen.battlemapConfirmed=false;
      if(typeof refreshBattlemapEditor==='function')refreshBattlemapEditor();
      done?.(ok,reason);
    });
    sendToScreen(id,update?{type:'UPDATE_BATTLEMAP',requestId,document:assignment.doc}:{type:'OPEN_BATTLEMAP',requestId,document:assignment.doc,file:assignment.file,layerFiles:assignment.layerFiles,kind:assignment.kind});
    return true;
  }
  const battlemapDialog=document.querySelector('#battlemapDialog');
  // Animate actual bounds so the embedded native Web Source follows the host.
  function toggleWorkspaceSize(panel,button){
    const before=panel.getBoundingClientRect();
    panel.sizeAnimation?.cancel();
    const expanded=panel.classList.toggle('mapExpanded');
    button.setAttribute('aria-pressed',String(expanded));
    button.title=t(expanded?'Восстановить':'Развернуть');
    button.setAttribute('aria-label',button.title);
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const bounds=({left,top,width,height})=>({
      position:'fixed',inset:'auto',left:left+'px',top:top+'px',
      width:width+'px',height:height+'px',zIndex:1000,margin:'0px'
    });
    panel.sizeAnimation=panel.animate([bounds(before),bounds(panel.getBoundingClientRect())],
      {duration:220,easing:'ease-in-out'});
  }
  function showBattlemapEditor(){
    battlemapDialog.show();battlemapDialog.classList.remove('mapExpanded');
    const expand=document.querySelector('#mapExpand');
    expand.setAttribute('aria-pressed','false');
    expand.title=t('Развернуть');expand.setAttribute('aria-label',expand.title);
    syncBattlemapControlState();
    battlemapDialog.focus({preventScroll:true});
  }
  function syncBattlemapControlState(){
    for(const button of document.querySelectorAll('[data-battlemap-control]'))button.setAttribute('aria-expanded',String(battlemapDialog.open&&battlemapEdit?.id===button.dataset.battlemapControl));
  }
  function toggleLocalBattlemapEditor(id){
    if(battlemapDialog.open&&battlemapEdit?.id===id){minimizeBattlemap();return;}
    return editBattlemap(null,null,null,id);
  }
  battlemapDialog.addEventListener('close',()=>{
    syncBattlemapControlState();
    battlemapDialog.sizeAnimation?.cancel();
  });
  const battlemapForm=document.querySelector('#battlemapForm');
  let battlemapEdit=null,battlemapOpening=false;
  const battlemapPreview=document.querySelector('#battlemapPreview');
  const fogToggle=document.querySelector('#battlemapFogEnabled'),fogMode=document.querySelector('#battlemapFogMode');
  let fogPreviewMask=null,previewSurface=null;
  let battlemapTool=null,battlemapFreezeActive=false;
  const battlemapFreezeCommands=globalThis.stagebornBattlemapCommand?.tracker({timeout:15000});
  const freezeButton=document.querySelector('#battlemapFreeze');
  const pointerSoundStorageKey='stageborn.battlemap.pointerSound.v1';
  const pointerSoundNames=['ping','magic','chime'];
  function normalizePointerSoundSettings(value){return {enabled:value?.enabled===true,sound:pointerSoundNames.includes(value?.sound)?value.sound:'ping'};}
  function loadPointerSoundSettings(){try{return normalizePointerSoundSettings(JSON.parse(localStorage.getItem(pointerSoundStorageKey)||'null'));}catch{return normalizePointerSoundSettings(null);}}
  let pointerSoundSettings=loadPointerSoundSettings(),battlemapPointerSoundEventId=null;
  const pointerSoundEnabled=document.querySelector('#battlemapPointerSoundEnabled'),pointerSoundSelect=document.querySelector('#battlemapPointerSound');
  if(pointerSoundEnabled&&pointerSoundSelect){
    pointerSoundEnabled.checked=pointerSoundSettings.enabled;pointerSoundSelect.value=pointerSoundSettings.sound;
    const persistPointerSound=()=>{pointerSoundSettings=normalizePointerSoundSettings({enabled:pointerSoundEnabled.checked,sound:pointerSoundSelect.value});try{localStorage.setItem(pointerSoundStorageKey,JSON.stringify(pointerSoundSettings));}catch(error){console.warn('Pointer sound settings could not be saved',error);}};
    pointerSoundEnabled.addEventListener('change',persistPointerSound);pointerSoundSelect.addEventListener('change',persistPointerSound);
  }
  function battlemapToolMessage(mapId){return {type:'BATTLEMAP_TOOL',mapId,tool:battlemapTool,pointerSound:{...pointerSoundSettings},pointerSoundEventId:battlemapPointerSoundEventId};}
  function sendBattlemapTool(tool){
    if(!battlemapEdit)return;
    battlemapTool=globalThis.stagebornBattlemapTools.normalize(tool,battlemapEdit.doc);
    battlemapPointerSoundEventId=battlemapTool?.kind==='pointer'?(crypto.randomUUID?.()||String(Date.now())+'-'+Math.random()):null;
    const {id,screen,doc}=battlemapEdit;
    if((!battlemapFreezeActive||tool===null)&&!screen?.battlemapWorld&&screen?.battlemap?.doc.id===doc.id)sendToScreen(id,battlemapToolMessage(doc.id));
    paintBattlemapPreview();
  }
  function releaseBattlemapTools(){
    if(battlemapEdit?.screen){const {id,doc}=battlemapEdit;sendToScreen(id,{type:'BATTLEMAP_TOOL',mapId:doc.id,tool:null});battlemapFreezeCommands?.invalidate(id);sendToScreen(id,{type:'BATTLEMAP_FREEZE',show:false});}
    battlemapTool=null;battlemapFreezeActive=false;if(freezeButton){freezeButton.disabled=false;freezeButton.setAttribute('aria-pressed','false');}
  }
  if(freezeButton)freezeButton.onclick=()=>{
    if(!battlemapEdit?.screen||battlemapEdit.screen.battlemapWorld||!battlemapLocalTarget(battlemapEdit.id))return;
    const edit=battlemapEdit,id=edit.id;
    if(!battlemapFreezeCommands||battlemapFreezeCommands.has(id)||(!battlemapFreezeActive&&(battlemapCommands?.has(id)||!edit.screen.battlemapConfirmed)))return;
    hideBattlemapRuler();sendBattlemapTool(null);
    if(battlemapFreezeActive){edit.liveFailed=false;edit.thawRequested=true;freezeButton.disabled=true;flushBattlemapLive(edit);return;}
    sendBattlemapFreeze(edit,true);
  };
  function sendBattlemapFreeze(edit,show){
    const id=edit.id,requestId=crypto.randomUUID();
    edit.thawRequested=false;
    freezeButton.disabled=true;
    battlemapFreezeCommands.start(id,requestId,show,(ok,reason,value)=>{
      if(battlemapEdit!==edit||reason==='superseded')return;
      freezeButton.disabled=false;
      if(ok){battlemapFreezeActive=value;freezeButton.setAttribute('aria-pressed',String(value));if(value&&edit.closeRequested)edit.thawRequested=true;scheduleBattlemapLive();}
      else{edit.closeRequested=false;edit.thawRequested=false;battlemapError('Экран не подтвердил заморозку.');}
    });
    sendToScreen(id,{type:'BATTLEMAP_FREEZE',show,requestId});
  }
  const clearTool=document.querySelector('#battlemapClearTool');
  if(clearTool)clearTool.onclick=()=>sendBattlemapTool(null);
  let layerBitmaps=new Map(),layerFiles=new Map();
  function closeBattlemapResource(close){try{close?.();}catch(error){console.error('Battlemap editor cleanup failed',error);}}
  function releaseLayerBitmaps(){const images=layerBitmaps;layerBitmaps=new Map();layerFiles=new Map();for(const bitmap of images.values())closeBattlemapResource(()=>bitmap.close());}
  const layerList=document.querySelector('#battlemapLayers');
  function renderBattlemapLayers(){
    if(!layerList||!battlemapEdit)return;
    const expanded=new Set([...layerList.querySelectorAll('details[open]')].map(node=>node.dataset.layerId));
    layerList.replaceChildren();
    const api=globalThis.stagebornBattlemapLayers;
    for(const layer of api.ordered(battlemapEdit.doc)){
      const row=document.createElement('div');row.className='battlemapLayer';
      const name=document.createElement('span');name.textContent=layer.name;row.append(name);
      const edit=fn=>{try{battlemapEdit.doc=fn(readBattlemapFields(battlemapEdit.doc));battlemapEdit.liveFailed=false;renderBattlemapLayers();redrawBattlemapPreview();}catch{battlemapError('Недопустимые настройки карты.');}};
      const button=(label,fn,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=t(label);b.disabled=disabled;b.onclick=fn;row.append(b);};
      button(layer.visible?'Скрыть слой':'Показать слой',()=>edit(d=>api.change(d,layer.id,{visible:!layer.visible})),layer.locked);
      button(layer.locked?'Разблокировать слой':'Заблокировать слой',()=>edit(d=>api.change(d,layer.id,{locked:!layer.locked})));
      button('Выше',()=>edit(d=>api.move(d,layer.id,1)),layer.locked);
      button('Ниже',()=>edit(d=>api.move(d,layer.id,-1)),layer.locked);
      button('Удалить',()=>{if(layer.locked)return;edit(d=>api.remove(d,layer.id));if(!battlemapEdit.doc.layers.some(l=>l.id===layer.id)){const bitmap=layerBitmaps.get(layer.id);layerBitmaps.delete(layer.id);layerFiles.delete(layer.id);closeBattlemapResource(()=>bitmap?.close());}},layer.locked);
      const settings=document.createElement('details');settings.dataset.layerId=layer.id;settings.open=expanded.has(layer.id);
      const summary=document.createElement('summary');summary.textContent=t('Настройки слоя');settings.append(summary);row.append(settings);
      const labeled=(field,key)=>{const label=document.createElement('label');const caption=document.createElement('span');caption.textContent=t(key);label.append(caption,field);settings.append(label);};
      const opacity=document.createElement('input');opacity.type='number';opacity.min=0;opacity.max=100;opacity.step='any';opacity.value=layer.opacity*100;opacity.disabled=layer.locked;opacity.setAttribute('aria-label',t('Прозрачность слоя, %'));opacity.onchange=()=>edit(d=>api.change(d,layer.id,{opacity:opacity.valueAsNumber/100}));labeled(opacity,'Прозрачность слоя, %');
      for(const key of ['x','y','width','height']){const field=document.createElement('input');field.type='number';field.step='any';field.value=layer.bounds?.[key]??(key==='width'?battlemapEdit.doc.map.width:key==='height'?battlemapEdit.doc.map.height:0);field.disabled=layer.locked;field.setAttribute('aria-label',t({x:'Положение слоя X',y:'Положение слоя Y',width:'Ширина слоя',height:'Высота слоя'}[key]));field.onchange=()=>edit(d=>api.change(d,layer.id,{bounds:{...(layer.bounds||{x:0,y:0,width:d.map.width,height:d.map.height}),[key]:field.valueAsNumber}}));labeled(field,{x:'Положение слоя X',y:'Положение слоя Y',width:'Ширина слоя',height:'Высота слоя'}[key]);}
      layerList.append(row);
    }
  }
  const layerInput=document.querySelector('#battlemapLayerInput');
  if(layerInput)layerInput.onchange=async()=>{
    const file=layerInput.files[0],edit=battlemapEdit;layerInput.value='';if(!file||!edit||!/^image\/(png|jpeg|webp)$/.test(file.type))return;
    let bitmap;try{
      const persistent=await importBattlemapLayer(file);if(!persistent||battlemapEdit!==edit)return;
      bitmap=await globalThis.stagebornBattlemapAssets.bitmap(persistent);if(battlemapEdit!==edit)return;
      globalThis.stagebornBattlemapAssets.checkBudget(layerBitmaps.values(),bitmap);
      const id=crypto.randomUUID();edit.doc=globalThis.stagebornBattlemapLayers.add(readBattlemapFields(edit.doc),{id,assetId:id,name:(file.name||'Layer').slice(0,120),bounds:{x:0,y:0,width:bitmap.width,height:bitmap.height}});
      layerFiles.set(id,persistent);layerBitmaps.set(id,bitmap);bitmap=null;edit.liveFailed=false;renderBattlemapLayers();redrawBattlemapPreview();
    }catch{if(battlemapEdit===edit)battlemapError('Не удалось загрузить карту.');}finally{closeBattlemapResource(()=>bitmap?.close());}
  };
  if(layerList)window.stagebornUI.onLanguageChange(()=>renderBattlemapLayers());
  let battlemapBitmap=null,battlemapDrag=null,battlemapPreviewFrame=0,battlemapSourceClose=null,battlemapVideoStop=null;
  function releaseBattlemapSource(){const stop=battlemapVideoStop,close=battlemapSourceClose;battlemapVideoStop=null;battlemapSourceClose=null;battlemapBitmap=null;closeBattlemapResource(stop);closeBattlemapResource(close);}
  function previewViewport(){const width=battlemapPreview.clientWidth,height=battlemapPreview.clientHeight;return {width,height,x:0,y:0,scale:width&&height?1:0};}
  function previewScale(){return previewViewport().scale;}
  function previewPoint(x,y,v){const r=battlemapPreview.getBoundingClientRect();return {x:x-r.left-battlemapPreview.clientLeft-v.x,y:y-r.top-battlemapPreview.clientTop-v.y};}
  function previewView(doc){if(!battlemapEdit.gmView){const v=previewViewport();return battlemapEdit.gmView=globalThis.stagebornBattlemapGeometry.fitMapView(doc.map,v.width&&v.height?v:doc.map,0);}return {...battlemapEdit.gmView};}
  function setGmView(view){battlemapEdit.gmView={...view};paintBattlemapPreview();}
  function drawBattlemapMinimap(doc,v){
    const canvas=document.querySelector('#battlemapMinimap'),ctx=canvas?.getContext('2d');if(!ctx)return;
    const w=Math.max(1,Math.round(canvas.clientWidth)),h=Math.max(1,Math.round(canvas.clientHeight));if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
    const geo=globalThis.stagebornBattlemapGeometry,f=geo.fitViewport({width:canvas.width,height:canvas.height},doc.map);
    ctx.fillStyle='#17110d';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.save();try{ctx.translate(f.x,f.y);ctx.beginPath();ctx.rect(0,0,f.width,f.height);ctx.clip();ctx.drawImage(battlemapBitmap,0,0,f.width,f.height);
      ctx.beginPath();geo.viewportCorners(doc.view,battlemapEdit.screen?.battlemapViewport||doc.map).forEach((p,i)=>{const x=p.x*f.scale,y=p.y*f.scale;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.closePath();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
    }finally{ctx.restore();}
    document.querySelector('#mapZoomValue').textContent=Math.round(previewView(doc).zoom*100)+'%';
    document.querySelector('#mapGridShortcut')?.setAttribute('aria-pressed',String(doc.grid.visible&&doc.grid.type!=='none'));
  }
  let liveTimer=null;
  function scheduleBattlemapLive(){
    const edit=battlemapEdit;
    if(!edit?.screen||edit.screen.battlemapWorld||liveTimer!==null||edit.liveFailed||battlemapLocalTarget(edit.id)!==edit.screen)return;
    liveTimer=setTimeout(()=>{liveTimer=null;if(battlemapEdit===edit)flushBattlemapLive(edit);},50);
  }
  function flushBattlemapLive(edit){
    if(battlemapEdit!==edit||edit.screen?.battlemapWorld||battlemapLocalTarget(edit.id)!==edit.screen||battlemapCommands.has(edit.id)||battlemapFreezeCommands.has(edit.id)||edit.liveFailed)return;
    try{
      const doc=readBattlemapFields(edit.doc),assets=doc.layers.map(l=>({id:l.id,file:layerFiles.get(l.id)}));
      if(assets.some(a=>!globalThis.stagebornBattlemapAssets.available(a.file)))throw Error('missing layer');
      const assignment={file:edit.file,doc,layerFiles:assets,kind:edit.kind},api=globalThis.stagebornBattlemapCommand;
      const action=api.liveAction(edit.screen.battlemapConfirmed?edit.screen.battlemap:null,assignment,{thaw:edit.thawRequested});
      if(action==='thaw'){sendBattlemapFreeze(edit,false);return;}
      if(action!=='send'){if(edit.closeRequested){if(battlemapFreezeActive)sendBattlemapFreeze(edit,false);else battlemapDialog.close();}return;}
      battlemapError('Ожидание подтверждения экрана…');
      submitBattlemap(edit.id,edit.screen,assignment,(ok,reason)=>{
        if(battlemapEdit!==edit||reason==='superseded')return;
        edit.liveFailed=!ok;
        if(ok)edit.screen.battlemapCatalogId=edit.catalogId;
        if(!ok){edit.thawRequested=false;edit.closeRequested=false;refreshBattlemapEditor();}
        battlemapError(ok?'Карта подтверждена экраном.':'Экран не подтвердил карту. Повтори синхронизацию.');
        if(ok)scheduleBattlemapLive();
        else if(!edit.screen.battlemapConfirmed&&!edit.screen.battlemap){edit.screen.battlemapWorld=true;renderScreens();refreshBattlemapEditor();}
      });
    }catch{edit.liveFailed=true;edit.thawRequested=false;edit.closeRequested=false;if(!edit.screen.battlemapConfirmed&&!edit.screen.battlemap){edit.screen.battlemapWorld=true;renderScreens();}refreshBattlemapEditor();battlemapError('Недопустимые настройки карты.');}
  }
  function redrawBattlemapPreview(){
    scheduleBattlemapLive();
    paintBattlemapPreview();
    if(battlemapEdit){try{const state=globalThis.stagebornBattlemapFog.coverage(readBattlemapFields(battlemapEdit.doc));document.querySelector('#battlemapFogReset')?.setAttribute('aria-pressed',String(state==='hidden'));document.querySelector('#battlemapFogRevealAll')?.setAttribute('aria-pressed',String(state==='revealed'));}catch{}}
  }
  function paintBattlemapPreview(){
    if(!battlemapDialog.open||!battlemapPreview||!battlemapBitmap||!battlemapEdit||battlemapPreviewFrame)return;
    battlemapPreviewFrame=requestAnimationFrame(()=>{
      battlemapPreviewFrame=0;if(!battlemapDialog.open||!battlemapBitmap||!battlemapEdit)return;
      try{const doc=readBattlemapFields(battlemapEdit.doc),v=previewViewport();if(!v.width||!v.height)return;
        const d=Math.min(window.devicePixelRatio||1,2);const w=Math.round(battlemapPreview.clientWidth*d),h=Math.round(battlemapPreview.clientHeight*d);if(battlemapPreview.width!==w)battlemapPreview.width=w;if(battlemapPreview.height!==h)battlemapPreview.height=h;
        const ctx=battlemapPreview.getContext('2d');if(!ctx)return;ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle='#302219';ctx.fillRect(0,0,battlemapPreview.clientWidth,battlemapPreview.clientHeight);ctx.strokeStyle='#806035';ctx.lineWidth=1;ctx.beginPath();for(let x=-battlemapPreview.clientHeight;x<battlemapPreview.clientWidth;x+=12){ctx.moveTo(x,0);ctx.lineTo(x+battlemapPreview.clientHeight,battlemapPreview.clientHeight);}ctx.stroke();ctx.save();ctx.translate(v.x,v.y);ctx.beginPath();ctx.rect(0,0,v.width,v.height);ctx.clip();
        if(!fogPreviewMask)fogPreviewMask=document.createElement('canvas');
        try{
          if(!previewSurface)previewSurface=document.createElement('canvas');
          const pw=Math.max(1,Math.round(v.width*d)),ph=Math.max(1,Math.round(v.height*d));
          if(previewSurface.width!==pw)previewSurface.width=pw;
          if(previewSurface.height!==ph)previewSurface.height=ph;
          const pc=previewSurface.getContext('2d');if(!pc)throw Error('preview canvas unavailable');
          pc.setTransform(pw/v.width,0,0,ph/v.height,0,0);
          globalThis.stagebornBattlemapPainter.paint(pc,battlemapBitmap,{...doc,view:previewView(doc)},v,{mask:fogPreviewMask,gmPreview:true,layerImages:layerBitmaps,tool:battlemapTool,language:window.stagebornUI.language});
          ctx.drawImage(previewSurface,0,0,v.width,v.height);
          const drag=battlemapDrag;if(drag&&['reveal','hide'].includes(drag.mode)){const geo=globalThis.stagebornBattlemapGeometry,view=previewView(doc),point=p=>geo.screenToMap(previewPoint(p.x,p.y,v),view,v);const points=globalThis.stagebornBattlemapFog.selection(drag.shape,point({x:drag.startX,y:drag.startY}),point(drag),doc.map,drag.trail.map(point),drag.square);if(points.length){ctx.beginPath();points.forEach((p,i)=>{const q=geo.mapToScreen(p,view,v);if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);});ctx.closePath();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.setLineDash([5,3]);ctx.stroke();}}
        }finally{ctx.restore();}
        ctx.strokeStyle='#e0c17e';ctx.lineWidth=2;ctx.strokeRect(v.x+1,v.y+1,Math.max(0,v.width-2),Math.max(0,v.height-2));
        drawBattlemapMinimap(doc,v);
      }catch{}
      if(globalThis.stagebornBattlemapTools.pointerAnimating(battlemapTool))paintBattlemapPreview();
    });
  }
  function wheelPixels(event){return Math.max(-160,Math.min(160,event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?160:1)));}
  function wheelZoom(zoom,event){return Math.max(.01,Math.min(32,zoom*Math.exp(-wheelPixels(event)*.00085)));}
  function navigatePreview(event,mode){
    if(!battlemapEdit||!battlemapBitmap)return;
    try{const doc=readBattlemapFields(battlemapEdit.doc),v=previewViewport(),scale=previewScale();if(!scale)return;
      const geo=globalThis.stagebornBattlemapGeometry,view=previewView(doc),rect=battlemapPreview.getBoundingClientRect();
      let next;
      if(mode==='pan')next=geo.panView(view,v,event.dx,event.dy);
      else {const anchor=previewPoint(event.clientX,event.clientY,v);if(anchor.x<0||anchor.y<0||anchor.x>v.width||anchor.y>v.height)return;const zoom=mode==='zoom'?wheelZoom(view.zoom,event):view.zoom;
        // Anchor calculation uses preview-space scale, not the output zoom bounds.
        next=geo.anchoredView(view,v,anchor,zoom*scale,mode==='rotate'?((view.rotation+(event.deltaY>0?15:-15)+360)%360):view.rotation);}
      setGmView({...next,zoom:next.zoom/scale});
    }catch{}
  }
  if(battlemapPreview){
    document.querySelector('#mapSaveShortcut')?.addEventListener('click',()=>document.querySelector('#battlemapCatalogSave')?.click());
    const mini=document.querySelector('#battlemapMinimap');
    function changeCamera(action){
      if(!battlemapEdit)return;
      try{const doc=readBattlemapFields(battlemapEdit.doc),geo=globalThis.stagebornBattlemapGeometry,target=previewViewport(),current=previewView(doc);
        if(!target.width||!target.height)return;
        const view=action==='fit'?geo.fitMapView(doc.map,target,current.rotation):{...current,zoom:current.zoom*(action==='in'?1.2:1/1.2)};
        view.zoom=Math.max(.01,Math.min(32,view.zoom));setGmView(view);
      }catch{battlemapError('Недопустимые настройки карты.');}
    }
    for(const [id,action] of [['mapZoomIn','in'],['mapZoomOut','out'],['mapFit','fit']])document.querySelector('#'+id)?.addEventListener('click',()=>changeCamera(action));
    const miniWindow=document.querySelector('#battlemapMiniWindow'),miniDock=document.querySelector('#battlemapMiniDock'),miniToggle=document.querySelector('#battlemapMiniToggle'),miniHeader=miniWindow?.querySelector('span'),miniArea=miniDock?.parentElement;
    let miniDockSide='left',miniWindowDrag=null;
    function miniCollapseOffset(side,left,width,areaWidth,handleWidth){
      return side==='left'?handleWidth-width-left:areaWidth-handleWidth-left;
    }
    function syncMiniCollapseOffset(){
      if(!miniDock||!miniArea||!miniToggle)return;
      const left=parseFloat(miniDock.style.left)||0;
      const offset=miniCollapseOffset(miniDockSide,left,miniDock.offsetWidth,miniArea.clientWidth,miniToggle.offsetWidth);
      miniDock.style.setProperty('--mini-collapse-x',offset+'px');
    }
    function updateMiniDockSide(){
      if(!miniDock||!miniWindow||!miniArea)return;
      if(!miniDock.classList.contains('miniCollapsed')){
        const area=miniArea.getBoundingClientRect(),windowRect=miniWindow.getBoundingClientRect();
        miniDockSide=windowRect.left+windowRect.width/2<area.left+area.width/2?'left':'right';
      }
      miniDock.classList.toggle('miniDockLeft',miniDockSide==='left');miniDock.classList.toggle('miniDockRight',miniDockSide==='right');
      const closed=miniDock.classList.contains('miniCollapsed');
      miniToggle.textContent=closed?(miniDockSide==='left'?'›':'‹'):(miniDockSide==='left'?'‹':'›');
      miniToggle.setAttribute('aria-expanded',String(!closed));
      miniToggle.setAttribute('aria-label',closed?'Развернуть мини-карту':'Свернуть мини-карту');
      miniToggle.title=miniToggle.getAttribute('aria-label');syncMiniCollapseOffset();
    }
    function setMiniDockPosition(left,top){
      if(!miniDock||!miniWindow||!miniArea||miniDock.classList.contains('miniCollapsed'))return;
      const bounds=miniArea.getBoundingClientRect(),width=miniDock.offsetWidth,height=miniDock.offsetHeight;
      const maxLeft=Math.max(0,bounds.width-width),maxTop=Math.max(0,bounds.height-height);
      miniDock.style.left=Math.max(0,Math.min(maxLeft,left))+'px';miniDock.style.top=Math.max(0,Math.min(maxTop,top))+'px';
      miniDock.style.right='auto';miniDock.style.bottom='auto';updateMiniDockSide();
    }
    if(miniDock){miniDock.style.left='8px';miniDock.style.top='8px';}
    if(miniWindow)new ResizeObserver(()=>{setMiniDockPosition(parseFloat(miniDock.style.left)||0,parseFloat(miniDock.style.top)||0);paintBattlemapPreview();}).observe(miniWindow);
    if(miniArea)new ResizeObserver(()=>{setMiniDockPosition(parseFloat(miniDock.style.left)||0,parseFloat(miniDock.style.top)||0);syncMiniCollapseOffset();}).observe(miniArea);
    miniToggle?.addEventListener('click',()=>{
      const closed=miniDock.classList.contains('miniCollapsed');
      if(!closed)updateMiniDockSide();
      miniDock.classList.toggle('miniCollapsed',!closed);miniWindow.inert=!closed;if(closed)setMiniDockPosition(parseFloat(miniDock.style.left)||0,parseFloat(miniDock.style.top)||0);updateMiniDockSide();
    });
    miniHeader?.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.target.closest('button')||miniDock.classList.contains('miniCollapsed'))return;
      e.preventDefault();miniDock.setPointerCapture(e.pointerId);
      const dockRect=miniDock.getBoundingClientRect(),areaRect=miniArea.getBoundingClientRect();
      miniWindowDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:dockRect.left-areaRect.left,top:dockRect.top-areaRect.top};
      miniHeader.style.cursor='grabbing';
    });
    miniDock?.addEventListener('pointermove',e=>{
      if(miniWindowDrag?.id!==e.pointerId)return;
      setMiniDockPosition(miniWindowDrag.left+e.clientX-miniWindowDrag.x,miniWindowDrag.top+e.clientY-miniWindowDrag.y);
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])miniDock?.addEventListener(event,e=>{
      if(miniWindowDrag?.id!==e.pointerId)return;miniWindowDrag=null;miniHeader.style.cursor='grab';
    });
    updateMiniDockSide();
    function playerCamera(change){
      if(!battlemapEdit)return;
      try{const doc=readBattlemapFields(battlemapEdit.doc),geo=globalThis.stagebornBattlemapGeometry,target=battlemapEdit.screen?.battlemapViewport||doc.map;
        const view=change(doc,geo,target);view.zoom=Math.max(.01,Math.min(32,view.zoom));view.centerX=Math.max(-100000,Math.min(200000,view.centerX));view.centerY=Math.max(-100000,Math.min(200000,view.centerY));
        fillBattlemapFields({...doc,view});battlemapEdit.liveFailed=false;redrawBattlemapPreview();
      }catch(error){console.warn('Player camera:',error);battlemapError('Недопустимые настройки карты.');}
    }
    function playerAction(action){
      playerCamera((doc,geo,target)=>{const turn=action==='rotate-left'?-15:action==='rotate-right'||action==='rotate'?15:0;return action==='fit'?geo.fitMapView(doc.map,target,doc.view.rotation):turn?{...doc.view,rotation:(doc.view.rotation+turn+360)%360}:{...doc.view,zoom:doc.view.zoom*(action==='in'?1.15:1/1.15)};});
    }
    for(const button of miniWindow?.querySelectorAll('[data-player-camera]')||[])button.addEventListener('click',()=>playerAction(button.dataset.playerCamera));
    function miniPoint(e,doc,geo){
      const r=mini.getBoundingClientRect(),f=geo.fitViewport({width:mini.width,height:mini.height},doc.map);
      return {x:((e.clientX-r.left)*mini.width/r.width-f.x)/f.scale,y:((e.clientY-r.top)*mini.height/r.height-f.y)/f.scale};
    }
    let miniDrag=null;
    mini?.addEventListener('pointerdown',e=>{
      if(![0,1].includes(e.button)||!battlemapEdit||miniDrag)return;e.preventDefault();mini.focus();mini.setPointerCapture(e.pointerId);
      playerCamera((doc,geo,target)=>{const p=miniPoint(e,doc,geo);miniDrag={id:e.pointerId,p,view:{...doc.view}};return {...doc.view};});
    });
    mini?.addEventListener('pointermove',e=>{
      if(miniDrag?.id!==e.pointerId)return;
      playerCamera((doc,geo)=>{const p=miniPoint(e,doc,geo);return {...doc.view,centerX:miniDrag.view.centerX+p.x-miniDrag.p.x,centerY:miniDrag.view.centerY+p.y-miniDrag.p.y};});
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])mini?.addEventListener(type,e=>{if(miniDrag?.id===e.pointerId)miniDrag=null;});
    mini?.addEventListener('contextmenu',e=>{e.preventDefault();if(!miniDrag)return;const drag=miniDrag;miniDrag=null;if(mini.hasPointerCapture(drag.id))mini.releasePointerCapture(drag.id);playerCamera(()=>({...drag.view}));});
    mini?.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault();});
    mini?.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();playerCamera(doc=>e.shiftKey?{...doc.view,rotation:(doc.view.rotation+(e.deltaY>0?15:345))%360}:{...doc.view,zoom:wheelZoom(doc.view.zoom,e)});},{passive:false});
    mini?.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.altKey||e.metaKey)return;
      const key=e.key.toLowerCase(),delta={arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0],arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1]}[key],action={'+':'in','=':'in','-':'out',f:'fit',r:'rotate'}[key];
      if(!delta&&!action)return;e.preventDefault();e.stopPropagation();
      if(action){playerAction(action);return;}
      playerCamera((doc,geo,target)=>{const step=e.shiftKey?100:40;return geo.panView(doc.view,target,-delta[0]*step,-delta[1]*step);});
    });
    let fogShape='rectangle';
    function syncFogShapes(){const active=['hide','reveal'].includes(fogMode.value);for(const item of shapeButtons){item.disabled=!active;item.setAttribute('aria-pressed',String(active&&item.dataset.fogShape===fogShape));}}
    const shapeButtons=[...document.querySelectorAll('[data-fog-shape]')];
    for(const button of shapeButtons)button.addEventListener('click',()=>{fogShape=button.dataset.fogShape;syncFogShapes();});
    const editingTarget=e=>e.target?.closest?.('input,textarea,select,[contenteditable]');
    function cancelMapAction(){
      const drag=battlemapDrag;battlemapDrag=null;
      if(drag&&battlemapPreview.hasPointerCapture(drag.id))battlemapPreview.releasePointerCapture(drag.id);
      if(battlemapTool)sendBattlemapTool(null);
      paintBattlemapPreview();return !!drag;
    }
    battlemapDialog.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&(battlemapDrag||battlemapTool)){e.preventDefault();cancelMapAction();return;}
      if(e.key==='Escape'&&!editingTarget(e)){e.preventDefault();minimizeBattlemap();return;}
      if(editingTarget(e)||e.target===mini||e.altKey||e.metaKey)return;
      const key=e.key.toLowerCase();
      if(e.ctrlKey){if(key==='z'||key==='s'){e.preventDefault();document.querySelector(key==='z'?'#battlemapFogUndo':'#battlemapCatalogSave')?.click();}return;}
      const delta={arrowleft:[40,0],a:[40,0],arrowright:[-40,0],d:[-40,0],arrowup:[0,40],w:[0,40],arrowdown:[0,-40],s:[0,-40]}[key];
      if(delta){e.preventDefault();navigatePreview({dx:delta[0],dy:delta[1]},'pan');return;}
      const action={'+':'in','=':'in','-':'out',f:'fit'}[key];if(action){e.preventDefault();changeCamera(action);return;}
      if(/^[1-5]$/.test(key)){e.preventDefault();if(!e.repeat)toolButtons[Number(key)-1]?.click();}
    });
    battlemapPreview.addEventListener('contextmenu',e=>{e.preventDefault();cancelMapAction();});
    battlemapPreview.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault();});
    function updateMeasure(drag,x,y){
      try{const doc=readBattlemapFields(battlemapEdit.doc),v=previewViewport(),view=previewView(doc),geo=globalThis.stagebornBattlemapGeometry;
        const point=(x,y)=>{const p=geo.screenToMap(previewPoint(x,y,v),view,v);return {x:Math.max(0,Math.min(doc.map.width,p.x)),y:Math.max(0,Math.min(doc.map.height,p.y))};};
        sendBattlemapTool({kind:'measure',a:point(drag.startX,drag.startY),b:point(x,y)});
      }catch{}
    }
    const toolButtons=[...document.querySelectorAll('[data-map-tool]')];
    for(const button of toolButtons)button.addEventListener('click',()=>{const mode=button.dataset.mapTool;fogMode.value=mode===fogMode.value&&['pointer','measure'].includes(mode)?'pan':mode;sendBattlemapTool(null);hideBattlemapRuler();for(const item of toolButtons)item.setAttribute('aria-pressed',String(item.dataset.mapTool===fogMode.value));syncFogShapes();});
    battlemapForm.addEventListener('stageborn-map-tools-reset',()=>{fogShape='rectangle';syncFogShapes();});
    syncFogShapes();
    document.querySelector('#mapUndoShortcut')?.addEventListener('click',()=>document.querySelector('#battlemapFogUndo')?.click());
    battlemapPreview.addEventListener('wheel',e=>{e.preventDefault();navigatePreview(e,e.shiftKey?'rotate':'zoom');},{passive:false});
    battlemapPreview.addEventListener('pointerdown',e=>{if(![0,1].includes(e.button)||!battlemapEdit||battlemapDrag)return;e.preventDefault();const v=previewViewport(),p=previewPoint(e.clientX,e.clientY,v);if(p.x<0||p.y<0||p.x>v.width||p.y>v.height)return;battlemapDrag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,shape:fogShape,trail:[],square:e.shiftKey,mode:e.button===1||e.ctrlKey?'pan':e.altKey?'pointer':fogMode?.value||'pan'};battlemapPreview.setPointerCapture(e.pointerId);if(battlemapDrag.mode==='measure')updateMeasure(battlemapDrag,e.clientX,e.clientY);});
    battlemapPreview.addEventListener('pointermove',e=>{if(battlemapDrag?.id!==e.pointerId)return;if(battlemapDrag.mode==='pan')navigatePreview({dx:e.clientX-battlemapDrag.x,dy:e.clientY-battlemapDrag.y},'pan');if(battlemapDrag.mode==='measure')updateMeasure(battlemapDrag,e.clientX,e.clientY);if(['reveal','hide'].includes(battlemapDrag.mode)){if(battlemapDrag.shape==='lasso')battlemapDrag.trail=globalThis.stagebornBattlemapFog.sampleTrail(battlemapDrag.trail,{x:e.clientX,y:e.clientY},{x:battlemapDrag.startX,y:battlemapDrag.startY});paintBattlemapPreview();}battlemapDrag.x=e.clientX;battlemapDrag.y=e.clientY;});
    battlemapPreview.addEventListener('pointerup',e=>{
      const drag=battlemapDrag;if(!drag||drag.id!==e.pointerId||drag.mode==='pan'||!battlemapEdit)return;
      try{const doc=readBattlemapFields(battlemapEdit.doc),v=previewViewport(),view=previewView(doc),rect=battlemapPreview.getBoundingClientRect(),geo=globalThis.stagebornBattlemapGeometry,fog=globalThis.stagebornBattlemapFog;
        const a=geo.screenToMap(previewPoint(drag.startX,drag.startY,v),view,v),b=geo.screenToMap(previewPoint(e.clientX,e.clientY,v),view,v);
        if(drag.mode==='pointer'||drag.mode==='measure'){
          const clamp=p=>({x:Math.max(0,Math.min(doc.map.width,p.x)),y:Math.max(0,Math.min(doc.map.height,p.y))});
          if(drag.mode==='measure')updateMeasure(drag,e.clientX,e.clientY);else sendBattlemapTool({kind:'pointer',a:clamp(b)});return;
        }
        const points=fog.selection(drag.shape,a,b,doc.map,drag.trail.map(p=>geo.screenToMap(previewPoint(p.x,p.y,v),view,v)),drag.square);if(!points.length)return;
        battlemapEdit.doc=fog.edit(doc,drag.mode,points,crypto.randomUUID());battlemapEdit.liveFailed=false;if(fogToggle)fogToggle.checked=true;redrawBattlemapPreview();
      }catch{battlemapError('Недопустимые настройки карты.');}
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])battlemapPreview.addEventListener(event,e=>{if(battlemapDrag?.id!==e.pointerId)return;const drag=battlemapDrag;battlemapDrag=null;if(event!=='pointerup'&&drag.mode==='measure')sendBattlemapTool(null);paintBattlemapPreview();});
    new ResizeObserver(paintBattlemapPreview).observe(battlemapPreview);
    battlemapForm.addEventListener('input',()=>{if(battlemapEdit)battlemapEdit.liveFailed=false;redrawBattlemapPreview();});
  }
  const battlemapField=name=>battlemapForm.elements.namedItem(name);
  function battlemapLocalTarget(id){
    const screen=screens.get(id);
    return id!=='controller'&&screen?.ready&&!screen.remote&&!screen.window?.closed?screen:null;
  }
  function readBattlemapFields(doc){
    const n=name=>battlemapField(name).valueAsNumber;
    const grid=battlemapField('grid').value;
    const distance=battlemapField('gameMapDistance'),real=battlemapField('gameRealDistance'),unit=battlemapField('gameUnit');
    const calibration=distance&&real&&unit?{mapDistance:distance.valueAsNumber,realDistance:real.valueAsNumber,unit:unit.value}:doc.calibration;
    const measurement=battlemapField('gameMeasurement');if(measurement&&measurement.value!=='auto')calibration.measurement=measurement.value;else if(measurement)delete calibration.measurement;
    const next={...doc,calibration,fog:{...doc.fog,enabled:true},view:{centerX:n('centerX'),centerY:n('centerY'),zoom:n('zoom')/100,rotation:n('rotation')},
      grid:{...doc.grid,type:grid==='none'?'none':grid==='square'?'square':'hex',visible:grid!=='none',
        orientation:grid==='flat'?'flat':'pointy',cellSize:n('cellSize'),originX:n('originX'),originY:n('originY'),
        color:battlemapField('color').value,opacity:n('opacity')/100}};
    return globalThis.stagebornBattlemapDocument.normalizeMapDocument(next);
  }
  function fillBattlemapFields(doc){
    const values={grid:doc.grid.type==='hex'?doc.grid.orientation:doc.grid.type,cellSize:doc.grid.cellSize,
      originX:doc.grid.originX,originY:doc.grid.originY,color:doc.grid.color,opacity:doc.grid.opacity*100,
      zoom:doc.view.zoom*100,rotation:doc.view.rotation,centerX:doc.view.centerX,centerY:doc.view.centerY};
    if(battlemapField('gameMapDistance'))Object.assign(values,{gameMapDistance:doc.calibration.mapDistance,gameRealDistance:doc.calibration.realDistance,gameUnit:doc.calibration.unit});
    if(battlemapField('gameMeasurement'))values.gameMeasurement=doc.calibration.measurement||'auto';
    for(const [name,value] of Object.entries(values))battlemapField(name).value=value;
  }
  let battlemapStatus='';
  function battlemapError(message){battlemapStatus=message;document.querySelector('#battlemapError').textContent=t(message);}
  function refreshBattlemapEditor(){
    if(!battlemapEdit)return;
    const {id,screen,file}=battlemapEdit;
    document.querySelector('#battlemapTarget').textContent=(screen?getScreenName(id):t('Подготовка карты без экрана'))+' — '+file.name;
    const connected=!!screen&&battlemapLocalTarget(id)===screen;
    const apply=document.querySelector('#battlemapApply');if(apply){apply.disabled=!connected||screen.webMode==='battle'||battlemapCommands?.has(id)||battlemapFreezeCommands?.has(id);apply.textContent=t(screen?.battlemapWorld?'Запустить':'Повторить синхронизацию');}
    for(const key of ['#battlemapRuler']){const node=document.querySelector(key);if(node)node.disabled=!connected||!!screen?.battlemapWorld;}
    if(freezeButton)freezeButton.disabled=!!battlemapEdit.thawRequested||!!screen?.battlemapWorld||!connected||battlemapFreezeCommands?.has(id)||(!battlemapFreezeActive&&(battlemapCommands?.has(id)||!screen?.battlemapConfirmed));
    const status=document.querySelector('#battlemapConnection');
    if(status){status.textContent=t(connected?'Экран подключён':'Нет подключения к экрану');status.dataset.connected=String(connected);}
    battlemapError(battlemapStatus);
    redrawBattlemapPreview();
  }
  if(battlemapPreview)window.stagebornUI.onLanguageChange(()=>{refreshBattlemapEditor();renderBattlemapLayers();});
  function defaultBattlemapDocument(file,width,height,viewport){
    const doc=globalThis.stagebornBattlemapDocument.createMapDocument({id:crypto.randomUUID(),name:(file.name||'Map').slice(0,120),width,height});
    const view=globalThis.stagebornBattlemapGeometry.fitMapView(doc.map,viewport||doc.map,0);doc.view={...view,zoom:Math.max(.01,Math.min(32,view.zoom))};
    return globalThis.stagebornBattlemapFog.enable(doc,crypto.randomUUID());
  }
  async function openMapSource(file){
    if(isVideo(file))return globalThis.stagebornBattlemapVideo.preview(file);
    const image=await globalThis.stagebornBattlemapAssets.bitmap(file);
    return {image,width:image.width,height:image.height,close:()=>image.close()};
  }
  async function editBattlemap(event=null,prepared=null,catalogId=null,targetId=null,enterBattle=false){
    if(battlemapOpening||battlemapDialog.open)return;
    if(battlemapEdit){
      if(!prepared&&battlemapEdit.id===targetId){battlemapEdit.minimized=false;showBattlemapEditor();refreshBattlemapEditor();return;}
      say(t('Сначала заверши работу с текущим редактором карты.'));return;
    }
    const ids=targetId?[targetId]:visualTargets(),id=ids[0],screen=ids.length===1?battlemapLocalTarget(id):null;
    // Draft preparation does not require a player display.
    if(!prepared&&typeof selectedMapId!=='undefined'&&selectedMapId&&(!screen?.battlemap||screen.battlemapWorld||selectedMapId!==screen.battlemapCatalogId)){loadPreparedBattlemap(selectedMapId,targetId,enterBattle);return;}
    // Only a catalog selection or an existing map assignment can supply a base.
    const existing=prepared||screen?.battlemap;
    const file=existing?.file;
    if(!existing?.doc || !globalThis.stagebornBattlemapAssets.available(file) ||
       !(isImage(file)||isVideo(file)) || existing.kind!==mediaKind(file)){
      openBattlemapCatalog(targetId,enterBattle);
      return;
    }
    if(!prepared)catalogId=screen.battlemapCatalogId;
    let doc=existing.doc;
    battlemapOpening=true;
    const kind=existing.kind;
    let source;
    try{
      source=await openMapSource(file);
      doc=globalThis.stagebornBattlemapFog.enable(doc,crypto.randomUUID());
      if(screen&&battlemapLocalTarget(id)!==screen)return;
      releaseLayerBitmaps();
      if(existing?.file===file){for(const item of existing.layerFiles||[]){const bitmap=await globalThis.stagebornBattlemapAssets.bitmap(item.file);try{globalThis.stagebornBattlemapAssets.checkBudget(layerBitmaps.values(),bitmap);}catch(error){bitmap.close();throw error;}layerBitmaps.set(item.id,bitmap);layerFiles.set(item.id,item.file);}}
      if(screen&&battlemapLocalTarget(id)!==screen){releaseLayerBitmaps();return;}
      battlemapEdit={id:screen?id:null,screen,file,doc,kind,catalogId,gmView:null};if(screen){screen.battlemapWorld=!enterBattle&&(screen.battlemapWorld!==false||!screen.battlemapConfirmed);screen.battleSource='local';}
      if(screen)sendToScreen(id,{type:'BATTLEMAP_VIEWPORT_REQUEST'});
      battlemapBitmap=source.image;battlemapSourceClose=source.close;source=null;
      fillBattlemapFields(doc);if(fogToggle)fogToggle.checked=doc.fog.enabled;if(fogMode){fogMode.value='pan';battlemapForm.dispatchEvent(new Event('stageborn-map-tools-reset'));}for(const button of document.querySelectorAll('[data-map-tool]'))button.setAttribute('aria-pressed',String(button.dataset.mapTool==='pan'));battlemapField('pixelsPerMm').value='';if(battlemapField('measuredMm'))battlemapField('measuredMm').value='';
      refreshBattlemapEditor();
      if(catalogSelect){renderMapCatalog(catalogId||'');document.querySelector('#battlemapCatalogName').value=mapCatalog.get(catalogId)?.name||doc.name;}
      battlemapEdit.savedSignature=catalogId?battlemapSignature(battlemapEdit):null;
      battlemapError('');showBattlemapEditor();renderBattlemapLayers();refreshBattlemapEditor();
      if(kind==='video'){battlemapVideoStop=globalThis.stagebornBattlemapVideo.watch(battlemapBitmap,paintBattlemapPreview);battlemapBitmap.play().catch(()=>{});}
    }catch{releaseLayerBitmaps();releaseBattlemapSource();battlemapEdit=null;say('Не удалось загрузить карту.');}
    finally{battlemapOpening=false;closeBattlemapResource(()=>source?.close());}
  }
  function openBattlemapCatalog(targetId,enterBattle=false){
    if(!mapCatalog)return;
    const items=mapCatalog.list();
    if(!items.length){
      say('В медиатеке выбери изображение или видео и нажми ПКМ → Сделать боевой картой.');
      return;
    }
    const dialog=document.createElement('dialog');
    dialog.className='mapPicker';
    dialog.setAttribute('aria-label',t('Подготовленные карты'));
    const panel=document.createElement('section');
    panel.className='panel';
    const column=document.createElement('div');
    column.className='library-column';
    const source=document.querySelector('#filesMaps');
    const heading=source.previousElementSibling.cloneNode(true);
    const list=document.createElement('div');
    list.className=source.className;
    column.append(heading,list);
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        observer.unobserve(entry.target);
        thumbQueue.push(entry.target);
      }
      runThumbQueue();
    },{root:list,rootMargin:'100px'});
    dialog.addEventListener('close',()=>observer.disconnect(),{once:true});
    for(const item of items.sort((a,b)=>naturalOrder.compare(a.name,b.name))){
      const card=preparedMapCard(item,observer);
      if(mapMissing(item)){
        card.setAttribute('aria-disabled','true');
        card.tabIndex=-1;
      }else{
        card.onclick=()=>{dialog.close();loadPreparedBattlemap(item.id,targetId,enterBattle);};
        card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click();}};
      }
      list.append(card);
    }
    const cancel=document.createElement('button');
    cancel.textContent=t('Закрыть');
    cancel.onclick=()=>dialog.close();
    panel.append(column,cancel);
    dialog.append(panel);
    document.body.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.showModal();
  }
  const catalogSelect=document.querySelector('#battlemapCatalogSelect');
  const mapCatalog=catalogSelect?globalThis.stagebornBattlemapCatalog.open(localStorage):null;
  function renderMapCatalog(selectedId=''){
    if(!catalogSelect)return;
    catalogSelect.replaceChildren(new Option(t('Выбери подготовленную карту'),''));
    for(const item of mapCatalog.list())catalogSelect.add(new Option(item.name,item.id));
    catalogSelect.value=selectedId;
  }
  async function launchPreparedBattlemap(id,screen,catalogId){
    if(battlemapLocalTarget(id)!==screen||screen.webMode==='battle'||battlemapCommands.has(id)||!libraryReady||pendingWrites)return false;
    try{
      const item=mapCatalog.get(catalogId);if(!item)throw Error('missing map');
      const assignment=globalThis.stagebornBattlemapPersistence.resolve(item.map,new Map(files.map(f=>[fileKeys.get(f),f])),mediaKind);
      assignment.doc=globalThis.stagebornBattlemapFog.enable(assignment.doc,crypto.randomUUID());
      if(battlemapEdit){if(battlemapEdit.screen!==screen)return false;if(!await requestBattlemapClose({preserveBattle:true}))return false;}
      if(battlemapLocalTarget(id)!==screen||battlemapCommands.has(id))return false;
      const previous={world:screen.battlemapWorld,source:screen.battleSource,map:screen.battlemap,confirmed:screen.battlemapConfirmed,catalogId:screen.battlemapCatalogId};
      const restore=()=>{screen.battlemapWorld=previous.world;screen.battleSource=previous.source;screen.battlemap=previous.map;screen.battlemapConfirmed=previous.confirmed;screen.battlemapCatalogId=previous.catalogId;};
      screen.battleSource='local';screen.battlemapWorld=false;
      const started=submitBattlemap(id,screen,assignment,(ok,reason)=>{if(ok)screen.battlemapCatalogId=catalogId;else if(reason!=='superseded'){restore();if(reason==='timeout')screen.battlemapConfirmed=false;say('Экран не подтвердил карту. Повтори синхронизацию.');}renderScreens();},true);
      if(!started)restore();
      renderScreens();return started;
    }catch{say('Не удалось восстановить карту: проверь оригиналы в медиатеке.');return false;}
  }
  function loadPreparedBattlemap(id,targetId,enterBattle=false){
    if(!libraryReady||pendingWrites)return say('Дождись готовности медиатеки.');
    const item=mapCatalog.get(id);if(!item)return;
    try{const lookup=new Map(files.map(f=>[fileKeys.get(f),f]));const prepared=globalThis.stagebornBattlemapPersistence.resolve(item.map,lookup,mediaKind);
      if(battlemapEdit){const edit=battlemapEdit,target=targetId??edit.id;requestBattlemapClose({preserveBattle:true}).then(ok=>{if(ok)setTimeout(()=>editBattlemap(null,prepared,item.id,target,enterBattle),0);});}
      else editBattlemap(null,prepared,item.id,targetId,enterBattle);
    }catch{say('Не удалось восстановить карту: проверь оригиналы в медиатеке.');}
  }
  if(catalogSelect){
    renderMapCatalog();
    window.stagebornUI.onLanguageChange(()=>renderMapCatalog(catalogSelect.value));
    document.querySelector('#battlemapCatalogLoad').onclick=()=>loadPreparedBattlemap(catalogSelect.value);
    document.querySelector('#battlemapCatalogDelete').onclick=async()=>{
      const item=mapCatalog.get(catalogSelect.value);if(!item||!await askDialog(t('Удалить подготовленную карту?'),null,'Удалить'))return;
      try{mapCatalog.remove(item.id);renderMapCatalog();filterMedia();say('Запись карты удалена. Оригиналы сохранены.');}
      catch{say('Не удалось сохранить каталог карт.');}
    };
    document.querySelector('#battlemapCatalogSave').onclick=()=>{
      if(!battlemapEdit||!libraryReady||pendingWrites)return;
      try{
        const name=document.querySelector('#battlemapCatalogName').value.trim();
        if(!name||name.length>120)throw Error('invalid name');
        const edit=battlemapEdit,doc=readBattlemapFields(edit.doc);
        const assignment={file:edit.file,doc,kind:edit.kind,layerFiles:doc.layers.map(l=>({id:l.id,file:layerFiles.get(l.id)}))};
        const id=edit.catalogId||crypto.randomUUID();
        const map=globalThis.stagebornBattlemapPersistence.serialize(assignment,f=>files.includes(f)?fileKeys.get(f):null);
        mapCatalog.updateMap(id,name,map);edit.catalogId=id;edit.savedSignature=battlemapSignature(edit);renderMapCatalog(id);filterMedia();battlemapError('Карта сохранена в каталоге.');
      }catch{battlemapError('Не удалось сохранить каталог карт.');}
    };
    document.querySelector('#battlemapCatalogCopy').onclick=()=>{if(battlemapEdit){const edit=battlemapEdit,previous=edit.catalogId;edit.catalogId=null;document.querySelector('#battlemapCatalogSave').click();if(!edit.catalogId)edit.catalogId=previous;}};
  }
  const fogUndo=document.querySelector('#battlemapFogUndo'),fogReset=document.querySelector('#battlemapFogReset');
  if(fogUndo)fogUndo.onclick=()=>{if(!battlemapEdit)return;try{battlemapEdit.doc=globalThis.stagebornBattlemapFog.undo(readBattlemapFields(battlemapEdit.doc));battlemapEdit.liveFailed=false;redrawBattlemapPreview();}catch{battlemapError('Недопустимые настройки карты.');}};
  if(fogReset)fogReset.onclick=()=>{if(!battlemapEdit)return;try{battlemapEdit.doc=globalThis.stagebornBattlemapFog.reset(readBattlemapFields(battlemapEdit.doc));battlemapEdit.liveFailed=false;if(fogToggle)fogToggle.checked=true;redrawBattlemapPreview();}catch{battlemapError('Недопустимые настройки карты.');}};
  const revealAll=document.querySelector('#battlemapFogRevealAll');
  if(revealAll)revealAll.onclick=()=>{if(!battlemapEdit)return;try{const doc=readBattlemapFields(battlemapEdit.doc),fog=globalThis.stagebornBattlemapFog;const points=fog.rectangle({x:0,y:0},{x:doc.map.width,y:doc.map.height},doc.map);battlemapEdit.doc=fog.edit(doc,'reveal',points,crypto.randomUUID());battlemapEdit.liveFailed=false;if(fogToggle)fogToggle.checked=true;redrawBattlemapPreview();}catch{battlemapError('Недопустимые настройки карты.');}};
  document.querySelector('#mapExpand')?.addEventListener('click',event=>{
    toggleWorkspaceSize(battlemapDialog,event.currentTarget);
    paintBattlemapPreview();
  });
  document.querySelector('#mapGridShortcut')?.addEventListener('click',()=>{
    if(!battlemapEdit)return;
    const grid=battlemapField('grid');
    if(grid.value==='none')grid.value=battlemapEdit.lastGridType||'square';
    else{battlemapEdit.lastGridType=grid.value;grid.value='none';}
    battlemapEdit.liveFailed=false;redrawBattlemapPreview();
  });
  
  let battlemapRulerVisible=false;
  const rulerButton=document.querySelector('#battlemapRuler');
  const measureButton=document.querySelector('#battlemapMeasure');
  function hideBattlemapRuler(){
    if(battlemapRulerVisible&&battlemapEdit)sendToScreen(battlemapEdit.id,{type:'BATTLEMAP_RULER',show:false});
    battlemapRulerVisible=false;rulerButton?.setAttribute('aria-pressed','false');
  }
  if(rulerButton)rulerButton.onclick=()=>{
    if(!battlemapEdit?.screen||battlemapEdit.screen.battlemapWorld||!battlemapLocalTarget(battlemapEdit.id)||battlemapFreezeActive)return;
    if(battlemapRulerVisible){hideBattlemapRuler();return;}
    sendToScreen(battlemapEdit.id,{type:'BATTLEMAP_RULER',show:true});
    battlemapRulerVisible=true;rulerButton.setAttribute('aria-pressed','true');
  };
  if(measureButton)measureButton.onclick=()=>{
    const mm=battlemapField('measuredMm').valueAsNumber;
    if(!Number.isFinite(mm)||mm<=0){battlemapError('Недопустимые настройки карты.');return;}
    battlemapField('pixelsPerMm').value=400/mm;hideBattlemapRuler();
    document.querySelector('#battlemapCalibrate').click();
  };
  function battlemapSignature(edit){
    const doc=readBattlemapFields(edit.doc);
    return JSON.stringify({doc,name:document.querySelector('#battlemapCatalogName').value.trim(),layers:doc.layers.map(l=>fileKeys.get(layerFiles.get(l.id))??null)});
  }
  function confirmBattlemapClose(edit){
    if(edit.savedSignature!==null){try{if(edit.savedSignature===battlemapSignature(edit))return Promise.resolve(true);}catch{}}
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');dialog.className='battleSourceDialog';
      const heading=document.createElement('h2');heading.textContent=t('Несохранённые изменения');
      const message=document.createElement('p');message.textContent=t('Сохранить изменения карты перед закрытием?');
      const actions=document.createElement('div');actions.className='dialogActions';
      for(const [label,value] of [['Отмена','cancel'],['Не сохранять','discard'],['Сохранить','save']]){
        const button=document.createElement('button');button.type='button';button.textContent=t(label);button.onclick=()=>dialog.close(value);actions.append(button);
      }
      dialog.append(heading,message,actions);document.body.append(dialog);
      dialog.addEventListener('close',()=>{const choice=dialog.returnValue;dialog.remove();
        if(choice==='save'){
          document.querySelector('#battlemapCatalogSave').click();
          try{resolve(edit.savedSignature!==null&&edit.savedSignature===battlemapSignature(edit));}catch{resolve(false);}
        }else resolve(choice==='discard');
      },{once:true});dialog.showModal();
    });
  }
  async function requestBattlemapClose(options={}){
    const preserveBattle=options.preserveBattle===true;
    const current=battlemapEdit;
    if(preserveBattle&&current?.screen&&(battlemapCommands.has(current.id)||battlemapFreezeCommands.has(current.id)||battlemapFreezeActive)){battlemapError('Сначала заверши синхронизацию карты и отключи заморозку.');return false;}
    if(current){if(current.confirmingClose)return false;current.confirmingClose=true;try{if(!await confirmBattlemapClose(current)||battlemapEdit!==current)return false;}catch{battlemapError('Недопустимые настройки карты.');return false;}finally{current.confirmingClose=false;}}

    const edit=battlemapEdit;
    if(preserveBattle&&edit?.screen){if(battlemapCommands.has(edit.id)||battlemapFreezeCommands.has(edit.id)||battlemapFreezeActive)return false;hideBattlemapRuler();releaseBattlemapTools();}
    if(!preserveBattle&&edit?.screen&&battlemapLocalTarget(edit.id)===edit.screen){
      if(!edit.screen.battlemapWorld)switchLocalBattlemapWorld(edit.id,edit.screen);
      delete edit.screen.battlemap;delete edit.screen.battlemapConfirmed;delete edit.screen.battlemapCatalogId;edit.screen.battlemapWorld=true;
    }
    if(edit)discardBattlemapEditor(edit.id);else battlemapDialog.close();
    renderScreens();return true;
  }
  function discardBattlemapEditor(id){
    if(battlemapEdit?.id!==id)return;
    if(liveTimer!==null){clearTimeout(liveTimer);liveTimer=null;}
    battlemapEdit=null;battlemapFreezeActive=false;battlemapTool=null;battlemapRulerVisible=false;battlemapDrag=null;
    releaseLayerBitmaps();releaseBattlemapSource();fogPreviewMask=null;previewSurface=null;
    if(battlemapPreviewFrame)cancelAnimationFrame(battlemapPreviewFrame);battlemapPreviewFrame=0;
    if(battlemapDialog.open)battlemapDialog.close();
  }
  function minimizeBattlemap(){
    if(!battlemapEdit||battlemapEdit.minimized)return;
    battlemapEdit.minimized=true;battlemapDrag=null;hideBattlemapRuler();if(battlemapTool)sendBattlemapTool(null);battlemapDialog.close();
  }
  function switchLocalBattlemapWorld(id,screen){
    if(battlemapLocalTarget(id)!==screen)return;
    if(screen.battlemapWorld){
      if(!screen.battlemap&&battlemapEdit?.id!==id)return;
      screen.battleSource='local';screen.battlemapWorld=false;
      if(battlemapEdit?.id===id){battlemapEdit.liveFailed=false;flushBattlemapLive(battlemapEdit);}
      else if(screen.battlemap)submitBattlemap(id,screen,screen.battlemap,()=>{},true);
      renderScreens();return;
    }
    screen.battlemapWorld=true;
    if(battlemapEdit?.id===id){battlemapEdit.liveFailed=false;battlemapEdit.thawRequested=false;battlemapEdit.closeRequested=false;hideBattlemapRuler();releaseBattlemapTools();}
    const assignment=screen.battlemap;
    const file=screen.visualFile;
    sendToScreen(id,file&&!file.missing?{type:'OPEN_FILE',file,kind:mediaKind(file),name:file.name}:{type:'CLEAR_SCREEN'});
    screen.battlemap=assignment;screen.battlemapConfirmed=false;renderScreens();
  }
  document.querySelector('#battlemapCancel').onclick=requestBattlemapClose;
  document.querySelector('#battlemapMinimize')?.addEventListener('click',minimizeBattlemap);
  battlemapDialog.addEventListener('cancel',event=>{event.preventDefault();minimizeBattlemap();});
  battlemapDialog.addEventListener('close',()=>{if(battlemapDialog.open||battlemapEdit?.minimized)return;if(liveTimer!==null){clearTimeout(liveTimer);liveTimer=null;}hideBattlemapRuler();releaseBattlemapTools();releaseLayerBitmaps();battlemapEdit=null;releaseBattlemapSource();fogPreviewMask=null;previewSurface=null;battlemapDrag=null;if(battlemapPreviewFrame)cancelAnimationFrame(battlemapPreviewFrame);battlemapPreviewFrame=0;});
  document.querySelector('#battlemapCalibrate').onclick=()=>{
    try{
      const grid=battlemapField('grid').value;
      if(grid==='none')throw Error('grid');
      const size=battlemapField('cellSize').valueAsNumber*(grid==='square'?1:Math.sqrt(3));
      const zoom=globalThis.stagebornBattlemapGeometry.physicalZoom(size,battlemapField('millimeters').valueAsNumber,battlemapField('pixelsPerMm').valueAsNumber);
      if(zoom<.01||zoom>32)throw Error('zoom');
      battlemapField('zoom').value=zoom*100;if(battlemapEdit)battlemapEdit.liveFailed=false;battlemapError('');redrawBattlemapPreview();
    }catch{battlemapError('Недопустимые настройки карты.');}
  };
  battlemapForm.addEventListener('submit',event=>{
    event.preventDefault();
    const edit=battlemapEdit;
    if(!edit?.screen||battlemapLocalTarget(edit.id)!==edit.screen||edit.screen.webMode==='battle'){battlemapError('Выбери один локальный подключённый экран.');return;}
    if(edit.screen.battlemapWorld){switchLocalBattlemapWorld(edit.id,edit.screen);refreshBattlemapEditor();return;}
    try{
      if(battlemapFreezeCommands?.has(edit.id)){battlemapError('Ожидание подтверждения экрана…');return;}
      if(battlemapCommands.has(edit.id))return;
      edit.liveFailed=false;
      hideBattlemapRuler();
      const doc=readBattlemapFields(edit.doc);
      sendBattlemapTool(null);redrawBattlemapPreview();
      const assets=doc.layers.map(l=>({id:l.id,file:layerFiles.get(l.id)}));
      if(assets.some(a=>!globalThis.stagebornBattlemapAssets.available(a.file)))throw Error('missing layer');
      const assignment={file:edit.file,doc,layerFiles:assets,kind:edit.kind};
      battlemapError('Ожидание подтверждения экрана…');
      submitBattlemap(edit.id,edit.screen,assignment,(ok,reason)=>{
        if(battlemapEdit!==edit||reason==='superseded')return;
        edit.liveFailed=!ok;
        if(ok){battlemapError('Карта подтверждена экраном.');scheduleBattlemapLive();}
        else{edit.closeRequested=false;edit.thawRequested=false;refreshBattlemapEditor();battlemapError('Экран не подтвердил карту. Повтори синхронизацию.');}
      });
    }catch{battlemapError('Недопустимые настройки карты.');}
  });
