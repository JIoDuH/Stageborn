(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-geometry.js'));
  else root.stagebornBattlemapTools=factory(root.stagebornBattlemapGeometry);
})(globalThis,function(geometry){
  'use strict';
  function validPoint(p,map){return !!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=map.width&&p.y<=map.height;}
  const POINTER_DURATION=5000,ECHO_DURATION=1350,FLASH_DURATION=ECHO_DURATION;
  function pointerAnimating(tool,time=Date.now()){return tool?.kind==='pointer'&&time-(tool.startedAt??time)<POINTER_DURATION;}
  function normalize(tool,doc){
    if(tool===null)return null;
    if(!tool||!validPoint(tool.a,doc.map))throw Error('invalid tool point');
    const a={x:tool.a.x,y:tool.a.y};
    if(tool.kind==='pointer')return {kind:'pointer',a,startedAt:Number.isFinite(tool.startedAt)?Math.min(Date.now(),tool.startedAt):Date.now()};
    if(tool.kind==='measure'&&validPoint(tool.b,doc.map))return {kind:'measure',a,b:{x:tool.b.x,y:tool.b.y}};
    throw Error('invalid tool');
  }
  function paint(ctx,tool,doc,viewport,language='en',time=Date.now()){
    if(!tool)return;
    const distance=tool.kind==='measure'?geometry.gridMeasurement(tool.a,tool.b,doc.grid,doc.calibration,doc.map):null;
    const a=geometry.mapToScreen(distance?.a||tool.a,doc.view,viewport);
    ctx.save();
    try{
      ctx.globalAlpha=1;ctx.strokeStyle='#ffda64';ctx.fillStyle='#ffda64';ctx.lineWidth=3;
      if(tool.kind==='pointer'){
        const elapsed=Math.max(0,time-(tool.startedAt??0));
        if(elapsed<FLASH_DURATION){
          const phase=Math.max(0,Math.min(1,elapsed/FLASH_DURATION)),radius=8+phase*36,intensity=Math.sin(Math.PI*phase);
          ctx.globalAlpha=.2+.72*intensity;ctx.beginPath();ctx.arc(a.x,a.y,radius,0,Math.PI*2);ctx.fill();
        }
        if(elapsed<POINTER_DURATION)for(let i=0;i<3;i++){const phase=((elapsed/ECHO_DURATION+i/3)%1+1)%1;ctx.globalAlpha=(1-phase)*.9;ctx.beginPath();ctx.arc(a.x,a.y,8+phase*36,0,Math.PI*2);ctx.stroke();}
        else{ctx.globalAlpha=1;ctx.beginPath();ctx.arc(a.x,a.y,9,0,Math.PI*2);ctx.stroke();}
        ctx.globalAlpha=1;ctx.fillStyle='#fff2b8';
        ctx.beginPath();ctx.arc(a.x,a.y,3,0,Math.PI*2);ctx.fill();return;
      }
      const b=geometry.mapToScreen(distance.b,doc.view,viewport);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      for(const p of [a,b]){ctx.beginPath();ctx.arc(p.x,p.y,4,0,Math.PI*2);ctx.fill();}
      const number=new Intl.NumberFormat(language,{maximumFractionDigits:2});
      const label=number.format(distance.value)+' '+distance.unit+(distance.cells===undefined?'':' · '+number.format(distance.cells)+(language==='ru'?' кл.':' cells'));
      ctx.font='bold 16px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      const mx=Math.min(40,viewport.width/2),my=Math.min(16,viewport.height/2);
      const x=Math.max(mx,Math.min(viewport.width-mx,(a.x+b.x)/2)),y=Math.max(my,Math.min(viewport.height-my,(a.y+b.y)/2-18));
      ctx.lineWidth=5;ctx.strokeStyle='#000';ctx.strokeText(label,x,y);ctx.fillText(label,x,y);
    }finally{ctx.restore();}
  }
  return Object.freeze({normalize,paint,pointerAnimating,POINTER_DURATION});
});
