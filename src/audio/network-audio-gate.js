// Web Audio and HTMLMediaElement playback can have different autoplay policies.
function createNetworkAudioGate(button){
  let unlocked=false, pending=false, generation=0, lastState,recoveryTimer;
  const message=button.querySelector('small');
  const initial='Без нажатия браузер может заблокировать звук.';
  function publish(force=false){
    const state=unlocked && routeOK && mixer?.ctx.state==='running'?'running':'blocked';
    if(force||state!==lastState){
      lastState=state;
      channel.postMessage({type:'AUDIO_GATE',screenId,state});
    }
  }
  function reset(failed=false){
    clearTimeout(recoveryTimer);recoveryTimer=undefined;
    generation++;
    unlocked=false;
    pending=false;
    button.hidden=false;
    button.disabled=false;
    message.textContent=window.stagebornUI.t(failed?'Браузер не разрешил звук. Нажмите, чтобы повторить.':initial);
    refreshGains();
    publish();
  }
  function onContextStateChange(){
    if(!unlocked){publish();return;}
    const ctx=mixer?.ctx;
    if(ctx?.state==='running'){clearTimeout(recoveryTimer);recoveryTimer=undefined;publish();return;}
    if(recoveryTimer!==undefined)return;
    // Interruptions (sleep, backgrounding, temporary device changes) do not
    // revoke the user's gesture. Only request another click if recovery fails.
    ctx?.resume().catch(()=>{});
    recoveryTimer=setTimeout(()=>{
      recoveryTimer=undefined;
      if(unlocked&&ctx?.state!=='running')reset(true);
    },2000);
  }
  button.hidden=false;
  button.onclick=async()=>{
    if(pending||unlocked)return;
    const attempt=++generation;
    pending=true;
    button.disabled=true;
    // 50 ms of silent PCM. Keep the element unmuted so autoplay checks apply.
    let timer,probe;
    try{
      probe=new Audio('data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACA'+'gICA'.repeat(133));
      const {ctx}=ensureMixer();
      if(!routeEpoch)routeOutput();
      // Both calls must start in the user's gesture, before the first await.
      const checks=[probe.play(),ctx.state==='running'?null:ctx.resume(),routing];
      await Promise.race([Promise.all(checks),new Promise((_,reject)=>{timer=setTimeout(reject,5000);})]);
      if(attempt!==generation)return;
      if(!routeOK||ctx.state!=='running')return reset(true);
      unlocked=true;
      pending=false;
      refreshGains();
      button.hidden=true;
      // Use the latest assignment, even if it changed while the probe was playing.
      const music=currentAudio;
      if(music?.stagebornPending){
        music.stagebornPending=false;
        music.play().catch(error=>{
          if(currentAudio===music&&error.name==='NotAllowedError'){
            music.stagebornPending=true;
            reset(true);
          }
        });
      }
      const video=currentMedia;
      if(video?.tagName==='VIDEO'&&video.muted){
        video.muted=false;
        video.play().catch(error=>{
          if(currentMedia===video&&error.name==='NotAllowedError'){
            video.muted=true;
            reset(true);
          }
        });
      }
      publish();
    }catch{
      if(attempt===generation)reset(true);
    }finally{
      clearTimeout(timer);
      probe?.pause();
    }
  };
  return {publish,reset,onContextStateChange,get unlocked(){return unlocked;}};
}
const networkAudioGate=window.stagebornNetwork?.token
  ?createNetworkAudioGate(document.getElementById('networkAudioGate')):null;
