const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/network/network.cjs'),'utf8');
function setup(fail){
  const removed=[],warnings=[];
  const ctx=vm.createContext({closeEvents:p=>{p.closing=true;},fs:{rmSync(p){removed.push(p);if(p===fail)throw new Error('locked');}},console:{warn:(...args)=>warnings.push(args)}});
  vm.runInContext(source.slice(source.indexOf('function drop('),source.indexOf('async function local(')),ctx);
  const p={media:new Map([['a',{path:'a'}],['original',{path:'original',original:true}],['b',{path:'b'}]])};
  return {p,removed,warnings,run:()=>ctx.drop(p)};
}
test('peer cleanup removes temporary files but preserves originals',()=>{
  const h=setup();h.run();
  assert.deepEqual(h.removed,['a','b']);
  assert.equal(h.p.media.size,0);
  assert.equal(h.p.closing,true);
});
test('failed removal does not prevent remaining cleanup',()=>{
  const h=setup('a');h.run();
  assert.deepEqual(h.removed,['a','b']);
  assert.equal(h.warnings.length,1);
  assert.equal(h.p.media.size,0);
});
