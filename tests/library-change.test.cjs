const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../src/storage/controller-library.js'),'utf8');
function setup({ready=true,busy=0}={}) {
  const calls=[];
  let resolve,reject;
  const transaction=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const ctx=vm.createContext({
    t:value=>require('../src/ui/theme.js').translate(value,'ru'),
    syncMediaWatch(){},
    libraryReady:ready,pendingWrites:busy,
    say:m=>calls.push(m),render:()=>calls.push('render'),
    console:{error(){}},libraryTransaction:()=>{calls.push('transaction');return transaction;}
  });
  vm.runInContext(source.slice(source.indexOf('  async function changeLibrary'),source.indexOf('  async function addFiles')),ctx);
  return {ctx,calls,resolve,reject,run:()=>ctx.changeLibrary(()=>{},v=>calls.push('apply:'+v),'saved')};
}
test('library changes apply only after persistence succeeds',async()=>{
  const h=setup();const p=h.run();
  assert.equal(h.ctx.pendingWrites,1);
  assert.equal(h.calls.includes('render'),false);
  h.resolve(42);await p;
  assert.deepEqual(h.calls.slice(-3),['apply:42','render','saved']);
  assert.equal(h.ctx.pendingWrites,0);
});
test('failed persistence leaves in-memory changes unapplied and releases write lock',async()=>{
  const h=setup();const p=h.run();
  h.reject(new Error('disk failure'));await p;
  assert.equal(h.calls.some(x=>x.startsWith('apply:')),false);
  assert.equal(h.calls.includes('render'),false);
  assert.match(h.calls.at(-1),/disk failure/);
  assert.equal(h.ctx.pendingWrites,0);
});
test('concurrent library change does not start another transaction',async()=>{
  const h=setup();const p=h.run();await h.run();
  assert.equal(h.calls.filter(x=>x==='transaction').length,1);
  h.resolve(42);await p;
});
test('unavailable library refuses writes',async()=>{
  const h=setup({ready:false});await h.run();
  assert.equal(h.calls.includes('transaction'),false);
  assert.equal(h.ctx.pendingWrites,0);
});
