  // All runs in a launch prepare first, then share a clock-probed start deadline.
  // Once the launch is armed, each audio run retains its own playback lifecycle.
  function createSyncPlayer({send,now,uuid,setTimer,clearTimer,available}){
    const runs=new Map(),joins=new Map();
    const wire=(run,id,msg)=>send(id,{...msg,run:run.peers.get(id)?.wire||run.id});
    function removePeer(run,id){
      const peer=run.peers.get(id);if(!peer)return;
      clearTimer(peer.joinTimer);wire(run,id,{type:'SYNC_STOP'});
      if(peer.wire)joins.delete(peer.wire);
      run.peers.delete(id);
    }
    const positionAt=(run,at)=>run.offset+Math.max(0,(at-run.at)/1000);
    function checkDynamicEnd(run){
      clearTimer(run.emptyTimer);
      if(!runs.has(run.id)||run.batch.phase!=='playing'||run.loop||!run.duration)return;
      if(run.peers.size&&[...run.peers.values()].every(p=>p.ended))return finish(run,null);
      if(!run.peers.size)run.emptyTimer=setTimer(()=>finish(run,null),Math.max(0,run.at+(run.duration-run.offset)*1000-now()));
    }
    function joinFailed(run,id){removePeer(run,id);checkDynamicEnd(run);}
    function joinTimeout(run,id,ms){
      const p=run.peers.get(id);clearTimer(p.joinTimer);
      p.joinTimer=setTimer(()=>{if(run.peers.get(id)===p)joinFailed(run,id);},ms);
    }
    function joinPing(run,id,p){
      p.sent=now();wire(run,id,{type:'SYNC_PING',sample:p.count});
    }
    function receiveJoin(run,id,p,data){
      if(data.type==='SYNC_FAILED'||!available(id))return joinFailed(run,id);
      if(p.joinPhase==='prepare'&&data.type==='SYNC_READY'){
        if(!Number.isFinite(data.duration)||data.duration<=0)return joinFailed(run,id);
        p.duration=data.duration;p.joinPhase='clock';joinTimeout(run,id,10000);joinPing(run,id,p);
      }else if(p.joinPhase==='clock'&&data.type==='SYNC_PONG'&&data.sample===p.count){
        const rtt=now()-p.sent;if(!Number.isFinite(data.clock)||rtt<0)return joinFailed(run,id);
        if(rtt<p.rtt){p.rtt=rtt;p.offset=data.clock-p.sent-rtt/2;}
        if(++p.count<3)return joinPing(run,id,p);
        const at=Math.max(run.at,now()+Math.max(350,4*p.rtt+150)),position=positionAt(run,at);
        if(position>=Math.min(run.duration,p.duration)-.02)return joinFailed(run,id);
        p.joinPhase='armed';joinTimeout(run,id,Math.max(1,at-now()-60));
        wire(run,id,{type:'SYNC_START',at:at+p.offset,position});
      }else if(p.joinPhase==='armed'&&data.type==='SYNC_ARMED'){
        clearTimer(p.joinTimer);p.joinPhase=null;refreshClock(run);
      }
    }
    // A changed audience does not recreate the current audio source. New
    // receivers prepare under unique wire IDs, then join the original clock.
    function reconcile(run){
      if(!runs.has(run.id)||run.batch.phase!=='playing'||!run.wanted)return;
      for(const id of [...run.peers.keys()])if(!run.wanted.has(id))removePeer(run,id);
      for(const id of run.wanted){
        if(run.peers.has(id)||!available(id)||positionAt(run,now())>=run.duration-.35)continue;
        const p={wire:uuid(),joinPhase:'prepare',count:0,rtt:Infinity};
        run.peers.set(id,p);joins.set(p.wire,{run,id});joinTimeout(run,id,Math.min(60000,Math.max(1,(run.duration-positionAt(run,now()))*1000)));
        wire(run,id,{type:'SYNC_PREPARE',batch:run.batch.runs[0].id,file:run.file,bus:run.bus,loop:run.loop,volume:run.options.volume});
      }
      checkDynamicEnd(run);refreshClock(run);
    }
    function updateMembers(id,ids){
      const run=runs.get(id);if(!run||run.bus!=='music')return false;
      run.wanted=new Set(ids);reconcile(run);return true;
    }
    function drop(run,error){
      if(!runs.delete(run.id))return;
      clearTimer(run.timer);clearTimer(run.clockTimer);clearTimer(run.emptyTimer);
      for(const id of [...run.peers.keys()])removePeer(run,id);
      run.done(error);
    }
    function finish(run,error){
      if(!runs.has(run.id))return;
      const batch=run.batch;
      if(batch.phase!=='playing'){
        if(batch.phase==='closed')return;
        batch.phase='closed';clearTimer(batch.timer);
        for(const member of batch.runs)drop(member,error||'stop');
        batch.done(error||'stop');return;
      }
      drop(run,error);
    }
    function batchTimeout(batch,ms){
      clearTimer(batch.timer);
      batch.timer=setTimer(()=>finish(batch.runs[0],'Нет ответа от экрана'),ms);
    }
    function every(batch,predicate){return batch.runs.every(run=>[...run.peers.values()].every(predicate));}
    function nextClock(batch){
      for(const run of batch.runs)for(const [id,peer] of run.peers){
        if(peer.count<3){
          peer.sent=now();
          send(id,{type:'SYNC_PING',run:run.id,sample:peer.count});return true;
        }
      }
      return false;
    }
    // Recheck clock offsets during a shared playlist track; a receiver
    // adjusts playback rate gently rather than restarting the music.
    function refreshClock(run){
      if(!runs.has(run.id)||run.bus!=='music'||run.peers.size<2||run.clockTimer!=null)return;
      run.clockTimer=setTimer(()=>{
        run.clockTimer=null;
        if(!runs.has(run.id))return;
        run.clockSample=(run.clockSample||0)+1;
        for(const [id,peer] of run.peers)if(!peer.ended&&!peer.joinPhase){
          peer.probe={sample:'refresh-'+run.clockSample,sent:now()};
          wire(run,id,{type:'SYNC_PING',sample:peer.probe.sample});
        }
        refreshClock(run);
      },10000);
    }
    function startBatch(specs,done=()=>{},commit=null){
      if(!specs.length||!specs.every(s=>s.ids.length&&s.ids.every(available)&&(s.bus==='scene'||s.file&&!s.file.missing)))return null;
      const batch={runs:[],phase:'prepare',done,commit};
      for(const {ids,file,bus,done:complete=()=>{},options={}} of specs){
        const peers=new Map(ids.map(id=>[id,{count:0,rtt:Infinity}]));
        const run={id:uuid(),peers,done:complete,batch,file,bus,options,loop:!!options.loop,offset:Math.max(0,Number(options.offset)||0)};
        if(bus==='music'&&options.audience)run.wanted=new Set(options.audience);
        batch.runs.push(run);runs.set(run.id,run);
      }
      batchTimeout(batch,60000);
      for(const run of batch.runs)for(const id of run.peers.keys()){
        send(id,{type:'SYNC_PREPARE',run:run.id,batch:batch.runs[0].id,file:run.file,bus:run.bus,loop:run.loop,volume:run.options.volume,...(run.bus==='scene'?{scene:run.options.scene}: {})});
      }
      return batch.runs.map(run=>run.id);
    }
    function start(ids,file,bus,done,options={}){
      return startBatch([{ids,file,bus,done,options}])?.[0]||null;
    }
    function receive(data){
      const joined=joins.get(data.run),run=runs.get(data.run)||joined?.run,id=data.screenId,peer=run?.peers.get(id);
      if(!peer||joined&&joined.id!==id||peer.wire&&peer.wire!==data.run)return;
      if(peer.joinPhase)return receiveJoin(run,id,peer,data);
      const batch=run.batch;
      if(data.type==='SYNC_FAILED'||!available(id))return run.wanted&&batch.phase==='playing'?joinFailed(run,id):finish(run,'Не удалось синхронизировать звук');
      if(data.type==='SYNC_READY'&&batch.phase==='prepare'){
        if(!Number.isFinite(data.duration)||data.duration<=0)return finish(run,'Не удалось подготовить звук');
        peer.duration=data.duration;
        if(!every(batch,p=>p.duration))return;
        for(const member of batch.runs){
          member.duration=Math.min(...[...member.peers.values()].map(p=>p.duration));
          member.offset=Math.min(member.offset,Math.max(0,member.duration-0.02));
        }
        batch.phase='clock';
        batchTimeout(batch,Math.max(10000,batch.runs.reduce((sum,r)=>sum+r.peers.size,0)*1500));
        nextClock(batch);
      }else if(data.type==='SYNC_PONG'&&batch.phase==='clock'&&data.sample===peer.count&&peer.count<3&&peer.sent!==undefined){
        if(!Number.isFinite(data.clock))return;
        const rtt=now()-peer.sent;
        if(rtt<peer.rtt){peer.rtt=rtt;peer.offset=data.clock-peer.sent-rtt/2;}
        peer.count++;
        if(nextClock(batch))return;
        batch.phase='scheduled';
        const values=batch.runs.flatMap(r=>[...r.peers.values()]);
        const packets=Math.max(...[...new Set(batch.runs.flatMap(r=>[...r.peers.keys()]))].map(id=>batch.runs.filter(r=>r.peers.has(id)).length));
        const delay=Math.max(350,(4+2*(packets-1))*Math.max(...values.map(p=>p.rtt))+150);
        const at=now()+delay;
        batchTimeout(batch,delay-60);
        for(const member of batch.runs){
          member.at=at;
          for(const [target,p] of member.peers)send(target,{type:'SYNC_START',run:member.id,at:at+p.offset,position:member.offset});
        }
      }else if(data.type==='SYNC_ARMED'&&batch.phase==='scheduled'){
        peer.armed=true;
        if(!every(batch,p=>p.armed))return;
        clearTimer(batch.timer);
        const begin=()=>{
          if(batch.phase==='closed')return;
          if(!batch.runs.every(member=>[...member.peers.keys()].every(available)))return finish(run,'Экран отключён');
          try{batch.commit?.(batch.runs.map(member=>member.id));}
          catch(error){return finish(run,error.message||'stop');}
          batch.phase='playing';
          for(const member of batch.runs)if(!member.loop)member.timer=setTimer(()=>finish(member,'Нет ответа от экрана'),15000+1000*Math.max(...[...member.peers.values()].map(p=>p.duration-member.offset)));
          for(const member of batch.runs){reconcile(member);refreshClock(member);}
          batch.done(null);
          for(const member of batch.runs)if(member.peers.size&&[...member.peers.values()].every(p=>p.ended))finish(member,null);
        };
        // Keep the batch cancellable until the shared deadline, not just until ACKs.
        if(batch.commit){batch.phase='armed';batch.timer=setTimer(begin,Math.max(0,run.at-now()));}
        else begin();
      }else if(data.type==='SYNC_PONG'&&batch.phase==='playing'&&run.bus==='music'&&peer.probe?.sample===data.sample){
        const probe=peer.probe;peer.probe=null;
        const rtt=now()-probe.sent;
        if(!Number.isFinite(data.clock)||rtt<0||rtt>Math.max(80,peer.rtt+30))return;
        const offset=data.clock-probe.sent-rtt/2;
        wire(run,id,{type:'SYNC_ADJUST',at:run.at+offset,position:run.offset});
      }else if(data.type==='SYNC_ENDED'&&['armed','playing'].includes(batch.phase)){
        peer.ended=true;
        if(batch.phase==='playing'&&[...run.peers.values()].every(p=>p.ended))finish(run,null);
      }
    }
    return {start,startBatch,receive,updateMembers,position(id){const run=runs.get(id);if(!run?.duration||run.bus==='scene')return null;return {duration:run.duration,position:Math.min(run.duration,run.offset+Math.max(0,(now()-(run.at??now()))/1000))};},
      volume(id,volume){const run=runs.get(id);if(run){run.options.volume=volume;for(const target of run.peers.keys())wire(run,target,{type:'SYNC_VOLUME',volume});}},
      stop(id){const run=runs.get(id);if(run)finish(run,'stop');},
      retire(ids,keep=[]){
        const moved=new Set(ids),preserved=new Set(keep);
        for(const run of [...runs.values()]){
          if(preserved.has(run.id)||![...(run.wanted||run.peers.keys())].some(id=>moved.has(id)))continue;
          if(run.batch.phase==='playing'&&run.wanted){
            for(const id of moved)run.wanted.delete(id);
            if(run.wanted.size)reconcile(run);else finish(run,'stop');
          }else if(run.batch.phase==='playing'&&run.bus!=='scene'&&[...run.peers.keys()].some(id=>!moved.has(id))){
            for(const id of moved)removePeer(run,id);
            if([...run.peers.values()].every(p=>p.ended))finish(run,null);
          }else finish(run,'stop');
        }
      },
      rejoin(id){for(const run of runs.values())if(run.wanted?.has(id))reconcile(run);},
      lost(id){for(const run of [...runs.values()])if(run.peers.has(id)){if(run.wanted&&run.batch.phase==='playing')joinFailed(run,id);else finish(run,'Экран отключён');}}};
  }
