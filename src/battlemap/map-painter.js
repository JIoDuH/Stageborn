(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory(require('./map-geometry.js'),require('./map-fog.js'),require('./map-layers.js'),require('./map-tools.js'));
  else root.stagebornBattlemapPainter=factory(root.stagebornBattlemapGeometry,root.stagebornBattlemapFog,root.stagebornBattlemapLayers,root.stagebornBattlemapTools);
})(globalThis,function(geometry,fog,layers,tools){
  'use strict';
  const MAX_CELLS=20000;
  const maskCache=new WeakMap();
  const gridCache=new WeakMap();
  function gridVertices(ctx,doc,viewport){
    const key=JSON.stringify([doc.map.width,doc.map.height,doc.view,doc.grid,viewport.width,viewport.height]);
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
        ctx.strokeStyle='#ffffff';ctx.strokeStyle=doc.grid.color;
        ctx.globalAlpha=doc.grid.opacity;ctx.lineWidth=1/doc.view.zoom;
        ctx.beginPath();
        for(const vertices of cells){
          ctx.moveTo(vertices[0].x,vertices[0].y);
          for(const p of vertices.slice(1))ctx.lineTo(p.x,p.y);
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
  function paintFog(ctx,doc,viewport,options){
    const target=ctx.canvas;
    // If mask allocation fails, obscure the entire output rather than leak the map.
    ctx.save();
    try{
      ctx.globalAlpha=1;ctx.fillStyle='#000';
      const mask=options.mask;
      const transition=options.fogTransition;
      if(!mask||!target){ctx.fillRect(0,0,viewport.width,viewport.height);return;}
      // Cache only successfully composed masks; mutable documents are supported.
      const key=JSON.stringify([target.width,target.height,viewport.width,viewport.height,doc.map.width,doc.map.height,doc.view,doc.fog,options.fogProgress??1,options.fogResetProgress??0,transition]);
      if(maskCache.get(mask)!==key||mask.width!==target.width||mask.height!==target.height){
        maskCache.delete(mask);
        if(mask.width!==target.width)mask.width=target.width;
        if(mask.height!==target.height)mask.height=target.height;
        const m=mask.getContext('2d');
        if(!m){ctx.fillRect(0,0,viewport.width,viewport.height);return;}
        m.setTransform(1,0,0,1,0,0);m.clearRect(0,0,mask.width,mask.height);
        const dx=mask.width/viewport.width,dy=mask.height/viewport.height;
        m.setTransform(dx,0,0,dy,0,0);
        const o=geometry.mapToScreen({x:0,y:0},doc.view,viewport),x=geometry.mapToScreen({x:1,y:0},doc.view,viewport),y=geometry.mapToScreen({x:0,y:1},doc.view,viewport);
        m.transform(x.x-o.x,x.y-o.y,y.x-o.x,y.y-o.y,o.x,o.y);
        m.save();try{m.beginPath();m.rect(0,0,doc.map.width,doc.map.height);m.clip();if(doc.fog.enabled)fog.paintMask(m,doc.fog,doc.map,options.fogProgress??1,options.fogResetProgress??0);}finally{m.restore();}
        maskCache.set(mask,key);
      }
      if(transition){
        const from=options.transitionMask;
        if(!from)throw Error('missing transition mask');
        const fc=from.getContext('2d');if(!fc)throw Error('missing transition context');
        if(from.width!==target.width)from.width=target.width;
        if(from.height!==target.height)from.height=target.height;
        // Render the previous mask using the same camera and backing dimensions.
        const m=mask.getContext('2d');m.save();try{
          m.setTransform(1,0,0,1,0,0);m.globalCompositeOperation='destination-in';m.globalAlpha=transition.progress;m.fillStyle='#000';m.fillRect(0,0,mask.width,mask.height);
          m.globalCompositeOperation='lighter';
          for(const state of transition.from){
          fc.setTransform(1,0,0,1,0,0);fc.clearRect(0,0,from.width,from.height);
        const o=geometry.mapToScreen({x:0,y:0},doc.view,viewport),x=geometry.mapToScreen({x:1,y:0},doc.view,viewport),y=geometry.mapToScreen({x:0,y:1},doc.view,viewport);
        fc.setTransform(from.width/viewport.width,0,0,from.height/viewport.height,0,0);
        fc.transform(x.x-o.x,x.y-o.y,y.x-o.x,y.y-o.y,o.x,o.y);
        fc.save();try{fc.beginPath();fc.rect(0,0,doc.map.width,doc.map.height);fc.clip();if(state.fog.enabled)fog.paintMask(fc,state.fog,doc.map);}finally{fc.restore();}
          m.globalAlpha=(1-transition.progress)*state.weight;m.drawImage(from,0,0);
          }
        }finally{m.restore();}
        maskCache.delete(mask);
      }
      ctx.globalAlpha=options.gmPreview ? .35 : 1;ctx.drawImage(mask,0,0,viewport.width,viewport.height);
    }catch{if(options.mask)maskCache.delete(options.mask);ctx.globalAlpha=1;ctx.fillRect(0,0,viewport.width,viewport.height);}
    finally{ctx.restore();}
  }
  return Object.freeze({visibleCells,paint});
});
