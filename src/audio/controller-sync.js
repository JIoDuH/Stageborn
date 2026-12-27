  // All peers decode first. Measure clock offsets only after uploads leave the queues.
  function createSyncPlayer({send,now,uuid,setTimer,clearTimer,available}){
    const runs=new Map();
    function finish(run,error){
      if(!runs.delete(run.id))return;
      clearTimer(run.timer);
      for(const id of run.peers.keys())send(id,{type:'SYNC_STOP',run:run.id});
      run.done(error);
    }
    function timeout(run,ms){
      clearTimer(run.timer);
      run.timer=setTimer(()=>finish(run,'Нет ответа от экрана'),ms);
    }
    function ping(run,id,peer){
      peer.sent=now();
      send(id,{type:'SYNC_PING',run:run.id,sample:peer.count});
    }
    // Probe one peer at a time to avoid measuring our own queue of simultaneous replies.
    function nextClock(run){
      for(const [id,peer] of run.peers){
        if(peer.count<3){ping(run,id,peer);return true;}
      }
      return false;
    }
    function start(ids,file,bus,done,options={}){
      const peers=new Map(ids.map(id=>[id,{count:0,rtt:Infinity}]));
      if(!peers.size||!ids.every(available)||!file||file.missing)return null;
      const run={id:uuid(),peers,done,phase:'prepare',loop:!!options.loop,offset:Math.max(0,Number(options.offset)||0)};
      runs.set(run.id,run);
      timeout(run,60000);
      for(const id of peers.keys())send(id,{type:'SYNC_PREPARE',run:run.id,file,bus,loop:run.loop,volume:options.volume});
      return run.id;
    }
    function receive(data){
      const run=runs.get(data.run),id=data.screenId,peer=run?.peers.get(id);
      if(!peer)return;
      if(data.type==='SYNC_FAILED'||!available(id))return finish(run,'Не удалось синхронизировать звук');
      const all=predicate=>[...run.peers.values()].every(predicate);
      if(data.type==='SYNC_READY'&&run.phase==='prepare'){
        if(!Number.isFinite(data.duration)||data.duration<=0)return finish(run,'Не удалось подготовить звук');
        peer.duration=data.duration;
        if(!all(p=>p.duration))return;
        run.duration=Math.min(...[...run.peers.values()].map(p=>p.duration));
        run.offset=Math.min(run.offset,Math.max(0,run.duration-0.02));
        run.phase='clock';
        timeout(run,10000);
        nextClock(run);
      }else if(data.type==='SYNC_PONG'&&run.phase==='clock'&&data.sample===peer.count&&peer.count<3&&peer.sent!==undefined){
        if(!Number.isFinite(data.clock))return;
        const rtt=now()-peer.sent;
        if(rtt<peer.rtt){peer.rtt=rtt;peer.offset=data.clock-peer.sent-rtt/2;}
        peer.count++;
        if(nextClock(run))return;
        run.phase='scheduled';
        const values=[...run.peers.values()];
        const delay=Math.max(350,4*Math.max(...values.map(p=>p.rtt))+150);
        const at=run.at=now()+delay;
        timeout(run,delay-60);
        for(const [target,p] of run.peers)send(target,{type:'SYNC_START',run:run.id,at:at+p.offset,position:run.offset});
      }else if(data.type==='SYNC_ARMED'&&run.phase==='scheduled'){
        peer.armed=true;
        if(!all(p=>p.armed))return;
        run.phase='playing';
        clearTimer(run.timer);
        if(!run.loop)timeout(run,15000+1000*Math.max(...[...run.peers.values()].map(p=>p.duration-run.offset)));
      }else if(data.type==='SYNC_ENDED'&&run.phase==='playing'){
        peer.ended=true;
        if(all(p=>p.ended))finish(run,null);
      }
    }
    return {start,receive,position(id){const run=runs.get(id);if(!run?.duration)return null;return {duration:run.duration,position:Math.min(run.duration,run.offset+Math.max(0,(now()-(run.at??now()))/1000))};},
      volume(id,volume){const run=runs.get(id);if(run)for(const target of run.peers.keys())send(target,{type:'SYNC_VOLUME',run:id,volume});},
      stop(id){const run=runs.get(id);if(run)finish(run,'stop');},
      lost(id){for(const run of [...runs.values()])if(run.peers.has(id))finish(run,'Экран отключён');}};
  }
