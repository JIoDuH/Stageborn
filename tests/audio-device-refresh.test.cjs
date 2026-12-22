const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'../src/audio/controller-mixer.js'),'utf8');
const start=source.indexOf('  let audioDeviceRefreshEpoch = 0;');
const end=source.indexOf('\n  navigator.mediaDevices?.addEventListener',start);
assert.ok(start>=0&&end>start,'device refresh implementation must remain independently testable');
const refresh=source.slice(start,end);

function setup(enumerateDevices){
  const renders=[];
  const context=vm.createContext({
    navigator:{mediaDevices:{enumerateDevices}},
    renderScreens:()=>renders.push('render')
  });
  vm.runInContext(
    'let audioDevices=[];let audioDeviceError="";'+refresh+
    '\nglobalThis.snapshot=()=>({devices:audioDevices,error:audioDeviceError,epoch:audioDeviceRefreshEpoch});',
    context
  );
  return {context,renders};
}

test('newest audio-device enumeration wins when requests finish out of order',async()=>{
  const pending=[];
  const h=setup(()=>new Promise((resolve,reject)=>pending.push({resolve,reject})));
  const older=h.context.refreshAudioDevices();
  const newer=h.context.refreshAudioDevices();
  assert.equal(pending.length,2);

  pending[1].resolve([
    {kind:'audiooutput',deviceId:'speaker-new'},
    {kind:'audioinput',deviceId:'microphone'}
  ]);
  await newer;
  pending[0].resolve([{kind:'audiooutput',deviceId:'speaker-old'}]);
  await older;

  const state=h.context.snapshot();
  assert.equal(state.devices.length,1);
  assert.equal(state.devices[0].deviceId,'speaker-new');
  assert.equal(state.error,'');
  assert.equal(h.renders.length,1);
});

test('stale enumeration failure cannot replace a newer successful device list',async()=>{
  const pending=[];
  const h=setup(()=>new Promise((resolve,reject)=>pending.push({resolve,reject})));
  const older=h.context.refreshAudioDevices();
  const newer=h.context.refreshAudioDevices();

  pending[1].resolve([{kind:'audiooutput',deviceId:'speaker-current'}]);
  await newer;
  pending[0].reject(new Error('stale device query failed'));
  await older;

  const state=h.context.snapshot();
  assert.equal(state.devices[0].deviceId,'speaker-current');
  assert.equal(state.error,'');
  assert.equal(h.renders.length,1);
});

test('latest enumeration failure is reported and rendered',async()=>{
  const h=setup(()=>Promise.reject(new Error('device permission denied')));
  await h.context.refreshAudioDevices();
  const state=h.context.snapshot();
  assert.equal(state.devices.length,0);
  assert.equal(state.error,'device permission denied');
  assert.equal(h.renders.length,1);
});

test('audio permission result is ignored after its screen has been removed',()=>{
  const start=source.indexOf('permit.onclick=async()=>{');
  const end=source.indexOf('\n    const volume=',start);
  assert.ok(start>=0&&end>start);
  const handler=source.slice(start,end);
  assert.match(handler,/await navigator\.mediaDevices\.selectAudioOutput\(\)/);
  assert.match(handler,/if \(screens\.get\(id\) !== screen\) return;/);
});
