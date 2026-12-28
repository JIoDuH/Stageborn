const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(require.resolve('../'+p),'utf8');
test('ordinary and prepared-map originals use the same send command without stale selected index',()=>{
 const original={name:'map.png'},image={name:'scene.png'},sent=[],screen={ready:true,visualSettings:{}};
 const ctx=vm.createContext({files:[original,image],selection:new Set(),selected:-1,selectedMapIds:new Set(),mapCatalog:new Map([['map',{map:{base:'original'}}]]),fileKeys:new Map([[original,'original']]),screens:new Map([['s',screen]]),visualTargets:()=>['s'],readyVisualTargets:()=>['s'],pruneClosedScreens(){},applyProfile(){},sendToScreen:(id,msg)=>sent.push([id,msg]),renderScreens(){},say(){},t:s=>s,isAudio:()=>false,isImage:()=>true,isVideo:()=>false});
 const sel=read('src/media/controller-selection.js');vm.runInContext(sel.slice(sel.indexOf('function chosenFiles'),sel.indexOf('function visibleIndices')),ctx);
 const imp=read('src/media/controller-import.js');vm.runInContext(imp.slice(imp.indexOf('async function sendSelected'),imp.indexOf('function supportedMediaFiles')),ctx);
 ctx.selection.add(image);ctx.sendSelected();assert.equal(sent[0][1].file,image);assert.equal(sent[0][1].type,'OPEN_FILE');
 ctx.selection.clear();ctx.selectedMapIds.add('map');ctx.sendSelected();assert.equal(sent[1][1].file,original);assert.equal(sent[1][1].type,'OPEN_FILE');
 ctx.selection.add(image);ctx.sendSelected();assert.equal(sent.length,2);
});
test('file range selection uses file objects and not numeric indices',()=>{
 const model=require('../src/media/selection-model.js'),files=[{},{},{}],selection=new Set([files[0]]);
 model.applyGesture(selection,[0,1,2].map(i=>files[i]),files[2],{shiftKey:true},files[0]);assert.deepEqual([...selection],files);
 assert.ok(read('src/media/controller-catalog.js').includes('applyGesture(selection,visibleIndices().map(i=>files[i]),file,event,anchor)'));
});
test('local editor entry point belongs to selected screen and explicit source wins',()=>{
 const inspector=read('src/screens/controller-inspector.js'),html=read('index.html');
 assert.ok(!html.includes('id="battlemapDrawer"'));assert.ok(inspector.includes('toggleLocalBattlemapEditor(id)'));assert.ok(inspector.includes('const selectedSource=screen.battleSource||'));
});

test('sending ordinary media hides active native Web Source before posting OPEN_FILE',async()=>{
 const image={name:'scene.png'},calls=[],screen={ready:true,webMode:'battle',webURL:'http://localhost:30000',visualSettings:{}};
 const ctx=vm.createContext({files:[image],selection:new Set([image]),selectedMapIds:new Set(),screens:new Map([['s',screen]]),visualTargets:()=>['s'],readyVisualTargets:()=>['s'],pruneClosedScreens(){},applyProfile(){},sendToScreen:(id,msg)=>calls.push(msg.type),renderScreens(){},say(){},t:s=>s,isAudio:()=>false,isImage:()=>true,isVideo:()=>false,webDock:{id:'s'},closeWebDock:async()=>calls.push('close'),window:{stagebornWebSource:{command:async(id,mode)=>calls.push(mode)}}});
 const sel=read('src/media/controller-selection.js');vm.runInContext(sel.slice(sel.indexOf('function chosenFiles'),sel.indexOf('function visibleIndices')),ctx);
 const imp=read('src/media/controller-import.js');vm.runInContext(imp.slice(imp.indexOf('async function sendSelected'),imp.indexOf('function supportedMediaFiles')),ctx);
 await ctx.sendSelected();assert.deepEqual(calls,['close','world','OPEN_FILE']);assert.equal(screen.webMode,'world');assert.equal(screen.webBusy,false);
});

test('sending to a one-screen scene uses common appearance; sending to its individual screen uses the unmodified material profile',async()=>{
 const image={name:'scene.png',profile:{frameId:'gothic',visualSettings:{transition:'fade',atmosphere:'rain'}}},sent=[];
 const screen={ready:true,visualSettings:{}},scene={id:'scene',kind:'scene',frameId:'none',visualSettings:{transition:'shadow',atmosphere:'none'}};
 const ctx=vm.createContext({activeScreenId:'scene',visualDefaults:{atmosphere:'none'},groupFor:id=>id==='scene'?scene:undefined,
   screens:new Map([['s',screen]]),selectedVisualFile:()=>image,visualTargets:()=>['s'],pruneClosedScreens(){},
   applyProfile:(s,f)=>Object.assign(s,{frameId:f.profile.frameId,visualSettings:{...f.profile.visualSettings}}),sendToScreen:(id,msg)=>sent.push(msg),renderScreens(){},say(){},t:s=>s,isAudio:()=>false,isImage:()=>true,isVideo:()=>false});
 const groups=read('src/screens/controller-groups.js');vm.runInContext(groups.slice(groups.indexOf('function scenePresentation'),groups.indexOf('function syncAvailable')),ctx);
 const imp=read('src/media/controller-import.js');vm.runInContext(imp.slice(imp.indexOf('async function sendSelected'),imp.indexOf('function supportedMediaFiles')),ctx);
 await ctx.sendSelected();assert.equal(sent[0].profile.frameId,'none');assert.equal(sent[0].profile.visualSettings.atmosphere,'none');assert.equal(sent[0].profile.visualSettings.transition,'shadow');
 await ctx.sendVisualFile(image,['s']);assert.equal(sent[1].profile.frameId,'gothic');assert.equal(sent[1].profile.visualSettings.atmosphere,'rain');
 ctx.activeScreenId='s';await ctx.sendSelected();assert.equal(sent[2].profile.frameId,'gothic');assert.equal(scene.visualSettings.atmosphere,'none');assert.equal(image.profile.visualSettings.atmosphere,'rain');
});

test('a selected ordinary group uses its independent appearance, while direct member sends retain material profiles',async()=>{
 const image={name:'image.png'},device={ready:true,visualSettings:{}},sent=[],group={kind:'group',id:'players',frameId:'amber',visualSettings:{atmosphere:'fog'}};
 const ctx=vm.createContext({activeScreenId:'players',groupFor:id=>id==='players'?group:undefined,visualDefaults:{atmosphere:'none'},screens:new Map([['s',device]]),selectedVisualFile:()=>image,visualTargets:()=>['s'],pruneClosedScreens(){},applyProfile:s=>Object.assign(s,{frameId:'original',visualSettings:{atmosphere:'none'}}),sendToScreen:(id,msg)=>sent.push(msg),renderScreens(){},say(){},t:x=>x,isAudio:()=>false,isImage:()=>true,isVideo:()=>false});
 const source=read('src/screens/controller-groups.js');vm.runInContext(source.slice(source.indexOf('function scenePresentation'),source.indexOf('function syncAvailable')),ctx);
 const imp=read('src/media/controller-import.js');vm.runInContext(imp.slice(imp.indexOf('async function sendSelected'),imp.indexOf('function supportedMediaFiles')),ctx);
 await ctx.sendSelected();assert.equal(sent[0].profile.frameId,'amber');assert.equal(sent[0].profile.visualSettings.atmosphere,'fog');
 ctx.activeScreenId='s';await ctx.sendSelected();assert.equal(sent[1].profile.frameId,'original');assert.equal(group.visualSettings.atmosphere,'fog');
});
