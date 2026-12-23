(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-document.js'));
  else root.stagebornBattlemapFog=factory(root.stagebornBattlemapDocument);
})(globalThis,function(model){
  'use strict';
  function edit(doc,operation,points,id){
    if(!['reveal','hide'].includes(operation))throw new RangeError('invalid fog operation');
    return model.normalizeMapDocument({...doc,fog:{enabled:true,regions:[...doc.fog.regions,{id,operation,points}]}});
  }
  function rectangle(a,b,map){
    if(!a||!b||![a.x,a.y,b.x,b.y].every(Number.isFinite))return [];
    const clamp=(v,max)=>Math.max(0,Math.min(max,v));
    const x1=clamp(Math.min(a.x,b.x),map.width),x2=clamp(Math.max(a.x,b.x),map.width);
    const y1=clamp(Math.min(a.y,b.y),map.height),y2=clamp(Math.max(a.y,b.y),map.height);
    if(![x1,x2,y1,y2].every(Number.isFinite)||x2<=x1||y2<=y1)return [];
    return [{x:x1,y:y1},{x:x2,y:y1},{x:x2,y:y2},{x:x1,y:y2}];
  }
  function undo(doc){return model.normalizeMapDocument({...doc,fog:{...doc.fog,regions:doc.fog.regions.slice(0,-1)}});}
  function reset(doc){return model.normalizeMapDocument({...doc,fog:{enabled:true,regions:[]}});}
  // Ordered operations are composited only on a separate transparent mask.
  function paintMask(ctx,fog,map){
    ctx.save();
    try{
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';
      ctx.fillRect(0,0,map.width,map.height);
      for(const region of fog.regions){
        ctx.globalCompositeOperation=region.operation==='hide'?'source-over':'destination-out';
        ctx.beginPath();ctx.moveTo(region.points[0].x,region.points[0].y);
        for(const point of region.points.slice(1))ctx.lineTo(point.x,point.y);
        ctx.closePath();ctx.fill();
      }
    }finally{ctx.restore();}
  }
  return Object.freeze({edit,rectangle,undo,reset,paintMask});
});
