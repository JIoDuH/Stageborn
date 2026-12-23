(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory(require('./map-geometry.js'));
  else root.stagebornBattlemapPainter=factory(root.stagebornBattlemapGeometry);
})(globalThis,function(geometry){
  'use strict';
  const MAX_CELLS=20000;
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
  function paint(ctx,image,doc,viewport){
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
      const cells=visibleCells(doc,viewport);
      if(!cells.length)return;
      ctx.strokeStyle='#ffffff';ctx.strokeStyle=doc.grid.color;
      ctx.globalAlpha=doc.grid.opacity;ctx.lineWidth=1/doc.view.zoom;
      ctx.beginPath();
      for(const cell of cells){
        const vertices=geometry.cellVertices(cell,doc.grid);
        ctx.moveTo(vertices[0].x,vertices[0].y);
        for(const p of vertices.slice(1))ctx.lineTo(p.x,p.y);
        ctx.closePath();
      }
      ctx.stroke();
    }finally{ctx.restore();}
  }
  return Object.freeze({visibleCells,paint});
});
