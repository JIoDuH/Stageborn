(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-persistence.js'));
  else root.stagebornBattlemapCatalog=factory(root.stagebornBattlemapPersistence);
})(globalThis,function(persistence){
  'use strict';
  const KEY='stageborn.battlemaps.v1';
  const copy=x=>JSON.parse(JSON.stringify(x));
  function valid(entry){
    if(!entry||typeof entry.id!=='string'||!entry.id.length||entry.id.length>64||typeof entry.name!=='string'||!entry.name.trim()||entry.name.length>120)return false;
    if(entry.converted!==undefined&&typeof entry.converted!=='boolean')return false;
    if(entry.favorite!==undefined&&typeof entry.favorite!=='boolean')return false;
    if(['tags','folders'].some(key=>entry[key]!==undefined&&(!Array.isArray(entry[key])||!entry[key].every(x=>typeof x==='string'))))return false;
    try{persistence.validate(entry.map);return true;}catch{return false;}
  }
  function decode(raw){
    const entries=JSON.parse(raw??'[]');
    if(!Array.isArray(entries)||!entries.every(valid)||new Set(entries.map(e=>e.id)).size!==entries.length)throw Error('invalid map catalog');
    return entries;
  }
  function open(storage){
    let entries=[],error=null,raw=null;
    try{raw=storage.getItem(KEY);entries=decode(raw);}catch(e){error=e;}
    function commit(change){
      if(error)throw error;
      const current=storage.getItem(KEY);
      // Never overwrite a different snapshot without an explicit reopen.
      if(current!==raw)throw Error('map catalog changed; reopen before editing');
      const next=change(entries);
      const encoded=JSON.stringify(next),verified=decode(encoded);
      storage.setItem(KEY,encoded);raw=encoded;entries=verified;
    }
    return {list:()=>copy(entries),get:id=>copy(entries.find(e=>e.id===id)||null),get error(){return error;},
      save(entry){if(!valid(entry))throw Error('invalid catalog entry');commit(old=>[...old.filter(e=>e.id!==entry.id),copy(entry)]);},
      saveMany(batch){if(!Array.isArray(batch)||!batch.length||!batch.every(valid)||new Set(batch.map(e=>e.id)).size!==batch.length)throw Error('invalid map batch');const ids=new Set(batch.map(e=>e.id));commit(old=>[...old.filter(e=>!ids.has(e.id)),...copy(batch)]);},
      updateMap(id,name,map){const previous=entries.find(e=>e.id===id);const entry={...previous,id,name,map};if(!valid(entry))throw Error('invalid catalog entry');commit(old=>[...old.filter(e=>e.id!==id),copy(entry)]);},
      remove(id){commit(old=>old.filter(e=>e.id!==id));},
      removeMany(ids){if(!Array.isArray(ids)||!ids.every(id=>typeof id==='string'))throw Error('invalid map ids');const wanted=new Set(ids);commit(old=>old.filter(e=>!wanted.has(e.id)));}};
  }
  return Object.freeze({KEY,open});
});
