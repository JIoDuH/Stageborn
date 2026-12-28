// SPDX-License-Identifier: AGPL-3.0-only
const {isScreenPath}=require('../network/screen-links.cjs');
const {aliasForPath}=require('../network/screen-pairing.cjs');
function receiverURL(argv){
 const i=argv.indexOf('--receiver');
 if(i<0)return null;
 let url;try{url=new URL(argv[i+1]);}catch{throw Error('Invalid Stageborn receiver URL');}
 if(url.protocol!=='http:'||url.port!=='8766'||url.username||url.password||!(isScreenPath(url.pathname)||aliasForPath(url.pathname))||url.search||url.hash)throw Error('Invalid Stageborn receiver URL');
 return url.href;
}
function receiverPreferences(){return {nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required',partition:'stageborn-receiver'};}
function openReceiver({BrowserWindow,url}){
 const win=new BrowserWindow({width:960,height:540,autoHideMenuBar:true,backgroundColor:'#000000',webPreferences:receiverPreferences()});
 const origin=new URL(url).origin,wc=win.webContents;
 const allowed=target=>{try{return new URL(target).origin===origin&&new URL(target).pathname===new URL(url).pathname;}catch{return false;}};
 wc.on('will-navigate',(event,target)=>{if(!allowed(target))event.preventDefault();});
 wc.on('will-redirect',(event,target)=>{if(!allowed(target))event.preventDefault();});
 wc.setWindowOpenHandler(()=>({action:'deny'}));
 wc.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
 wc.session.setPermissionCheckHandler(()=>false);
 return {win,ready:win.loadURL(url)};
}
module.exports={receiverURL,receiverPreferences,openReceiver};
