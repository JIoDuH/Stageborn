const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../src/battlemap/map-command.js');
test('only matching acknowledgement commits the latest assignment',()=>{
 const calls=[],timers=new Map();let n=0;
 const t=api.tracker({schedule:fn=>{timers.set(++n,fn);return n;},cancel:id=>timers.delete(id)});
 const done=(...a)=>calls.push(a);
 t.start('s','1',{a:1},done);t.start('s','2',{a:2},done);
 assert.equal(t.accept('s','1',true),false);assert.equal(t.accept('other','2',true),false);
 assert.equal(t.accept('s','2',true),true);assert.deepEqual(calls,[[false,'superseded'],[true,'applied',{a:2}]]);assert.equal(timers.size,0);
});
test('timeout and invalidation reject unconfirmed assignments',()=>{
 let timer;const calls=[],t=api.tracker({schedule:fn=>(timer=fn,1),cancel(){}});
 t.start('s','a',{},(...x)=>calls.push(x));timer();assert.equal(t.has('s'),false);
 t.start('s','b',{},(...x)=>calls.push(x));t.invalidate('s');
 assert.deepEqual(calls,[[false,'timeout'],[false,'superseded']]);assert.equal(t.accept('s','b',true),false);
});
test('metadata-only changes reuse decoded assets but replacement does not',()=>{
 const file={},layer={};const old={file,kind:'video',doc:{id:'m',map:{width:10,height:10,assetId:null},layers:[{id:'l',assetId:'l'}]},layerFiles:[{id:'l',file:layer}]};
 assert.equal(api.canUpdate(old,{...old,doc:{...old.doc,view:{zoom:2}}}),true);
 assert.equal(api.canUpdate(old,{...old,file:{}}),false);
 assert.equal(api.canUpdate(old,{...old,layerFiles:[{id:'l',file:{}}]}),false);
});

test('live updates wait for confirmation before thawing',()=>{
 const file={},base={file,kind:'image',doc:{id:'m',map:{width:10,height:10,assetId:null},layers:[],view:{zoom:1}},layerFiles:[]};
 const next={...base,doc:{...base.doc,view:{zoom:2}}};
 assert.equal(api.liveAction(base,next,{thaw:true}),'send');
 assert.equal(api.liveAction(base,next,{thaw:true,pending:true}),'wait');
 assert.equal(api.liveAction(next,next,{thaw:true}),'thaw');
 assert.equal(api.liveAction(next,next),'idle');
 assert.equal(api.liveAction(null,next,{thaw:true}),'send');
 assert.equal(api.liveAction(next,next,{thaw:true,failed:true}),'wait');
 assert.equal(api.liveAction(next,next,{thaw:true,freezePending:true}),'wait');
});
test('late acknowledgement cannot thaw after timeout or supersession',()=>{
 let expire;const calls=[],t=api.tracker({schedule:fn=>(expire=fn,1),cancel(){}});
 t.start('s','old',{},ok=>calls.push(ok));expire();
 t.start('s','new',{},ok=>calls.push(ok));
 assert.equal(t.accept('s','old',true),false);
 assert.deepEqual(calls,[false]);
 assert.equal(t.accept('s','new',true),true);
 assert.deepEqual(calls,[false,true]);
});

test('reentrant supersession retains the newest request and only its timer',()=>{
 const calls=[],timers=new Map();let n=0;
 const t=api.tracker({schedule:fn=>{timers.set(++n,fn);return n;},cancel:id=>timers.delete(id)});
 t.start('s','first',{},()=>t.start('s','third',{},(...args)=>calls.push(['third',...args])));
 t.start('s','second',{},(...args)=>calls.push(['second',...args]));
 assert.equal(timers.size,1);
 assert.equal(t.accept('s','second',true),false);
 assert.equal(t.accept('s','third',true),true);
 assert.deepEqual(calls,[['second',false,'superseded'],['third',true,'applied',{}]]);
 assert.equal(timers.size,0);
});

test('metadata update cannot silently remove a document layer while retaining its file',()=>{
 const file={},layerFile={},map={width:100,height:100,assetId:'base'};
 const old={file,kind:'image',doc:{id:'map',map,layers:[{id:'layer',assetId:'asset'}]},layerFiles:[{id:'layer',file:layerFile}]};
 const next={...old,doc:{...old.doc,layers:[]}};
 assert.equal(api.canUpdate(old,next),false);
});
