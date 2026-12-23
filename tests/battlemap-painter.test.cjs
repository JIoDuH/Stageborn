const test=require('node:test');
const assert=require('node:assert/strict');
const {createMapDocument}=require('../src/battlemap/map-document.js');
const {visibleCells,paint}=require('../src/battlemap/map-painter.js');
const viewport={width:800,height:600};
function documentFor(type='square'){
  const doc=createMapDocument({width:1000,height:1000});
  Object.assign(doc.grid,{type,visible:true,cellSize:50});
  return doc;
}
test('visible grid is bounded and supports both hex orientations',()=>{
  for(const type of ['square','hex'])for(const orientation of ['pointy','flat']){
    const doc=documentFor(type);doc.grid.orientation=orientation;doc.view.rotation=37;
    const cells=visibleCells(doc,viewport);
    assert.ok(cells.length>0&&cells.length<20000);
    const center=type==='square'?{column:10,row:10}:require('../src/battlemap/map-geometry.js').hexCellAt({x:500,y:500},doc.grid);
    assert.ok(cells.some(c=>Object.keys(center).every(k=>c[k]===center[k])));
  }
});
test('grid is skipped for hidden, offscreen and excessively dense cells',()=>{
  const doc=documentFor();doc.grid.visible=false;assert.deepEqual(visibleCells(doc,viewport),[]);
  doc.grid.visible=true;doc.grid.cellSize=.01;assert.deepEqual(visibleCells(doc,viewport),[]);
  doc.grid.cellSize=50;doc.view.centerX=-10000;assert.deepEqual(visibleCells(doc,viewport),[]);
});
test('painter clips to map, draws image before grid and restores context',()=>{
  const calls=[];const ctx=new Proxy({}, {get:(_,key)=> (...args)=>calls.push([key,...args])});
  const doc=documentFor();paint(ctx,{},doc,viewport);
  const names=calls.map(c=>c[0]);
  assert.ok(names.indexOf('clip')<names.indexOf('drawImage'));
  assert.ok(names.indexOf('drawImage')<names.indexOf('stroke'));
  assert.equal(names[0],'save');assert.equal(names.at(-1),'restore');
});

test('failed layer composition blacks out the intermediate frame before propagating',()=>{
  const doc=createMapDocument();
  doc.fog.enabled=true;
  doc.layers=[{id:'missing',name:'Missing',visible:true,locked:false,opacity:1,order:0,assetId:'missing'}];
  const calls=[];
  const ctx={save(){calls.push('save');},restore(){calls.push('restore');},fillRect(){calls.push('black');},transform(){},beginPath(){},rect(){},clip(){},drawImage(){calls.push('image');}};
  assert.throws(()=>paint(ctx,{},doc,{width:800,height:600}),/missing layer/);
  assert.deepEqual(calls,['save','black','image','restore','save','black','restore']);
});

test('fog mask is reused across frames and invalidated by camera, fog and resize',()=>{
  const doc=documentFor();doc.fog.enabled=true;
  let clears=0,draws=0;
  const noop=()=>{};
  const m=new Proxy({clearRect(){clears++;}},{get:(o,k)=>o[k]??noop});
  const mask={width:0,height:0,getContext:()=>m};
  const ctx=new Proxy({canvas:{width:800,height:600},drawImage(image){if(image===mask)draws++;}},{get:(o,k)=>o[k]??noop});
  const frame=()=>paint(ctx,{},doc,viewport,{mask});
  frame();frame();assert.equal(clears,1);assert.equal(draws,2);
  doc.view.centerX++;frame();assert.equal(clears,2);
  doc.fog.regions.push({id:'r',operation:'reveal',points:[{x:0,y:0},{x:10,y:0},{x:10,y:10}]});frame();assert.equal(clears,3);
  ctx.canvas.width=1600;frame();assert.equal(clears,4);
});
test('failed fog composition is not cached',()=>{
  const doc=documentFor();doc.fog.enabled=true;
  let attempts=0;
  const mask={width:800,height:600,getContext(){attempts++;throw Error('mask unavailable');}};
  const noop=()=>{};
  const ctx=new Proxy({canvas:{width:800,height:600}},{get:(o,k)=>o[k]??noop});
  paint(ctx,{},doc,viewport,{mask});paint(ctx,{},doc,viewport,{mask});
  assert.equal(attempts,2);
});

test('cached grid matches fresh geometry after mutable camera and grid edits',()=>{
  const doc=documentFor(),calls=[];
  const noop=()=>{};
  const ctx=new Proxy({moveTo(...p){calls.push(p);},lineTo(...p){calls.push(p);}},{get:(o,k)=>o[k]??noop});
  const frame=()=>{calls.length=0;paint(ctx,{},doc,viewport);return calls.slice();};
  const first=frame();assert.ok(first.length);assert.deepEqual(frame(),first);
  doc.grid.originX+=13;const changed=frame();assert.notDeepEqual(changed,first);
  const fresh=[];const other=new Proxy({moveTo(...p){fresh.push(p);},lineTo(...p){fresh.push(p);}},{get:(o,k)=>o[k]??noop});
  paint(other,{},doc,viewport);assert.deepEqual(changed,fresh);
  doc.grid.visible=false;assert.deepEqual(frame(),[]);
});

test('failed fog composition uses opaque black source-over regardless of inherited blend mode',()=>{
 const doc=documentFor();doc.fog.enabled=true;const fills=[],noop=()=>{};
 const ctx=new Proxy({canvas:{width:800,height:600},globalCompositeOperation:'destination-out',fillRect(){fills.push([this.globalAlpha,this.globalCompositeOperation,this.fillStyle]);}},{get:(o,k)=>o[k]??noop});
 paint(ctx,{},doc,viewport);
 assert.deepEqual(fills.at(-1),[1,'source-over','#000']);
});

test('cached grid geometry is reused when only its appearance changes',()=>{
 const doc=documentFor(),calls=[],noop=()=>{};
 const ctx=new Proxy({moveTo(...p){calls.push(p);},lineTo(...p){calls.push(p);}},{get:(o,k)=>o[k]??noop});
 paint(ctx,{},doc,viewport);const before=calls.slice();calls.length=0;
 doc.grid.color='#ff0000';doc.grid.opacity=.25;paint(ctx,{},doc,viewport);
 assert.deepEqual(calls,before);assert.equal(ctx.strokeStyle,'#ff0000');
});
