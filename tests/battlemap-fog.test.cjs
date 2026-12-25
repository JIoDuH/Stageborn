const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../src/battlemap/map-document.js');
const fog=require('../src/battlemap/map-fog.js');
test('fog edits are ordered, immutable and undoable',()=>{
  const doc=model.createMapDocument(),points=fog.rectangle({x:-10,y:20},{x:80,y:60},doc.map);
  assert.deepEqual(points,[{x:0,y:20},{x:80,y:20},{x:80,y:60},{x:0,y:60}]);
  const revealed=fog.edit(doc,'reveal',points,'a');
  const hidden=fog.edit(revealed,'hide',points,'b');
  assert.equal(doc.fog.regions.length,0);assert.equal(doc.fog.enabled,false);
  assert.deepEqual(hidden.fog.regions.map(r=>r.operation),['reveal','hide']);
  assert.deepEqual(fog.undo(hidden),revealed);
  assert.deepEqual(fog.reset(hidden).fog,{enabled:true,regions:[]});
  assert.throws(()=>fog.edit(hidden,'reveal',points,'a'),/fog region/);
  assert.throws(()=>fog.edit(doc,'unknown',points,'x'),/operation/);
});
test('mask uses ordered erase and restore passes without touching original image',()=>{
  const doc=model.createMapDocument(),points=fog.rectangle({x:0,y:0},{x:10,y:10},doc.map);
  const edited=fog.edit(fog.edit(doc,'reveal',points,'a'),'hide',points,'b');
  const ops=[],ctx={save(){},restore(){},fillRect(){ops.push(this.globalCompositeOperation);},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){ops.push(this.globalCompositeOperation);}};
  fog.paintMask(ctx,edited.fog,edited.map);
  assert.deepEqual(ops,['source-over','destination-out','source-over']);
});
test('empty rectangles are ignored and invalid operations rejected',()=>{
  const doc=model.createMapDocument();
  assert.deepEqual(fog.rectangle({x:3,y:4},{x:3,y:9},doc.map),[]);
  doc.fog.regions=[{id:'bad',operation:'xor',points:[{x:0,y:0},{x:1,y:0},{x:1,y:1}]}];
  assert.equal(model.validateMapDocument(doc).valid,false);
});

test('non-finite drag coordinates cannot reveal fog',()=>{
  const fog=require('../src/battlemap/map-fog.js');
  assert.deepEqual(fog.rectangle({x:-Infinity,y:0},{x:20,y:20},{width:100,height:100}),[]);
});

test('enabling legacy fog preserves a fully revealed initial map',()=>{const model=require('../src/battlemap/map-document.js'),fog=require('../src/battlemap/map-fog.js');const doc=model.createMapDocument();const enabled=fog.enable(doc,'initial');assert.equal(enabled.fog.enabled,true);assert.equal(fog.coverage(enabled),'revealed');const partial=fog.edit(enabled,'hide',fog.rectangle({x:0,y:0},{x:10,y:10},doc.map),'hide');assert.equal(fog.coverage(partial),'partial');assert.deepEqual(fog.enable(partial,'unused'),partial);assert.equal(fog.coverage(fog.reset(partial)),'hidden');});
