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
