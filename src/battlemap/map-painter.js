(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory(require('./map-geometry.js'),require('./map-fog.js'),require('./map-layers.js'),require('./map-tools.js'));
  else root.stagebornBattlemapPainter=factory(root.stagebornBattlemapGeometry,root.stagebornBattlemapFog,root.stagebornBattlemapLayers,root.stagebornBattlemapTools);
})(globalThis,function(geometry,fog,layers,tools){
  'use strict';
  const MAX_CELLS=20000;
  const maskCache=new WeakMap();
  const gridCache=new WeakMap();
  function gridVertices(ctx,doc,viewport){
    const g=doc.grid;
    const key=JSON.stringify([doc.map.width,doc.map.height,doc.view,g.type,g.visible,g.cellSize,g.originX,g.originY,g.orientation,viewport.width,viewport.height]);
    const cached=gridCache.get(ctx);
    if(cached?.key===key)return cached.vertices;
    const vertices=visibleCells(doc,viewport).map(cell=>geometry.cellVertices(cell,doc.grid));
    gridCache.set(ctx,{key,vertices});
    return vertices;
  }
  // Enumerate only visible cells, with a conservative margin for hex corners.
  function visibleCells(doc,viewport){
    const g=doc.grid;
    if(!g.visible || g.type==='none' || g.cellSize*doc.view.zoom<4)return [];
    const corners=[{x:0,y:0},{x:viewport.width,y:0},{x:0,y:viewport.height},{x:viewport.width,y:viewport.height}]
      .map(p=>geometry.screenToMap(p,doc.view,viewport));
    const left=Math.max(0,Math.min(...corners.map(p=>p.x)));
    const right=Math.min(doc.map.width,Math.max(...corners.map(p=>p.x)));
    const top=Math.max(0,Math.min(...corners.map(p=>p.y)));
    const bottom=Math.min(doc.map.height,Math.max(...corners.map(p=>p.y)));
    if(left>right||top>bottom)return [];
    const square=g.type==='square', keys=square?['column','row']:['q','r'];
    const locate=square?geometry.squareCellAt:geometry.hexCellAt;
    const cells=[{x:left,y:top},{x:right,y:top},{x:left,y:bottom},{x:right,y:bottom}].map(p=>locate(p,g));
    const ranges=keys.map(k=>[Math.min(...cells.map(c=>c[k]))-2,Math.max(...cells.map(c=>c[k]))+2]);
    if(ranges.some(r=>!r.every(Number.isSafeInteger)))return [];
    if((ranges[0][1]-ranges[0][0]+1)*(ranges[1][1]-ranges[1][0]+1)>MAX_CELLS)return [];
    const result=[];
    for(let a=ranges[0][0];a<=ranges[0][1];a++)for(let b=ranges[1][0];b<=ranges[1][1];b++)
      result.push({[keys[0]]:a,[keys[1]]:b});
    return result;
  }
  function paint(ctx,image,doc,viewport,options={}){
    const {width,height}=viewport;
    ctx.save();
    try{
      ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
      const origin=geometry.mapToScreen({x:0,y:0},doc.view,viewport);
      const x=geometry.mapToScreen({x:1,y:0},doc.view,viewport);
      const y=geometry.mapToScreen({x:0,y:1},doc.view,viewport);
      ctx.transform(x.x-origin.x,x.y-origin.y,y.x-origin.x,y.y-origin.y,origin.x,origin.y);
      ctx.beginPath();ctx.rect(0,0,doc.map.width,doc.map.height);ctx.clip();
      ctx.drawImage(image,0,0,doc.map.width,doc.map.height);
      layers.paint(ctx,doc,options.layerImages);
      const cells=gridVertices(ctx,doc,viewport);
      if(cells.length){
        ctx.strokeStyle=doc.grid.color;
        ctx.globalAlpha=doc.grid.opacity;ctx.lineWidth=1/doc.view.zoom;
        ctx.beginPath();
        for(const vertices of cells){
          ctx.moveTo(vertices[0].x,vertices[0].y);
          for(let i=1;i<vertices.length;i++)ctx.lineTo(vertices[i].x,vertices[i].y);
          ctx.closePath();
        }
        ctx.stroke();
      }
    }catch(error){
      // Never leave an unmasked intermediate frame visible after a drawing error.
      ctx.restore();
      ctx.save();try{ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);}finally{ctx.restore();}
      throw error;
    }
    ctx.restore();
    if(doc.fog.enabled||options.fogTransition)paintFog(ctx,doc,viewport,options);
    tools.paint(ctx,options.tool,doc,viewport,options.language);
  }
  // Both transition endpoints use identical clipping and camera transforms.
  function renderFogMask(canvas,doc,viewport,state,progress=1,reset=0){
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('missing fog context');
    ctx.save();
    try{
      ctx.setTransform(1,0,0,1,0,0);
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
      ctx.clearRect(0,0,canvas.width,canvas.height);
      if(!state.enabled)return;
      const o=geometry.mapToScreen({x:0,y:0},doc.view,viewport);
      const x=geometry.mapToScreen({x:1,y:0},doc.view,viewport);
      const y=geometry.mapToScreen({x:0,y:1},doc.view,viewport);
      ctx.setTransform(canvas.width/viewport.width,0,0,canvas.height/viewport.height,0,0);
      ctx.transform(x.x-o.x,x.y-o.y,y.x-o.x,y.y-o.y,o.x,o.y);
      ctx.beginPath();ctx.rect(0,0,doc.map.width,doc.map.height);ctx.clip();
      fog.paintMask(ctx,state,doc.map,progress,reset);
    }finally{ctx.restore();}
  }
  function paintFog(ctx,doc,viewport,options){
    const target=ctx.canvas,mask=options.mask,transition=options.fogTransition;
    ctx.save();
    try{
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';
      if(!mask||!target)throw Error('missing fog surface');
      const key=JSON.stringify([target.width,target.height,viewport.width,viewport.height,doc.map.width,doc.map.height,doc.view,doc.fog,options.fogProgress??1,options.fogResetProgress??0]);
      if(transition||maskCache.get(mask)!==key||mask.width!==target.width||mask.height!==target.height){
        maskCache.delete(mask);
        if(mask.width!==target.width)mask.width=target.width;
        if(mask.height!==target.height)mask.height=target.height;
        renderFogMask(mask,doc,viewport,doc.fog,options.fogProgress??1,options.fogResetProgress??0);
        if(!transition)maskCache.set(mask,key);
      }
      if(transition){
        const from=options.transitionMask;
        if(!from||from===mask)throw Error('missing independent transition surface');
        if(from.width!==target.width)from.width=target.width;
        if(from.height!==target.height)from.height=target.height;
        const m=mask.getContext('2d');m.save();
        try{
          m.setTransform(1,0,0,1,0,0);
          m.globalCompositeOperation='destination-in';m.globalAlpha=transition.progress;
          m.fillStyle='#000';m.fillRect(0,0,mask.width,mask.height);
          m.globalCompositeOperation='lighter';
          for(const state of transition.from){
            renderFogMask(from,doc,viewport,state.fog);
            m.globalAlpha=(1-transition.progress)*state.weight;
            m.drawImage(from,0,0);
          }
        }finally{m.restore();}
      }
      ctx.globalAlpha=options.gmPreview?.35:1;
      ctx.drawImage(mask,0,0,viewport.width,viewport.height);
    }catch{if(mask)maskCache.delete(mask);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';ctx.fillRect(0,0,viewport.width,viewport.height);}
    finally{ctx.restore();}
  }
  return Object.freeze({visibleCells,paint});
});
