const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/audio/controller-soundboard.js'),'utf8');
function extract(name,next){const start=source.indexOf('  function '+name+'('),end=source.indexOf(next,start);assert.ok(start>=0&&end>start);return source.slice(start,end);}
test('effect reorder preserves objects and rejects invalid or identical ids',()=>{
 const reorder=vm.runInNewContext(extract('reorderEffects','  const effectDragType')+'\nreorderEffects');
 const a={id:'a'},b={id:'b'},c={id:'c'},items=[a,b,c];
 assert.equal(reorder(items,'a','c'),true);assert.deepEqual(items,[b,c,a]);assert.equal(items[2],a);
 assert.equal(reorder(items,'a','a'),false);assert.equal(reorder(items,'missing','a'),false);
});
test('screen drop only accepts one compatible available file or a local map',()=>{
 const screen={ready:true},remote={ready:true,remote:true};
 const context={screens:new Map([['local',screen],['remote',remote],['offline',{ready:false}]]),mapCatalog:{get:id=>id==='map'},draggedMedia:keys=>keys.map(key=>({kind:key})).filter(f=>f.kind!=='missing'),isImage:f=>f.kind==='image',isVideo:f=>f.kind==='video'};
 const kind=vm.runInNewContext(extract('readyDropScreen','  function bindLibraryAudioDrop')+'\nscreenDropKind',context);
 const media=(...keys)=>({kind:'media',keys}),map={kind:'map',keys:['map']};
 assert.equal(kind('local',media('image')),'media');assert.equal(kind('remote',media('video')),'media');
 assert.equal(kind('local',media('audio')),null);assert.equal(kind('local',media('missing')),null);
 assert.equal(kind('local',media('image','video')),null);assert.equal(kind('offline',media('image')),null);
 assert.equal(kind('local',map),'map');assert.equal(kind('remote',map),null);
 screen.webMode='battle';assert.equal(kind('local',map),null);
});
