// SPDX-License-Identifier: AGPL-3.0-only
function writable(res){return !!res&&!res.destroyed&&!res.writableEnded&&!res.writableFinished&&res.writable!==false;}
function write(res,data){
  if(!writable(res))return false;
  if(res.writableLength>1048576){res.destroy();return false;}
  try{res.write(data);return true;}catch(error){res.destroy(error);return false;}
}
function emit(p,side,m){
  if(p.closing)return;
  if(write(p[side],'data: '+JSON.stringify(m)+'\n\n'))return;
  const q=p[side+'Queue'];if(q.length>=128)q.shift();q.push(m);
}
function presence(p,online){if(p.closing||p.online===online)return;p.online=online;emit(p,'in',{type:'NETWORK_PRESENCE',screenId:p.id,online});}
function events(req,res,p,side){
  if(p.closing){res.end();return;}
  const old=p[side];let timer;
  const cleanup=()=>{
    clearInterval(timer);
    if(p[side]===res){p[side]=null;if(side==='out')presence(p,false);}
  };
  res.on('error',()=>{cleanup();if(!res.destroyed)res.destroy();});
  res.once('close',cleanup);res.once('finish',cleanup);
  p[side]=res;if(writable(old))old.end();
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});
  if(!write(res,': connected\n\n')){cleanup();return;}
  if(side==='out'){p.lastSeen=Date.now();presence(p,true);}
  for(const m of p[side+'Queue'].splice(0))emit(p,side,m);
  if(side==='in')emit(p,'in',{type:'NETWORK_PRESENCE',screenId:p.id,online:!!p.online});
  if(!writable(res)){cleanup();return;}
  timer=setInterval(()=>{
    if(!write(res,': heartbeat\n\n')){cleanup();return;}
    if(side==='out'&&Date.now()-p.lastSeen>15000){cleanup();res.destroy();}
  },2000);
}
function closeEvents(p){
  if(p.closing)return;
  emit(p,'out',{type:'DISCONNECTED',screenId:p.id});
  p.closing=true;p.online=false;
  const streams=[p.in,p.out];p.in=p.out=null;
  p.inQueue.length=p.outQueue.length=0;
  for(const res of streams)if(writable(res))res.end();
}
module.exports={emit,events,closeEvents};
