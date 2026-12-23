(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-document.js'));
  else root.stagebornBattlemapLayers=factory(root.stagebornBattlemapDocument);
})(globalThis,function(model){
  'use strict';
  const ordered=doc=>[...doc.layers].sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id,'en'));
  function replace(doc,layers){return model.normalizeMapDocument({...doc,layers:layers.map((layer,order)=>({...layer,order}))});}
  function add(doc,layer){return replace(doc,[...ordered(doc),{visible:true,locked:false,opacity:1,...layer}]);}
  function change(doc,id,patch){
    if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('invalid layer patch');
    const layer=doc.layers.find(l=>l.id===id);
    if(!layer)throw Error('unknown layer');
    const allowed=['name','visible','locked','opacity','bounds'];
    if(Object.keys(patch).some(k=>!allowed.includes(k)))throw Error('invalid layer property');
    if(layer.locked&&Object.keys(patch).some(k=>k!=='locked'))throw Error('layer locked');
    return replace(doc,ordered(doc).map(l=>l.id===id?{...l,...patch}:l));
  }
  function remove(doc,id){
    const l=doc.layers.find(l=>l.id===id);if(!l||l.locked)throw Error('unknown or locked layer');
    return replace(doc,ordered(doc).filter(l=>l.id!==id));
  }
  function move(doc,id,delta){
    if(delta!==1&&delta!==-1)throw Error('invalid direction');
    const layers=ordered(doc),i=layers.findIndex(l=>l.id===id),j=i+delta;
    if(i<0||layers[i].locked)throw Error('unknown or locked layer');
    if(j<0||j>=layers.length)return doc;
    if(layers[j].locked)throw Error('layer locked');
    [layers[i],layers[j]]=[layers[j],layers[i]];return replace(doc,layers);
  }
  function paint(ctx,doc,images){
    for(const layer of ordered(doc)){
      if(!layer.visible||layer.opacity===0)continue;
      const image=images?.get(layer.id);if(!image)throw Error('missing layer image');
      const b=layer.bounds||{x:0,y:0,width:doc.map.width,height:doc.map.height};
      ctx.save();try{ctx.globalAlpha=layer.opacity;ctx.drawImage(image,b.x,b.y,b.width,b.height);}finally{ctx.restore();}
    }
  }
  return Object.freeze({ordered,add,change,remove,move,paint});
});
