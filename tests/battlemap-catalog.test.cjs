const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../src/battlemap/map-document.js');
const catalog=require('../src/battlemap/map-catalog.js');
const entry=id=>({id,name:id,map:{version:1,doc:model.createMapDocument(),base:1,kind:'image',layers:[]}});
test('catalog persists independent map records and copies without changing originals',()=>{
 let raw=null;const storage={getItem:()=>raw,setItem:(key,value)=>{raw=value;}};
 const a=catalog.open(storage);a.save(entry('a'));a.save(entry('b'));const b=catalog.open(storage);
 assert.equal(b.list().length,2);const copy=b.get('a');copy.map.doc.view.zoom=2;assert.equal(b.get('a').map.doc.view.zoom,1);
 b.remove('a');assert.deepEqual(catalog.open(storage).list().map(e=>e.id),['b']);
});
test('quota failure leaves previous catalog intact',()=>{
 let raw=JSON.stringify([entry('a')]);const a=catalog.open({getItem:()=>raw,setItem(){throw Error('quota');}});
 assert.throws(()=>a.save(entry('b')),/quota/);assert.equal(a.list().length,1);
});
test('malformed storage is not silently overwritten',()=>{
 const a=catalog.open({getItem:()=>'{',setItem(){throw Error('unexpected write');}});
 assert.ok(a.error);assert.throws(()=>a.save(entry('a')));
});

test('catalog refuses malformed asset references without overwriting stored data',()=>{
 const bad=entry('a');bad.map.base=null;
 const raw=JSON.stringify([bad]);
 const a=catalog.open({getItem:()=>raw,setItem(){assert.fail('unexpected write');}});
 assert.ok(a.error);assert.throws(()=>a.remove('a'));
});
test('stale catalog snapshot cannot overwrite another controller update',()=>{
 let raw=null;const storage={getItem:()=>raw,setItem:(key,value)=>{raw=value;}};
 const a=catalog.open(storage),b=catalog.open(storage);
 a.save(entry('a'));assert.throws(()=>b.save(entry('b')),/changed/);
 assert.deepEqual(catalog.open(storage).list().map(e=>e.id),['a']);
});

test('catalog rejects invalid serialized representations without writing',()=>{
 let raw=null;const a=catalog.open({getItem:()=>raw,setItem:(key,value)=>{raw=value;}});
 a.save(entry('a'));const before=raw;
 const bad=entry('b');bad.toJSON=()=>({id:'b'});
 assert.throws(()=>a.save(bad),/invalid map catalog/);
 assert.equal(raw,before);assert.deepEqual(a.list().map(e=>e.id),['a']);
});

test('batch conversion commits atomically and preserves original keys',()=>{let raw=null,writes=0;const a=catalog.open({getItem:()=>raw,setItem:(k,v)=>{raw=v;writes++;}});a.saveMany([{...entry('a'),converted:true},{...entry('b'),converted:true}]);assert.equal(writes,1);assert.equal(a.list().length,2);assert.equal(a.get('a').map.base,1);assert.equal(a.get('a').converted,true);const before=raw;assert.throws(()=>a.saveMany([entry('c'),{...entry('d'),map:null}]));assert.equal(raw,before);});

test('editing a converted map preserves its catalog metadata',()=>{let raw=null;const a=catalog.open({getItem:()=>raw,setItem:(k,v)=>{raw=v;}});a.save({...entry('a'),converted:true,favorite:true,tags:['cave'],folders:['f1']});a.updateMap('a','Renamed',entry('a').map);assert.deepEqual(a.get('a'),{...entry('a'),name:'Renamed',converted:true,favorite:true,tags:['cave'],folders:['f1']});});

test('bulk removal of prepared maps is atomic',()=>{let raw=null,writes=0;const c=catalog.open({getItem:()=>raw,setItem:(k,v)=>{raw=v;writes++;}});c.saveMany([entry('a'),entry('b'),entry('c')]);const before=writes;c.removeMany(['a','c']);assert.equal(writes,before+1);assert.deepEqual(c.list().map(x=>x.id),['b']);});
