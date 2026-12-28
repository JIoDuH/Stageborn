const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/media/controller-catalog.js'),'utf8');
async function scenario(cancelAt,video=false){
  const img={isConnected:true};
  const calls={decode:0,draw:0,encode:0,put:0,revoked:0};
  const file={name:'image.png',size:10,lastModified:1};
  class MockURL extends URL{
    static createObjectURL(){return 'blob:test';}
    static revokeObjectURL(){calls.revoked++;}
  }
  const ctx={isVideo:()=>video,stagebornBattlemapVideo:{preview:async()=>({image:{},width:320,height:180,close:()=>calls.revoked++})},thumbBusy:false,thumbQueue:[img],thumbFiles:new Map([[img,file]]),thumbnailURLs:[],keyFor:()=>1,URL:MockURL,location:{origin:'http://localhost'},Response,console,setTimeout,
    caches:{open:async()=>({match:async()=>{if(cancelAt==='cache')img.isConnected=false;return null;},put:async()=>{calls.put++;}})},
    Image:class{naturalWidth=640;naturalHeight=480;async decode(){calls.decode++;if(cancelAt==='decode')img.isConnected=false;}},
    document:{createElement:()=>({getContext:()=>({drawImage(){calls.draw++;}}),toBlob(cb){calls.encode++;if(cancelAt==='encode')img.isConnected=false;cb(new Blob(['test']));}})}
  };
  await vm.runInNewContext(source.slice(source.indexOf('  async function runThumbQueue()'),source.indexOf('  function render()'))+'\nrunThumbQueue()',ctx);
  assert.equal(ctx.thumbBusy,false);
  return {calls,img};
}
test('detached during cache lookup skips decode',async()=>{const {calls}=await scenario('cache');assert.equal(calls.decode,0);});
test('detached during decode skips canvas and releases URL',async()=>{const {calls}=await scenario('decode');assert.equal(calls.draw,0);assert.equal(calls.revoked,1);});
test('detached during encode skips cache and display',async()=>{const {calls,img}=await scenario('encode');assert.equal(calls.put,0);assert.equal(img.src,undefined);assert.equal(calls.revoked,1);});
test('connected thumbnail is encoded, cached and displayed',async()=>{const {calls,img}=await scenario(null);assert.equal(calls.put,1);assert.equal(img.src,'blob:test');});
test('video frame is cached and the temporary decoder is closed',async()=>{
  const {calls,img}=await scenario(null,true);
  assert.equal(calls.decode,0);
  assert.equal(calls.draw,1);
  assert.equal(calls.revoked,1);
  assert.equal(calls.put,1);
  assert.equal(img.src,'blob:test');
});
