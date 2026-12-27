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
test('typed group templates round trip separately and legacy records remain scenes',()=>{
 const h=setup();
 const group={...scene,id:'group',name:'Players',kind:'group',groups:[{...scene.groups[0],kind:'group'}]};
 assert.equal(h.api.validScene(group),true);
 assert.equal(h.api.validScene({...group,kind:'scene'}),false);
 assert.equal(h.api.validScene({...group,kind:'unknown'}),false);
 assert.equal(h.api.commitScenes([group,scene]),true);
 assert.deepEqual(JSON.parse(h.read()),[group,scene]);
 const select=vm.runInNewContext(catalogSource+';preparedScenes()',{localStorage:{getItem:()=>h.read()},say(){},t:x=>x});
 assert.deepEqual(JSON.parse(JSON.stringify(select)),[scene]);
});
test('saving a live group creates a group template, and a scene creates a scene template',async()=>{
 let stored='[]';const messages=[];
 const group={id:'g',kind:'group',name:'Players',ids:['a']},prepared={id:'s',kind:'scene',name:'Tavern',ids:['b']};
 const api=vm.runInNewContext(source.slice(0,source.indexOf('  function sceneDialog'))+';({saveScene})',{
  localStorage:{getItem:()=>stored,setItem:(k,v)=>stored=v},say:x=>messages.push(x),t:x=>x,renderScenesCatalog(){},renderScreens(){},renderPlaylist(){},
  screenGroups:new Map([['g',group],['s',prepared]]),libraryReady:true,pendingWrites:0,sessionRestoring:false,crypto,
  askDialog:async(title,name)=>name,captureSession:g=>({missing:0,screens:[{type:'window',tracks:[]}],groups:[{kind:g.kind,members:[0],tracks:[]}],active:0})
 });
 await api.saveScene(group,false);await api.saveScene(prepared,false);await api.saveScene(group,false);
 const entries=JSON.parse(stored);
 assert.equal(entries.length,2);assert.equal(entries.find(e=>e.name==='Players').kind,'group');
 assert.equal(entries.find(e=>e.name==='Tavern').kind,'scene');
 assert.ok(messages.includes('Группа сохранена: Players'));assert.ok(messages.includes('Сцена сохранена: Tavern'));
});
