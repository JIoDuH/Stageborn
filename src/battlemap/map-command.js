(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.stagebornBattlemapCommand=api;
})(globalThis,function(){
  'use strict';
  function canUpdate(old,next){
    return !!old&&old.file===next.file&&old.kind===next.kind&&old.doc.id===next.doc.id&&
      old.doc.map.width===next.doc.map.width&&old.doc.map.height===next.doc.map.height&&old.doc.map.assetId===next.doc.map.assetId&&
      old.layerFiles.length===next.layerFiles.length&&next.layerFiles.every(a=>old.layerFiles.some(b=>b.id===a.id&&b.file===a.file))&&
      old.doc.layers.length===next.doc.layers.length&&
      next.doc.layers.every(a=>old.doc.layers.some(b=>b.id===a.id&&b.assetId===a.assetId));
  }
  function liveAction(confirmed,next,{pending=false,freezePending=false,failed=false,thaw=false}={}){
    if(pending||freezePending||failed)return 'wait';
    if(!canUpdate(confirmed,next)||JSON.stringify(confirmed.doc)!==JSON.stringify(next.doc))return 'send';
    return thaw?'thaw':'idle';
  }
  function tracker({schedule=setTimeout,cancel=clearTimeout,timeout=45000}={}){
    const pending=new Map();
    function clear(id){
      const entry=pending.get(id);if(!entry)return;
      pending.delete(id);cancel(entry.timer);return entry;
    }
    function start(id,requestId,assignment,done){
      const old=clear(id);
      const entry={requestId,assignment,done,timer:null};
      pending.set(id,entry);
      entry.timer=schedule(()=>{if(pending.get(id)===entry){clear(id);done(false,'timeout');}},timeout);
      if(old)old.done(false,'superseded');
    }
    function accept(id,requestId,ok){
      const entry=pending.get(id);
      if(!entry||entry.requestId!==requestId||typeof ok!=='boolean')return false;
      clear(id);entry.done(ok,ok?'applied':'rejected',entry.assignment);return true;
    }
    function invalidate(id){const entry=clear(id);if(entry)entry.done(false,'superseded');}
    return {start,accept,invalidate,has:id=>pending.has(id)};
  }
  return Object.freeze({canUpdate,liveAction,tracker});
});
