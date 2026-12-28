// SPDX-License-Identifier: AGPL-3.0-only
function parseSource(value){
  if(typeof value!=='string'||value.length>4096)throw Error('Invalid URL');
  const u=new URL(value);
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port==='8765')throw Error('Invalid Web Source URL');
  return u;
}
function allowedRequest(value,origin){
  try{
    const u=new URL(value);
    if(u.protocol==='ws:')u.protocol='http:';
    if(u.protocol==='wss:')u.protocol='https:';
    return parseSource(u.href).origin===origin;
  }catch{return false;}
}
function normalizeTransition(settings){
  const requested=settings?.transition;
  const mode=requested==='mist'?'fog':['fade','shadow','radiance','sunblind','fog','none'].includes(requested)?requested:'fade';
  const seconds=Number(settings?.duration);
  const duration=Math.max(500,Math.min(8000,(Number.isFinite(seconds)&&seconds>0?seconds:3)*1000));
  return {mode,duration};
}
// Chromium page zoom enlarges the CSS viewport without changing native view bounds.
function controlZoom(width,height,minimumWidth=1024,minimumHeight=768){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return 1;
  return Math.max(0.25,Math.min(1,width/minimumWidth,height/minimumHeight));
}
function createWebSources({WebContentsView,session,BrowserWindow,getController,diagnostics=()=>{}}){
  const states=new Map(),configured=new Set();
  function report(event,s){
    try{diagnostics(event,{activeViews:states.size,visible:!!s?.visible,control:!!s?.control,rendererPid:s?.view.webContents.getOSProcessId?.()});}catch{}
  }
  function attach(win,s){
    if(!s.attached){win.contentView.addChildView(s.view);s.attached=true;}
  }
  function detach(win,s){
    if(s.attached){if(!win.isDestroyed())win.contentView.removeChildView(s.view);s.attached=false;}
  }
  function dispose(win){
    const s=states.get(win);if(!s)return;
    states.delete(win);s.clearStill?.();
    win.removeListener('resize',s.resize);
    win.removeListener('closed',s.close);
    if(s.docked){s.restoreDock();detach(win,s);}
    else if(s.control&&!s.control.isDestroyed()){s.control.contentView.removeChildView(s.view);s.control.destroy();}
    else detach(win,s);
    if(!s.view.webContents.isDestroyed())s.view.webContents.close();report('dispose',s);
  }
  function dockBounds(parent,value){
    const [width,height]=parent.getContentSize();
    const n=x=>Number.isFinite(x)?Math.round(x):0;
    const left=n(value?.x),top=n(value?.y);
    const x=Math.max(0,Math.min(width,left)),y=Math.max(0,Math.min(height,top));
    const right=Math.max(x,Math.min(width,left+Math.max(0,n(value?.width))));
    const bottom=Math.max(y,Math.min(height,top+Math.max(0,n(value?.height))));
    return {x,y,width:right-x,height:bottom-y};
  }
  async function openDock(win,s,settings){
    const parent=getController(),wc=s.view.webContents;
    const previousZoom=wc.getZoomFactor?.()||1;
    let appliedZoom=previousZoom;
    const applyZoom=factor=>{if(Math.abs(appliedZoom-factor)<0.0001)return;wc.setZoomFactor?.(factor);appliedZoom=factor;};
    if(!parent||parent.isDestroyed())throw Error('Controller closed');
    let still=null;
    if(s.visible){try{const image=await deadline(wc.capturePage(),1500);if(!image.isEmpty()){still=new WebContentsView({webPreferences:{partition:'stageborn-transition',sandbox:true,contextIsolation:true,nodeIntegration:false}});still.webContents.setWindowOpenHandler(()=>({action:'deny'}));still.webContents.on('will-navigate',e=>e.preventDefault());await deadline(still.webContents.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<body style="margin:0;background:black"><img style="width:100vw;height:100vh;object-fit:contain" src="'+image.toDataURL()+'"></body>')),3000);}}catch{if(still&&!still.webContents.isDestroyed())still.webContents.close();still=null;}}
    if(states.get(win)!==s||win.isDestroyed()||parent.isDestroyed()){if(still&&!still.webContents.isDestroyed())still.webContents.close();throw Error('Screen closed');}
    const resizeStill=()=>{if(still&&!win.isDestroyed()){const [width,height]=win.getContentSize();still.setBounds({x:0,y:0,width,height});}};
    const restore=()=>{
      if(!s.docked)return;
      s.docked=false;s.control=null;
      if(!parent.isDestroyed())parent.contentView.removeChildView(s.view);
      parent.removeListener('closed',restore);
      if(still){win.removeListener('resize',resizeStill);if(!win.isDestroyed())win.contentView.removeChildView(still);if(!still.webContents.isDestroyed())still.webContents.close();}
      if(wc.isDestroyed())return;
      applyZoom(previousZoom);
      if(states.get(win)!==s||win.isDestroyed())return;
      if(s.visible&&!s.failed)attach(win,s);s.resize();s.view.setVisible(s.visible&&!s.failed);wc.setAudioMuted(!s.visible||!!s.failed);
    };
    s.control=parent;s.docked=true;s.restoreDock=restore;
    s.updateDock=value=>{const bounds=dockBounds(parent,value);s.view.setBounds(bounds);const visible=bounds.width>0&&bounds.height>0;if(visible)applyZoom(controlZoom(bounds.width,bounds.height));s.view.setVisible(visible);};
    parent.once('closed',restore);
    try{detach(win,s);if(still){resizeStill();win.contentView.addChildView(still);win.on('resize',resizeStill);}parent.contentView.addChildView(s.view);s.updateDock(settings.bounds);wc.setAudioMuted(true);wc.focus();report('control-open',s);}catch(error){restore();throw error;}
  }
  async function openControl(win,s){
    if(!BrowserWindow||!getController)throw Error('Control unavailable');
    if(s.control&&!s.control.isDestroyed()){s.control.focus();return;}
    const parent=getController();
    if(!parent||parent.isDestroyed())throw Error('Controller closed');
    const bounds=parent.getBounds(),width=Math.min(1100,bounds.width-40),height=Math.min(760,bounds.height-40);
    const popup=new BrowserWindow({parent,modal:true,show:false,width,height,x:Math.round(bounds.x+(bounds.width-width)/2),y:Math.round(bounds.y+(bounds.height-height)/2),title:'Stageborn — Web Source Control',autoHideMenuBar:true,backgroundColor:'#17110d',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
    const wc=s.view.webContents;
    let still;
    if(s.visible){try{const image=await deadline(wc.capturePage(),1500);if(!image.isEmpty()){still=new WebContentsView({webPreferences:{partition:'stageborn-transition',sandbox:true,contextIsolation:true,nodeIntegration:false}});still.webContents.setWindowOpenHandler(()=>({action:'deny'}));still.webContents.on('will-navigate',e=>e.preventDefault());still.webContents.on('will-redirect',e=>e.preventDefault());await deadline(still.webContents.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<body style="margin:0;background:black"><img style="width:100vw;height:100vh;object-fit:contain" src="'+image.toDataURL()+'"></body>')),3000);}}catch{if(still&&!still.webContents.isDestroyed())still.webContents.close();still=null;}}
    if(states.get(win)!==s||win.isDestroyed()||popup.isDestroyed()){if(still&&!still.webContents.isDestroyed())still.webContents.close();if(!popup.isDestroyed())popup.destroy();throw Error('Screen closed');}
    const clearStill=()=>{if(!still)return;win.removeListener('resize',resizeStill);if(!win.isDestroyed())win.contentView.removeChildView(still);if(!still.webContents.isDestroyed())still.webContents.close();still=null;};
    const resizeStill=()=>{if(still&&!win.isDestroyed()){const [width,height]=win.getContentSize();still.setBounds({x:0,y:0,width,height});}};
    s.clearStill=clearStill;
    const resize=()=>{if(!popup.isDestroyed()){const [width,height]=popup.getContentSize();s.view.setBounds({x:0,y:0,width,height});}};
    const key=(event,input)=>{if(input.type==='keyDown'&&input.key==='Escape'){event.preventDefault();popup.close();}};
    function restore(){
      if(s.control!==popup)return;
      s.control=null;clearStill();wc.removeListener('before-input-event',key);
      if(states.get(win)!==s||win.isDestroyed()||wc.isDestroyed())return;
      if(!popup.isDestroyed())popup.contentView.removeChildView(s.view);
      if(s.visible&&!s.failed)attach(win,s);else detach(win,s);s.resize();s.view.setVisible(s.visible&&!s.failed);wc.setAudioMuted(!s.visible||!!s.failed);report('control-close',s);
    }
    popup.on('close',restore);popup.on('closed',restore);
    popup.on('resize',resize);
    s.control=popup;
    try{
      detach(win,s);if(still){resizeStill();win.contentView.addChildView(still);win.on('resize',resizeStill);}popup.contentView.addChildView(s.view);
      resize();s.view.setVisible(true);wc.setAudioMuted(true);wc.on('before-input-event',key);
      popup.show();wc.focus();report('control-open',s);
    }catch(error){restore();if(!popup.isDestroyed())popup.destroy();throw error;}
  }
  const switching=new Set();
  function deadline(promise,ms){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Web Source timeout')),ms);})]).finally(()=>clearTimeout(timer));}
  async function transition(win,settings,apply){
    if(win.isDestroyed())throw Error('Screen closed');
    const {mode,duration}=normalizeTransition(settings);
    if(mode==='none')return apply();
    let snapshot=null;if(mode==='fade'){try{const source=states.get(win);const wc=source?.visible?source.view.webContents:win.webContents;const image=await deadline(wc.capturePage(),1500);if(!image.isEmpty())snapshot=image.toDataURL();}catch{}}
    const curtain=new WebContentsView({webPreferences:{partition:'stageborn-transition',sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false}});
    const wc=curtain.webContents;
    wc.setWindowOpenHandler(()=>({action:'deny'}));
    wc.on('will-navigate',e=>e.preventDefault());
    wc.on('will-redirect',e=>e.preventDefault());
    curtain.setBackgroundColor('#00000000');
    const resize=()=>{if(!win.isDestroyed()){const [width,height]=win.getContentSize();curtain.setBounds({x:0,y:0,width,height});}};
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const frames=()=>deadline(wc.executeJavaScript('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))'),3000);
    let attached=false,applied=false;
    try{
      await deadline(wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(snapshot?'<body style="margin:0;background:transparent"><img id="veil" style="width:100vw;height:100vh;object-fit:fill" src="'+snapshot+'"></body>':require('./web-transition.cjs'))),5000);
      if(win.isDestroyed())throw Error('Screen closed');
      if(snapshot)await deadline(wc.executeJavaScript("document.getElementById('veil').decode()"),3000);
      resize();win.on('resize',resize);win.contentView.addChildView(curtain);attached=true;
      await frames();
      if(!snapshot)await deadline(wc.executeJavaScript('phase('+JSON.stringify(mode==='fade'?'shadow':mode)+',0,.5,'+duration/2+')'),duration+2000);
      // Let the opaque midpoint (or decoded snapshot) reach the compositor.
      await frames();
      if(win.isDestroyed())throw Error('Screen closed');
      await apply();applied=true;
      // Re-adding an existing Electron child moves it to the top.
      win.contentView.addChildView(curtain);
      await frames();
      if(snapshot){await deadline(wc.executeJavaScript("new Promise(resolve=>{const veil=document.getElementById('veil');veil.style.opacity='1';veil.style.transition='none';requestAnimationFrame(()=>requestAnimationFrame(()=>{veil.style.transition='opacity "+duration+"ms linear';veil.style.opacity='0';resolve();}));})"),3000);await wait(duration);}
      else await deadline(wc.executeJavaScript('phase('+JSON.stringify(mode==='fade'?'shadow':mode)+',.5,1,'+duration/2+')'),duration+2000);
      await frames();
    }catch(error){if(win.isDestroyed())throw error;if(!applied)await apply();}
    finally{
      win.removeListener('resize',resize);
      if(attached&&!win.isDestroyed())win.contentView.removeChildView(curtain);
      if(!wc.isDestroyed())wc.close();
    }
  }
  async function command(win,action,value,settings){
    if(action==='status')return {mode:states.get(win)?.visible?'battle':'world',control:!!states.get(win)?.control};
    if(!['world','battle','reset','control','prepare','control-close','control-bounds'].includes(action))throw Error('Invalid source action');
    if(action==='control-bounds'){const s=states.get(win);if(s?.docked)s.updateDock(settings?.bounds);return;}
    if(switching.has(win))throw Error('Source switch in progress');
    switching.add(win);
    try{return await change(win,action,value,settings);}finally{switching.delete(win);}
  }
  async function change(win,action,value,settings){
    let s=states.get(win);
    if(action==='control-close'){if(s?.docked)s.restoreDock();return;}
    if(action==='control-bounds'){if(s?.docked)s.updateDock(settings?.bounds);return;}
    if(s?.control){if(action==='control'){s.control.focus();return;}throw Error('Close Web Source Control first');}
    if(action==='control'){if(!s||s.failed||s.url!==parseSource(value).href){await change(win,'prepare',value);s=states.get(win);if(!s)throw Error('Web Source unavailable');s.visible=false;s.view.setVisible(false);s.view.webContents.setAudioMuted(true);}if(settings?.bounds)await openDock(win,s,settings);else await openControl(win,s);return;}
    if(action==='reset'){dispose(win);return;}
    if(action==='status')return {mode:s?.visible?'battle':'world'};
    if(action==='world'){
      if(s?.visible)await transition(win,settings,()=>{if(states.get(win)!==s)return;s.visible=false;s.view.setVisible(false);s.view.webContents.setAudioMuted(true);detach(win,s);report('world',s);});
      return;
    }
    if(action!=='battle'&&action!=='prepare')throw Error('Invalid source mode');
    const url=parseSource(value);
    if(s&&(s.url!==url.href||s.failed)){dispose(win);s=null;}
    if(!s){
      const ses=session.fromPartition('persist:stageborn-web-'+Buffer.from(url.origin).toString('hex'));
      if(!configured.has(ses)){
        ses.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false));
        ses.setPermissionCheckHandler(()=>false);
        ses.webRequest.onBeforeRequest((details,cb)=>cb({cancel:!allowedRequest(details.url,url.origin)}));
        ses.on('will-download',e=>e.preventDefault());
        configured.add(ses);
      }
      const view=new WebContentsView({webPreferences:{session:ses,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:true}});
      const wc=view.webContents;
      wc.on('render-process-gone',()=>{if(states.get(win)?.view===view)dispose(win);});
      wc.on('did-fail-load',(_event,code,_description,_url,isMainFrame)=>{if(isMainFrame&&code!==-3&&states.get(win)?.view===view){const failed=states.get(win);failed.visible=false;view.setVisible(false);wc.setAudioMuted(true);failed.failed=true;if(!failed.control)detach(win,failed);report('load-failed',failed);}});
      wc.setWindowOpenHandler(()=>({action:'deny'}));
      for(const event of ['will-navigate','will-redirect','will-frame-navigate'])wc.on(event,(e,target)=>{if(!allowedRequest(typeof target==='string'?target:target?.url||e.url,url.origin))e.preventDefault();});
      view.setVisible(false);wc.setAudioMuted(true);
      s={view,url:url.href,visible:false,attached:false};states.set(win,s);
      s.resize=()=>{if(states.get(win)!==s||win.isDestroyed()||s.control)return;const [width,height]=win.getContentSize();view.setBounds({x:0,y:0,width,height});};
      s.close=()=>dispose(win);
      win.on('resize',s.resize);win.once('closed',s.close);
      s.resize();
      s.loading=deadline(wc.loadURL(url.href),30000);
    }
    try{await s.loading;}catch{if(states.get(win)===s)dispose(win);throw Error('Web Source failed to load');}
    if(states.get(win)!==s||win.isDestroyed())throw Error('Screen closed');
    if(s.failed){dispose(win);throw Error('Web Source failed to load');}
    if(action==='prepare'){report('prepared',s);return;}
    if(!s.visible)await transition(win,settings,()=>{if(states.get(win)!==s||s.failed)throw Error('Web Source unavailable');attach(win,s);s.resize();s.view.setVisible(true);s.view.webContents.setAudioMuted(false);s.visible=true;report('battle',s);});
  }
  return {command,dispose};
}
module.exports={parseSource,allowedRequest,createWebSources,normalizeTransition,controlZoom};
