(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-document.js'));
  else root.stagebornBattlemapCatalog=factory(root.stagebornBattlemapDocument);
})(globalThis,function(model){
  'use strict';
  const KEY='stageborn.battlemaps.v1';
  function valid(entry){return !!entry&&typeof entry.id==='string'&&entry.id.length>0&&entry.id.length<=64&&typeof entry.name==='string'&&entry.name.trim().length>0&&entry.name.length<=120&&entry.map?.version===1&&model.validateMapDocument(entry.map.doc).valid;}
  function open(storage){
    let entries=[],error=null;
    try{const raw=JSON.parse(storage.getItem(KEY)||'[]');if(!Array.isArray(raw)||!raw.every(valid)||new Set(raw.map(e=>e.id)).size!==raw.length)throw Error('invalid map catalog');entries=raw;}
    catch(e){error=e;}
    const copy=x=>JSON.parse(JSON.stringify(x));
    function commit(next){if(error)throw error;storage.setItem(KEY,JSON.stringify(next));entries=next;}
    return {list:()=>copy(entries),get:id=>copy(entries.find(e=>e.id===id)||null),get error(){return error;},
      save(entry){if(!valid(entry))throw Error('invalid catalog entry');commit([...entries.filter(e=>e.id!==entry.id),copy(entry)]);},
      remove(id){commit(entries.filter(e=>e.id!==id));}};
  }
  return Object.freeze({KEY,open});
});
