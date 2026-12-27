const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../src/storage/controller-scenes.js'),'utf8');
const catalogSource=source.slice(0,source.indexOf('  async function saveScene'));
const scene={id:'scene',name:'Tavern',screens:[{type:'window',tracks:[]},{type:'network',tracks:[]}],groups:[{name:'Tavern',members:[0,1],tracks:[]}]};
function setup(raw='[]'){
 let stored=raw;const notices=[];
 const api=vm.runInNewContext(catalogSource+';({validScene,commitScenes,get:()=>scenes})',{localStorage:{getItem:()=>stored,setItem:(k,value)=>stored=value},say:x=>notices.push(x),t:x=>x,renderScenesCatalog(){}});
 return {api,read:()=>stored,external:value=>stored=value,notices};
}
test('scene catalog validates ordered templates and round trips storage',()=>{
 const h=setup();assert.equal(h.api.validScene(scene),true);assert.equal(h.api.commitScenes([scene]),true);
 assert.deepEqual(JSON.parse(h.read()),[scene]);assert.equal(h.api.get().length,1);
 for(const members of [[0,0],[1,0],[0,2]])assert.equal(h.api.validScene({...scene,groups:[{...scene.groups[0],members}]}),false);
});
test('scene catalog preserves damaged or externally modified data instead of overwriting',()=>{
 const h=setup('{');assert.equal(h.api.commitScenes([scene]),false);assert.equal(h.read(),'{');
 const clean=setup();clean.external(JSON.stringify([scene]));assert.equal(clean.api.commitScenes([]),false);assert.deepEqual(JSON.parse(clean.read()),[scene]);
});
