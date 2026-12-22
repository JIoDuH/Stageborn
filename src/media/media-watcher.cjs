// SPDX-License-Identifier: AGPL-3.0-only
const fs=require('node:fs');
const path=require('node:path');

// Watch directories rather than file inodes to detect atomic replacements.
function createMediaWatcher({notify,watch=fs.watch,stat=fs.promises.stat,delay=100,retryDelay=5000}){
  const dirs=new Map();
  let closed=false;
  function active(entry){return !closed&&dirs.get(entry.dir)===entry;}
  function schedule(entry,file){
    clearTimeout(entry.timers.get(file));
    const token={};
    entry.versions.set(file,token);
    entry.timers.set(file,setTimeout(async()=>{
      entry.timers.delete(file);
      const current=()=>active(entry)&&entry.files.has(file)&&entry.versions.get(file)===token;
      if(!current())return;
      let state;
      try{const s=await stat(file);state={missing:!s.isFile(),size:s.size,lastModified:s.mtimeMs};}
      catch(error){if(!['ENOENT','ENOTDIR'].includes(error.code))return;state={missing:true};}
      if(current())notify({path:file,...state});
    },delay));
  }
  function detach(entry){
    const watcher=entry.watcher;
    entry.watcher=null;
    watcher?.close();
    for(const timer of entry.timers.values())clearTimeout(timer);
    entry.timers.clear();
    entry.versions.clear();
  }
  function retry(entry){
    if(!active(entry)||entry.retry)return;
    entry.retry=setTimeout(()=>{
      entry.retry=null;
      if(active(entry))attach(entry,true);
    },retryDelay);
    entry.retry.unref?.();
  }
  function attach(entry,recheck=false){
    try{
      const watcher=watch(entry.dir,{persistent:false},(_event,name)=>{
        if(!active(entry)||entry.watcher!==watcher)return;
        for(const file of entry.files)if(!name||path.basename(file)===String(name))schedule(entry,file);
      });
      entry.watcher=watcher;
      watcher.on('error',()=>{
        if(!active(entry)||entry.watcher!==watcher)return;
        detach(entry);
        for(const file of entry.files)notify({path:file,watchUnavailable:true});
        retry(entry);
      });
      if(recheck)for(const file of entry.files)schedule(entry,file);
      return true;
    }catch{retry(entry);return false;}
  }
  function remove(entry){
    dirs.delete(entry.dir);
    clearTimeout(entry.retry);
    detach(entry);
  }
  function sync(files){
    if(closed)return [];
    const wanted=new Map(),failed=[];
    for(const file of files){
      if(typeof file!=='string'||!path.isAbsolute(file))continue;
      const dir=path.dirname(file);
      if(!wanted.has(dir))wanted.set(dir,new Set());
      wanted.get(dir).add(file);
    }
    for(const entry of dirs.values())if(!wanted.has(entry.dir))remove(entry);
    for(const [dir,paths] of wanted){
      let entry=dirs.get(dir);
      if(!entry){
        entry={dir,files:paths,timers:new Map(),versions:new Map(),watcher:null,retry:null};
        dirs.set(dir,entry);
        if(!attach(entry))failed.push(...paths);
        continue;
      }
      for(const file of entry.files)if(!paths.has(file)){
        clearTimeout(entry.timers.get(file));entry.timers.delete(file);entry.versions.delete(file);
      }
      entry.files=paths;
      if(!entry.watcher)failed.push(...paths);
    }
    return failed;
  }
  return {sync,close(){closed=true;for(const entry of dirs.values())remove(entry);}};
}
module.exports={createMediaWatcher};
