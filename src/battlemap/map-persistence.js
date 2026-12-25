(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-document.js'));
  else root.stagebornBattlemapPersistence=factory(root.stagebornBattlemapDocument);
})(globalThis,function(model){
  'use strict';
  const validKey=k=>typeof k==='string'&&k.length>0||Number.isSafeInteger(k)&&k>=0;
  function validate(saved){
    if(!saved||saved.version!==1||!validKey(saved.base)||!['image','video'].includes(saved.kind)||!Array.isArray(saved.layers))throw Error('invalid saved map');
    const doc=model.normalizeMapDocument(saved.doc);
    const ids=new Set(doc.layers.map(l=>l.id));
    if(saved.layers.length!==ids.size)throw Error('invalid saved layers');
    for(const item of saved.layers){
      if(!item||!validKey(item.key)||!ids.delete(item.id))throw Error('invalid saved layer');
    }
    return doc;
  }
  function serialize(assignment,key){
    const doc=model.normalizeMapDocument(assignment.doc);
    const base=assignment.file?key(assignment.file):undefined;
    if(!validKey(base)||assignment.file.missing)throw Error('missing base asset');
    const entries=assignment.layerFiles??[];
    if(!Array.isArray(entries)||entries.length!==doc.layers.length||new Set(entries.map(item=>item?.id)).size!==entries.length)throw Error('invalid saved layers');
    const layers=doc.layers.map(layer=>{
      const entry=entries.find(item=>item?.id===layer.id);
      const k=entry?.file?key(entry.file):undefined;
      if(!validKey(k)||entry.file.missing)throw Error('missing layer asset');
      return {id:layer.id,key:k};
    });
    if(!['image','video'].includes(assignment.kind))throw Error('invalid map kind');
    return {version:1,doc,base,kind:assignment.kind,layers};
  }
  function resolve(saved,lookup,kindOf){
    const doc=validate(saved),file=lookup.get(saved.base);
    if(!file||file.missing||kindOf(file)!==saved.kind)throw Error('missing base asset');
    const layerFiles=saved.layers.map(item=>{
      const file=lookup.get(item.key);
      if(!file||file.missing||kindOf(file)!=='image')throw Error('missing layer asset');
      return {id:item.id,file};
    });
    return {doc,file,kind:saved.kind,layerFiles};
  }
  return Object.freeze({serialize,resolve,validate});
});
