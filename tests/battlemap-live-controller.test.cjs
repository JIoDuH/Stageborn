const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const api=require('../src/battlemap/map-command.js');
const source=fs.readFileSync(path.join(__dirname,'../src/battlemap/controller-battlemap.js'),'utf8');
function section(a,b){const start=source.indexOf(a),end=source.indexOf(b,start);assert.ok(start>=0&&end>start);return source.slice(start,end);}
function harness(){
 const file={},doc={id:'m',map:{width:10,height:10,assetId:null},layers:[],view:{zoom:1}};
 const assignment={file,doc,kind:'image',layerFiles:[]},screen={battlemapConfirmed:true,battlemap:assignment};
 const edit={...assignment,id:'s',screen},calls=[],timers=[];
 const tracker=()=>api.tracker({schedule:()=>1,cancel(){}});
 const commands=tracker(),freeze=tracker();
 const ctx=vm.createContext({battlemapEdit:edit,battlemapFreezeActive:true,battlemapCommands:commands,battlemapFreezeCommands:freeze,layerFiles:new Map(),stagebornBattlemapCommand:api,stagebornBattlemapAssets:{available:()=>true},battlemapLocalTarget:()=>screen,readBattlemapFields:d=>d,battlemapError(){},refreshBattlemapEditor(){},freezeButton:{setAttribute(){}},crypto:{randomUUID:()=> 'freeze'},sendToScreen:(id,msg)=>calls.push(msg.type+':'+msg.show),battlemapDialog:{close:()=>calls.push('close')},setTimeout:fn=>(timers.push(fn),timers.length),submitBattlemap:(id,s,a,done)=>{calls.push('send');commands.start(id,'map',a,(ok,reason)=>{if(ok)s.battlemap=a;done(ok,reason);});}});
 vm.runInContext(section('function sendBattlemapFreeze','  const clearTool')+'\n'+section('let liveTimer=null','  function redrawBattlemapPreview')+'\n'+section('function requestBattlemapClose','  document.querySelector(\'#battlemapCancel\')'),ctx);
 return {edit,screen,calls,commands,freeze,ctx,run:()=>{while(timers.length)timers.shift()();},close:()=>vm.runInContext('requestBattlemapClose()',ctx)};
}
test('closing frozen editor waits for map acknowledgement then thaw acknowledgement',()=>{
 const h=harness();h.edit.doc={...h.edit.doc,view:{zoom:2}};h.close();
 assert.deepEqual(h.calls,['send']);h.commands.accept('s','map',true);h.run();
 assert.deepEqual(h.calls,['send','BATTLEMAP_FREEZE:false']);h.freeze.accept('s','freeze',true);h.run();
 assert.deepEqual(h.calls,['send','BATTLEMAP_FREEZE:false','close']);
});
test('rejected map update leaves editor open and stops retries',()=>{
 const h=harness();h.edit.doc={...h.edit.doc,view:{zoom:2}};h.close();h.commands.accept('s','map',false);h.run();
 assert.deepEqual(h.calls,['send']);assert.equal(h.edit.liveFailed,true);assert.equal(h.edit.closeRequested,false);
});
test('closing during pending freeze waits for acknowledged thaw',()=>{
 const h=harness();h.ctx.battlemapFreezeActive=false;vm.runInContext('sendBattlemapFreeze(battlemapEdit,true)',h.ctx);h.close();
 assert.deepEqual(h.calls,['BATTLEMAP_FREEZE:true']);h.freeze.accept('s','freeze',true);h.run();
 assert.deepEqual(h.calls,['BATTLEMAP_FREEZE:true','BATTLEMAP_FREEZE:false']);h.freeze.accept('s','freeze',true);h.run();assert.equal(h.calls.at(-1),'close');
});
