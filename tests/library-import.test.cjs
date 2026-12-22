const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../src/storage/controller-library.js'),'utf8');
function setup(existing = []) {
  const meta = {}, keys = new Map(existing.map((f,i)=>[f,i+1]));
  const notices = [], writes = [];
  const ctx = vm.createContext({
    files: existing, libraryReady:true, pendingWrites:0, collectionId:'target',
    catalog:{folders:[{id:'target'}],meta}, fileKeys:keys,
    keyFor:f=>String(keys.get(f)), metaFor:f=>meta[keys.get(f)]||{folders:[],tags:[],favorite:false},
    window:{stagebornNetwork:{register:async f=>({path:f.path,id:f.path,type:'image/png'})}},
    t:value=>require('../src/ui/theme.js').translate(value,'ru'),say:m=>notices.push(m), saveCatalog(){}, render(){}, selection:new Set(),
    mediaRecord:f=>f, selected:-1,
    changeLibrary:async(action,apply)=>{const requests=action({add:f=>{writes.push(f);return {result:100+writes.length};}});apply(requests);}
  });
  vm.runInContext(source.slice(source.indexOf('  async function addFiles'),source.indexOf('  // Relink')),ctx);
  return {ctx,meta,writes,notices};
}
test('repeat import assigns existing material without another database record',async()=>{
  const h=setup([{path:'/a.png',name:'a.png'}]);
  await h.ctx.addFiles([{path:'/a.png',name:'a.png'}]);
  assert.equal(h.writes.length,0);
  assert.deepEqual(Array.from(h.meta[1].folders),['target']);
});
test('duplicates in same batch produce one persistent record',async()=>{
  const h=setup();
  await h.ctx.addFiles([{path:'/a.png',name:'a.png'},{path:'/a.png',name:'a.png'}]);
  assert.equal(h.writes.length,1);
  assert.equal(h.ctx.files.length,1);
  assert.deepEqual(Array.from(h.meta[101].folders),['target']);
});
test('distinct paths with identical names remain separate materials',async()=>{
  const h=setup();
  await h.ctx.addFiles([{path:'/a/x.png',name:'x.png'},{path:'/b/x.png',name:'x.png'}]);
  assert.equal(h.writes.length,2);
  assert.equal(h.ctx.files.length,2);
});
