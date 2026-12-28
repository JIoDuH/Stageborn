// Copyright (c) 2026 JIoDuH
// SPDX-License-Identifier: AGPL-3.0-only
const {app,BrowserWindow,dialog,shell,session,ipcMain,WebContentsView}=require('electron');
const path=require('node:path');
// Stageborn is an operator-controlled desktop playback application. Apply before Chromium starts.
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
const {startServer}=require('../network/desktop-server.cjs');
const root=path.resolve(__dirname,'../..');
const origin='http://127.0.0.1:8765';
let controller,server,stopPerformanceDiagnostics;
const children=new Set();
const webSources=require('./web-source.cjs').createWebSources({WebContentsView,session,BrowserWindow,getController:()=>controller,diagnostics:(event,state)=>{
  if(process.env.STAGEBORN_WEB_DIAGNOSTICS!=='1')return;
  console.info('[Web Source metrics]',JSON.stringify({event,...state,gpu:app.getGPUFeatureStatus(),processes:app.getAppMetrics().map(({pid,type,cpu,memory})=>({pid,type,cpu,memory}))}));
}});
const prefs={nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required'};
function local(url){try{return new URL(url).origin===origin;}catch{return false;}}
function screenURL(url){try{const u=new URL(url);return u.origin===origin&&u.pathname==='/screen.html'&&/^screen-\d+$/.test(u.searchParams.get('id')||'');}catch{return false;}}
function guard(win,isController=false){
  win.webContents.on('will-navigate',(e,url)=>{if(!local(url))e.preventDefault();});
  win.webContents.on('will-redirect',(e,url)=>{if(!local(url))e.preventDefault();});
  win.webContents.setWindowOpenHandler(({url})=>{
    if(isController&&screenURL(url))return {action:'allow',overrideBrowserWindowOptions:{width:960,height:540,show:false,backgroundColor:"#000000",autoHideMenuBar:true,icon:path.join(root,'assets/branding/icon.png'),webPreferences:prefs}};
    if(['https://github.com/JIoDuH/Stageborn','https://boosty.to/jioduh'].includes(url))shell.openExternal(url).catch(console.error);
    return {action:'deny'};
  });
}
const receiver=require('./receiver.cjs');
let receiverTarget=null,receiverError=null;
try{receiverTarget=receiver.receiverURL(process.argv);}catch(error){receiverError=error;}
if(receiverTarget||receiverError){
 app.whenReady().then(async()=>{
   if(receiverError)throw receiverError;
   const {win,ready}=receiver.openReceiver({BrowserWindow,url:receiverTarget});
   win.on('closed',()=>app.quit());
   await ready;
 }).catch(error=>{dialog.showErrorBox('Stageborn Receiver',error.message);app.quit();});
 app.on('window-all-closed',()=>app.quit());
}
else if(!app.requestSingleInstanceLock())app.quit();
else {
 app.on('second-instance',()=>{if(controller&&!controller.isDestroyed()){if(controller.isMinimized())controller.restore();controller.focus();}});
 app.whenReady().then(async()=>{
   if(process.env.STAGEBORN_PERFORMANCE==='1'){
     stopPerformanceDiagnostics=require('./performance.cjs').startPerformanceDiagnostics(app);
   }
   server=await startServer(root);
   session.defaultSession.setPermissionRequestHandler((wc,permission,callback,details)=>callback(local(details.requestingUrl||wc.getURL())&&permission==='speaker-selection'));
   session.defaultSession.setPermissionCheckHandler((wc,permission,requestingOrigin)=>local(requestingOrigin)&&permission==='speaker-selection');
   controller=new BrowserWindow({width:1440,height:900,minWidth:800,minHeight:600,frame:false,autoHideMenuBar:true,icon:path.join(root,'assets/branding/icon.png'),webPreferences:{...prefs,preload:path.join(root,"src/preload/preload.cjs")}});
   ipcMain.handle("stageborn-register-file",(event,file,type)=>{if(event.sender!==controller.webContents||event.senderFrame?.url!==controller.webContents.getURL())throw Error("Unauthorized");return require("../network/network.cjs").register(file,type);});
   const authorize=event=>{if(event.sender!==controller.webContents||event.senderFrame!==controller.webContents.mainFrame)throw Error('Unauthorized');};
   const mediaWatcher=require('../media/media-watcher.cjs').createMediaWatcher({notify:state=>{if(!controller.isDestroyed())controller.webContents.send('stageborn-media-state',state);}});
   controller.once('closed',()=>mediaWatcher.close());
   ipcMain.handle('stageborn-watch-media',(event,files)=>{authorize(event);if(!Array.isArray(files)||files.some(f=>typeof f!=='string'||!path.isAbsolute(f)))throw Error('Invalid media paths');return mediaWatcher.sync(files);});
   ipcMain.handle('stageborn-app-version',event=>{authorize(event);return app.getVersion();});
   ipcMain.handle('stageborn-web-source',async(event,id,action,url,settings)=>{
     authorize(event);
     if(typeof id!=='string'||!/^screen-\d+$/.test(id))throw Error('Invalid screen');
     const win=[...children].find(w=>!w.isDestroyed()&&screenURL(w.webContents.getURL())&&new URL(w.webContents.getURL()).searchParams.get('id')===id);
     if(!win)throw Error('Локальный экран недоступен');
     return webSources.command(win,action,url,settings);
   });
   ipcMain.handle('stageborn-scan-drop',async(event,roots)=>{authorize(event);return require('../media/drop-import.cjs').scan(roots);});
   ipcMain.handle('stageborn-reveal',(event,file)=>{authorize(event);if(typeof file==='string'&&path.isAbsolute(file))shell.showItemInFolder(file);});
   let closeGuard=false;
   controller.on('close',event=>{
     if(!closeGuard||controller.webContents.isDestroyed()||controller.webContents.isCrashed())return;
     event.preventDefault();
     controller.webContents.send('stageborn-close-request');
   });
   controller.webContents.on('did-start-navigation',(_event,_url,inPlace,mainFrame)=>{if(mainFrame&&!inPlace)closeGuard=false;});
   ipcMain.handle('stageborn-window-action',(event,action)=>{
     if(event.sender!==controller.webContents||event.senderFrame!==controller.webContents.mainFrame)throw Error('Unauthorized');
     if(action==='minimize')controller.minimize();
     else if(action==='maximize'){if(controller.isMaximized())controller.unmaximize();else controller.maximize();}
     else if(action==='guard-close')closeGuard=true;
     else if(action==='close'){closeGuard=false;controller.close();}
   });
   guard(controller,true);
   controller.webContents.on('did-create-window',win=>{children.add(win);guard(win);win.once("ready-to-show",()=>{if(!win.isDestroyed())win.show();});win.on('closed',()=>children.delete(win));});
   controller.on('closed',()=>{for(const win of children)if(!win.isDestroyed())win.destroy();app.quit();});
   await controller.loadURL(origin+'/?v=stageborn-media-engine-1');
 }).catch(err=>{dialog.showErrorBox('Stageborn',`Не удалось запустить приложение. Закройте браузерную версию Stageborn, если порт 8765 занят.\n${err.message}`);app.quit();});
 app.on('window-all-closed',()=>app.quit());
 app.on('will-quit',()=>{stopPerformanceDiagnostics?.();require('../network/network.cjs').close();if(server)server.close();});
}
