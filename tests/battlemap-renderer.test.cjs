const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const model=require('../src/battlemap/map-document.js');
const source=fs.readFileSync(path.join(__dirname,'../src/battlemap/renderer-battlemap.js'),'utf8');
function harness(){
  const calls={prepare:0,paint:0,commit:0,disconnect:0};
  const ctx={setTransform(){}};
  const context=vm.createContext({
    Blob,window:{devicePixelRatio:2},stage:{clientWidth:800,clientHeight:600},
    visualGeneration:0,pendingMedia:null,
    stagebornBattlemapDocument:model,
    stagebornBattlemapPainter:{paint(){calls.paint++;}},
    cancelTransition(){context.visualGeneration++;context.pendingMedia=null;},
    prepareMedia(){calls.prepare++;return {el:{},url:'blob:test',ready:Promise.resolve()};},
    document:{createElement(){return {style:{},getContext:()=>ctx};}},
    commitMedia(){calls.commit++;context.disposeBattlemap();},
    ResizeObserver:class{observe(){} disconnect(){calls.disconnect++;}}
  });
  vm.runInContext(source,context);
  return {context,calls};
}
test('local static map opens, updates and disposes its resize observer',async()=>{
  const {context,calls}=harness();
  const doc=model.createMapDocument();
  await context.openBattlemap(new Blob(['image']),doc);
  assert.equal(calls.commit,1);assert.equal(calls.paint,1);
  doc.view.zoom=2;context.updateBattlemap(doc);
  assert.equal(calls.paint,2);
  doc.id='different';context.updateBattlemap(doc);
  assert.equal(calls.paint,2);
  context.disposeBattlemap();context.disposeBattlemap();
  assert.equal(calls.disconnect,1);
  context.updateBattlemap(doc);assert.equal(calls.paint,2);
});
test('remote, fogged, layered and invalid maps never start media decoding',async()=>{
  const {context,calls}=harness();
  const file=new Blob(['image']),doc=model.createMapDocument();
  context.window.stagebornNetwork={token:'remote'};
  await context.openBattlemap(file,doc);
  context.window.stagebornNetwork=null;
  doc.fog.enabled=true;await context.openBattlemap(file,doc);
  doc.fog.enabled=false;doc.fog.regions=[{id:'region',points:[{x:0,y:0},{x:1,y:0},{x:1,y:1}]}];
  await context.openBattlemap(file,doc);
  await context.openBattlemap(file,{});
  assert.equal(calls.prepare,0);
});
test('stale decode completion cannot replace newer media',async()=>{
  const {context,calls}=harness();
  let finish;
  context.prepareMedia=()=>({el:{},url:'blob:old',ready:new Promise(resolve=>{finish=resolve;})});
  const opening=context.openBattlemap(new Blob(['image']),model.createMapDocument());
  context.cancelTransition();finish();await opening;
  assert.equal(calls.commit,0);
});
