const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/storage/controller-sessions.js'),'utf8');
const groupSource=fs.readFileSync(path.join(__dirname,'../src/screens/controller-groups.js'),'utf8');
const groupHelpers=groupSource.slice(groupSource.indexOf('  const childGroups='),groupSource.indexOf('  function makeGroup'))+
 groupSource.slice(groupSource.indexOf('  function captureGroupRows'),groupSource.indexOf('  function captureGroups'));


function setup({stored='[]', failWrite=false, confirm=true, failOpenAt=0, language='ru'}={}) {
  const elements=new Map(), notices=[], closed=[], messages=[], released=[];
  let persisted=stored, opens=0;
  const controller={playlist:[],playing:true,paused:false};
  const old={window:{close:()=>closed.push('old')},playlist:[]};
  const screens=new Map([['controller',controller],['old',old]]);
  const file={name:'track.wav'};
  const context=vm.createContext({
    t:value=>require('../src/ui/theme.js').translate(value,language),
    document:{querySelector(id){if(!elements.has(id))elements.set(id,{value:'',replaceChildren(...options){this.options=options;},add(option){this.options.push(option);}});return elements.get(id);}},
    Option:function(text,value){this.text=text;this.value=value;}, localStorage:{getItem:()=>persisted,setItem(k,v){if(failWrite)throw Error('quota');persisted=v;}},
    say:m=>notices.push(m), libraryReady:true,pendingWrites:0,screens,files:[file],fileKeys:new Map([[file,'track']]),
    askDialog:async()=>confirm,window:{},URL,visualDefaults:{},nextTrackId:1,activeScreenId:'old',
    openScreen(saved){opens++;if(opens===failOpenAt)return null;const id='new'+opens;screens.set(id,{...saved,ready:true,playlist:[],window:{close:()=>closed.push(id)}});return id;},
    sendToScreen:(id,m)=>messages.push([id,m.type]),sendAudioSettings(){},visualSettings(){},handleMessage(){},
    closeScreenWindow(screen){return Promise.resolve(screen?.window?.close?.());},
    releaseScreenState:id=>released.push(id),
    musicId:'controller',selectedScreenIds:new Set(),screenAnchor:null,selected:0,selectedPlaylistIndex:0,
    render(){},renderScreens(){},renderPlaylist(){}
  });
  const groups=new Map();let childSerial=0;
  Object.assign(context,{screenGroups:groups,effects:new Map(),activeEffects:new Map(),effectPages:new Map(),effectSerial:0,effectIcons:['heart'],
    makeGroup:(name,ids,config,register)=>{const group={id:config.kind==='group'?'fresh-child-'+(++childSerial):'fresh-group',name,ids:[...ids],children:[],playlist:[],shuffleBag:[],...config};if(register)groups.set(group.id,group);return group;},
    restoredGroupConfig:(row,resolve)=>({...row,playlist:resolve(row.tracks)}),
    resolveEffectPads:()=>[],syncAvailable:id=>!!screens.get(id)?.ready,
    fullyReplacedScenes:()=>[],syncPlayer:{retire(){}},stopGroupMusic:screen=>{screen.playing=false;},
    startScenePlayback:async(group,members,commit,signal)=>{if(signal?.aborted)return false;context.stagedMembers=members;context.restoredOrder=[...group.ids];commit(['new-run']);return true;},
    selectGroup:group=>{context.selectedGroup=group;},forgetScreenEffects(){},forgetScreenPlaylistState(){},stopContainerPlayback(g){g.playing=false;},crypto
  });
  const api=vm.runInContext(groupHelpers+source+'\n;({commitSessions,getSessions:()=>sessions,restoreSession,captureSession})',context);
  vm.runInContext('waitForSceneScreens=async (members,signal)=>!signal?.aborted',context);
  return {api,context,elements,notices,closed,messages,released,screens,controller,old,file,read:()=>persisted};
}
const item={id:'s',name:'Session',screens:[{name:'One',type:'window',tracks:['track'],visual:null},{name:'Two',type:'window',tracks:[],visual:null}],controller:{tracks:['track']},active:0};
async function load(h){h.elements.get('#sessionSelect').value='s';await h.elements.get('#sessionLoad').onclick();}

test('invalid stored JSON and non-array data initialize empty sessions',()=>{
  for(const stored of ['{','null','{}'])assert.equal(setup({stored}).api.getSessions().length,0);
});
test('failed persistence leaves prior sessions and stored bytes intact',()=>{
  const stored=JSON.stringify([item]);const h=setup({stored,failWrite:true});
  assert.equal(h.api.commitSessions([], ''),false);
  assert.equal(h.api.getSessions()[0].id,'s');
  assert.equal(h.read(),stored);
  assert.match(h.notices.at(-1),/quota/);
});
test('successful persistence updates memory and storage',()=>{
  const h=setup();assert.equal(h.api.commitSessions([item],'s'),true);
  assert.equal(h.api.getSessions()[0].id,'s');
  assert.equal(JSON.parse(h.read())[0].id,'s');
});
test('cancelled restore preserves existing screens and playback',async()=>{
  const h=setup({stored:JSON.stringify([item]),confirm:false});await load(h);
  assert.equal(h.screens.get('old'),h.old);assert.equal(h.controller.playing,true);
  assert.equal(h.closed.length,0);assert.equal(h.messages.length,0);
});
test('failed second window closes only newly opened window',async()=>{
  const h=setup({stored:JSON.stringify([item]),failOpenAt:2});await load(h);
  assert.deepEqual(h.closed,['new1']);assert.deepEqual(h.released,['new1']);assert.equal(h.screens.get('old'),h.old);
  assert.equal(h.screens.has('new1'),false);assert.equal(h.controller.playing,true);
});
test('successful restore replaces old windows and resolves saved media keys',async()=>{
  const h=setup({stored:JSON.stringify([item])});await load(h);
  assert.deepEqual(h.closed,['old']);assert.deepEqual(h.released,['old']);assert.equal(h.screens.has('old'),false);
  assert.equal(h.screens.get('new1').tracks[0],h.file);
  assert.equal(h.controller.playlist[0].file,h.file);assert.equal(h.controller.playing,false);
});
test('failed restore preserves reused network screen state',async()=>{
  const saved={...item,screens:[{...item.screens[0],type:'network',token:'remote-token'},item.screens[1]]};
  const h=setup({stored:JSON.stringify([saved]),failOpenAt:1});
  Object.assign(h.old,{remote:{token:'remote-token'},name:'Existing',playing:true,paused:false,frameId:'original'});
  const before={...h.old};
  await load(h);
  assert.deepEqual(h.old,before);
  assert.equal(h.screens.get('old'),h.old);
  assert.equal(h.messages.length,0);
  assert.equal(h.closed.length,0);
  assert.match(h.notices.at(-1),/Восстановление отменено/);
});

test('restore counts missing originals and deleted controller tracks while preserving recoverable references',async()=>{const saved={...item,controller:{tracks:['track','deleted']}};const h=setup({stored:JSON.stringify([saved])});h.file.missing=true;await load(h);assert.equal(h.controller.playlist[0].file,h.file);assert.equal(h.screens.get('new1').tracks[0],h.file);assert.match(h.notices.at(-1),/отсутствует файлов: 3/);});

test('session selector translates system placeholder but preserves saved session name',()=>{const saved={...item,name:'Гроза'};const h=setup({stored:JSON.stringify([saved]),language:'en'});const options=h.elements.get('#sessionSelect').options;assert.equal(options[0].text,'Select session');assert.equal(options[1].text,'Гроза');});

test('concurrent restore requests cannot create duplicate screens',async()=>{
 const h=setup({stored:JSON.stringify([item])});await Promise.all([load(h),load(h)]);
 assert.deepEqual(h.closed,['old']);assert.equal(h.screens.size,3);assert.equal(h.screens.has('new3'),false);
});
test('failed map restoration never exposes the original visual or web source',async()=>{
 const saved={...item,screens:[{...item.screens[0],visual:'track',battlemap:{version:1},webSource:{url:'https://example.org'}}]};
 const h=setup({stored:JSON.stringify([saved])});await load(h);
 const screen=h.screens.get('new1');assert.equal(screen.visual,null);assert.equal(screen.battlemap,null);assert.equal(screen.webSource,undefined);assert.match(h.notices.at(-1),/отсутствует файлов: 1/);
});

test('opening a scene appends ordered displays, preserves existing session and controller and strips network token',async()=>{
 const h=setup(), calls=[];
 h.context.openNetwork=async config=>{calls.push(config);h.screens.set('network-new',{...config,ready:true,playlist:[],remote:{token:'fresh'}});return 'network-new';};
 h.context.restoreGroups=(groups,opened,resolve,append)=>{assert.equal(append,true);assert.deepEqual([...opened],['network-new','new1']);assert.equal(groups[0].sceneId,'scene-id');assert.equal(groups[0].kind,'scene');return [{id:'fresh-group',sceneId:groups[0].sceneId,kind:groups[0].kind}];};
 h.context.restoreSessionEffects=(item,opened,lookup,missing,append)=>assert.equal(append,true);
 h.context.selectGroup=group=>{assert.equal(group.sceneId,'scene-id');assert.deepEqual([...group.ids],['network-new','new1']);};
 const scene={id:'scene-id',name:'Tavern',screens:[{...item.screens[0],type:'network',token:'old-token',visualSettings:{atmosphereSound:true}},item.screens[1]],groups:[{name:'Tavern',members:[0,1],tracks:['track']}]};
 assert.equal(await h.api.restoreSession(scene,false,true),true);
 assert.equal(calls[0].token,undefined);assert.equal(calls[0].sceneAtmospherePending,true);
 assert.equal(h.screens.get('old'),h.old);assert.equal(h.controller.playing,true);
 assert.deepEqual(h.closed,[]);assert.deepEqual(h.messages,[]);
});
test('scene capture stores group member order, types, personal/group playlists and no network credential',()=>{
 const h=setup();
 const local={playlist:[{file:h.file}],visualSettings:{brightness:80},audioSettings:{volume:55}};
 const remote={playlist:[],remote:{token:'secret'},audioSettings:{volume:70},visualSettings:{}};
 h.screens.set('local',local);h.screens.set('remote',remote);
 h.context.audioSettings=(id,s)=>s.audioSettings??{};
 h.context.effects=new Map([['g',[{file:h.file,name:'Cue',volume:80}]]]);
 h.context.getScreenName=id=>id;h.context.visualDefaults={};h.old.visualFile={name:'unrelated'};
 const group={id:'g',name:'Scene',ids:['remote','local'],playlist:[{file:h.file}],playlistMode:'sequence',audioSettings:{volume:90},frameId:'none',visualSettings:{transition:'shadow',atmosphere:'none'}};
 const result=JSON.parse(JSON.stringify(h.api.captureSession(group)));
 assert.equal(result.missing,0);assert.deepEqual(result.screens.map(s=>s.type),['network','window']);
 assert.deepEqual(result.screens.map(s=>s.name),['remote','local']);
 assert.equal(result.screens[0].token,undefined);assert.equal(result.screens[1].audio.volume,55);
 assert.deepEqual(result.screens[1].tracks,['track']);assert.deepEqual(result.groups[0].tracks,['track']);
 assert.equal(result.groups[0].effects[0].name,'Cue');
 assert.equal(result.groups[0].frameId,'none');assert.equal(result.groups[0].visualSettings.transition,'shadow');assert.equal(result.groups[0].visualSettings.atmosphere,'none');
 assert.equal(result.controller,undefined);
});

function assignmentSetup(options={}){
 const h=setup(options), {context,screens}=h;
 const physical={name:'Wall',displayNumber:3,ready:true,window:{closed:false,close:()=>h.closed.push('wall')},playlist:[],audioSettings:{output:'speakers',volume:34},battlemap:{old:true},battlemapConfirmed:true};
 const remote={name:'Phone',displayNumber:5,ready:true,window:{closed:false,close:()=>h.closed.push('phone')},remote:{token:'keep-token',queue:Promise.resolve(),stop(){}},audioGate:'Звук активен',playlist:[],audioSettings:{output:'default',volume:23}};
 screens.set('wall',physical);screens.set('phone',remote);
 context.stopGroupMusic=screen=>{screen.playing=false;};context.restoreScreenPresentation=(id,screen)=>{assert.ok(screen.sceneVisualPending);};
 context.restoreGroups=(groups,opened,resolve,append)=>{assert.ok(append);context.restoredOrder=[...opened];return [{id:'fresh-group'}];};
 context.restoreSessionEffects=()=>{};context.selectGroup=()=>{};
 const scene={id:'new-scene',kind:'scene',name:'Tavern',screens:[{name:'Saved phone',type:'network',tracks:['track'],visualSettings:{atmosphereSound:true},audio:{volume:60,output:'strange',channels:{music:{volume:50}}}},{name:'Saved wall',type:'window',tracks:[],audio:{volume:80,output:'old-output'}}],groups:[{name:'Tavern',members:[0,1],tracks:['track']}]};
 return {...h,physical,remote,scene};
}
test('assign saved scene to existing local and network devices without reconnecting or renaming',async()=>{
 const h=assignmentSetup();
 const window=h.physical.window,remote=h.remote.remote;
 assert.equal(await h.api.restoreSession(h.scene,false,true,['phone','wall']),true);
 assert.deepEqual(h.context.restoredOrder,['phone','wall']);
 assert.equal(h.screens.get('wall'),h.physical);assert.equal(h.physical.window,window);
 assert.equal(h.screens.get('phone'),h.remote);assert.equal(h.remote.remote,remote);assert.equal(remote.token,'keep-token');
 assert.equal(h.remote.audioGate,'Звук активен');assert.equal(h.remote.ready,true);assert.equal(h.remote.name,'Phone');assert.equal(h.remote.displayNumber,5);
 assert.equal(h.physical.name,'Wall');assert.equal(h.physical.displayNumber,3);
 assert.equal(h.physical.audioSettings.output,'speakers');assert.equal(h.physical.audioSettings.volume,80);
 assert.equal(h.remote.audioSettings.volume,60);assert.equal(h.remote.audioSettings.channels.music.volume,50);
 assert.equal(h.remote.playlist[0].file,h.file);assert.equal(h.remote.sceneAtmospherePending,true);
 assert.equal(h.physical.battlemap,undefined);assert.equal(h.physical.battlemapConfirmed,undefined);
 assert.equal(h.screens.get('old'),h.old);assert.deepEqual(h.closed,[]);assert.deepEqual(h.released,['phone','wall']);
 assert.ok(!h.messages.some(([id,type])=>['SCENE_HOLD','OPEN_FILE','OPEN_BATTLEMAP','CLEAR_SCREEN','SET_VISUAL','SET_FRAME'].includes(type)));assert.ok(!h.messages.some(([id])=>id==='old'||id==='controller'));
});
test('reject wrong device types and duplicate assignment without touching existing screens',async()=>{
 for(const assignments of [['wall','phone'],['phone','phone'],['phone','controller'],['phone','missing']]){
  const h=assignmentSetup();
  assert.notEqual(await h.api.restoreSession(h.scene,false,true,assignments),true);
  assert.deepEqual(h.messages,[]);assert.deepEqual(h.released,[]);assert.deepEqual(h.closed,[]);assert.equal(h.remote.audioGate,'Звук активен');
 }
});
test('failure creating additional screen leaves already allocated devices unmodified',async()=>{
 const h=assignmentSetup({failOpenAt:1});
 assert.notEqual(await h.api.restoreSession(h.scene,false,true,['phone',null]),true);
 assert.equal(h.remote.audioSettings.volume,23);assert.equal(h.remote.name,'Phone');assert.deepEqual(h.messages,[]);assert.deepEqual(h.released,[]);
});
test('unavailable assigned display does not overwrite the old scene or simulate READY',async()=>{
 const h=assignmentSetup();h.remote.ready=false;h.remote.audioGate='';
 vm.runInContext('waitForSceneScreens=async()=>false',h.context);
 assert.equal(await h.api.restoreSession(h.scene,false,true,['phone','wall']),false);
 assert.equal(h.remote.ready,false);assert.equal(h.remote.audioGate,'');assert.equal(h.remote.sceneVisualPending,undefined);
 assert.equal(h.remote.audioSettings.volume,23);assert.deepEqual(h.released,[]);
 assert.ok(!h.messages.some(([id])=>id==='phone'));
});

test('opening an empty scene restores its typed container without opening or changing devices',async()=>{
 const h=setup();const item={id:'empty-scene',kind:'scene',name:'Empty',screens:[],groups:[{name:'Empty',kind:'scene',members:[],tracks:[]}]};
 h.context.restoreGroups=(rows,opened,resolve,append)=>{assert.equal(append,true);assert.equal(rows[0].sceneId,'empty-scene');assert.equal(rows[0].kind,'scene');assert.equal(opened.length,0);return [{id:'empty',sceneId:rows[0].sceneId,kind:rows[0].kind}];};
 h.context.restoreSessionEffects=()=>{};h.context.selectGroup=g=>assert.equal(g.id,'empty');
 assert.equal(await h.api.restoreSession(item,false,true,[]),true);assert.deepEqual(h.closed,[]);assert.deepEqual(h.released,[]);assert.deepEqual(h.messages,[]);assert.equal(h.screens.get('old'),h.old);
});

test('opening a scene retires the fully replaced live instance only after reassignment',async()=>{
 const h=assignmentSetup(),retired=[],source={ids:['phone','wall'],kind:'scene',name:'Tavern'};
 h.context.fullyReplacedScenes=ids=>{assert.deepEqual([...ids],['phone','wall']);return [source];};
 h.context.releaseScreenState=id=>{source.ids=source.ids.filter(member=>member!==id);};
 h.context.deleteGroup=g=>{assert.equal(g.ids.length,0);retired.push(g);};
 assert.equal(await h.api.restoreSession(h.scene,false,true,['phone','wall']),true);
 assert.deepEqual(retired,[source]);assert.equal(h.remote.remote.token,'keep-token');assert.equal(h.screens.get('wall'),h.physical);
});

test('opening a prepared scene automatically stages playback and preserves the old scene until the shared commit',async()=>{
 const h=assignmentSetup(),retired=[],source={ids:['phone','wall'],kind:'scene',name:'Old',playing:true};
 h.remote.playing=true;h.remote.run='old-run';
 let finish;
 h.context.fullyReplacedScenes=()=>[source];
 h.context.syncPlayer.retire=(ids,keep)=>{assert.deepEqual([...ids],['phone','wall']);assert.deepEqual([...keep],['next-run']);retired.push('audio');};
 h.context.releaseScreenState=id=>{source.ids=source.ids.filter(member=>member!==id);};
 h.context.deleteGroup=g=>{assert.equal(g.ids.length,0);retired.push('group');};
 h.context.startScenePlayback=(group,members,commit)=>new Promise(resolve=>{
   assert.equal(group.name,'Tavern');assert.equal(group.playlist[0],h.file);
   assert.equal(members[0].screen.audioSettings.volume,60);
   assert.equal(members[0].screen.playlist[0].file,h.file);
   finish=()=>{commit(['next-run']);resolve(true);};
 });
 const result=h.api.restoreSession(h.scene,false,true,['phone','wall']);
 await new Promise(setImmediate);
 assert.equal(typeof finish,'function');
 assert.equal(h.remote.playing,true);assert.equal(h.remote.run,'old-run');assert.equal(h.remote.audioSettings.volume,23);
 assert.deepEqual(source.ids,['phone','wall']);assert.deepEqual(retired,[]);assert.deepEqual(h.messages,[]);
 finish();assert.equal(await result,true);
 assert.deepEqual(retired,['audio','group']);assert.equal(h.remote.audioSettings.volume,60);
 assert.equal(h.remote.remote.token,'keep-token');assert.equal(h.context.screenGroups.get('fresh-group').name,'Tavern');
 assert.deepEqual(h.messages,[]);
});
test('a failed automatic scene preparation leaves the existing devices and playback unchanged',async()=>{
 const h=assignmentSetup();h.remote.playing=true;h.remote.run='old';
 h.context.startScenePlayback=async()=>false;
 assert.equal(await h.api.restoreSession(h.scene,false,true,['phone','wall']),false);
 assert.equal(h.remote.playing,true);assert.equal(h.remote.run,'old');assert.equal(h.remote.audioSettings.volume,23);
 assert.deepEqual(h.released,[]);assert.deepEqual(h.messages,[]);assert.equal(h.context.screenGroups.size,0);
});

test('nested scene capture keeps group identity, independent snapshot and excludes network credentials',()=>{
 const h=setup();h.context.audioSettings=(id,s)=>s.audioSettings??{};h.context.getScreenName=id=>id;
 h.screens.set('wall',{playlist:[],visualSettings:{}});
 h.screens.set('phone',{playlist:[],remote:{token:'secret',alias:'phone'},visualSettings:{}});
 const players={id:'g',kind:'group',name:'Players',groupKey:'stable',ids:['phone'],playlist:[{file:h.file}],frameId:'gothic'};
 const root={id:'s',kind:'scene',name:'Tavern',ids:['wall'],children:[players],playlist:[],frameId:'amber'};
 const snap=JSON.parse(JSON.stringify(h.api.captureSession(root)));
 assert.deepEqual(snap.groups.map(g=>g.members),[[0],[1]]);assert.equal(snap.groups[1].parent,0);assert.equal(snap.groups[1].groupKey,'stable');
 assert.deepEqual(snap.groups[1].tracks,['track']);assert.equal(snap.screens[1].token,undefined);assert.equal(snap.screens[1].alias,undefined);
 const alone=JSON.parse(JSON.stringify(h.api.captureSession(players)));assert.equal(alone.groups.length,1);assert.equal(alone.groups[0].parent,undefined);
});
test('prepared nested scene reuses a compatible logical group only at commit, preserving physical endpoints',async()=>{
 const h=assignmentSetup(),{context}=h;
 const players={id:'players-live',kind:'group',name:'Players old',groupKey:'players',ids:['phone'],playlist:[],playing:true};
 const previous={id:'old-scene',kind:'scene',name:'Old',ids:['wall'],children:[players],playlist:[]};
 context.screenGroups.set(players.id,players);context.screenGroups.set(previous.id,previous);
 h.scene.groups=[{...h.scene.groups[0],kind:'scene',members:[0]}, {name:'Players new',kind:'group',groupKey:'players',parent:0,members:[1],tracks:['track']}];
 // Match the nested slot to the original phone; first slot is wall.
 h.scene.screens.reverse();
 let finish;
 context.fullyReplacedScenes=()=>[previous];
 context.releaseScreenState=id=>{for(const g of context.screenGroups.values())g.ids=g.ids.filter(member=>member!==id);};
 context.deleteGroup=g=>context.screenGroups.delete(g.id);
 context.startScenePlayback=(group,members,commit)=>new Promise(resolve=>{assert.equal(group.children[0].name,'Players new');finish=()=>{commit(['new-run']);resolve(true);};});
 const result=h.api.restoreSession(h.scene,false,true,['wall','phone']);await new Promise(setImmediate);
 assert.equal(context.screenGroups.get(players.id),players);assert.deepEqual(players.ids,['phone']);assert.equal(players.playing,true);
 finish();assert.equal(await result,true);
 const restored=context.screenGroups.get(players.id),root=context.screenGroups.get('fresh-group');
 assert.equal(restored.name,'Players new');assert.equal(restored.groupKey,'players');assert.deepEqual([...restored.ids],['phone']);assert.equal(root.children[0],restored);
 assert.equal(context.screenGroups.has(previous.id),false);assert.equal(h.remote.remote.token,'keep-token');assert.equal(h.screens.get('phone'),h.remote);
});

test('a partially assigned reusable group is never overwritten or stripped of unassigned devices',async()=>{
 const h=assignmentSetup(),{context}=h;
 const players={id:'players-live',kind:'group',name:'Existing Players',groupKey:'players',ids:['phone','other-phone'],playlist:[],playing:true};
 context.screenGroups.set(players.id,players);h.screens.set('other-phone',{remote:{token:'other'},ready:true,playlist:[]});
 h.scene.screens.reverse();h.scene.groups=[{...h.scene.groups[0],kind:'scene',members:[0]}, {name:'Players copy',kind:'group',groupKey:'players',parent:0,members:[1],tracks:[]}];
 context.releaseScreenState=id=>{for(const g of context.screenGroups.values())g.ids=g.ids.filter(member=>member!==id);};
 assert.equal(await h.api.restoreSession(h.scene,false,true,['wall','phone']),true);
 assert.equal(context.screenGroups.get(players.id),players);assert.deepEqual([...players.ids],['other-phone']);
 const newGroup=context.screenGroups.get('fresh-group').children[0];assert.notEqual(newGroup.id,players.id);assert.notEqual(newGroup.groupKey,players.groupKey);
 assert.deepEqual([...newGroup.ids],['phone']);assert.equal(h.screens.get('other-phone').remote.token,'other');
});
