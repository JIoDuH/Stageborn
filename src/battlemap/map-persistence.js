(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-document.js'));
  else root.stagebornBattlemapPersistence=factory(root.stagebornBattlemapDocument);
})(globalThis,function(model){
  'use strict';
  const validKey=k=>typeof k==='string'&&k.length>0||Number.isSafeInteger(k)&&k>=0;
  function serialize(assignment,key){
    const doc=model.normalizeMapDocument(assignment.doc);
    const base=key(assignment.file);
    if(!validKey(base)||assignment.file.missing)throw Error('missing base asset');
    const layers=doc.layers.map(layer=>{
      const entry=assignment.layerFiles?.find(item=>item.id===layer.id);
      const k=entry&&key(entry.file);
      if(!validKey(k)||entry.file.missing)throw Error('missing layer asset');
      return {id:layer.id,key:k};
    });
    if(!['image','video'].includes(assignment.kind))throw Error('invalid map kind');
    return {version:1,doc,base,kind:assignment.kind,layers};
  }
  function resolve(saved,lookup,kindOf){
    if(!saved||saved.version!==1||!validKey(saved.base)||!['image','video'].includes(saved.kind)||!Array.isArray(saved.layers))throw Error('invalid saved map');
    const doc=model.normalizeMapDocument(saved.doc),file=lookup.get(saved.base);
    if(!file||file.missing||kindOf(file)!==saved.kind)throw Error('missing base asset');
    if(saved.layers.length!==doc.layers.length)throw Error('invalid saved layers');
    const ids=new Set();
    const layerFiles=saved.layers.map(item=>{
      if(!item||!validKey(item.key)||ids.has(item.id)||!doc.layers.some(l=>l.id===item.id))throw Error('invalid saved layer');
      ids.add(item.id);
      const file=lookup.get(item.key);
      if(!file||file.missing||kindOf(file)!=='image')throw Error('missing layer asset');
      return {id:item.id,file};
    });
    return {doc,file,kind:saved.kind,layerFiles};
  }
  return Object.freeze({serialize,resolve});
});
