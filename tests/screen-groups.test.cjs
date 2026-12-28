const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(require.resolve('../src/'+name+'.js'),'utf8');
const player=vm.runInNewContext(read('audio/controller-sync')+';createSyncPlayer');
const receiver=vm.runInNewContext(read('audio/renderer-sync').split('const syncReceiver=')[0]+';createSyncReceiver',{AbortController});
const flush=()=>new Promise(setImmediate);

function rig(serialQueue=false){
  let serial=0,time=1000;
  const events=[],starts=[],sources=[],done=[],timers=new Set(),devices={},pending=[];
  function deliver(id,fn){
    const delay=id==='a'?2:9;
    events.push({at:time+delay,delay,fn});
  }
  const sync=player({now:()=>time,uuid:()=>String(++serial),available:()=>true,
    setTimer:fn=>{timers.add(fn);return fn;},clearTimer:fn=>timers.delete(fn),
    send:(id,msg)=>deliver(id,()=>devices[id].receive(msg))});
  for(const [id,offset] of [['a',-800],['b',21000]]){
    const ctx={state:'running',get currentTime(){return (time+offset)/1000;},
      decodeAudioData:async()=>({duration:42}),createGain:()=>({gain:{},connect(){},disconnect(){}}),
      createBufferSource(){
        const source={id,connect(){},disconnect(){},stop(){this.stopped=true;this.stoppedAt=time;},
          start(at,position){this.position=position;this.globalAt=Math.round(at*1000-offset);starts.push([id,this.globalAt]);}};
        sources.push(source);return source;
      }};
    devices[id]=receiver({now:()=>time+offset,mixerForPlayback:async()=>({ctx,channels:{music:{},effects:{}}}),
      read:async file=>{if(id==='b'&&file.wait)await new Promise(resolve=>pending.push(resolve));return {};},
      prepareCue:async(data)=>{if(id==='b'&&data.scene.wait)await new Promise(resolve=>pending.push(resolve));return {dispose(){},commit(){starts.push(['cue-'+id,Math.round(time)]);}};},
      setTimer:(fn,delay)=>{const event={at:time+delay,delay,fn};events.push(event);return event;},
      clearTimer:event=>{const index=events.indexOf(event);if(index>=0)events.splice(index,1);},
      reply:msg=>deliver(id,()=>sync.receive({...msg,screenId:id}))});
  }
  async function drain(){
    while(events.length){
      if(!serialQueue)events.sort((a,b)=>a.at-b.at);
      const event=events.shift();
      time=serialQueue?time+event.delay:event.at;
      event.fn();await flush();
    }
  }
  return {sync,pending,starts,sources,done,timers,drain,play:(file={},ids=['a','b'])=>sync.start(ids,file,'music',err=>done.push(err))};
}
test('a slow decoder holds the group, clock offsets cancel and a solo cue leaves music running',async()=>{
  const r=rig();
  r.play({wait:true});await r.drain();
  assert.equal(r.starts.length,0);
  r.pending.shift()();await flush();await r.drain();
  assert.equal(r.starts.length,2);
  assert.equal(r.starts[0][1],r.starts[1][1]);
  const solo=r.play({},['a']);await r.drain();
  assert.equal(r.starts.length,3);
  r.sync.stop(solo);await r.drain();
  assert.ok(r.sources[2].stopped);
  assert.ok(!r.sources[0].stopped&&!r.sources[1].stopped);
  r.sources[0].onended();await r.drain();assert.deepEqual(r.done,['stop']);
  r.sources[1].onended();await r.drain();assert.deepEqual(r.done,['stop',null]);
  assert.equal(r.timers.size,0);
});
test('loss, timeout and cancellation during decode never resurrect delayed playback',async()=>{
  for(const mode of ['disconnect','timeout','stop']){
    const r=rig(),id=r.play({wait:true});await r.drain();
    if(mode==='disconnect')r.sync.lost('a');
    if(mode==='timeout')[...r.timers][0]();
    if(mode==='stop')r.sync.stop(id);
    await r.drain();r.pending.shift()();await flush();await r.drain();
    assert.equal(r.done.length,1);assert.ok(r.done[0]);
    assert.equal(r.starts.length,0);assert.equal(r.timers.size,0);
  }
});
test('clock probes do not contend for a serialized transport queue',async()=>{
  const r=rig(true);r.play();await r.drain();
  assert.equal(r.starts.length,2);
  assert.equal(r.starts[0][1],r.starts[1][1]);
});

test('scene barrier shares one deadline across visual cues, common music and a personal track',async()=>{
  const r=rig();
  const result=[];
  r.sync.startBatch([
    {ids:['a'],bus:'scene',options:{scene:{}}},
    {ids:['b'],bus:'scene',options:{scene:{wait:true}}},
    {ids:['a','b'],file:{},bus:'music'},
    {ids:['a'],file:{},bus:'music'}
  ],error=>result.push(error));
  await r.drain();assert.equal(r.starts.length,0);
  r.pending.shift()();await flush();await r.drain();
  assert.deepEqual(result,[null]);assert.equal(r.starts.length,5);
  assert.equal(new Set(r.starts.map(s=>s[1])).size,1);
});
test('scene preparation aborts every run on a lost peer and never starts a late visual cue',async()=>{
  const r=rig(),result=[];
  r.sync.startBatch([
    {ids:['a'],bus:'scene',options:{scene:{}}},
    {ids:['b'],bus:'scene',options:{scene:{wait:true}}},
    {ids:['a','b'],file:{},bus:'music'}
  ],error=>result.push(error));
  await r.drain();r.sync.lost('b');await r.drain();
  r.pending.shift()();await flush();await r.drain();
  assert.equal(result.length,1);assert.ok(result[0]);assert.equal(r.starts.length,0);
  assert.equal(r.timers.size,0);
});

function groupRig(){
  const started=[],playing=new Map(),commits=[],audiences=[],files=[{name:'music'},{name:'voice'}];
  const screens=new Map(['a','b','c'].map(id=>[id,{ready:true,playlist:[],visualSettings:{}}]));
  const selectedScreenIds=new Set();
  const env=vm.createContext({screens,crypto,files,selectedScreenIds,effects:new Map(),effectIcons:['heart'],effectSerial:0,nextTrackId:1,
    document:{querySelector:()=>({})},t:s=>s,getScreenName:id=>id,sendToScreen(){},setTimeout,clearTimeout,
    sessionRestoring:false,musicId:'a',activeScreenId:'a',visualTargets:()=>['b','c'],isAudio:()=>true,say(){},
    visualDefaults:{atmosphere:'none'},renderScreens(){},renderEffects(){},renderPlaylist(){},
    forgetScreenEffects(){},forgetScreenPlaylistState(){},selectMusicTarget(){},
    audioSettings:()=>({volume:100,channels:{music:{volume:100},effects:{volume:100}}}),
    createSyncPlayer:()=>({startBatch(specs,done,commit){const ids=specs.map(spec=>{const id=started.push(spec);playing.set(id,error=>{spec.done?.(error);done?.(error);});return id;});commits.push(()=>{commit?.(ids);done?.(null);});return ids;},start(ids,file,bus,done){const id=started.push({ids,file,bus});playing.set(id,done);return id;},
      stop(id){const done=playing.get(id);playing.delete(id);done?.('stop');},updateMembers(id,ids){audiences.push([id,[...ids]]);},lost(){},position(){return {position:3,duration:12}}})});
  const source=read('screens/controller-groups').split("  document.querySelector('#createGroup')")[0].replaceAll('renderOverlayControls();','');
  vm.runInContext(source,env);
  return {env,started,playing,files,screens,commits,audiences};
}
test('group playlists and selected cues have independent playback state',()=>{
  const {env,started,playing,files,screens}=groupRig();
  const group=env.makeGroup('Tavern',['a','b','c']);
  group.playlist.push({id:1,file:files[0]});
  env.playGroup(group,group.playlist[0]);
  env.playOverlay(['b','c'],files[1],'music');
  env.togglePad({file:files[1],id:'pad1',volume:80},false);
  assert.deepEqual([...started[0].ids],['a','b','c']);
  assert.deepEqual([...started[1].ids],['b','c']);
  assert.equal(started[1].bus,'music');
  assert.equal(started[2].bus,'effects');
  env.togglePad({id:'pad1'},false);
  assert.deepEqual([...playing.keys()],[1,2]);
  env.stopGroupMusic(group);
  assert.deepEqual([...playing.keys()],[2]);
  assert.equal(screens.get('b').playlist.length,0);
});
test('group membership and files follow session positions, not old window IDs; legacy sounds migrate',()=>{
  const {env,files}=groupRig();
  const group=env.makeGroup('Tavern',['c','a']);
  group.playlist.push({id:1,file:files[0]});
  const saved=env.captureGroups(items=>items.map(t=>t.file.name));
  saved[0].sounds=['voice'];
  const [restored]=env.restoreGroups(saved,['new1','new2','new3'],keys=>keys.map(key=>files.find(f=>f.name===key)));
  assert.deepEqual([...restored.ids],['new3','new1']);
  assert.equal(restored.playlist[0].file,files[0]);
  assert.equal(env.effects.get(restored.id)[0].file,files[1]);
});
test('moving members between groups does not duplicate membership or delete physical screens',()=>{
  const {env,screens}=groupRig();
  const g1=env.makeGroup('One',['a','b']),g2=env.makeGroup('Two',['c']);
  env.moveGroupMember('a',g2,'c');
  assert.deepEqual([...g1.ids],['b']);assert.deepEqual([...g2.ids],['a','c']);
  env.moveGroupMember('b',null);
  assert.equal(vm.runInContext('screenGroups.size',env),2);assert.deepEqual([...g1.ids],[]);assert.equal(g1.kind,'group');
  assert.equal(screens.size,3);
  env.deleteGroup(g2);assert.equal(screens.size,3);
});
test('group pause preserves position and resume creates a fresh synchronized run',()=>{
  const {env,files,playing}=groupRig();
  const g=env.makeGroup('One',['a','b']);g.playlist.push({id:1,file:files[0]});
  env.playGroup(g,g.playlist[0]);env.groupMusicCommand(g,{type:'PAUSE_AUDIO'});
  assert.equal(g.offset,3);assert.equal(g.paused,true);assert.equal(playing.size,0);
  env.groupMusicCommand(g,{type:'RESUME_AUDIO'});assert.equal(g.playing,true);assert.equal(g.offset,3);assert.equal(playing.size,1);
});
test('manual ordering before, after and at end preserves playback and is captured',()=>{
  const {env,files,playing}=groupRig();
  const g=env.makeGroup('Tavern',['a','b','c'],{kind:'scene'});
  g.playlist.push({id:1,file:files[0]});env.playGroup(g,g.playlist[0]);
  env.moveGroupMember('a',g,'c',true);
  assert.deepEqual([...g.ids],['b','c','a']);assert.equal(playing.size,1);
  env.moveGroupMember('b',g);assert.deepEqual([...g.ids],['c','a','b']);
  env.moveGroupMember('b',g,'c');assert.deepEqual([...g.ids],['b','c','a']);
  assert.equal(playing.size,1);
  const saved=env.captureGroups(()=>[]);
  assert.equal(saved[0].kind,'scene');assert.deepEqual([...saved[0].members],[1,2,0]);
});
test('free cards can be reordered and restoring typed groups preserves their kind',()=>{
  const {env,screens}=groupRig();
  env.moveGroupMember('a',null,'c',true);assert.deepEqual([...screens.keys()],['b','c','a']);
  env.moveGroupMember('a',null,'b');assert.deepEqual([...screens.keys()],['a','b','c']);
  const group=env.makeGroup('Players',['b']);assert.equal(group.kind,'group');
  const saved=env.captureGroups(()=>[]);
  const [restored]=env.restoreGroups(saved,['new1','new2','new3'],()=>[]);
  assert.equal(restored.kind,'group');
});

test('creating a group while a scene is selected creates an independent empty group',async()=>{
  const {env,files}=groupRig();
  const scene=env.makeGroup('Tavern',['b','c'],{kind:'scene',sceneId:'template'});
  scene.playlist.push({id:1,file:files[0]});env.selectGroup(scene);env.askDialog=async()=> 'Players';
  await env.createGroup();
  const created=vm.runInContext('groupFor(activeScreenId)',env);
  assert.notEqual(created,scene);assert.equal(created.kind,'group');assert.deepEqual([...created.ids],[]);
  assert.equal(scene.kind,'scene');assert.deepEqual([...scene.ids],['b','c']);assert.equal(scene.playlist.length,1);
  assert.equal(scene.sceneId,'template');assert.equal(vm.runInContext('screenGroups.size',env),2);
});
test('creation only includes selected ungrouped screens, not occupied or repeated screens',async()=>{
  const {env}=groupRig();const scene=env.makeGroup('Tavern',['b'],{kind:'scene'});
  env.askDialog=async()=> 'Players';await env.createGroup(['a','b','a','c']);
  const created=vm.runInContext('groupFor(activeScreenId)',env);
  assert.deepEqual([...created.ids],['a','c']);assert.deepEqual([...scene.ids],['b']);assert.equal(scene.kind,'scene');
});
test('moving the sole member and closing it preserves both container types and group data',()=>{
  const {env,files}=groupRig();
  const scene=env.makeGroup('Tavern',['a'],{kind:'scene',sceneId:'saved',audioSettings:{volume:42}});
  scene.playlist.push({id:1,file:files[0]});const pads=[{id:'pad'}];env.effects.set(scene.id,pads);
  const group=env.makeGroup('Players',[],{kind:'group'});
  env.moveGroupMember('a',group);assert.deepEqual([...scene.ids],[]);assert.deepEqual([...group.ids],['a']);
  assert.equal(scene.kind,'scene');assert.equal(group.kind,'group');assert.equal(scene.playlist[0].file,files[0]);
  assert.equal(scene.audioSettings.volume,42);assert.equal(env.effects.get(scene.id),pads);
  env.moveGroupMember('a',scene);assert.deepEqual([...group.ids],[]);assert.deepEqual([...scene.ids],['a']);
  env.removeGroupMember('a');assert.deepEqual([...scene.ids],[]);assert.equal(vm.runInContext('screenGroups.size',env),2);
  assert.equal(scene.sceneId,'saved');
});
test('session restores empty groups and scenes, and reopening one saved scene reuses only its matching empty container',()=>{
  const {env}=groupRig();
  const unrelated=env.makeGroup('Players',[],{kind:'group',sceneId:'saved'});
  const scene=env.makeGroup('Tavern',[],{kind:'scene',sceneId:'saved'});
  const [again]=env.restoreGroups([{name:'Tavern',kind:'scene',sceneId:'saved',members:[0],tracks:[]}],['a'],()=>[],true);
  assert.equal(again,scene);assert.deepEqual([...scene.ids],['a']);assert.equal(unrelated.kind,'group');assert.deepEqual([...unrelated.ids],[]);
  env.removeGroupMember('a');
  const data=env.captureGroups(()=>[]);const restored=env.restoreGroups(data,[],()=>[]);
  assert.equal(restored.length,2);assert.deepEqual([...restored.map(x=>x.kind)],['group','scene']);assert.ok(restored.every(g=>!g.ids.length));
});

test('scene replacement identifies only occupied scenes whose entire membership is assigned',()=>{
 const {env}=groupRig();
 const old=env.makeGroup('Tavern',['a','b'],{kind:'scene',sceneId:'saved'});
 const partial=env.makeGroup('Cave',['c'],{kind:'scene'});
 const empty=env.makeGroup('Empty',[],{kind:'scene'});
 const group=env.makeGroup('Players',['d'],{kind:'group'});
 assert.deepEqual([...env.fullyReplacedScenes(['a','b','d'])],[old]);
 assert.deepEqual([...env.fullyReplacedScenes(['a'])],[]);
 assert.deepEqual([...partial.ids],['c']);assert.equal(empty.ids.length,0);assert.equal(group.kind,'group');
});

test('scene launch schedules its playlist by default, with an explicit opt-out that persists',()=>{
 const {env,started,files}=groupRig(),g=env.makeGroup('Tavern',['a','b'],{kind:'scene'});
 g.playlist.push({id:1,file:files[0]});env.launchScene(g);
 assert.equal(started.filter(s=>s.bus==='scene').length,2);
 assert.equal(started.filter(s=>s.bus==='music').length,1);
 assert.deepEqual([...started.find(s=>s.bus==='music').ids],['a','b']);
 env.cancelSceneLaunch(g);g.autoplay=false;started.length=0;env.launchScene(g);
 assert.equal(started.filter(s=>s.bus==='scene').length,2);assert.equal(started.filter(s=>s.bus==='music').length,0);
 const saved=env.captureGroups(items=>items.map(t=>t.file.name));assert.equal(saved[0].autoplay,false);
});
test('active shared music refreshes clock offsets and discards high latency samples',()=>{
 let clock=0,serial=0;const sent=[],timers=new Map();
 const sync=player({now:()=>clock,uuid:()=>String(++serial),available:()=>true,
  send:(id,msg)=>sent.push({id,...msg}),setTimer:(fn,delay)=>{const id=++serial;timers.set(id,{fn,delay});return id;},clearTimer:id=>timers.delete(id)});
 const run=sync.start(['a','b'],{},'music',()=>{});
 for(const id of ['a','b'])sync.receive({type:'SYNC_READY',run,screenId:id,duration:42});
 while(sent.at(-1).type==='SYNC_PING'){
  const m=sent.at(-1);clock+=4;sync.receive({type:'SYNC_PONG',run,screenId:m.id,sample:m.sample,clock:clock+98});
 }
 const start=sent.find(m=>m.type==='SYNC_START');assert.ok(start);
 for(const id of ['a','b'])sync.receive({type:'SYNC_ARMED',run,screenId:id});
 const refresh=[...timers.entries()].find(([,v])=>v.delay===10000);assert.ok(refresh);clock=11000;timers.delete(refresh[0]);refresh[1].fn();
 const probes=sent.filter(m=>m.type==='SYNC_PING'&&typeof m.sample==='string');assert.equal(probes.length,2);
 clock+=4;sync.receive({type:'SYNC_PONG',run,screenId:'a',sample:probes[0].sample,clock:clock+99});
 const correction=sent.at(-1);assert.equal(correction.type,'SYNC_ADJUST');assert.equal(correction.id,'a');assert.equal(correction.at,start.at+1);
 clock+=500;sync.receive({type:'SYNC_PONG',run,screenId:'b',sample:probes[1].sample,clock:clock+99});
 assert.equal(sent.filter(m=>m.type==='SYNC_ADJUST').length,1);
 sync.stop(run);assert.equal(timers.size,0);
});
test('receiver corrects drift without recreating or restarting the audio source',async()=>{
 let time=1000,clock=1,starts=0;const rates=[];
 const source={connect(){},disconnect(){},start(){starts++;},stop(){},playbackRate:{setValueAtTime(value){rates.push(value);}}};
 const ctx={state:'running',get currentTime(){return clock;},decodeAudioData:async()=>({duration:42}),createGain:()=>({gain:{},connect(){},disconnect(){}}),createBufferSource:()=>source};
 const r=receiver({mixerForPlayback:async()=>({ctx,channels:{music:{}}}),read:async()=>{},now:()=>time,reply(){}});
 await r.receive({type:'SYNC_PREPARE',run:'x',file:{},bus:'music'});
 await r.receive({type:'SYNC_START',run:'x',at:2000,position:0});
 time=12000;clock=11.95;await r.receive({type:'SYNC_ADJUST',run:'x',at:2000,position:0});
 assert.equal(starts,1);assert.ok(rates[0]>1&&rates[0]<=1.01);assert.equal(rates[1],1);
 r.clear();
});

test('a shared playlist chooses the next track once and schedules it for the same peers',()=>{
 const {env,started,playing,files}=groupRig(),group=env.makeGroup('Tavern',['a','b'],{kind:'scene'});
 group.playlist.push({id:1,file:files[0]},{id:2,file:files[1]});
 env.getNextTrack=target=>target.playlist[(target.playlist.findIndex(t=>t.id===target.currentTrackId)+1)%2];
 env.playGroup(group,group.playlist[0]);
 const run=group.run,ended=playing.get(run);playing.delete(run);ended(null);
 assert.equal(started.length,2);assert.equal(started[1].file,files[1]);assert.deepEqual([...started[1].ids],['a','b']);assert.equal(group.currentTrackId,2);
});

test('a slow new scene preserves old audio until its local deadline, then retires only the previous batch',async()=>{
 const r=rig();r.play();await r.drain();const original=r.sources.slice();
 const result=[];
 r.sync.startBatch([
   {ids:['a'],bus:'scene',options:{scene:{replaceAudio:true}}},
   {ids:['b'],bus:'scene',options:{scene:{replaceAudio:true,wait:true}}},
   {ids:['a','b'],file:{},bus:'music'}
 ],error=>result.push(error));
 await r.drain();assert.ok(original.every(source=>!source.stopped));
 assert.equal(r.starts.length,2);
 r.pending.shift()();await flush();await r.drain();
 assert.deepEqual(result,[null]);
 const next=r.starts.slice(2);assert.equal(next.length,4);
 assert.equal(new Set(next.map(row=>row[1])).size,1);
 assert.ok(original.every(source=>source.stoppedAt===next[0][1]));
 assert.ok(r.sources.slice(2).every(source=>!source.stopped));
});
test('cancelled preparation leaves the previous audio sources running on both devices',async()=>{
 const r=rig();const old=r.play();await r.drain();const original=r.sources.slice();
 const next=r.sync.startBatch([
   {ids:['a'],bus:'scene',options:{scene:{replaceAudio:true}}},
   {ids:['b'],bus:'scene',options:{scene:{replaceAudio:true,wait:true}}},
   {ids:['a','b'],file:{},bus:'music'}
 ]);
 await r.drain();r.sync.stop(next[0]);await r.drain();
 r.pending.shift()();await flush();await r.drain();
 assert.ok(original.every(source=>!source.stopped));assert.equal(r.starts.length,2);
 r.sync.stop(old);await r.drain();
});
test('controller scene commit waits for the deadline after all acknowledgements, retires old runs and preserves the new run',()=>{
 let clock=1000,serial=0;const sent=[],timers=new Map(),results=[],commits=[];
 const sync=player({now:()=>clock,uuid:()=>String(++serial),available:()=>true,
   send:(id,msg)=>sent.push({id,...msg}),setTimer:(fn,delay)=>{const id=++serial;timers.set(id,{fn,at:clock+delay});return id;},clearTimer:id=>timers.delete(id)});
 function arm(runs){
   for(const run of runs)sync.receive({type:'SYNC_READY',run,screenId:'a',duration:42});
   while(sent.at(-1).type==='SYNC_PING'){
     const m=sent.at(-1);clock+=4;sync.receive({type:'SYNC_PONG',run:m.run,screenId:'a',sample:m.sample,clock:clock+100});
   }
   for(const run of runs)sync.receive({type:'SYNC_ARMED',run,screenId:'a'});
 }
 const old=sync.start(['a'],{},'music',()=>{});arm([old]);
 const next=sync.startBatch([{ids:['a'],bus:'scene',options:{scene:{replaceAudio:true}}},{ids:['a'],file:{},bus:'music'}],error=>results.push(error),runs=>{
   commits.push(clock);sync.retire(['a'],runs);
 });
 arm(next);
 assert.deepEqual(results,[]);assert.deepEqual(commits,[]);
 assert.ok(!sent.some(m=>m.type==='SYNC_STOP'&&m.run===old));
 const deadline=sent.find(m=>m.type==='SYNC_START'&&m.run===next[0]).at-102;
 const entry=[...timers.entries()].find(([,v])=>v.at===deadline);
 assert.ok(entry);clock=deadline;timers.delete(entry[0]);entry[1].fn();
 assert.deepEqual(commits,[deadline]);assert.deepEqual(results,[null]);
 assert.ok(sent.some(m=>m.type==='SYNC_STOP'&&m.run===old));
 assert.ok(!sent.some(m=>m.type==='SYNC_STOP'&&next.includes(m.run)));
});
test('controller cancellation after arming but before the deadline never commits the new configuration',()=>{
 let clock=0,serial=0;const sent=[],timers=new Map(),results=[];let commits=0;
 const sync=player({now:()=>clock,uuid:()=>String(++serial),available:()=>true,
 send:(id,msg)=>sent.push({id,...msg}),setTimer:(fn,delay)=>{const id=++serial;timers.set(id,{fn,delay});return id;},clearTimer:id=>timers.delete(id)});
 const [run]=sync.startBatch([{ids:['a'],bus:'scene',options:{scene:{}}}],error=>results.push(error),()=>commits++);
 sync.receive({type:'SYNC_READY',run,screenId:'a',duration:1});
 while(sent.at(-1).type==='SYNC_PING'){const m=sent.at(-1);clock+=4;sync.receive({type:'SYNC_PONG',run,screenId:'a',sample:m.sample,clock:clock});}
 sync.receive({type:'SYNC_ARMED',run,screenId:'a'});
 assert.equal(commits,0);assert.equal(timers.size,1);
 sync.stop(run);assert.equal(commits,0);assert.deepEqual(results,['stop']);assert.equal(timers.size,0);
});

test('prepared audio stays detached until commit, then binds group and personal tracks to the live screens',async()=>{
 const {env,files,screens,commits,started}=groupRig();
 const old=screens.get('a');old.playing=true;old.run='old';old.playlist=[{id:100,file:files[1]}];
 const group=env.makeGroup('New',['a'],{kind:'scene',playlist:[{id:1,file:files[0]}]},false);
 const staged={playlist:[{id:2,file:files[1]}],playlistMode:'sequence',visualSettings:{},shuffleBag:[]};
 const result=env.startScenePlayback(group,[{id:'a',screen:staged}],()=>{Object.assign(old,staged);old.run=null;});
 assert.equal(old.run,'old');assert.equal(old.playing,true);assert.equal(group.playing,false);
 assert.equal(started.length,3);assert.equal(started[0].options.scene.replaceAudio,true);
 commits.shift()();assert.equal(await result,true);
 assert.equal(group.run,2);assert.equal(group.currentTrackId,1);assert.equal(old.run,3);assert.equal(old.currentTrackId,2);
 assert.equal(old.sceneMusic,true);assert.equal(group.started,true);assert.equal(started[2].target,old);
});

test('scene presentation overrides slot appearance only at the synchronized commit and survives storage',async()=>{
 const {env,started,screens,commits}=groupRig();
 const g=env.makeGroup('Tavern',['a','b'],{kind:'scene',frameId:'none',visualSettings:{transition:'shadow',duration:5,atmosphere:'none',atmosphereSound:false}});
 for(const s of screens.values())Object.assign(s,{frameId:'gothic',visualSettings:{transition:'fade',atmosphere:'rain',atmosphereSound:true}});
 const captured=env.captureGroups(()=>[])[0];
 const restored=env.restoredGroupConfig(captured,()=>[]);
 assert.equal(restored.frameId,'none');assert.equal(restored.visualSettings.transition,'shadow');
 const launch=env.startScenePlayback(g,['a','b'].map(id=>({id,screen:screens.get(id)})),()=>{});
 for(const spec of started){assert.equal(spec.options.scene.frameId,'none');assert.equal(spec.options.scene.settings.transition,'shadow');assert.equal(spec.options.scene.settings.duration,5);assert.equal(spec.options.scene.settings.atmosphere,'none');assert.equal(spec.options.scene.settings.atmosphereSound,false);}
 assert.equal(screens.get('a').frameId,'gothic');assert.equal(screens.get('b').visualSettings.atmosphere,'rain');
 commits[0]();assert.equal(await launch,true);
 assert.equal(screens.get('a').frameId,'none');assert.equal(screens.get('b').visualSettings.atmosphere,'none');
 assert.notEqual(screens.get('a').visualSettings,screens.get('b').visualSettings);
 assert.equal(screens.get('c').frameId,'gothic');
});

test('scene inspector applies the common appearance and never sends early updates to a staged device',()=>{
 const {env,screens}=groupRig(),sent=[];
 env.sendToScreen=(id,msg)=>sent.push([id,msg]);env.inspectorTab='visual';
 // The group test harness declares its minimal defaults as a global.
 const source=read('screens/controller-inspector');
 vm.runInContext(source.slice(source.indexOf('function visualSettings'),source.indexOf('function framePanel')),env);
 const g=env.makeGroup('Scene',['a','b'],{kind:'scene',frameId:'none',visualSettings:{transition:'shadow',atmosphere:'none'}});
 screens.get('a').frameId='original';screens.get('b').frameId='original';screens.get('b').sceneVisualPending=true;
 env.visualSettings(g.id,g);
 assert.deepEqual(sent.map(([id,msg])=>[id,msg.type]),[['a','SET_FRAME'],['a','SET_VISUAL']]);
 assert.equal(screens.get('b').frameId,'none');assert.equal(screens.get('b').visualSettings.atmosphere,'none');
});

test('nested groups remain independent; scenes target each screen once and moving a whole group preserves its run',()=>{
 const {env,files,playing}=groupRig();
 const tavern=env.makeGroup('Tavern',['a'],{kind:'scene'}),cave=env.makeGroup('Cave',[],{kind:'scene'});
 const players=env.makeGroup('Players',['b','c']);players.playlist.push({id:1,file:files[0]});
 env.playGroup(players,players.playlist[0]);const run=players.run;
 assert.equal(env.moveGroupToScene(players,tavern),true);
 env.selectGroup(tavern);assert.deepEqual([...env.selectedScreenIds],['a','b','c']);
 assert.deepEqual([...env.orderedScreenIds()],['a','b','c']);
 assert.equal(env.moveGroupToScene(tavern,cave),false);assert.equal(env.moveGroupToScene(players,players),false);
 assert.equal(env.moveGroupToScene(players,cave),true);assert.equal(players.run,run);assert.ok(playing.has(run));
 assert.deepEqual([...tavern.children],[]);assert.deepEqual([...cave.children],[players]);
 env.deleteGroup(cave);assert.equal(players.run,run);assert.deepEqual([...players.ids],['b','c']);
 assert.equal(vm.runInContext('screenGroups.size',env),2);
});
test('full-session serialization restores parent references and child order even when map insertion order differs',()=>{
 const {env}=groupRig(),players=env.makeGroup('Players',['b']),others=env.makeGroup('Others',['c']),scene=env.makeGroup('Scene',['a'],{kind:'scene'});
 env.moveGroupToScene(players,scene);env.moveGroupToScene(others,scene,players,false);
 const rows=env.captureGroups(()=>[]);assert.equal(rows[0].parent,2);assert.equal(rows[0].position,1);assert.equal(rows[1].position,0);
 const key=players.groupKey,restored=env.restoreGroups(JSON.parse(JSON.stringify(rows)),['a','b','c'],()=>[]);
 assert.deepEqual([...restored[2].children.map(g=>g.name)],['Others','Players']);assert.equal(restored[0].groupKey,key);
 assert.deepEqual([...env.orderedScreenIds()],['a','c','b']);
});
test('scene launch stages root and nested playlists at the same deadline, with global appearance and separate controls',async()=>{
 const {env,started,screens,files,commits}=groupRig();
 const scene=env.makeGroup('Tavern',['a'],{kind:'scene',frameId:'amber',visualSettings:{atmosphere:'embers',transition:'shadow'}});
 const players=env.makeGroup('Players',['b','c'],{frameId:'gothic',visualSettings:{atmosphere:'rain'}});
 env.moveGroupToScene(players,scene);scene.playlist.push({id:1,file:files[0]});players.playlist.push({id:2,file:files[1]});
 const launch=env.startScenePlayback(scene,['a','b','c'].map(id=>({id,screen:screens.get(id)})),()=>{});
 assert.equal(started.length,5);
 assert.deepEqual([...started[3].ids],['a','b','c']);assert.deepEqual([...started[4].ids],['b','c']);
 for(const spec of started.slice(0,3)){assert.equal(spec.options.scene.frameId,'amber');assert.equal(spec.options.scene.settings.atmosphere,'embers');}
 assert.equal(players.frameId,'gothic');assert.equal(players.visualSettings.atmosphere,'rain');
 commits[0]();assert.ok(await launch);assert.equal(scene.playing,true);assert.equal(players.playing,true);assert.notEqual(scene.run,players.run);
 env.stopGroupMusic(players);assert.equal(scene.playing,true);
});
test('disabled autoplay and empty groups do not create a synchronized empty target',async()=>{
 const {env,started,screens,files,commits}=groupRig();
 const scene=env.makeGroup('Tavern',['a'],{kind:'scene',autoplay:false});
 const players=env.makeGroup('Players',['b'],{autoplay:false}),empty=env.makeGroup('Empty',[]);
 for(const group of [scene,players,empty])group.playlist.push({id:1,file:files[0]});
 env.moveGroupToScene(players,scene);env.moveGroupToScene(empty,scene);
 const launch=env.startScenePlayback(scene,['a','b'].map(id=>({id,screen:screens.get(id)})),()=>{});
 assert.equal(started.length,2);assert.ok(started.every(spec=>spec.bus==='scene'));commits[0]();assert.ok(await launch);
});

test('dragging a group header into a scene or out of it changes only container membership',()=>{
 const {env}=groupRig(),scene=env.makeGroup('Scene',['a'],{kind:'scene'}),group=env.makeGroup('Players',['b','c']);
 const node=()=>{const listeners={},classes=new Set();return {listeners,classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},addEventListener:(k,fn)=>listeners[k]=fn,contains:()=>false,getBoundingClientRect:()=>({top:0,height:100}),classes};};
 const drop=node(),outside=node();
 env.acceptGroupDrop(drop,scene);env.acceptGroupDrop(outside,null);
 const event={dataTransfer:{types:['application/x-stageborn-group'],getData:()=>group.id},preventDefault(){},stopPropagation(){},clientY:75};
 drop.listeners.dragover(event);assert.ok(drop.classes.has('groupDrop'));drop.listeners.drop(event);
 assert.deepEqual([...scene.children],[group]);assert.deepEqual([...group.ids],['b','c']);assert.ok(!drop.classes.has('groupDrop'));
 outside.listeners.drop(event);assert.deepEqual([...scene.children],[]);assert.deepEqual([...group.ids],['b','c']);
});

test('screen container renderer nests group cards once, with separate headers and collapse controls',()=>{
 const {env}=groupRig();
 class Node{
   constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.hidden=false;this.classes=new Set();this.classList={toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k),add:k=>this.classes.add(k),remove:k=>this.classes.delete(k)};}
   append(...nodes){for(const node of nodes){if(node.parent)node.parent.children=node.parent.children.filter(x=>x!==node);node.parent=this;this.children.push(node);}}
   addEventListener(){} setAttribute(k,v){this[k]=v;}
   querySelectorAll(selector){const items=this.children.flatMap(n=>[n,...n.querySelectorAll('*')]);return selector==='[data-drop-screen]'?items.filter(n=>n.dataset.dropScreen):selector==='img'?items.filter(n=>n.tagName==='img'):items;}
 }
 env.document={createElement:tag=>new Node(tag)};env.screenSelector=new Node('root');
 const makeCards=()=>{env.screenSelector.children=[];for(const id of ['a','b','c']){const card=new Node('div');card.dataset.dropScreen=id;env.screenSelector.append(card);}};
 const scene=env.makeGroup('Tavern',['a'],{kind:'scene'}),players=env.makeGroup('Players',['b','c']);
 env.moveGroupToScene(players,scene);makeCards();env.arrangeScreenGroups();
 const roots=env.screenSelector.children.filter(n=>n.className==='screenGroup');assert.equal(roots.length,1);
 const nested=roots[0].querySelectorAll('*').find(n=>n.classes.has('nestedGroup'));assert.ok(nested);
 assert.deepEqual(nested.querySelectorAll('[data-drop-screen]').map(n=>n.dataset.dropScreen),['b','c']);
 assert.deepEqual(roots[0].querySelectorAll('[data-drop-screen]').map(n=>n.dataset.dropScreen),['a','b','c']);
 assert.equal(roots[0].children[0].children[1].textContent,'▣ Tavern · 3');assert.equal(nested.children[0].children[1].textContent,'▦ Players · 2');
 players.collapsed=true;makeCards();env.arrangeScreenGroups();assert.equal(env.screenSelector.querySelectorAll('*').find(n=>n.classes.has('nestedGroup')).children[1].hidden,true);
});

test('a scene containing only a nested group can launch with its own global visual settings',async()=>{
 const {env,started,screens,commits}=groupRig(),scene=env.makeGroup('Table',[],{kind:'scene',frameId:'imperial'}),players=env.makeGroup('Players',['a','b']);
 env.moveGroupToScene(players,scene);vm.runInContext('syncPlayer.retire=()=>{}',env);
 const launch=env.launchScene(scene);assert.equal(started.length,2);assert.ok(started.every(spec=>spec.options.scene.frameId==='imperial'));
 commits[0]();assert.ok(await launch);assert.equal(screens.get('a').frameId,'imperial');assert.deepEqual([...scene.ids],[]);
});
test('global scene inspector reaches nested screens, while group edits do not change the root or other screens',()=>{
 const {env,screens}=groupRig(),sent=[];
 env.sendToScreen=(id,msg)=>sent.push([id,msg]);env.inspectorTab='atmosphere';env.visualDefaults={atmosphere:'none',transition:'fade'};
 const source=read('screens/controller-inspector');vm.runInContext(source.slice(source.indexOf('function visualSettings'),source.indexOf('function framePanel')),env);
 const scene=env.makeGroup('Scene',['a'],{kind:'scene',frameId:'amber',visualSettings:{transition:'shadow',atmosphere:'embers'}});
 const players=env.makeGroup('Players',['b','c'],{visualSettings:{atmosphere:'rain'}});
 env.moveGroupToScene(players,scene);env.visualSettings(scene.id,scene);
 for(const s of screens.values()){assert.equal(s.visualSettings.atmosphere,'embers');assert.equal(s.frameId,'amber');}
 assert.equal(players.visualSettings.atmosphere,'rain');
 sent.length=0;env.visualSettings(players.id,players);
 assert.deepEqual(sent.map(([id])=>id),['b','c']);assert.equal(screens.get('a').visualSettings.atmosphere,'embers');assert.equal(screens.get('b').visualSettings.atmosphere,'rain');
 assert.equal(screens.get('b').frameId,'amber');assert.equal(scene.visualSettings.atmosphere,'embers');
});

test('late group members join the existing track clock without restarting existing audio',async()=>{
 const r=rig(),run=r.play({},['a']);await r.drain();
 const original=r.sources[0];assert.equal(original.position,0);
 assert.equal(r.sync.updateMembers(run,['a','b']),true);await r.drain();
 const added=r.sources[1];assert.equal(added.id,'b');assert.equal(r.sources.length,2);
 assert.ok(Math.abs(added.position-(added.globalAt-original.globalAt)/1000)<.015);
 assert.ok(!original.stopped);assert.deepEqual(r.done,[]);
 r.sync.updateMembers(run,['a']);await r.drain();
 assert.ok(added.stopped);assert.ok(!original.stopped);
 r.sync.updateMembers(run,['a','b']);await r.drain();
 assert.ok(!original.stopped);assert.equal(r.sources.length,3);assert.ok(!r.sources[2].stopped);
 r.sync.stop(run);await r.drain();assert.ok(original.stopped&&r.sources[2].stopped);assert.deepEqual(r.done,['stop']);assert.equal(r.timers.size,0);
});
test('removing a slow late join and readding it invalidates stale preparation without interrupting playback',async()=>{
 const r=rig(),run=r.play({wait:true},['a']);await r.drain();
 r.sync.updateMembers(run,['a','b']);await r.drain();assert.equal(r.pending.length,1);
 r.sync.updateMembers(run,['a']);r.sync.updateMembers(run,['a','b']);await r.drain();assert.equal(r.pending.length,2);
 r.pending.shift()();await flush();await r.drain();assert.equal(r.sources.length,1);
 r.pending.shift()();await flush();await r.drain();assert.equal(r.sources.length,2);
 assert.ok(!r.sources[0].stopped);assert.ok(!r.sources[1].stopped);
 r.sync.stop(run);await r.drain();assert.equal(r.timers.size,0);
});
test('empty scene audience retains the logical position and can rejoin before the end',async()=>{
 const r=rig(),run=r.play({},['a']);await r.drain();
 r.sync.updateMembers(run,[]);await r.drain();assert.ok(r.sources[0].stopped);assert.deepEqual(r.done,[]);
 assert.ok(r.sync.position(run));r.sync.updateMembers(run,['b']);await r.drain();
 const joined=r.sources[1];assert.equal(joined.id,'b');assert.ok(Math.abs(joined.position-(joined.globalAt-r.sources[0].globalAt)/1000)<.015);
 r.sync.stop(run);await r.drain();assert.equal(r.timers.size,0);
});
test('moving an independently playing group between playing scenes changes their audiences without stopping any playlist',()=>{
 const {env,files,playing,audiences}=groupRig();
 const a=env.makeGroup('Tavern',['a'],{kind:'scene'}),b=env.makeGroup('Cave',['c'],{kind:'scene'}),g=env.makeGroup('Players',['b']);
 for(const target of [a,b,g]){target.playlist.push({id:1,file:files[0]});env.playGroup(target,target.playlist[0]);}
 const ar=a.run,br=b.run,gr=g.run;
 env.moveGroupToScene(g,a);env.moveGroupToScene(g,b);env.moveGroupToScene(g,null);
 assert.deepEqual(audiences,[[ar,['a','b']],[ar,['a']],[br,['c','b']],[br,['c']]]);
 assert.equal(a.run,ar);assert.equal(b.run,br);assert.equal(g.run,gr);assert.equal(playing.size,3);
});

test('late join failure leaves the existing receiver playing and clears outstanding join state',async()=>{
 const r=rig(),run=r.play({wait:true},['a']);await r.drain();
 r.sync.updateMembers(run,['a','b']);await r.drain();assert.equal(r.pending.length,1);
 r.sync.lost('b');await r.drain();r.pending.shift()();await flush();await r.drain();
 assert.equal(r.sources.length,1);assert.ok(!r.sources[0].stopped);assert.deepEqual(r.done,[]);
 r.sync.stop(run);await r.drain();assert.equal(r.timers.size,0);
});

test('moving an individual screen changes each affected playing container audience exactly once',()=>{
 const {env,files,playing,audiences}=groupRig();
 const scene=env.makeGroup('Scene',['a'],{kind:'scene'}),g=env.makeGroup('One',['b']),h=env.makeGroup('Two',['c']);
 env.moveGroupToScene(g,scene);env.moveGroupToScene(h,scene);
 for(const target of [scene,g,h]){target.playlist.push({id:1,file:files[0]});env.playGroup(target,target.playlist[0]);}
 const sr=scene.run,gr=g.run,hr=h.run;
 env.moveGroupMember('b',h);
 assert.deepEqual(audiences,[[gr,[]],[hr,['c','b']]]);
 env.moveGroupMember('b',null);
 assert.deepEqual(audiences.slice(2),[[hr,['c']],[sr,['a','c']]]);
 assert.equal(playing.size,3);
});
test('partial scene replacement removes only reassigned audio recipients',async()=>{
 const r=rig(),run=r.sync.start(['a','b'],{},'music',err=>r.done.push(err),{audience:['a','b']});
 await r.drain();const a=r.sources.find(s=>s.id==='a'),b=r.sources.find(s=>s.id==='b');
 r.sync.retire(['a']);await r.drain();assert.ok(a.stopped);assert.ok(!b.stopped);assert.deepEqual(r.done,[]);
 r.sync.rejoin('a');await r.drain();assert.equal(r.sources.length,2);
 r.sync.stop(run);await r.drain();assert.ok(b.stopped);
});
test('a disconnected shared playlist receiver rejoins the current track without restarting the healthy receiver',async()=>{
 const r=rig(),run=r.sync.start(['a','b'],{},'music',err=>r.done.push(err),{audience:['a','b']});
 await r.drain();const a=r.sources.find(s=>s.id==='a'),b=r.sources.find(s=>s.id==='b');
 r.sync.lost('b');await r.drain();assert.ok(b.stopped&&!a.stopped);
 r.sync.rejoin('b');await r.drain();const joined=r.sources.at(-1);
 assert.equal(joined.id,'b');assert.ok(!a.stopped&&!joined.stopped);
 assert.ok(Math.abs(joined.position-(joined.globalAt-a.globalAt)/1000)<.015);
 r.sync.stop(run);await r.drain();assert.equal(r.timers.size,0);
});
test('a committed visual failure or late cancellation does not stop scene music or other visual cues',async()=>{
 const {env,started,playing,commits,files,screens}=groupRig(),scene=env.makeGroup('Scene',['a','b'],{kind:'scene'});
 scene.playlist.push({id:1,file:files[0]});vm.runInContext('syncPlayer.retire=()=>{}',env);
 const launch=env.launchScene(scene);commits[0]();assert.ok(await launch);
 const run=scene.run;env.cancelSceneLaunch(scene);assert.equal(scene.run,run);assert.ok(playing.has(run));
 started[0].done('failure');assert.equal(scene.launch.remaining,1);assert.ok(playing.has(run));
 started[1].done(null);assert.equal(scene.launch,null);assert.ok(playing.has(run));
 assert.equal(screens.get('b').sceneCue,undefined);
});
test('moving a screen between nested groups cancels an uncommitted scene batch even if root membership is unchanged',()=>{
 const {env,playing}=groupRig(),scene=env.makeGroup('Scene',[],{kind:'scene'}),g=env.makeGroup('One',['a']),h=env.makeGroup('Two',['b']);
 env.moveGroupToScene(g,scene);env.moveGroupToScene(h,scene);env.launchScene(scene);assert.ok(scene.launch);
 env.moveGroupMember('a',h);assert.equal(scene.launch,null);assert.equal(playing.size,0);
});
test('retired screen detachment does not re-add remaining reassigned screens to the old run',()=>{
 const {env,files,audiences}=groupRig(),scene=env.makeGroup('Scene',['a','b','c'],{kind:'scene'});
 scene.playlist.push({id:1,file:files[0]});env.playGroup(scene,scene.playlist[0]);
 env.removeGroupMember('a',true);env.removeGroupMember('b',true);
 assert.deepEqual([...scene.ids],['c']);assert.deepEqual(audiences,[]);
});

test('repeated screen and group moves preserve exclusive membership and round-trip container order',()=>{
 const {env}=groupRig(),s1=env.makeGroup('Tavern',['a'],{kind:'scene'}),s2=env.makeGroup('Cave',[],{kind:'scene'}),g1=env.makeGroup('Players',['b']),g2=env.makeGroup('Guests',['c']);
 const nodes=[s1,s2,g1,g2],parents=[s1,s2,null],targets=[...nodes,null],ids=['a','b','c'];
 let seed=812;const pick=a=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a[seed%a.length];};
 for(let i=0;i<200;i++){
  if(i%3===0)env.moveGroupToScene(pick([g1,g2]),pick(parents));
  else env.moveGroupMember(pick(ids),pick(targets));
  const owned=nodes.flatMap(g=>[...g.ids]);assert.equal(owned.length,new Set(owned).size);
  for(const g of [g1,g2])assert.ok([s1,s2].filter(s=>s.children.includes(g)).length<=1);
  assert.deepEqual([...env.orderedScreenIds()].sort(),ids);
 }
 const rows=env.captureGroups(()=>[]),order=[...env.screens.keys()],restored=env.restoreGroups(rows,order,()=>[]);
 assert.deepEqual(JSON.parse(JSON.stringify(env.captureGroups(()=>[]))),JSON.parse(JSON.stringify(rows)));
 assert.equal(restored.length,4);
});

test('partial scene replacement preserves an independent overlay on unassigned screens',async()=>{
 const r=rig(),run=r.sync.start(['a','b'],{},'effects',err=>r.done.push(err));
 await r.drain();const a=r.sources.find(s=>s.id==='a'),b=r.sources.find(s=>s.id==='b');
 r.sync.retire(['a']);await r.drain();assert.ok(a.stopped&&!b.stopped);assert.deepEqual(r.done,[]);
 r.sync.stop(run);await r.drain();assert.ok(b.stopped);
});
test('automatic playlist advancement continues on connected members when another member is offline',()=>{
 const {env,files,playing,started,screens}=groupRig(),g=env.makeGroup('Group',['a','b']);
 g.playlist.push({id:1,file:files[0]},{id:2,file:files[1]});
 env.getNextTrack=()=>g.playlist[1];env.playGroup(g,g.playlist[0]);
 screens.get('b').ready=false;const run=g.run,ended=playing.get(run);playing.delete(run);ended(null);
 assert.deepEqual([...started[1].ids],['a']);assert.equal(g.currentTrackId,2);
});
