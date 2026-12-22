const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createMediaCleanup}=require('../src/network/media-cleanup.cjs');
const source=fs.readFileSync(path.join(__dirname,'../src/network/network.cjs'),'utf8');
function setup(cleanupFails=false){
  const p={media:new Map()},peers=new Map([['token',p]]),removed=[];
  const mediaCleanup=createMediaCleanup({
    closeEvents:()=>{},
    removeFile:file=>{removed.push(file);if(cleanupFails)throw Error('cleanup failed');},
    warn:()=>{}
  });
  let release;
  const transfer=new Promise(resolve=>{release=resolve;});
  const ctx=vm.createContext({URL,peers,path,mediaCleanup,console:{warn:()=>{}},dir:'/tmp',crypto:{randomBytes:()=>({toString:()=> 'upload'})},
    fs:{createWriteStream:()=>({})},pipeline:()=>transfer,
    reply:(res,status,data)=>{res.status=status;res.data=data;}});
  vm.runInContext(source.slice(source.indexOf('async function local('),source.indexOf('module.exports=')),ctx);
  const res={};
  const pending=ctx.local({url:'/network/upload?token=token',method:'POST',headers:{'x-stageborn-network':'1','content-type':'image/png'}},res,'.');
  return {p,peers,removed,release,res,pending};
}
test('upload to unchanged peer succeeds',async()=>{
  const h=setup();h.release();await h.pending;
  assert.equal(h.res.status,200);assert.equal(h.p.media.size,1);assert.equal(h.removed.length,0);
});
test('upload to replaced peer is rejected and temporary file removed',async()=>{
  const h=setup(),replacement={media:new Map()};
  h.peers.set('token',replacement);h.release();await h.pending;
  assert.equal(h.res.status,400);assert.equal(h.p.media.size,0);
  assert.equal(replacement.media.size,0);assert.equal(h.removed.length,1);
});
test('upload to closed peer is rejected',async()=>{
  const h=setup();h.peers.delete('token');h.release();await h.pending;
  assert.equal(h.res.status,400);assert.equal(h.removed.length,1);
});
test('cleanup failure preserves the original upload error',async()=>{
  const h=setup(true);h.peers.delete('token');h.release();await h.pending;
  assert.equal(h.res.status,400);assert.equal(h.res.data.error,'Screen closed');
  assert.equal(h.removed.length,1);
});
