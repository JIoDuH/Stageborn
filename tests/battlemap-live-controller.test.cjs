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
 const ctx=vm.createContext({battlemapEdit:edit,battlemapFreezeActive:true,battlemapTool:null,battlemapCommands:commands,battlemapFreezeCommands:freeze,layerFiles:new Map(),stagebornBattlemapCommand:api,stagebornBattlemapAssets:{available:()=>true},battlemapLocalTarget:()=>screen,readBattlemapFields:d=>d,battlemapError(){},refreshBattlemapEditor(){},freezeButton:{setAttribute(){}},crypto:{randomUUID:()=> 'freeze'},sendToScreen:(id,msg)=>calls.push(msg.type+':'+msg.show),battlemapDialog:{close:()=>calls.push('close')},setTimeout:fn=>(timers.push(fn),timers.length),submitBattlemap:(id,s,a,done)=>{calls.push('send');commands.start(id,'map',a,(ok,reason)=>{if(ok)s.battlemap=a;done(ok,reason);});}});
 vm.runInContext(section('function sendBattlemapFreeze','  const clearTool')+'\n'+section('let liveTimer=null','  function redrawBattlemapPreview')+'\n'+section('function battlemapSignature','  document.querySelector(\'#battlemapCancel\')'),ctx);
 return {edit,screen,calls,commands,freeze,ctx,run:()=>{while(timers.length)timers.shift()();},close:()=>vm.runInContext('battlemapEdit.closeRequested=true; battlemapEdit.liveFailed=false; if(battlemapFreezeActive)battlemapEdit.thawRequested=true; flushBattlemapLive(battlemapEdit)',ctx)};
}
test('catalog replacement waits for map acknowledgement then thaw acknowledgement',()=>{
 const h=harness();h.edit.doc={...h.edit.doc,view:{zoom:2}};h.close();
 assert.deepEqual(h.calls,['send']);h.commands.accept('s','map',true);h.run();
 assert.deepEqual(h.calls,['send','BATTLEMAP_FREEZE:false']);h.freeze.accept('s','freeze',true);h.run();
 assert.deepEqual(h.calls,['send','BATTLEMAP_FREEZE:false','close']);
});
test('rejected map update leaves editor open and stops retries',()=>{
 const h=harness();h.edit.doc={...h.edit.doc,view:{zoom:2}};h.close();h.commands.accept('s','map',false);h.run();
 assert.deepEqual(h.calls,['send']);assert.equal(h.edit.liveFailed,true);assert.equal(h.edit.closeRequested,false);
});
test('catalog replacement during pending freeze waits for acknowledged thaw',()=>{
 const h=harness();h.ctx.battlemapFreezeActive=false;vm.runInContext('sendBattlemapFreeze(battlemapEdit,true)',h.ctx);h.close();
 assert.deepEqual(h.calls,['BATTLEMAP_FREEZE:true']);h.freeze.accept('s','freeze',true);h.run();
 assert.deepEqual(h.calls,['BATTLEMAP_FREEZE:true','BATTLEMAP_FREEZE:false']);h.freeze.accept('s','freeze',true);h.run();assert.equal(h.calls.at(-1),'close');
});

test('editor resource disposal detaches state and continues after cleanup errors',()=>{
 const calls=[],ctx=vm.createContext({console:{error(){}},layerBitmaps:new Map([['a',{close(){calls.push('a');throw Error('close');}}],['b',{close(){calls.push('b');}}]]),layerFiles:new Map([['a',{}]]),battlemapVideoStop:()=>{calls.push('stop');throw Error('stop');},battlemapSourceClose:()=>calls.push('source'),battlemapBitmap:{}});
 vm.runInContext(section('function closeBattlemapResource','  const layerList')+'\n'+section('function releaseBattlemapSource','  function previewViewport'),ctx);
 ctx.releaseLayerBitmaps();ctx.releaseLayerBitmaps();ctx.releaseBattlemapSource();ctx.releaseBattlemapSource();
 assert.deepEqual(calls,['a','b','stop','source']);assert.equal(ctx.layerFiles.size,0);assert.equal(ctx.layerBitmaps.size,0);assert.equal(ctx.battlemapBitmap,null);
});

test('minimizing preserves editor and freeze without sending a scene command',()=>{
 const h=harness();h.ctx.hideBattlemapRuler=()=>{};
 h.ctx.minimizeBattlemap();assert.equal(h.edit.minimized,true);assert.equal(h.ctx.battlemapFreezeActive,true);assert.deepEqual(h.calls,['close']);
});
test('world mode suppresses live map updates',()=>{
 const h=harness();h.screen.battlemapWorld=true;h.edit.doc={...h.edit.doc,view:{zoom:2}};
 h.ctx.flushBattlemapLive(h.edit);assert.deepEqual(h.calls,[]);
});

test('repeated minimize requests do not close the editor twice',()=>{
 const h=harness();h.ctx.hideBattlemapRuler=()=>{};h.ctx.minimizeBattlemap();h.ctx.minimizeBattlemap();assert.deepEqual(h.calls,['close']);
});

test('closing active battle explicitly restores world and discards editor',async()=>{
 const h=harness();h.ctx.switchLocalBattlemapWorld=(id,s)=>{h.calls.push('world');s.battlemapWorld=true;};h.ctx.discardBattlemapEditor=()=>h.calls.push('discard');h.ctx.renderScreens=()=>{};
 h.ctx.confirmBattlemapClose=async()=>true;await h.ctx.requestBattlemapClose();assert.deepEqual(h.calls,['world','discard']);assert.equal(h.screen.battlemap,undefined);assert.equal(h.screen.battlemapWorld,true);
});
test('closing world draft does not switch scene',async()=>{
 const h=harness();h.screen.battlemapWorld=true;h.ctx.switchLocalBattlemapWorld=()=>{throw Error('unexpected scene switch');};h.ctx.discardBattlemapEditor=()=>h.calls.push('discard');h.ctx.renderScreens=()=>{};h.ctx.confirmBattlemapClose=async()=>true;await h.ctx.requestBattlemapClose();assert.deepEqual(h.calls,['discard']);
});

test('cancelled close preserves draft and active scene',async()=>{const h=harness();h.ctx.confirmBattlemapClose=async()=>false;assert.equal(await h.ctx.requestBattlemapClose(),false);assert.deepEqual(h.calls,[]);assert.ok(h.screen.battlemap);});

test('world draft launch uses live fields without saving',()=>{const h=harness();h.screen.battlemapWorld=true;h.edit.doc={...h.edit.doc,view:{zoom:3}};h.ctx.renderScreens=()=>{};h.ctx.switchLocalBattlemapWorld('s',h.screen);assert.equal(h.screen.battlemapWorld,false);assert.deepEqual(h.calls,['send']);h.commands.accept('s','map',true);assert.equal(h.screen.battlemap.doc.view.zoom,3);});

test('invalid draft launch restores World instead of claiming Battle',()=>{const h=harness();h.screen.battlemapWorld=true;delete h.screen.battlemap;h.screen.battlemapConfirmed=false;h.ctx.renderScreens=()=>{};h.ctx.readBattlemapFields=()=>{throw Error('invalid fields');};h.ctx.switchLocalBattlemapWorld('s',h.screen);assert.equal(h.screen.battlemapWorld,true);assert.deepEqual(h.calls,[]);});

test('replacement close preserves active battle and discards editor only after consent',async()=>{const h=harness();h.ctx.battlemapFreezeActive=false;h.screen.battlemapWorld=false;h.ctx.confirmBattlemapClose=async()=>true;h.ctx.hideBattlemapRuler=()=>{};h.ctx.releaseBattlemapTools=()=>h.calls.push('tools');h.ctx.discardBattlemapEditor=()=>h.calls.push('discard');h.ctx.renderScreens=()=>{};assert.equal(await h.ctx.requestBattlemapClose({preserveBattle:true}),true);assert.deepEqual(h.calls,['tools','discard']);assert.equal(h.screen.battlemapWorld,false);assert.ok(h.screen.battlemap);});
test('replacement launch restores previous confirmed battle on rejection',async()=>{const h=harness();h.ctx.battlemapEdit=null;h.screen.battlemapWorld=false;h.screen.battleSource='local';const old=h.screen.battlemap;const assignment={file:{},doc:{id:'next'},kind:'image',layerFiles:[]};h.ctx.libraryReady=true;h.ctx.pendingWrites=0;h.ctx.files=[];h.ctx.fileKeys=new Map();h.ctx.mediaKind=()=> 'image';h.ctx.mapCatalog={get:()=>({map:{}})};h.ctx.stagebornBattlemapPersistence={resolve:()=>assignment};h.ctx.stagebornBattlemapFog={enable:d=>d};h.ctx.renderScreens=()=>{};h.ctx.say=()=>{};h.ctx.submitBattlemap=(id,s,a,done)=>{h.commands.start(id,'map',a,(ok,reason)=>{if(ok)s.battlemap=a;done(ok,reason);});return true;};vm.runInContext(section('async function launchPreparedBattlemap','  function loadPreparedBattlemap'),h.ctx);assert.equal(await h.ctx.launchPreparedBattlemap('s',h.screen,'next'),true);h.screen.battlemapConfirmed=false;h.commands.accept('s','map',false);assert.equal(h.screen.battlemap,old);assert.equal(h.screen.battlemapConfirmed,true);assert.equal(h.screen.battlemapWorld,false);});
