// SPDX-License-Identifier: AGPL-3.0-only
const fs=require('node:fs');
const path=require('node:path');

// Watch parent directories, not file inodes: atomic replacements must be visible.
function createMediaWatcher({notify,watch=fs.watch,stat=fs.promises.stat,delay=100}){
  const dirs=new Map();
  let closed=false;
  function schedule(entry,file){
    clearTimeout(entry.timers.get(file));
    entry.timers.set(file,setTimeout(async()=>{
      entry.timers.delete(file);
      if(closed||dirs.get(entry.dir)!==entry||!entry.files.has(file))return;
      let state;
      try{const s=await stat(file);state={missing:!s.isFile(),size:s.size,lastModified:s.mtimeMs};}
      catch(error){if(!['ENOENT','ENOTDIR'].includes(error.code))return;state={missing:true};}
      if(!closed&&dirs.get(entry.dir)===entry&&entry.files.has(file))notify({path:file,...state});
    },delay));
  }
  function remove(entry){
    dirs.delete(entry.dir);
    entry.watcher.close();
    for(const timer of entry.timers.values())clearTimeout(timer);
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
        entry={dir,files:paths,timers:new Map()};
        try{
          entry.watcher=watch(dir,{persistent:false},(_event,name)=>{
            for(const file of entry.files)if(!name||path.basename(file)===String(name))schedule(entry,file);
          });
          entry.watcher.on('error',()=>{if(dirs.get(dir)===entry){remove(entry);for(const file of entry.files)notify({path:file,watchUnavailable:true});}});
          dirs.set(dir,entry);
        }catch{failed.push(...paths);continue;}
      }
      for(const [file,timer] of entry.timers)if(!paths.has(file)){clearTimeout(timer);entry.timers.delete(file);}
      entry.files=paths;
    }
    return failed;
  }
  return {sync,close(){closed=true;for(const entry of dirs.values())remove(entry);}};
}
module.exports={createMediaWatcher};
