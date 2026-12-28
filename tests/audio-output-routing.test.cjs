const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(
  path.join(__dirname,'../src/audio/renderer-playback.js'),
  'utf8'
);
const start=source.indexOf('function routeOutput(){');
const end=source.indexOf('function updateAudioOutput',start);
assert.ok(start>=0&&end>start,'audio output routing must remain independently testable');
const router=source.slice(start,end);

function setup({output='speaker-1',sinkId='',setSinkId}={}){
  const calls=[],statuses=[];
  const context=vm.createContext({
    routeEpoch:0,routeOK:false,routing:Promise.resolve(),networkAudioGate:null,
    outputSettings:{output,volume:100,muted:false,channels:{}},
    mixer:{
      ctx:{
        currentTime:0,state:'running',sinkId,
        ...(setSinkId?{setSinkId:async id=>{calls.push(id);await setSinkId(id);context.mixer.ctx.sinkId=id;}}:{})
      },
      master:{gain:{cancelScheduledValues(){},setValueAtTime(){}}}
    },
    ensureMixer(){},
    refreshGains(){},
    outputStatus:text=>statuses.push(text)
  });
  vm.runInContext(router,context);
  return {context,calls,statuses,run(){vm.runInContext('routeOutput()',context);return context.routing;}};
}

test('selected audio output is applied normally',async()=>{
  const h=setup({setSinkId:async()=>{}});
  await h.run();
  assert.deepEqual(h.calls,['speaker-1']);
  assert.equal(h.context.routeOK,true);
  assert.deepEqual(h.statuses,['Аудиовыход применён']);
});

test('unavailable selected device falls back to default without losing preference',async()=>{
  const h=setup({
    sinkId:'previous-device',
    setSinkId:async id=>{if(id==='speaker-1')throw Error('device removed');}
  });
  await h.run();
  assert.deepEqual(h.calls,['speaker-1','']);
  assert.equal(h.context.routeOK,true);
  assert.equal(h.context.outputSettings.output,'speaker-1');
  assert.deepEqual(h.statuses,['Выбранное устройство недоступно. Используется выход по умолчанию.']);
});

test('browser without setSinkId uses default output instead of silence',async()=>{
  const h=setup();
  await h.run();
  assert.equal(h.context.routeOK,true);
  assert.deepEqual(h.statuses,['Выбранное устройство недоступно. Используется выход по умолчанию.']);
});

test('failed default fallback keeps output muted and reports the actual failure',async()=>{
  const h=setup({
    sinkId:'previous-device',
    setSinkId:async id=>{throw Error(id===''?'default output unavailable':'selected output unavailable');}
  });
  await h.run();
  assert.deepEqual(h.calls,['speaker-1','']);
  assert.equal(h.context.routeOK,false);
  assert.deepEqual(h.statuses,['Звук отключён: default output unavailable']);
});

test('stale failed device switch cannot override a newer default-output request',async()=>{
  let rejectSwitch,signalStarted;
  const started=new Promise(resolve=>{signalStarted=resolve;});
  const h=setup({
    setSinkId:id=>id==='speaker-1'?new Promise((_,reject)=>{rejectSwitch=reject;signalStarted();}):Promise.resolve()
  });
  h.run();
  await started;
  assert.deepEqual(h.calls,['speaker-1']);
  h.context.outputSettings.output='default';
  h.run();
  rejectSwitch(Error('device removed'));
  await h.context.routing;
  assert.equal(h.context.routeOK,true);
  assert.deepEqual(h.calls,['speaker-1']);
  assert.deepEqual(h.statuses,['Аудиовыход применён']);
});
