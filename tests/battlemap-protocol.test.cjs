const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/core/renderer-messages.js'),'utf8');
function harness(remote=false){
 const sent=[],calls=[];
 const context=vm.createContext({screenId:'local',channel:{postMessage:m=>sent.push(m)},window:{stagebornNetwork:remote?{token:'remote'}:null,addEventListener(){}},document:{addEventListener(){}},location:{search:''},URLSearchParams,setTimeout(){},openBattlemap:async()=>{calls.push('open');return true;},updateBattlemap:()=>{calls.push('update');throw Error('failure');},freezeBattlemap:()=>{calls.push('freeze');return true;},thawBattlemap:()=>{calls.push('thaw');return Promise.resolve(true);},battlemapFrozen:true,setBattlemapTool:()=>calls.push('tool'),showBattlemapRuler:()=>calls.push('ruler')});
 vm.runInContext(source,context);sent.length=0;
 return {sent,calls,context,send:(type,extra={})=>context.channel.onmessage({data:{type,screenId:'local',requestId:'req',...extra}})};
}
test('renderer acknowledges actual map outcome and ignores other screens',async()=>{
 const h=harness();h.send('OPEN_BATTLEMAP',{screenId:'other'});h.send('OPEN_BATTLEMAP');h.send('UPDATE_BATTLEMAP');
 await new Promise(setImmediate);
 assert.deepEqual(h.calls,['open','update']);
 assert.deepEqual(h.sent.map(m=>[m.type,m.screenId,m.requestId,m.ok]).sort((a,b)=>Number(a[3])-Number(b[3])),[['BATTLEMAP_ACK','local','req',false],['BATTLEMAP_ACK','local','req',true]]);
});
test('network renderer ignores all local battlemap commands',async()=>{
 const h=harness(true);
 for(const type of ['OPEN_BATTLEMAP','UPDATE_BATTLEMAP','BATTLEMAP_TOOL','BATTLEMAP_FREEZE','BATTLEMAP_RULER','BATTLEMAP_VIEWPORT_REQUEST'])h.send(type);
 await new Promise(setImmediate);assert.deepEqual(h.calls,[]);assert.deepEqual(h.sent,[]);
});
test('freeze acknowledgement reports actual state',()=>{
 const h=harness();h.send('BATTLEMAP_FREEZE',{show:true});
 assert.equal(h.sent[0].type,'BATTLEMAP_FREEZE_ACK');assert.equal(h.sent[0].ok,true);assert.equal(h.sent[0].frozen,true);
});

test('invalid freeze request is rejected without changing presentation',()=>{
 const h=harness();h.send('BATTLEMAP_FREEZE',{show:'false'});
 assert.deepEqual(h.calls,[]);assert.equal(h.sent[0].ok,false);
});

test('thaw acknowledgement waits for animation and reports final state',async()=>{
 const h=harness();let finish;h.context.thawBattlemap=()=>new Promise(resolve=>{finish=()=>{h.context.battlemapFrozen=false;resolve(true);};});
 h.send('BATTLEMAP_FREEZE',{show:false});assert.equal(h.sent.length,0);finish();await new Promise(setImmediate);assert.equal(h.sent.length,1);assert.equal(h.sent[0].ok,true);assert.equal(h.sent[0].frozen,false);
});
test('untracked thaw clears immediately for scene cleanup',()=>{
 const h=harness();h.send('BATTLEMAP_FREEZE',{show:false,requestId:undefined});assert.deepEqual(h.calls,['freeze']);assert.equal(h.sent.length,0);
});
