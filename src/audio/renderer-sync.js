// One independent Web Audio source per group track or overlay, sharing the screen mixer.
function createSyncReceiver({mixerForPlayback,read,now,reply,prepareCue,replaceAudio=()=>{},setTimer=(fn,delay)=>setTimeout(fn,delay),clearTimer=id=>clearTimeout(id)}){
  const tracks=new Map();
  function stop(id){
    const track=tracks.get(id);
    if(!track)return;
    tracks.delete(id);
    track.abort.abort();
    if(track.timer!==undefined)clearTimer(track.timer);
    track.cue?.dispose();
    if(track.source){
      track.source.onended=null;
      if(track.started)track.source.stop();
      track.source.disconnect();
    }
    track.gain?.disconnect();
  }
  async function receive(data){
    const id=data.run;
    if(typeof id!=='string')return;
    if(data.type==='SYNC_STOP')return stop(id);
    let track=tracks.get(id);
    const respond=(type,extra)=>reply({type,run:id,...extra});
    try{
      if(data.type==='SYNC_PREPARE'){
        if(track)return;
        track={abort:new AbortController(),batch:data.batch||id,replace:!!data.scene?.replaceAudio};
        tracks.set(id,track);
        if(data.bus==='scene'){
          const cue=await prepareCue(data,track.abort.signal);
          if(tracks.get(id)!==track){cue.dispose();return;}
          track.cue=cue;track.settings=data.scene?.audio;respond('SYNC_READY',{duration:1});return;
        }
        const m=await mixerForPlayback();
        if(!m||!['effects','music'].includes(data.bus))throw Error();
        const bytes=await read(data.file,track.abort.signal);
        if(tracks.get(id)!==track)return;
        const buffer=await m.ctx.decodeAudioData(bytes);
        if(tracks.get(id)!==track)return;
        track.ctx=m.ctx;
        track.gain=m.ctx.createGain();
        track.gain.gain.value=Math.min(1,Math.max(0,(track.volume??data.volume??100)/100));
        track.gain.connect(m.channels[data.bus]);
        const source=track.source=m.ctx.createBufferSource();
        source.buffer=buffer;
        source.loop=!!data.loop;
        source.connect(track.gain);
        source.onended=()=>{if(tracks.get(id)===track){stop(id);respond('SYNC_ENDED');}};
        respond('SYNC_READY',{duration:buffer.duration});
      }else if(track&&data.type==='SYNC_VOLUME'){track.volume=data.volume;if(track.gain)track.gain.gain.value=Math.min(1,Math.max(0,data.volume/100));
      }else if((track?.source||track?.cue)&&data.type==='SYNC_PING'){
        respond('SYNC_PONG',{clock:now(),sample:data.sample});
      }else if(track?.cue&&data.type==='SYNC_START'&&!track.started){
        const delay=data.at-now();if(!Number.isFinite(delay)||delay<=0)throw Error();
        track.started=true;
        track.timer=setTimer(async()=>{
          if(tracks.get(id)!==track)return;
          try{
            if(track.replace){
              // This runs locally at the same deadline as the new scheduled audio.
              // Keep every source in the new batch, even on a multi-playlist screen.
              for(const [oldId,old] of tracks)if(old.batch!==track.batch)stop(oldId);
              replaceAudio(data,track.settings);
            }
            await track.cue.commit();if(tracks.get(id)===track){stop(id);respond('SYNC_ENDED');}}
          catch{if(tracks.get(id)===track){stop(id);respond('SYNC_FAILED');}}
        },delay);respond('SYNC_ARMED');
      }else if(track?.source&&track.started&&data.type==='SYNC_ADJUST'){
        const ctx=track.ctx,rate=track.source.playbackRate;
        if(!rate||ctx.state!=='running'||!Number.isFinite(data.at)||!Number.isFinite(data.position)||!Number.isFinite(track.clockAudioTime))return;
        const localNow=now(),stamp=ctx.getOutputTimestamp?.(),audioNow=ctx.currentTime;
        if(audioNow<track.clockAudioTime)return;
        const audible=stamp?.performanceTime>0&&stamp.contextTime>0?Math.min(audioNow,stamp.contextTime+(localNow-stamp.performanceTime)/1000):audioNow;
        // Rate correction expires in the audio clock even if the next network
        // sample is lost. Integrate the bounded 10-second correction interval.
        const positionAt=time=>{
          const elapsed=time-track.clockAudioTime;
          return track.clockPosition+elapsed+(track.clockRate-1)*Math.min(elapsed,10);
        };
        const actual=positionAt(audible);
        const expected=data.position+Math.max(0,(localNow-data.at)/1000);
        const error=expected-actual;
        // Correct position gradually. A short dead band avoids chasing jitter.
        const next=Math.abs(error)<.01?1:1+Math.max(-.01,Math.min(.01,error/10));
        track.clockPosition=positionAt(audioNow);
        track.clockAudioTime=audioNow;track.clockRate=next;
        if(typeof rate.setValueAtTime==='function'){
          rate.cancelScheduledValues?.(audioNow);
          rate.setValueAtTime(next,audioNow);rate.setValueAtTime(1,audioNow+10);
        }else rate.value=next;
      }else if(track?.source&&data.type==='SYNC_START'&&!track.started){
        const ctx=track.ctx;
        const delay=(data.at-now())/1000;
        if(!Number.isFinite(delay)||delay<=0||ctx.state!=='running')throw Error();
        // Account for device output latency where the browser provides a timestamp.
        const stamp=ctx.getOutputTimestamp?.();
        const when=stamp?.performanceTime>0&&stamp.contextTime>0
          ?stamp.contextTime+(data.at-stamp.performanceTime)/1000:ctx.currentTime+delay;
        if(when<=ctx.currentTime)throw Error();
        const offset=Math.max(0,Math.min(track.source.buffer.duration-0.001,Number(data.position)||0));
        track.source.start(when,offset);
        track.clockAudioTime=when;track.clockPosition=offset;track.clockRate=1;
        track.started=true;
        respond('SYNC_ARMED');
      }
    }catch{
      if(track&&tracks.get(id)===track){stop(id);respond('SYNC_FAILED');}
    }
  }
  return {receive,clear(){for(const id of tracks.keys())stop(id);}};
}
const syncReceiver=createSyncReceiver({
  async mixerForPlayback(){
    if(networkAudioGate&&!networkAudioGate.unlocked)return null;
    const m=ensureMixer();
    if(!routeEpoch)routeOutput();
    await routing;
    return routeOK&&m.ctx.state==='running'?m:null;
  },
  async read(file,signal){
    if(file instanceof Blob)return file.arrayBuffer();
    const url=new URL(file.url,location.origin);
    if(url.origin!==location.origin||!['/network/local-media','/remote/media'].includes(url.pathname))throw Error();
    const response=await fetch(url,{signal});
    if(!response.ok)throw Error();
    return response.arrayBuffer();
  },
  prepareCue:prepareSceneCue,
  replaceAudio(_data,settings){
    stopAudio(false,false);for(const a of [...effectPlayers])a.effectCleanup();
    if(settings)updateAudioOutput(window.stagebornNetwork?.token?{...settings,output:'default'}:settings);
  },
  now:()=>performance.now(),reply:message=>channel.postMessage({...message,screenId})
});
