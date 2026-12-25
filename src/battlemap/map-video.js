(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.stagebornBattlemapVideo=api;
})(globalThis,function(){
  'use strict';
  // At most one scheduled callback; stop is idempotent.
  function watch(video,draw,scheduler=globalThis){
    let active=true,handle=null,lastTime=-1;
    const native=typeof video.requestVideoFrameCallback==='function'&&typeof video.cancelVideoFrameCallback==='function';
    const schedule=()=>{if(active)handle=native?video.requestVideoFrameCallback(tick):scheduler.requestAnimationFrame(tick);};
    function tick(){
      handle=null;if(!active)return;
      try{if(video.readyState>=2&&(native||video.currentTime!==lastTime)){draw();lastTime=video.currentTime;}else if(video.readyState<2){lastTime=-1;}}
      catch{active=false;}
      finally{schedule();}
    }
    schedule();
    return ()=>{if(!active)return;active=false;if(handle!==null){if(native)video.cancelVideoFrameCallback(handle);else scheduler.cancelAnimationFrame(handle);}handle=null;};
  }
  async function preview(file,doc=globalThis.document,urls=globalThis.URL,timeoutMs=30000){
    const video=doc.createElement('video'),asset=globalThis.stagebornBattlemapAssets.source(file,urls),url=asset.url;
    let timer,closed=false,disposeListeners=()=>{};
    const close=()=>{if(closed)return;closed=true;disposeListeners();try{video.pause();}finally{try{video.removeAttribute('src');video.load();}finally{asset.close();}}};
    try{
      await new Promise((resolve,reject)=>{
        let settled=false;
        const done=error=>{if(settled)return;settled=true;disposeListeners();error?reject(error):resolve();};
        const loaded=()=>done(),failed=()=>done(Error('video decode failed'));
        disposeListeners=()=>{clearTimeout(timer);video.removeEventListener('loadeddata',loaded);video.removeEventListener('error',failed);};
        video.addEventListener('loadeddata',loaded);video.addEventListener('error',failed);
        timer=setTimeout(failed,timeoutMs);video.muted=true;video.loop=true;video.playsInline=true;video.preload='auto';video.src=url;video.load();
        if(video.readyState>=2)loaded();
      });
      return {image:video,width:video.videoWidth,height:video.videoHeight,close};
    }catch(error){try{close();}catch{/* Preserve the original decode error. */}throw error;}
  }
  return Object.freeze({watch,preview});
});
