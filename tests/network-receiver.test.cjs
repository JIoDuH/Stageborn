const test=require('node:test'),assert=require('node:assert/strict');
const {receiverURL,receiverPreferences,openReceiver}=require('../src/main/receiver.cjs');
const url='http://192.168.1.10:8766/s/abcdefghijklmnopqrstuvwx';
test('receiver accepts Stageborn screen links only',()=>{
 assert.equal(receiverURL(['app','--receiver',url]),url);
 assert.equal(receiverURL(['app','--receiver','http://192.168.1.10:8766/s/table']),'http://192.168.1.10:8766/s/table');
 const short='http://192.168.1.10:8766/7K4M2R8D5X';assert.equal(receiverURL(['app','--receiver',short]),short);
 assert.equal(receiverURL(['app']),null);
 for(const bad of [undefined,'file:///tmp/a','https://example.com:8766/s/abcdefghijklmnopqrstuvwx','http://example.com:8766/','http://user:pass@host:8766/s/abcdefghijklmnopqrstuvwx',url+'?x=1',url+'#x'])assert.throws(()=>receiverURL(['--receiver',bad]));
});
test('receiver is isolated and enables unattended playback',()=>{
 const p=receiverPreferences();assert.equal(p.autoplayPolicy,'no-user-gesture-required');assert.equal(p.sandbox,true);assert.equal(p.nodeIntegration,false);assert.equal(p.webSecurity,true);assert.equal(p.contextIsolation,true);
});
test('receiver loads the network screen directly and denies unrelated navigation and permissions',async()=>{
 const handlers={};let loaded,options,permissionCheck,permissionRequest;
 class BrowserWindow{constructor(o){options=o;this.webContents={on:(name,fn)=>handlers[name]=fn,setWindowOpenHandler:fn=>handlers.open=fn,session:{setPermissionRequestHandler:fn=>permissionRequest=fn,setPermissionCheckHandler:fn=>permissionCheck=fn}};}loadURL(u){loaded=u;return Promise.resolve();}}
 await openReceiver({BrowserWindow,url}).ready;
 assert.equal(loaded,url);assert.equal(options.webPreferences.autoplayPolicy,'no-user-gesture-required');
 let blocked=false;handlers['will-navigate']({preventDefault(){blocked=true;}},'https://example.com');assert.ok(blocked);
 blocked=false;handlers['will-navigate']({preventDefault(){blocked=true;}},url);assert.equal(blocked,false);assert.equal(handlers.open().action,'deny');assert.equal(permissionCheck(),false);permissionRequest(null,'media',allowed=>assert.equal(allowed,false));
});
