const test=require('node:test');
const assert=require('node:assert/strict');
const {startPerformanceDiagnostics}=require('../src/main/performance.cjs');

test('performance diagnostics samples process and GPU status and stops',async()=>{
  const samples=[];
  const app={
    getGPUFeatureStatus:()=>({gpu_compositing:'enabled'}),
    getAppMetrics:()=>[{pid:42,type:'Browser',cpu:{percentCPUUsage:2},memory:{workingSetSize:100}}]
  };
  let stop;
  try{
    await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('No performance sample')),2000);
      stop=startPerformanceDiagnostics(app,{interval:20,log:(label,json)=>{
        samples.push({label,data:JSON.parse(json)});
        clearTimeout(timeout);
        resolve();
      }});
    });
    assert.equal(samples[0].data.gpu.gpu_compositing,'enabled');
    assert.equal(samples[0].data.processes[0].pid,42);
    assert.ok('p95Ms' in samples[0].data.eventLoop);
  }finally{stop?.();}
  const count=samples.length;
  await new Promise(resolve=>setTimeout(resolve,60));
  assert.equal(samples.length,count);
});
