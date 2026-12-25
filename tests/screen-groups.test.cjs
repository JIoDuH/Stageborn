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
        const source={id,connect(){},disconnect(){},stop(){this.stopped=true;},
          start(at){starts.push([id,Math.round(at*1000-offset)]);}};
        sources.push(source);return source;
      }};
    devices[id]=receiver({now:()=>time+offset,mixerForPlayback:async()=>({ctx,channels:{music:{},effects:{}}}),
      read:async file=>{if(id==='b'&&file.wait)await new Promise(resolve=>pending.push(resolve));return {};},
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
test('group membership and files follow session positions, not old window IDs',()=>{
  const src=read('screens/controller-groups');
  const file={name:'hello.wav'},screenGroups=new Map([['x',{name:'Tavern',ids:['s3','s1'],tracks:[file],sounds:[file]}]]);
  const ctx=vm.createContext({screenGroups,screens:new Map([['controller',{}],['s1',{}],['s2',{}],['s3',{}]]),
    overlays:new Map(),crypto,renderGroupPanel(){}});
  vm.runInContext(src.slice(src.indexOf('function captureGroups'),src.indexOf('function renderGroupPanel')),ctx);
  const saved=ctx.captureGroups(items=>items.map(t=>t.file.name));
  ctx.restoreGroups(saved,['new1','new2','new3'],keys=>keys.map(()=>file));
  const g=[...screenGroups.values()][0];
  assert.deepEqual([...g.ids],['new3','new1']);assert.equal(g.tracks[0],file);assert.equal(g.sounds[0],file);
  ctx.restoreGroups(undefined,[],()=>[]);assert.equal(screenGroups.size,0);
});

test('clock probes do not contend for a serialized transport queue',async()=>{
  const r=rig(true);r.play();await r.drain();
  assert.equal(r.starts.length,2);
  assert.equal(r.starts[0][1],r.starts[1][1]);
});

test('group playlist, a shared pad and a selected voice cue use independent playback targets',()=>{
  class Node{
    constructor(){this.children=[];this.value='';}
    append(child){this.children.push(child);}
    replaceChildren(){this.children=[];this.value='';}
    add(option){this.append(option);if(!this.value)this.value=option.value;}
    querySelector(key){return this[key]??=new Node();}
    setAttribute(){}
    find(name){if(this.textContent===name)return this;for(const n of this.children){const found=n.find(name);if(found)return found;}}
  }
  const panel=new Node(),started=[],playing=new Map(),files=[{name:'music'},{name:'voice'}];
  const source=read('screens/controller-groups');
  const screens=new Map(['a','b','c'].map(id=>[id,{ready:true,playlist:[],visualSettings:{atmosphere:id}}]));
  const env=vm.createContext({screens,crypto,files,document:{querySelector:()=>panel,createElement:()=>new Node()},
    Option:class{constructor(label,id){this.value=id;}},t:s=>s,getScreenName:id=>id,sendToScreen(){},setTimeout,clearTimeout,
    musicId:'a',activeScreenId:'a',visualTargets:()=>['b','c'],chosenFiles:()=>[files[1]],isAudio:()=>true,
    visualDefaults:{atmosphere:'none'},visualSettings(){},renderScreens(){},renderEffects(){},
    createSyncPlayer:()=>({start(ids,file,bus,done){const id=started.push({ids,file,bus});playing.set(id,done);return id;},
      stop(id){const done=playing.get(id);playing.delete(id);done('stop');}})});
  vm.runInContext(source+";screenGroups.set('g',{ids:['a','b','c'],name:'Tavern',tracks:[files[0]],sounds:[],index:0});renderGroupPanel();",env);
  const body=panel.querySelector('.groupBody');
  body.find('▶ Пуск').onclick();
  body.find('▶ Звук').onclick();
  env.togglePad({file:files[1],id:'pad1',volume:80},false);
  assert.deepEqual([...started[0].ids],['a','b','c']);
  assert.deepEqual(started[1].ids,['b','c']);assert.equal(started[1].bus,'effects');
  assert.deepEqual(started[2].ids,['b','c']);
  env.togglePad({id:'pad1'},false);
  assert.deepEqual([...playing.keys()],[1,2]);
  body.find('Атмосфера активного экрана → группе').onclick();
  assert.equal(screens.get('c').visualSettings.atmosphere,'a');
  body.find('■ Стоп').onclick();
  assert.deepEqual([...playing.keys()],[2]);
  assert.equal(screens.get('b').playlist.length,0);
});
