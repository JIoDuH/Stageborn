const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../src/storage/controller-library.js'),'utf8');
function setup() {
  const store = {};
  const tx = {objectStore:()=>store, abort(){this.aborted=true;this.onabort();}};
  const ctx = vm.createContext({libraryDB:{transaction:()=>tx}});
  vm.runInContext(source.slice(source.indexOf('  function libraryTransaction'),source.indexOf("  window.addEventListener('beforeunload'")),ctx);
  return {tx,store,run:ctx.libraryTransaction};
}
test('library transaction resolves only after commit',async()=>{
  const h=setup();let resolved=false;
  const p=h.run('readwrite',store=>{assert.equal(store,h.store);return 42;}).then(v=>{resolved=true;return v;});
  await Promise.resolve();
  assert.equal(resolved,false);
  h.tx.oncomplete();
  assert.equal(await p,42);
});
test('library transaction rejects on asynchronous abort',async()=>{
  const h=setup();const p=h.run('readwrite',()=>42);
  h.tx.error=new Error('disk failure');h.tx.onabort();
  await assert.rejects(p,/disk failure/);
});
test('synchronous action failure aborts transaction',async()=>{
  const h=setup();const p=h.run('readwrite',()=>{throw new Error('action failure');});
  await assert.rejects(p);
  assert.equal(h.tx.aborted,true);
});
