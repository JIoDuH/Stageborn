const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../src/audio/network-audio-gate.js'),'utf8');
function setup(){
  const states=[],message={},button={hidden:true,querySelector:()=>message};
  const ctx={state:'running',resume:async()=>{ctx.state='running';}};
  const env=vm.createContext({
    window:{stagebornNetwork:{token:'remote'},stagebornUI:{t:s=>s}},
    document:{getElementById:()=>button},screenId:'screen-1',
    channel:{postMessage:m=>states.push(m.state)},mixer:{ctx},ensureMixer:()=>({ctx}),
    routeEpoch:1,routeOK:true,routing:Promise.resolve(),refreshGains(){},
    currentAudio:null,currentMedia:null,setTimeout,clearTimeout,
    Audio:class{
      constructor(url){
        const bytes=Buffer.from(url.split(',')[1],'base64');
        assert.equal(bytes.readUInt32LE(40),bytes.length-44);
        assert.ok(bytes.subarray(44).every(x=>x===128));
      }
      play(){return env.play();}
      pause(){}
    },play:()=>Promise.resolve()
  });
  const gate=vm.runInContext(source+';networkAudioGate',env);
  return {gate,states,button,env,ctx,message};
}
test('already running Web Audio cannot bypass the network click or failed media probe',async()=>{
  const {gate,states,button,env,ctx,message}=setup();
  gate.publish();
  assert.equal(button.hidden,false);
  env.play=()=>Promise.reject(new Error('blocked'));
  await button.onclick();
  assert.deepEqual(states,['blocked']);
  assert.equal(button.disabled,false);
  assert.match(message.textContent,/повторить/);
  ctx.state='suspended';
  env.play=()=>Promise.resolve();
  await button.onclick();
  assert.equal(button.hidden,true);
  assert.deepEqual(states,['blocked','running']);
});
test('disconnect invalidates pending unlock and double taps do not repeat the probe',async()=>{
  const {gate,states,env,button}=setup();
  let finish,count=0;
  env.play=()=>new Promise(resolve=>{finish=resolve;count++;});
  const first=button.onclick();
  await button.onclick();
  gate.reset();finish();await first;
  assert.equal(count,1);
  assert.equal(button.hidden,false);
  assert.deepEqual(states,['blocked']);
});
test('failed output keeps the scene covered and only the latest pending music starts on success',async()=>{
  const {env,button,states}=setup();
  env.routeOK=false;await button.onclick();
  assert.equal(button.hidden,false);
  env.routeOK=true;
  const played=[];
  env.currentAudio={stagebornPending:true,play:async()=>played.push(1)};
  const click=button.onclick();
  env.currentAudio={stagebornPending:true,play:async()=>played.push(2)};
  await click;
  assert.deepEqual(played,[2]);
  assert.equal(states.at(-1),'running');
});

test('transient AudioContext interruption recovers without making the player click again',async()=>{
 const {gate,states,button,ctx}=setup();
 await button.onclick();
 ctx.state='interrupted';gate.onContextStateChange();
 await Promise.resolve();gate.onContextStateChange();
 assert.equal(ctx.state,'running');assert.equal(gate.unlocked,true);assert.equal(button.hidden,true);
 assert.deepEqual(states,['running']);
 gate.publish(true);assert.deepEqual(states,['running','running']);
});
