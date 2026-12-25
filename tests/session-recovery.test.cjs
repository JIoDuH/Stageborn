const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const read=file=>fs.readFileSync(require.resolve('../src/storage/controller-'+file+'.js'),'utf8');
const recovery='stageborn.recovery.v1',manual='stageborn.sessions.v1';
function setup(){
  const data=new Map(),actions=[],nodes=new Map(),warnings=[];
  const file={name:'trap.wav'},effects=new Map(),controller={playlist:[],audioSettings:{volume:80}};
  const ctx=vm.createContext({
    crypto:require('node:crypto'),document:{querySelector(id){
      if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',replaceChildren(){},add(){}});
      return nodes.get(id);
    }},Option:function(){},status:{textContent:''},MutationObserver:class{observe(){}},
    localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},
    libraryReady:true,pendingWrites:0,files:[file],fileKeys:new Map([[file,4]]),
    screens:new Map([['controller',controller]]),activeScreenId:'controller',effects,
    audioSettings:(_,s)=>s.audioSettings,askDialog:async()=>true,
    battlemapEdit:null,say:m=>warnings.push(m),t:s=>s,
    window:{stagebornWindow:{action:a=>actions.push(a),onClose:fn=>ctx.close=fn}},
    setInterval(fn,ms){ctx.tick=fn;ctx.ms=ms;},
    isAudio:()=>true,effectIcons:['♫','⚔'],effectSerial:0,activeEffects:new Map(),effectPages:new Map()
  });
  vm.runInContext(read('sessions')+'\n'+read('recovery')+'\nstartSessionRecovery()',ctx);
  return {ctx,data,actions,effects,file,controller,warnings};
}
test('recovery uses a local timestamp and ignores unchanged or busy sessions',()=>{
  const {ctx,data,controller}=setup();
  assert.equal(ctx.sessionName(new Date(2026,0,2,3,4,5)),'Сессия_2026-01-02_03-04-05');
  assert.equal(ctx.ms,900000);
  ctx.tick();assert.equal(data.size,0);
  controller.audioSettings.volume=15;
  ctx.pendingWrites=1;ctx.tick();assert.equal(data.size,0);
  ctx.pendingWrites=0;ctx.tick();
  assert.equal(JSON.parse(data.get(recovery)).draft.controller.audio.volume,15);
});
test('manual saves survive autosave and discard; sound pads round-trip by library key',async()=>{
  const {ctx,data,actions,effects,file,controller}=setup();
  effects.set('controller',[{file,name:'Trap',icon:'⚔',volume:31,loop:true}]);
  await ctx.storeSession('a','Game');
  const before=data.get(manual);
  effects.clear();
  ctx.restoreSessionEffects(JSON.parse(before)[0],[],new Map([[4,file]]),assert.fail);
  assert.equal(effects.get('controller')[0].file,file);
  assert.equal(effects.get('controller')[0].icon,'⚔');
  controller.audioSettings.volume=20;
  ctx.tick();
  assert.equal(JSON.parse(data.get(recovery)).draft.controller.audio.volume,20);
  ctx.exitChoice=async()=>({action:'discard'});
  await ctx.close();
  assert.equal(data.get(manual),before);
  assert.deepEqual(JSON.parse(data.get(recovery)),{id:'a'});
  assert.equal(actions.at(-1),'close');
});
test('cancel and storage errors keep the controller open; overwrite reuses the chosen id',async()=>{
  const {ctx,data,actions,controller,warnings}=setup();
  await ctx.storeSession('a','Game');
  controller.audioSettings.volume=10;
  ctx.exitChoice=async()=>({action:'cancel'});
  await ctx.close();
  ctx.exitChoice=async()=>({action:'save',id:'a'});
  const write=ctx.localStorage.setItem;
  ctx.localStorage.setItem=()=>{throw Error('quota');};
  await ctx.close();
  assert.match(warnings.at(-1),/quota/);
  assert.deepEqual(actions,['guard-close']);
  ctx.localStorage.setItem=write;
  await ctx.close();
  const items=JSON.parse(data.get(manual));
  assert.equal(items.length,1);
  assert.equal(items[0].controller.audio.volume,10);
  assert.equal(actions.at(-1),'close');
});
