const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/atmosphere/renderer-atmosphere.js'),'utf8');
const start=source.indexOf('  function computeFog(');
const end=source.indexOf('\n\n  let fogWorker=',start);
assert.notEqual(start,-1);
assert.notEqual(end,-1);
const computeFog=vm.runInNewContext(source.slice(start,end)+'\ncomputeFog');
test('fog computation is deterministic and fills the complete pixel buffer',()=>{
  const grids=Array.from({length:3},(_,layer)=>Array.from({length:4},(_,grid)=>Float32Array.from({length:256},(_,i)=>((i*17+grid*13+layer*7)%101)/100)));
  const first=new Uint8ClampedArray(24*12*4),second=new Uint8ClampedArray(first.length);
  computeFog(first,24,12,grids,12.5);
  computeFog(second,24,12,grids,12.5);
  assert.deepEqual(first,second);
  for(let i=0;i<first.length;i+=4){
    assert.equal(first[i],205);assert.equal(first[i+1],215);assert.equal(first[i+2],224);
    assert.ok(first[i+3]>=0&&first[i+3]<=255);
  }
});
test('worker initializes grids once and frame messages carry only time',()=>{
  assert.match(source,/fogWorker\.postMessage\(\{type:'init',fw,fh,grids\}\)/);
  assert.match(source,/fogWorker\.postMessage\(\{time:fogTime\}\)/);
  assert.doesNotMatch(source,/fogWorker\.postMessage\(\{fw,fh,grids,time:fogTime\}\)/);
  assert.match(source,/fogWorker\?\.terminate\(\)/);
});

test('atmosphere animation pauses in hidden documents and resumes cleanly',()=>{
  assert.match(source,/document\.addEventListener\('visibilitychange',atmosphereVisibility\)/);
  assert.match(source,/if\(document\.hidden\)\{cancelAnimationFrame\(atmosphereRAF\);atmosphereRAF=0;return;\}/);
  assert.match(source,/if\(!document\.hidden\)atmosphereRAF=requestAnimationFrame\(draw\)/);
  assert.match(source,/document\.removeEventListener\('visibilitychange',atmosphereVisibility\)/);
});
