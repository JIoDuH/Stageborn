const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../src/storage/controller-scenes.js'),'utf8');
const groupSource=fs.readFileSync(require.resolve('../src/screens/controller-groups.js'),'utf8');
const helpers=groupSource.slice(groupSource.indexOf('  const childGroups='),groupSource.indexOf('  function makeGroup'));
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
 const api=vm.runInNewContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';({saveScene,updateSceneMetadata})',{
  localStorage:{getItem:()=>stored,setItem:(k,v)=>stored=v},say:x=>messages.push(x),t:x=>x,renderScenesCatalog(){},renderScreens(){},renderPlaylist(){},
  screenGroups:new Map([['g',group],['s',prepared]]),libraryReady:true,pendingWrites:0,sessionRestoring:false,crypto,
  askDialog:async(title,name)=>name,captureSession:g=>({missing:0,screens:[{type:'window',tracks:[]}],groups:[{kind:g.kind,members:[0],tracks:[]}],active:0})
 });
 await api.saveScene(group,false);await api.saveScene(prepared,false);
 api.updateSceneMetadata(group.sceneId,()=>({folders:['session'],favorite:true}));
 await api.saveScene(group,false);
 const entries=JSON.parse(stored);
 assert.equal(entries.length,2);assert.equal(entries.find(e=>e.name==='Players').kind,'group');
 assert.equal(entries.find(e=>e.name==='Tavern').kind,'scene');
 assert.deepEqual(entries.find(e=>e.name==='Players').folders,['session']);assert.equal(entries.find(e=>e.name==='Players').favorite,true);
 assert.ok(messages.includes('Группа сохранена: Players'));assert.ok(messages.includes('Сцена сохранена: Tavern'));
});

test('scene/group collection membership survives filtering and removal never deletes a template',()=>{
 let stored=JSON.stringify([scene,{...scene,id:'group',kind:'group',name:'Players'}]);
 const h=vm.runInNewContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';({assignScenes,unlinkSceneCollections,sceneInCollection,updateSceneMetadata,get:()=>scenes})',{
  localStorage:{getItem:()=>stored,setItem:(k,v)=>stored=v},say(){},t:x=>x,renderScenesCatalog(){},
  catalog:{folders:[{id:'one'},{id:'two'}]}
 });
 assert.equal(h.assignScenes(['scene'],'one'),true);
 assert.equal(h.assignScenes(['scene'],'two'),true);
 assert.equal(h.assignScenes(['group'],'two'),true);
 assert.equal(h.assignScenes(['scene'],'bad'),false);
 assert.equal(h.assignScenes(['scene'],'two'),true);
 const items=h.get();
 assert.deepEqual([...items[0].folders],['one','two']);
 assert.equal(h.sceneInCollection(items[0],'one',new Set()),true);
 assert.equal(h.sceneInCollection(items[1],'one',new Set()),false);
 assert.equal(h.sceneInCollection(items[0],'favorite',new Set()),false);
 h.updateSceneMetadata('scene',()=>({favorite:true}));
 assert.equal(h.sceneInCollection(h.get()[0],'favorite',new Set()),true);
 assert.equal(h.unlinkSceneCollections(new Set(['two'])),true);
 const saved=JSON.parse(stored);
 assert.deepEqual(saved[0].folders,['one']);assert.deepEqual(saved[1].folders,[]);
 assert.equal(saved.length,2);assert.deepEqual(saved[0].screens,scene.screens);
});
test('read-only preview resolves screen order, visual references and individual/group tracks without playback',()=>{
 const item={...scene,screens:[{name:'Wall',type:'window',battlemap:{base:1},tracks:[2,2,9]},{name:'Phone',type:'network',visual:3,tracks:[]}],groups:[{...scene.groups[0],tracks:[4,2]}]};
 const media=[{name:'map.png'},{name:'voice.mp3'},{name:'removed.png',missing:true},{name:'music.ogg'}];
 const entries=new Map(media.map((file,i)=>[i+1,file]));
 const context={localStorage:{getItem:()=>'[]'},say(){},t:x=>x};
 const api=vm.runInNewContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';({scenePreviewData})',context);
 const data=api.scenePreviewData(item,entries);
 assert.deepEqual([...data.screens.map(s=>s.name)],['Wall','Phone']);
 assert.equal(data.screens[0].map,true);assert.equal(data.screens[0].visual.name,'map.png');
 assert.equal(data.screens[1].visual.missing,true);
 assert.deepEqual([...data.screens[0].tracks.map(t=>t.name)],['voice.mp3','voice.mp3','9']);
 assert.equal(data.screens[0].tracks[2].missing,true);
 assert.deepEqual([...data.groupTracks.map(t=>t.name)],['music.ogg','voice.mp3']);
});
test('scene preview renders folded group and individual track lists and never opens screens',()=>{
 const item={...scene,screens:[{name:'Wall',type:'window',visual:1,tracks:[2]},{name:'Phone',type:'network',tracks:[]}],groups:[{...scene.groups[0],tracks:[2]}]};
 class Node{constructor(tag){this.tag=tag;this.children=[];this.open=false;this.classList={toggle(){}};}append(...items){this.children.push(...items);}addEventListener(){}showModal(){this.open=true;}close(){this.open=false;}remove(){}}
 const body=new Node('body'),image={name:'image.png'},track={name:'music.mp3'},thumbs=[];
 const api=vm.runInNewContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';({previewScene})',{
  localStorage:{getItem:()=>'[]'},say(){},t:x=>x,
  document:{body,querySelector:()=>null,createElement:tag=>new Node(tag)},
  files:[image,track],fileKeys:new Map([[image,1],[track,2]]),attachScreenPreview:(node,screen)=>thumbs.push(screen.visualFile)
 });
 api.previewScene(item);
 const flat=node=>[node,...node.children.flatMap(flat)],nodes=flat(body);
 assert.equal(nodes.filter(n=>n.tag==='dialog'&&n.open).length,1);
 const lists=nodes.filter(n=>n.tag==='details');assert.equal(lists.length,3);assert.ok(lists.every(n=>!n.open));
 assert.equal(nodes.filter(n=>n.tag==='li').length,2);
 assert.deepEqual(thumbs,[image]);
 assert.ok(nodes.some(n=>n.textContent==='Сетевой экран'));assert.ok(nodes.some(n=>n.textContent==='Локальный экран'));
});

test('scene slot assignment reserves matching names before suggesting compatible existing devices',()=>{
 const match=vm.runInNewContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';defaultSceneAssignments',{localStorage:{getItem:()=>'[]'}});
 const slots=[{type:'window',name:'Other'},{type:'network',name:'Phone'},{type:'window',name:'Wall'},{type:'network',name:'New'},{type:'network',name:'Missing'}];
 const candidates=[{id:'wall',type:'window',name:'Wall'},{id:'local',type:'window',name:'Screen'},{id:'phone',type:'network',name:'Phone'},{id:'spare',type:'network',name:'Tablet'}];
 assert.deepEqual([...match(slots,candidates)],['local','phone','wall','spare',null]);
 assert.deepEqual([...match([{type:'window',name:'Wall'},{type:'window',name:'Wall'}],candidates)],['wall','local']);
 assert.deepEqual([...match(slots,candidates,['wall','spare','local','phone','gone'])],['wall','spare','local','phone',null]);
});

test('previously assigned scene opens directly; explicit reassignment is always available',async()=>{
 const stored={...scene,screens:[{name:'Phone',type:'network',tracks:[]}],groups:[{...scene.groups[0],members:[0]}]};
 const device={remote:{token:'same'},ready:true},calls=[];
 const env=vm.createContext({AbortController,renderScenesCatalog(){},localStorage:{getItem:()=>'[]'},say(){},t:x=>x,sessionRestoring:false,screens:new Map([['phone',device]]),
  getScreenName:()=> 'Phone',groupOfScreen:()=>null,activeScreenId:'g',groupFor:()=>({sceneId:stored.id,ids:['phone']}),
  restoreSession:async(item,draft,append,ids,signal)=>{assert.ok(signal instanceof AbortSignal);calls.push([...ids]);return true;}});
 const api=vm.runInContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';({loadScene,scenePlacements})',env);
 api.scenePlacements.set(stored.id,['phone']);
 // Direct open must not create a dialog or allocate a new network endpoint.
 assert.equal(await api.loadScene(stored),true);assert.deepEqual(calls,[['phone']]);
 vm.runInContext("chooseSceneAssignments=async()=>{globalThis.remapped=true;return ['phone'];}",env);
 assert.equal(await api.loadScene(stored,true),true);assert.equal(env.remapped,true);assert.deepEqual(calls,[['phone'],['phone']]);
});

test('empty scene and group templates round trip without losing type',()=>{
 const h=setup();const empty={...scene,screens:[],groups:[{...scene.groups[0],members:[]}]};
 const group={...empty,id:'empty-group',kind:'group',groups:[{...empty.groups[0],kind:'group'}]};
 assert.ok(h.api.validScene(empty));assert.ok(h.api.validScene(group));assert.ok(h.api.commitScenes([empty,group]));
 assert.equal(JSON.parse(h.read()).length,2);
});
test('creating a scene offers only ungrouped devices and permits zero selected screens',async()=>{
 const occupied={id:'old',name:'Players',kind:'group',ids:['phone']},free={id:'free',name:'Spare'};
 const screens=new Map([['phone',{remote:{token:'p'},ready:true}],['free',{ready:true}]]);
 const selectedScreenIds=new Set(['phone']);let made;
 const context=vm.createContext({localStorage:{getItem:()=>'[]'},say(){},t:x=>x,sessionRestoring:false,screens,selectedScreenIds,
  groupOfScreen:id=>id==='phone'?occupied:null,getScreenName:id=>id,
  freeCreationTargets:ids=>ids.filter(id=>id==='free'),
  makeGroup:(name,ids,cfg)=>(made={name,ids:[...ids],...cfg}),selectGroup(){},moveGroupMember:(id,g)=>g.ids.push(id),
  renderScreens(){},renderPlaylist(){},openScreen(){throw Error('must not open');},openNetwork(){throw Error('must not open');},
  document:{createElement(){return {children:[],append(...nodes){this.children.push(...nodes);},setCustomValidity(value){this.validity=value;}};},createTextNode:text=>text}});
 const api=vm.runInContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';({createScene})',context);
 vm.runInContext(`sceneDialog=async (title,build)=>{const form=document.createElement('form');const read=build(form);const labels=form.children.filter(n=>n.children);const inputs=labels.flatMap(n=>n.children).filter(n=>n&&typeof n==='object');const check=inputs.filter(n=>n.type==='checkbox');if(check.length!==1||check[0].checked)throw Error('unexpected selection');inputs.find(n=>n.type==='text').value='Tavern';return read('create');}`,context);
 await api.createScene();assert.ok(made);assert.equal(made.kind,'scene');assert.deepEqual(made.ids,[]);assert.deepEqual(occupied.ids,['phone']);assert.equal(occupied.kind,'group');
});

test('saving an empty container is supported and replacing a populated template requires consent',async()=>{
 let stored=JSON.stringify([{...scene,kind:'scene',groups:[{...scene.groups[0],kind:'scene'}]}]);const prompts=[];
 const empty={id:'e',kind:'group',name:'Empty',ids:[]},previous={id:'p',kind:'scene',name:'Tavern',sceneId:'scene',ids:[]};
 const env=vm.createContext({localStorage:{getItem:()=>stored,setItem:(k,v)=>stored=v},say(){},t:x=>x,crypto,libraryReady:true,pendingWrites:0,sessionRestoring:false,
  screenGroups:new Map([['e',empty],['p',previous]]),renderScreens(){},renderPlaylist(){},renderScenesCatalog(){},
  askDialog:async(title,name)=>{prompts.push(title);return name===null?false:name;},
  captureSession:g=>({missing:0,screens:[],groups:[{kind:g.kind,members:[],tracks:[]}],active:0})});
 const api=vm.runInContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';({saveScene})',env);
 await api.saveScene(empty,false);assert.equal(JSON.parse(stored).find(x=>x.id===empty.sceneId).screens.length,0);
 await api.saveScene(previous,false);assert.equal(JSON.parse(stored).find(x=>x.id==='scene').screens.length,2);
 assert.ok(prompts.includes('Сохранить пустой шаблон вместо ранее сохранённых экранов?'));
});

test('nested scene template has exclusive ordered slots and rejects cycles, duplicate members and nested scenes',()=>{
 const h=setup(),nested={...scene,kind:'scene',groups:[
   {...scene.groups[0],kind:'scene',members:[0]},
   {name:'Players',kind:'group',groupKey:'players',parent:0,members:[1],tracks:[2]}
 ]};
 assert.equal(h.api.validScene(nested),true);assert.ok(h.api.commitScenes([nested]));
 assert.deepEqual(JSON.parse(h.read()),[nested]);
 const [root,group]=nested.groups;
 for(const invalid of [
  {...nested,groups:[root,{...group,parent:1}]},
  {...nested,groups:[root,{...group,kind:'scene'}]},
  {...nested,groups:[root,{...group,members:[0]}]},
  {...nested,groups:[root,{...group,members:[]}]},
  {...nested,groups:[root,group,{...group,members:[]}]},
  {...nested,kind:'group',groups:[{...root,kind:'group'},group]}
 ])assert.equal(h.api.validScene(invalid),false);
 const onlyGroups={...nested,groups:[{...root,members:[]},{...group,members:[0,1]}]};
 assert.equal(h.api.validScene(onlyGroups),true);
});

test('scene assignment suggests members of the matching reusable group before unrelated compatible screens',()=>{
 const api=vm.runInNewContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';({preferredSceneSlots,defaultSceneAssignments})',{localStorage:{getItem:()=> '[]'}});
 const item={screens:[{type:'window',name:'Wall'},{type:'network',name:'Old name'},{type:'network',name:'Phone B'}],groups:[{members:[0]},{groupKey:'players',members:[1,2]}]};
 const candidates=[{id:'spare',type:'network',name:'Spare'},{id:'b',type:'network',name:'Phone B'},{id:'a',type:'network',name:'Renamed'},{id:'wall',type:'window',name:'Wall'}];
 const groups=[{kind:'group',groupKey:'players',ids:['a','b']}];
 const preferred=api.preferredSceneSlots(item,candidates,[],groups);
 assert.deepEqual([...api.defaultSceneAssignments(item.screens,candidates,preferred)],['wall','a','b']);
 assert.deepEqual([...api.preferredSceneSlots(item,candidates,['wall','spare','b'],groups)],['wall','spare','b']);
});

test('saving after a scene switch replaced the live container cannot overwrite its template',async()=>{
 let stored='[]',complete;const group={id:'g',kind:'scene',name:'Old',ids:['a'],children:[]};
 const groups=new Map([['g',group]]);
 const api=vm.runInNewContext(helpers+source.slice(0,source.indexOf('  function renderScenesCatalog'))+';({saveScene})',{
  localStorage:{getItem:()=>stored,setItem:(k,v)=>stored=v},say(){},t:x=>x,renderScenesCatalog(){},renderScreens(){},renderPlaylist(){},
  screenGroups:groups,libraryReady:true,pendingWrites:0,sessionRestoring:false,crypto,
  askDialog:()=>new Promise(resolve=>{complete=resolve;}),captureSession:()=>{throw Error('stale container captured');}
 });
 const pending=api.saveScene(group,false);groups.set('g',{...group,name:'New'});complete('Old');
 await pending;assert.equal(stored,'[]');
});
