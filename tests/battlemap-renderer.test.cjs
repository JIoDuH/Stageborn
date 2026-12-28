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
    Blob,AbortController,window:{devicePixelRatio:2},stage:{clientWidth:800,clientHeight:600},
    visualGeneration:0,pendingMedia:null,
    stagebornBattlemapDocument:model,
    stagebornBattlemapAssets:{available:require('../src/battlemap/map-assets.js').available,bitmap:(file)=>context.createImageBitmap(file),checkBudget:require('../src/battlemap/map-assets.js').checkBudget},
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
test('remote, missing-layer and invalid maps never start media decoding',async()=>{
  const {context,calls}=harness();
  const file=new Blob(['image']),doc=model.createMapDocument();
  context.window.stagebornNetwork={token:'remote'};
  await context.openBattlemap(file,doc);
  context.window.stagebornNetwork=null;
  doc.layers=[{id:'layer',name:'Layer',visible:true,locked:false,opacity:1,order:0,assetId:null}];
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

test('local layers decode and release their bitmaps on replacement or close',async()=>{
  const {context,calls}=harness();
  const doc=model.createMapDocument(),file=new Blob(['image']);
  doc.layers=[{id:'layer',name:'Layer',visible:true,locked:false,opacity:1,order:0,assetId:'layer'}];
  let closed=0;context.createImageBitmap=async()=>({width:10,height:10,close(){closed++;}});
  await context.openBattlemap(file,doc,[{id:'layer',file}]);
  assert.equal(calls.commit,1);
  doc.layers[0].opacity=.3;context.updateBattlemap(doc);
  assert.equal(calls.paint,2);
  context.disposeBattlemap();context.disposeBattlemap();
  assert.equal(closed,1);
});
test('failed layer decoding releases earlier bitmaps and never commits partial map',async()=>{
  const {context,calls}=harness(),file=new Blob(['image']),doc=model.createMapDocument();
  doc.layers=['a','b'].map((id,order)=>({id,name:id,visible:true,locked:false,opacity:1,order,assetId:id}));
  let decoded=0,closed=0;
  context.createImageBitmap=async()=>{if(++decoded===2)throw Error('decode');return {width:10,height:10,close(){closed++;}};};
  await context.openBattlemap(file,doc,[{id:'a',file},{id:'b',file}]);
  assert.equal(closed,1);assert.equal(calls.commit,0);
});

test('freeze holds a separate frame across map replacement and releases on thaw',async()=>{
  const {context,calls}=harness();let copies=0,removed=0,appended=0;
  context.stage.append=()=>appended++;
  context.document.createElement=()=>({width:0,height:0,style:{},remove(){removed++;},getContext:()=>({setTransform(){},drawImage(){copies++;}})});
  const doc=model.createMapDocument(),file=new Blob(['image']);
  await context.openBattlemap(file,doc);
  context.freezeBattlemap(true);context.freezeBattlemap(true);
  assert.equal(copies,1);assert.equal(appended,1);
  await context.openBattlemap(file,doc);
  assert.equal(calls.commit,2);assert.equal(removed,0);
  context.freezeBattlemap(false);context.freezeBattlemap(false);
  assert.equal(removed,1);
});

test('layer budget failure closes decoded bitmaps without replacing active media',async()=>{
  const {context,calls}=harness(),doc=model.createMapDocument(),file=new Blob(['image']);
  doc.layers=['a','b'].map((id,order)=>({id,name:id,visible:true,locked:false,opacity:1,order,assetId:id}));
  let closed=0;context.createImageBitmap=async()=>({width:8192,height:8192,close(){closed++;}});
  await context.openBattlemap(file,doc,[{id:'a',file},{id:'b',file}]);
  assert.equal(closed,2);assert.equal(calls.commit,0);
});

test('freeze acknowledges only a committed drawable map; thaw is idempotent',async()=>{
  const {context}=harness();
  assert.equal(context.freezeBattlemap(true),false);
  assert.equal(context.freezeBattlemap(false),true);
  context.stage.append=()=>{};
  context.document.createElement=()=>({width:0,height:0,style:{},remove(){},getContext:()=>({setTransform(){},drawImage(){}})});
  await context.openBattlemap(new Blob(['image']),model.createMapDocument());
  context.pendingMedia={};
  assert.equal(context.freezeBattlemap(true),false);
  context.pendingMedia=null;
  assert.equal(context.freezeBattlemap(true),true);
  assert.equal(context.freezeBattlemap(true),true);
  assert.equal(context.freezeBattlemap(false),true);
});

test('saved layered map survives restore, update, replacement and disposal',async()=>{
  const persistence=require('../src/battlemap/map-persistence.js');
  const {context,calls}=harness(),file=new Blob(['base']),layer=new Blob(['layer']);
  const doc=model.createMapDocument();
  doc.layers=[{id:'layer',name:'Layer',visible:true,locked:false,opacity:1,order:0,assetId:'layer'}];
  doc.fog.enabled=true;
  const lookup=new Map([[1,file],[2,layer]]);
  const saved=persistence.serialize({doc,file,kind:'image',layerFiles:[{id:'layer',file:layer}]},f=>f===file?1:2);
  const restored=persistence.resolve(JSON.parse(JSON.stringify(saved)),lookup,()=> 'image');
  let closed=0;context.createImageBitmap=async()=>({width:10,height:10,close(){closed++;}});
  assert.equal(await context.openBattlemap(restored.file,restored.doc,restored.layerFiles,restored.kind),true);
  restored.doc.view.zoom=2;
  assert.equal(context.updateBattlemap(restored.doc),true);
  assert.equal(calls.prepare,1);
  assert.equal(await context.openBattlemap(file,model.createMapDocument()),true);
  assert.equal(closed,1);assert.equal(calls.disconnect,1);
  context.disposeBattlemap();context.disposeBattlemap();
  assert.equal(calls.disconnect,2);assert.equal(closed,1);
});
test('late layer decode cannot replace a newer map and releases its bitmap',async()=>{
  const {context,calls}=harness(),file=new Blob(['image']),doc=model.createMapDocument();
  doc.layers=[{id:'layer',name:'Layer',visible:true,locked:false,opacity:1,order:0,assetId:'layer'}];
  let finish,closed=0;
  const started=new Promise(resolve=>{context.createImageBitmap=()=>new Promise(done=>{finish=done;resolve();});});
  const old=context.openBattlemap(file,doc,[{id:'layer',file}]);
  await started;
  assert.equal(await context.openBattlemap(file,model.createMapDocument()),true);
  finish({width:10,height:10,close(){closed++;}});await old;
  assert.equal(calls.commit,1);assert.equal(closed,1);
  context.disposeBattlemap();
});

test('layer disposal continues when one bitmap fails to close',async()=>{
 const {context}=harness(),doc=model.createMapDocument(),file=new Blob(['image']);
 doc.layers=['a','b'].map((id,order)=>({id,name:id,visible:true,locked:false,opacity:1,order,assetId:id}));
 let decoded=0,closed=0;context.console={error(){}};
 context.createImageBitmap=async()=>{const first=++decoded===1;return {width:10,height:10,close(){closed++;if(first)throw Error('close');}};};
 await context.openBattlemap(file,doc,[{id:'a',file},{id:'b',file}]);
 context.disposeBattlemap();context.disposeBattlemap();assert.equal(closed,2);
});

test('video cleanup failures do not interrupt remaining disposal operations',()=>{
 const {context}=harness(),calls=[];context.console={error(){}};
 vm.runInContext("battlemapPresentation={observer:{disconnect(){throw Error('observer');}},stopVideo(){throw Error('video');},layerImages:new Map([['a',{close(){cleanupCalls.push('layer');}}]])}",Object.assign(context,{cleanupCalls:calls}));
 context.disposeBattlemap();context.disposeBattlemap();assert.deepEqual(calls,['layer']);
 const actions=[];context.cleanupBattlemap(()=>{throw Error('pause');},()=>actions.push('detach'),()=>actions.push('load'));assert.deepEqual(actions,['detach','load']);
});

test('failed tool drawing restores the previously displayed tool',async()=>{
 const {context}=harness(),doc=model.createMapDocument();
 context.stagebornBattlemapTools=require('../src/battlemap/map-tools.js');
 await context.openBattlemap(new Blob(['image']),doc);
 const frames=[];context.stagebornBattlemapPainter.paint=(ctx,image,d,v,o)=>{frames.push(o.tool?.a.x??null);if(o.tool?.a.x===20)throw Error('draw');};
 context.setBattlemapTool(doc.id,{kind:'pointer',a:{x:10,y:10}});
 context.setBattlemapTool(doc.id,{kind:'pointer',a:{x:20,y:20}});
 assert.deepEqual(frames,[10,20,10]);
});
test('failed transition setup rolls back the document and allows subsequent updates',async()=>{
 const {context}=harness(),doc=model.createMapDocument();
 await context.openBattlemap(new Blob(['image']),doc);
 context.stagebornBattlemapFog={transitionKind:()=> 'replace',blendStates:()=>{throw Error('transition setup');}};
 context.requestAnimationFrame=()=>1;context.performance={now:()=>0};
 const frames=[];context.stagebornBattlemapPainter.paint=(ctx,image,d)=>frames.push(d.view.zoom);
 doc.view.zoom=2;assert.equal(context.updateBattlemap(doc),false);assert.deepEqual(frames,[1]);
 context.stagebornBattlemapFog.transitionKind=()=> 'unchanged';
 assert.equal(context.updateBattlemap(doc),true);assert.deepEqual(frames,[1,2]);
});

test('entering battle uses configured transition and acknowledges only after commit',async()=>{
 const {context,calls}=harness();let finish,started;
 const ready=new Promise(resolve=>{started=resolve;});context.visualSettings={transition:'fade',duration:2};
 context.animateVisual=(mode,token,canvas,commit,frame,duration)=>{assert.equal(mode,'fade');assert.equal(frame,'none');assert.equal(duration,2);finish=commit;started();};
 const opening=context.openBattlemap(new Blob(['image']),model.createMapDocument());await ready;assert.equal(calls.commit,0);finish();assert.equal(await opening,true);assert.equal(calls.commit,1);
});

test('animated thaw retains frozen frame until fade completion',async()=>{
 const {context}=harness();let finish,removed=0;
 context.visualSettings={transition:'fade',duration:2};context.stage.append=()=>{};
 context.document.createElement=()=>({width:0,height:0,style:{},remove(){removed++;},getContext:()=>({setTransform(){},drawImage(){}}),animate(frames,options){assert.equal(options.duration,2000);return {finished:new Promise(resolve=>{finish=resolve;}),cancel(){}};}});
 await context.openBattlemap(new Blob(['image']),model.createMapDocument());assert.equal(context.freezeBattlemap(true),true);
 const thaw=context.thawBattlemap(true);assert.equal(removed,0);finish();assert.equal(await thaw,true);assert.equal(removed,1);
});

test('scene cleanup cancels thaw without acknowledging success',async()=>{
 const {context}=harness();let reject,removed=0,cancelled=0;
 context.stage.append=()=>{};context.document.createElement=()=>({width:0,height:0,style:{},remove(){removed++;},getContext:()=>({setTransform(){},drawImage(){}}),animate(){return {finished:new Promise((resolve,fail)=>{reject=fail;}),cancel(){cancelled++;reject(Error('cancelled'));}};}});
 await context.openBattlemap(new Blob(['image']),model.createMapDocument());context.visualSettings={transition:'fade',duration:8};context.freezeBattlemap(true);const thaw=context.thawBattlemap(true);context.freezeBattlemap(false);assert.equal(await thaw,false);assert.equal(removed,1);assert.equal(cancelled,1);
});

test('pointer animation stops when cleared or presentation disposed',async()=>{const {context,calls}=harness();const frames=new Map();let next=0;context.requestAnimationFrame=fn=>{frames.set(++next,fn);return next;};context.cancelAnimationFrame=id=>frames.delete(id);context.stagebornBattlemapTools=require('../src/battlemap/map-tools.js');const doc=model.createMapDocument();await context.openBattlemap(new Blob(['image']),doc);context.setBattlemapTool(doc.id,{kind:'pointer',a:{x:10,y:10}});assert.equal(frames.size,1);const [id,fn]=frames.entries().next().value;frames.delete(id);const before=calls.paint;fn();assert.equal(calls.paint,before+1);context.setBattlemapTool(doc.id,null);assert.equal(frames.size,0);context.setBattlemapTool(doc.id,{kind:'pointer',a:{x:20,y:20}});context.disposeBattlemap();assert.equal(frames.size,0);});

test('pointer reaches static state after five seconds without scheduling another frame',async()=>{const {context}=harness();const tools=require('../src/battlemap/map-tools.js');context.stagebornBattlemapTools={...tools,pointerAnimating:()=>false};let requested=0;context.requestAnimationFrame=()=>++requested;context.cancelAnimationFrame=()=>{};const doc=model.createMapDocument();await context.openBattlemap(new Blob(['image']),doc);context.setBattlemapTool(doc.id,{kind:'pointer',a:{x:10,y:10}});assert.equal(requested,0);});

test('camera updates retain pointer and ruler on the same map',async()=>{const {context}=harness();context.stagebornBattlemapTools=require('../src/battlemap/map-tools.js');const doc=model.createMapDocument();await context.openBattlemap(new Blob(['image']),doc);const frames=[];context.stagebornBattlemapPainter.paint=(ctx,img,d,v,o)=>frames.push(o.tool);context.setBattlemapTool(doc.id,{kind:'measure',a:{x:10,y:10},b:{x:20,y:30}});doc.view.zoom=2;assert.equal(context.updateBattlemap(doc),true);assert.equal(frames.at(-1).kind,'measure');assert.equal(frames.at(-1).b.y,30);context.setBattlemapTool(doc.id,{kind:'pointer',a:{x:50,y:50}});const start=frames.at(-1).startedAt;doc.view.zoom=3;assert.equal(context.updateBattlemap(doc),true);assert.equal(frames.at(-1).startedAt,start);});

test('preparing a scene map leaves the currently displayed map untouched until commit',async()=>{
 const {context,calls}=harness(),file=new Blob(['image']),doc=model.createMapDocument();
 await context.openBattlemap(file,doc);
 const generation=context.visualGeneration;
 const prepared=await context.openBattlemap(file,doc,[],'image',new AbortController().signal);
 assert.ok(prepared.el);assert.equal(context.visualGeneration,generation);
 assert.equal(calls.commit,1);assert.equal(calls.disconnect,0);assert.equal(context.pendingMedia,null);
 prepared.commit();
 assert.equal(calls.commit,2);assert.equal(calls.disconnect,1);
});
