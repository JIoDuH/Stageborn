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
