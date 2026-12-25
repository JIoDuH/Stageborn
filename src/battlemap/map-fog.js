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
  function sampleTrail(trail,point,start){
    const last=trail[trail.length-1]||start;
    if(!point||!last||![point.x,point.y,last.x,last.y].every(Number.isFinite)||Math.hypot(point.x-last.x,point.y-last.y)<2)return trail;
    if(trail.length>=2048)trail=trail.filter((_,i)=>i%2===0);
    trail.push(point);return trail;
  }
  function selection(shape,a,b,map,trail=[],square=false){
    if(!a||!b||!map||![a.x,a.y,b.x,b.y,map.width,map.height].every(Number.isFinite)||map.width<=0||map.height<=0)return [];
    if(square&&shape!=='lasso'){const size=Math.min(Math.abs(b.x-a.x),Math.abs(b.y-a.y));b={x:a.x+Math.sign(b.x-a.x)*size,y:a.y+Math.sign(b.y-a.y)*size};}
    if(shape==='rectangle')return rectangle(a,b,map);
    if(shape==='ellipse'){
      const rx=Math.abs(b.x-a.x)/2,ry=Math.abs(b.y-a.y)/2;if(!rx||!ry)return [];
      const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
      trail=Array.from({length:96},(_,i)=>({x:cx+rx*Math.cos(i*Math.PI/48),y:cy+ry*Math.sin(i*Math.PI/48)}));
    }else if(shape==='lasso'){trail=[a,...trail,b];}else return [];
    if(trail.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return [];
    const stride=Math.max(1,Math.ceil(trail.length/1024));
    const points=trail.filter((p,i)=>i%stride===0||i===trail.length-1).map(p=>({x:Math.max(0,Math.min(map.width,p.x)),y:Math.max(0,Math.min(map.height,p.y))})).filter((p,i,all)=>!i||p.x!==all[i-1].x||p.y!==all[i-1].y);
    if(points.length<3)return [];
    const first=points[0],second=points.find(p=>p.x!==first.x||p.y!==first.y);
    return second&&points.some(p=>Math.abs((second.x-first.x)*(p.y-first.y)-(second.y-first.y)*(p.x-first.x))>1e-8)?points:[];
  }
  function revealAll(doc,id){return edit(reset(doc),'reveal',rectangle({x:0,y:0},{x:doc.map.width,y:doc.map.height},doc.map),id);}
  function enable(doc,id){return doc.fog.enabled?doc:revealAll(doc,id);}
  function coverage(doc){
    const full=rectangle({x:0,y:0},{x:doc.map.width,y:doc.map.height},doc.map);let state='hidden';
    if(!doc.fog.enabled)return 'revealed';
    for(const region of doc.fog.regions){const whole=JSON.stringify(region.points)===JSON.stringify(full);if(whole)state=region.operation==='hide'?'hidden':'revealed';else if((state==='hidden'&&region.operation==='reveal')||(state==='revealed'&&region.operation==='hide'))state='partial';}
    return state;
  }
  function undo(doc){return model.normalizeMapDocument({...doc,fog:{...doc.fog,regions:doc.fog.regions.slice(0,-1)}});}
  function reset(doc){return model.normalizeMapDocument({...doc,fog:{enabled:true,regions:[]}});}
  // Ordered operations are composited only on a separate transparent mask.
  function transitionKind(before,after){
    if(JSON.stringify(before)===JSON.stringify(after))return 'unchanged';
    if(!before.enabled||!after.enabled)return 'replace';
    const a=before.regions,b=after.regions;
    if(b.length===a.length+1&&JSON.stringify(a)===JSON.stringify(b.slice(0,-1)))return 'append';
    if(b.length===0&&a.length>1)return 'reset';
    if(a.length===b.length+1&&JSON.stringify(b)===JSON.stringify(a.slice(0,-1)))return 'undo';
    return 'replace';
  }
  function blendStates(transition,target){
    if(!transition)return [{fog:target,weight:1}];
    const states=transition.from.map(s=>({fog:s.fog,weight:s.weight*(1-transition.progress)}));
    states.push({fog:target,weight:transition.progress});
    const merged=new Map();for(const s of states){const key=JSON.stringify(s.fog);const old=merged.get(key);if(old)old.weight+=s.weight;else merged.set(key,s);}
    const kept=[...merged.values()].filter(s=>s.weight>0).sort((a,b)=>b.weight-a.weight).slice(0,8);
    const sum=kept.reduce((a,s)=>a+s.weight,0);return kept.map(s=>({...s,weight:s.weight/sum}));
  }
  function transitionProgress(elapsed){return Math.max(0,Math.min(1,elapsed/350));}
  function paintMask(ctx,fog,map,progress=1,resetProgress=0){
    ctx.save();
    try{
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';
      ctx.fillRect(0,0,map.width,map.height);
      for(const [index,region] of fog.regions.entries()){
        ctx.globalAlpha=index===fog.regions.length-1?progress:1;
        ctx.globalCompositeOperation=region.operation==='hide'?'source-over':'destination-out';
        ctx.beginPath();ctx.moveTo(region.points[0].x,region.points[0].y);
        for(const point of region.points.slice(1))ctx.lineTo(point.x,point.y);
        ctx.closePath();ctx.fill();
      }
      if(resetProgress>0){ctx.globalAlpha=resetProgress;ctx.globalCompositeOperation='source-over';ctx.fillRect(0,0,map.width,map.height);}
    }finally{ctx.restore();}
  }
  return Object.freeze({edit,revealAll,enable,coverage,rectangle,selection,sampleTrail,undo,reset,paintMask,transitionKind,transitionProgress,blendStates});
});
