// SPDX-License-Identifier: AGPL-3.0-only
const {monitorEventLoopDelay}=require('node:perf_hooks');

function startPerformanceDiagnostics(app,{interval=5000,log=console.info}={}){
  const delay=monitorEventLoopDelay({resolution:20});
  delay.enable();
  const sample=()=>{
    const ms=value=>Number.isFinite(value)?Math.round(value/1e4)/100:null;
    log('[Stageborn performance]',JSON.stringify({
      timestamp:Date.now(),
      eventLoop:{meanMs:ms(delay.mean),p95Ms:ms(delay.percentile(95)),maxMs:ms(delay.max)},
      gpu:app.getGPUFeatureStatus(),
      processes:app.getAppMetrics().map(({pid,type,cpu,memory})=>({pid,type,cpu,memory}))
    }));
    delay.reset();
  };
  const timer=setInterval(sample,interval);
  timer.unref();
  return ()=>{clearInterval(timer);delay.disable();};
}
module.exports={startPerformanceDiagnostics};
