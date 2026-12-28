const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(
  path.join(__dirname,'../src/screens/renderer-transitions.js'),
  'utf8'
);
const helperStart=source.indexOf('function createTransitionClouds');
const animateStart=source.indexOf('function animateVisual',helperStart);
const animateEnd=source.indexOf('\n\n/* Управление видео */',animateStart);
assert.ok(helperStart>=0&&animateStart>helperStart&&animateEnd>animateStart);

const functions=vm.runInNewContext(
  source.slice(helperStart,animateStart)+
  source.slice(animateStart,animateEnd)+
  '\n({createTransitionClouds,animateVisual})'
);

test('only transitions that draw mist allocate cloud particles',()=>{
  let calls=0;
  const random=()=>{calls++;return .5;};

  for(const mode of ['shadow','radiance','sunblind']){
    assert.deepEqual(Array.from(functions.createTransitionClouds(mode,random)),[]);
  }
  assert.equal(calls,0);

  const clouds=functions.createTransitionClouds('mist',random);
  assert.equal(clouds.length,32);
  assert.equal(calls,128);
  for(const cloud of clouds){
    assert.deepEqual(
      [cloud.x,cloud.y,cloud.r,cloud.v],
      [240,135,115,30]
    );
  }
});

test('unknown non-fade transitions preserve the existing mist fallback',()=>{
  const clouds=functions.createTransitionClouds('legacy-transition',()=>.5);
  assert.equal(clouds.length,32);
});

test('missing 2D canvas context commits transition and releases overlay',()=>{
  for(const mode of ['shadow','radiance','sunblind','mist']){
    let committed=0,removed=0,randomCalls=0,scheduled=0;
    const layer={
      width:0,height:0,style:{},
      getContext:()=>null,
      remove(){removed++;}
    };
    const stage={append(){},insertBefore(){}};
    const context=vm.createContext({
      visualGeneration:7,
      transitionLayer:null,
      fadeComposition:null,
      frameTheme:'original',
      visualSettings:{duration:3},
      stage,
      document:{createElement:()=>layer},
      performance:{now:()=>100},
      Math:Object.assign(Object.create(Math),{random:()=>{randomCalls++;return .5;}}),
      requestAnimationFrame(){scheduled++;throw Error('animation must not be scheduled without a context');}
    });
    context.transitionLayer=null;
    const animate=vm.runInContext(
      source.slice(helperStart,animateStart)+
      source.slice(animateStart,animateEnd)+
      '\nanimateVisual',
      context
    );
    animate(mode,7,{},()=>{committed++;});
    assert.equal(committed,1,mode+' commits exactly once');
    assert.equal(removed,1,mode+' removes its unusable overlay');
    assert.equal(context.transitionLayer,null,mode+' clears overlay ownership');
    assert.equal(scheduled,0,mode+' schedules no broken animation loop');
    assert.equal(randomCalls,0,mode+' allocates no cloud particles before context validation');
  }
});

function sceneHarness(){
  let swaps=0,disposed=0,animation,old={tagName:'IMG',style:{}};
  const next={tagName:'IMG',style:{},remove(){disposed++;}};
  const hint={style:{},parentNode:null,remove(){}};
  const env=vm.createContext({
    window:{},visualGeneration:0,visualSettings:{transition:'none',duration:3,brightness:100,contrast:100,saturation:100},
    frameTheme:'original',battlemapFrozenFrame:null,currentMedia:old,initialVisual:false,hint,
    fadeComposition:null,transitionLayer:null,pendingMedia:null,stage:{},
    freezeBattlemap(){},showBattlemapRuler(){},preloadFrame:async()=>{},
    URL:{revokeObjectURL(){}}
  });
  vm.runInContext(source,env);
  env.prepareMedia=()=>({el:next,url:'blob:next',ready:Promise.resolve()});
  env.commitMedia=p=>{swaps++;env.currentMedia=p.el;};
  env.animateVisual=(mode,token,incoming,swap,frame,duration,done)=>{animation={mode,token,incoming,swap,frame,duration,done};};
  return {env,old,next,get swaps(){return swaps;},get disposed(){return disposed;},get animation(){return animation;}};
}
test('scene preload does not replace the live output; launch uses incoming settings and waits for transition completion',async()=>{
  const h=sceneHarness(),abort=new AbortController();
  const cue=await h.env.prepareSceneCue({file:{name:'new'},scene:{kind:'image',settings:{transition:'shadow',duration:2,brightness:75},frameId:'none'}},abort.signal);
  assert.equal(h.env.currentMedia,h.old);assert.equal(h.env.visualSettings.transition,'none');assert.equal(h.env.visualGeneration,0);
  let finished=false;
  const launch=cue.commit().then(()=>{finished=true;});
  assert.equal(h.animation.mode,'shadow');assert.equal(h.animation.duration,2);assert.equal(h.animation.frame,'none');
  assert.equal(h.env.currentMedia,h.old);assert.equal(h.next.style.filter,'brightness(75%) contrast(100%) saturate(100%)');
  h.animation.swap();await Promise.resolve();
  assert.equal(h.env.currentMedia,h.next);assert.equal(h.swaps,1);assert.equal(h.env.visualSettings.transition,'shadow');assert.equal(finished,false);
  h.animation.done();await launch;
  abort.abort();assert.equal(h.disposed,0,'completed scene stays visible after sync tracking is released');
});
test('cancelling a prepared scene or its transition before the swap preserves the last live presentation',async()=>{
  for(const started of [false,true]){
    const h=sceneHarness(),abort=new AbortController();
    const cue=await h.env.prepareSceneCue({file:{name:'new'},scene:{kind:'image',settings:{transition:'fade'}}},abort.signal);
    if(started){const running=cue.commit();abort.abort();await assert.rejects(running,/cancelled/);}
    else abort.abort();
    assert.equal(h.env.currentMedia,h.old);assert.equal(h.swaps,0);assert.equal(h.disposed,1);
  }
});
