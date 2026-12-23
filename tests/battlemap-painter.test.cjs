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
  const doc=model.createMapDocument();
  doc.fog.enabled=true;
  doc.layers=[{id:'missing',name:'Missing',visible:true,locked:false,opacity:1,order:0,assetId:'missing'}];
  const calls=[];
  const ctx={save(){calls.push('save');},restore(){calls.push('restore');},fillRect(){calls.push('black');},transform(){},beginPath(){},rect(){},clip(){},drawImage(){calls.push('image');}};
  assert.throws(()=>painter.paint(ctx,{},doc,{width:800,height:600}),/missing layer/);
  assert.deepEqual(calls,['save','black','image','restore','save','black','restore']);
});
