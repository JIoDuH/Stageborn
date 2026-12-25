const {contextBridge,ipcRenderer,webUtils}=require('electron');
contextBridge.exposeInMainWorld('stagebornFiles',{register(file){const path=webUtils.getPathForFile(file);return path?ipcRenderer.invoke('stageborn-register-file',path,file.type):Promise.resolve(null);},scan(files){return ipcRenderer.invoke("stageborn-scan-drop",files.map(f=>webUtils.getPathForFile(f)).filter(Boolean));},reveal(path){return ipcRenderer.invoke("stageborn-reveal",path);},watch(paths){return ipcRenderer.invoke('stageborn-watch-media',paths);},onState(callback){ipcRenderer.on('stageborn-media-state',(_event,state)=>callback(state));},restore(path,type){return ipcRenderer.invoke('stageborn-register-file',path,type);}});

contextBridge.exposeInMainWorld('stagebornWindow',{onClose:fn=>{ipcRenderer.on('stageborn-close-request',()=>fn());},action:action=>ipcRenderer.invoke('stageborn-window-action',action)});

contextBridge.exposeInMainWorld('stagebornWebSource',{command:(id,action,url,settings)=>ipcRenderer.invoke('stageborn-web-source',id,action,url,settings)});

contextBridge.exposeInMainWorld('stagebornApp',{version:()=>ipcRenderer.invoke('stageborn-app-version')});
