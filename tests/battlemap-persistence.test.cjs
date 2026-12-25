const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../src/battlemap/map-document.js');
const persistence=require('../src/battlemap/map-persistence.js');
const base={name:'map.webm',type:'video'},layer={name:'layer.png',type:'image'};
const lookup=new Map([[1,base],[2,layer]]),key=file=>[...lookup].find(([,f])=>f===file)?.[0],kind=f=>f.type;
function assignment(){
  const doc=model.createMapDocument();
  doc.fog.enabled=true;doc.view.zoom=2;
  doc.layers=[{id:'layer',name:'Layer',visible:true,locked:false,opacity:.5,order:0,assetId:'layer'}];
  return {doc,file:base,kind:'video',layerFiles:[{id:'layer',file:layer}]};
}
test('map roundtrip retains metadata and uses library keys instead of media bytes',()=>{
  const original=assignment(),saved=persistence.serialize(original,key);
  assert.equal(saved.base,1);assert.deepEqual(saved.layers,[{id:'layer',key:2}]);
  const restored=persistence.resolve(JSON.parse(JSON.stringify(saved)),lookup,kind);
  assert.deepEqual(restored,original);assert.equal(restored.file,base);assert.equal(restored.layerFiles[0].file,layer);
});
test('missing original prevents partial map restore',()=>{
  const saved=persistence.serialize(assignment(),key);
  assert.throws(()=>persistence.resolve(saved,new Map([[1,base]]),kind),/missing layer/);
  assert.throws(()=>persistence.resolve(saved,new Map([[2,layer]]),kind),/missing base/);
});
test('malformed layer references and unsupported versions are rejected',()=>{
  const saved=persistence.serialize(assignment(),key);
  assert.throws(()=>persistence.resolve({...saved,version:2},lookup,kind),/invalid/);
  assert.throws(()=>persistence.resolve({...saved,layers:[{id:'other',key:2}]},lookup,kind),/invalid/);
  assert.throws(()=>persistence.serialize(assignment(),()=>undefined),/missing/);
});

test('serialized assignment rejects duplicate, missing or extra layer references',()=>{
  const a=assignment();
  assert.throws(()=>persistence.serialize({...a,layerFiles:[...a.layerFiles,...a.layerFiles]},key),/invalid/);
  assert.throws(()=>persistence.serialize({...a,layerFiles:[]},key),/invalid/);
  assert.throws(()=>persistence.serialize({...a,layerFiles:[{id:'layer',file:null}]},key),/missing/);
});
test('saved map validation checks asset references without accessing the library',()=>{
  const saved=persistence.serialize(assignment(),key);
  assert.deepEqual(persistence.validate(saved),saved.doc);
  for(const bad of [{...saved,base:null},{...saved,kind:'audio'},{...saved,layers:[]},{...saved,layers:[{id:'layer',key:null}]}])assert.throws(()=>persistence.validate(bad),/invalid/);
});

test('zero library keys are valid but falsy asset placeholders are not',()=>{
 const a=assignment();assert.equal(persistence.serialize(a,()=>0).base,0);
 for(const file of [0,false,'',null,undefined]){
  assert.throws(()=>persistence.serialize({...a,file},()=>0),/missing base/);
  assert.throws(()=>persistence.serialize({...a,layerFiles:[{id:'layer',file}]},()=>0),/missing layer/);
 }
});
test('empty maps reject malformed layer collections',()=>{
 const a={...assignment(),doc:model.createMapDocument()};
 for(const layerFiles of [false,0,''])assert.throws(()=>persistence.serialize({...a,layerFiles},key),/invalid saved layers/);
});
