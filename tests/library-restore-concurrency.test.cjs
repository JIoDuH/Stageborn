const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/storage/controller-library.js'),'utf8');
const restore=vm.runInNewContext(source.slice(source.indexOf('  async function restoreFilesBounded('),source.indexOf('  async function restoreLibrary()'))+'\nrestoreFilesBounded');
test('restore limits concurrent requests and preserves record order',async()=>{
  let active=0,peak=0;
  const records=Array.from({length:25},(_,i)=>i);
  const result=await restore(records,async i=>{
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setTimeout(resolve,1+i%3));
    active--;
    return i*2;
  },4);
  assert.equal(peak,4);
  assert.deepEqual(Array.from(result),records.map(i=>i*2));
});
test('empty library makes no restore requests',async()=>{
  assert.equal((await restore([],()=>assert.fail('unexpected restore'))).length,0);
});
