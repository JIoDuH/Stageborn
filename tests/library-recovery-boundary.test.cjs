const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../src/storage/controller-library.js'),'utf8');
function setup({fail=false,duplicate=false}={}) {
  const file={name:'old.png',path:'/old.png',type:'image/png',missing:true};
  const replacement={name:'new.png',type:'image/png'};
  const track={file,name:file.name};
  const writes=[],notices=[];let invalidations=0;
  const ctx=vm.createContext({
    t:value=>require('../src/ui/theme.js').translate(value,'ru'),
    syncMediaWatch(){},
    libraryReady:true,pendingWrites:0,files:duplicate?[file,{path:'/new.png'}]:[file],
    invalidateMediaCatalogIndex(){invalidations++;},
    fileKeys:new Map([[file,17]]),mediaKind:f=>f.type?.split('/')[0]||'unknown',
    window:{stagebornFiles:{register:async()=>({id:'new',path:'/new.png',type:'image/png'})}},
    mediaRecord:f=>({...f}),libraryTransaction:async(mode,action)=>{
      action({put:(record,key)=>writes.push({record,key})});
      if(fail)throw new Error('disk failure');
    },
    screens:new Map([['screen',{playlist:[track]}]]),render(){},renderScreens(){},renderPlaylist(){},
    say:m=>notices.push(m)
  });
  vm.runInContext(source.slice(source.indexOf('  async function recoverMaterial'),source.indexOf('  function chooseRecoveryFile')),ctx);
  return {file,replacement,track,writes,notices,ctx,run:()=>ctx.recoverMaterial(file,replacement),get invalidations(){return invalidations;}};
}
test('recovery preserves persistent key and updates existing track reference',async()=>{
  const h=setup();assert.equal(await h.run(),true);
  assert.equal(h.writes[0].key,17);
  assert.equal(h.track.file,h.file);
  assert.equal(h.track.name,'new.png');
  assert.equal(h.file.missing,false);
  assert.equal(h.invalidations,1);
});
test('failed recovery preserves missing original and releases lock',async()=>{
  const h=setup({fail:true});assert.equal(await h.run(),false);
  assert.equal(h.file.path,'/old.png');
  assert.equal(h.file.missing,true);
  assert.equal(h.track.name,'old.png');
  assert.equal(h.ctx.pendingWrites,0);
});
test('recovery refuses a path already in library',async()=>{
  const h=setup({duplicate:true});assert.equal(await h.run(),false);
  assert.equal(h.writes.length,0);
  assert.equal(h.file.missing,true);
});
