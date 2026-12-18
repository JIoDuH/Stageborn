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
function createWebSources({WebContentsView,session}){
  const states=new Map(),configured=new Set();
  function dispose(win){
    const s=states.get(win);if(!s)return;
    states.delete(win);
    win.removeListener('resize',s.resize);
    win.removeListener('closed',s.close);
    if(!win.isDestroyed())win.contentView.removeChildView(s.view);
    if(!s.view.webContents.isDestroyed())s.view.webContents.close();
  }
  const switching=new Set();
  function deadline(promise,ms){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Web Source timeout')),ms);})]).finally(()=>clearTimeout(timer));}
  async function transition(win,settings,apply){
    if(win.isDestroyed())throw Error('Screen closed');
    if(!settings||settings.transition==='none')return apply();
    const duration=Math.max(500,Math.min(8000,(Number(settings.duration)||3)*1000));
    const color=['radiance','sunblind'].includes(settings.transition)?'#fff':'#000';
    const curtain=new WebContentsView({webPreferences:{partition:'stageborn-transition',sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false}});
    const wc=curtain.webContents;
    wc.setWindowOpenHandler(()=>({action:'deny'}));
    wc.on('will-navigate',e=>e.preventDefault());
    wc.on('will-redirect',e=>e.preventDefault());
    curtain.setBackgroundColor('#00000000');
    const resize=()=>{if(!win.isDestroyed()){const [width,height]=win.getContentSize();curtain.setBounds({x:0,y:0,width,height});}};
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    let attached=false,applied=false;
    try{
      await deadline(wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<body style="margin:0;background:transparent"><div id="veil" style="position:fixed;inset:0;background:'+color+';opacity:0;transition:opacity '+duration/2+'ms linear"></div>')),5000);
      if(win.isDestroyed())throw Error('Screen closed');
      resize();win.on('resize',resize);win.contentView.addChildView(curtain);attached=true;
      await wc.executeJavaScript("document.getElementById('veil').style.opacity='1'");
      await wait(duration/2);
      if(win.isDestroyed())throw Error('Screen closed');
      await apply();applied=true;
      await wc.executeJavaScript("document.getElementById('veil').style.opacity='0'");
      await wait(duration/2);
    }catch(error){if(win.isDestroyed())throw error;if(!applied)await apply();}
    finally{
      win.removeListener('resize',resize);
      if(attached&&!win.isDestroyed())win.contentView.removeChildView(curtain);
      if(!wc.isDestroyed())wc.close();
    }
  }
  async function command(win,action,value,settings){
    if(action==='status')return {mode:states.get(win)?.visible?'battle':'world'};
    if(switching.has(win))throw Error('Source switch in progress');
    switching.add(win);
    try{return await change(win,action,value,settings);}finally{switching.delete(win);}
  }
  async function change(win,action,value,settings){
    let s=states.get(win);
    if(action==='reset'){dispose(win);return;}
    if(action==='status')return {mode:s?.visible?'battle':'world'};
    if(action==='world'){
      if(s?.visible)await transition(win,settings,()=>{if(states.get(win)!==s)return;s.visible=false;s.view.setVisible(false);s.view.webContents.setAudioMuted(true);});
      return;
    }
    if(action!=='battle')throw Error('Invalid source mode');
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
      const view=new WebContentsView({webPreferences:{session:ses,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false}});
      const wc=view.webContents;
      wc.on('render-process-gone',()=>{if(states.get(win)?.view===view)dispose(win);});
      wc.on('did-fail-load',(_event,code,_description,_url,isMainFrame)=>{if(isMainFrame&&code!==-3&&states.get(win)?.view===view){const failed=states.get(win);failed.visible=false;view.setVisible(false);wc.setAudioMuted(true);failed.failed=true;}});
      wc.setWindowOpenHandler(()=>({action:'deny'}));
      for(const event of ['will-navigate','will-redirect','will-frame-navigate'])wc.on(event,(e,target)=>{if(!allowedRequest(typeof target==='string'?target:target?.url||e.url,url.origin))e.preventDefault();});
      view.setVisible(false);wc.setAudioMuted(true);
      win.contentView.addChildView(view);
      s={view,url:url.href,visible:false};states.set(win,s);
      s.resize=()=>{if(states.get(win)!==s||win.isDestroyed())return;const [width,height]=win.getContentSize();view.setBounds({x:0,y:0,width,height});};
      s.close=()=>dispose(win);
      win.on('resize',s.resize);win.once('closed',s.close);
      s.resize();
      s.loading=deadline(wc.loadURL(url.href),30000);
    }
    try{await s.loading;}catch{if(states.get(win)===s)dispose(win);throw Error('Web Source failed to load');}
    if(states.get(win)!==s||win.isDestroyed())throw Error('Screen closed');
    if(s.failed){dispose(win);throw Error('Web Source failed to load');}
    if(!s.visible)await transition(win,settings,()=>{if(states.get(win)!==s||s.failed)throw Error('Web Source unavailable');s.view.setVisible(true);s.view.webContents.setAudioMuted(false);s.visible=true;});
  }
  return {command,dispose};
}
module.exports={parseSource,allowedRequest,createWebSources};
