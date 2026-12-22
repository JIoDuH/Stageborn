// SPDX-License-Identifier: AGPL-3.0-only
const MAX_QUEUE_MESSAGES=128;
const MAX_QUEUE_BYTES=1048576;
function writable(res){return !!res&&!res.destroyed&&!res.writableEnded&&!res.writableFinished&&res.writable!==false;}
function write(res,data){
  if(!writable(res))return false;
  if(res.writableLength>MAX_QUEUE_BYTES){res.destroy();return false;}
  try{res.write(data);return true;}catch(error){res.destroy(error);return false;}
}
function enqueue(p,side,message,data){
  const key=side+'Queue',sizesKey=side+'QueueSizes',bytesKey=side+'QueueBytes';
  const queue=p[key];
  let sizes=p[sizesKey];
  if(!Array.isArray(sizes)||sizes.length!==queue.length){
    sizes=queue.map(item=>Buffer.byteLength(JSON.stringify(item)));
    p[sizesKey]=sizes;
    p[bytesKey]=sizes.reduce((total,size)=>total+size,0);
  }
  let bytes=p[bytesKey]||0;
  const size=Buffer.byteLength(data);
  if(size>MAX_QUEUE_BYTES)return;
  while(queue.length&&(queue.length>=MAX_QUEUE_MESSAGES||bytes+size>MAX_QUEUE_BYTES)){
    queue.shift();
    bytes-=sizes.shift();
  }
  queue.push(message);
  sizes.push(size);
  p[bytesKey]=bytes+size;
}
function emit(p,side,m){
  if(p.closing)return;
  const data='data: '+JSON.stringify(m)+'\\n\\n';
  if(write(p[side],data))return;
  enqueue(p,side,m,data);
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
  if(!write(res,': connected\\n\\n')){cleanup();return;}
  if(side==='out'){p.lastSeen=Date.now();presence(p,true);}
  const queue=p[side+'Queue'];
  const pending=queue.splice(0);
  p[side+'QueueSizes']?.splice(0);
  p[side+'QueueBytes']=0;
  for(const m of pending)emit(p,side,m);
  if(side==='in')emit(p,'in',{type:'NETWORK_PRESENCE',screenId:p.id,online:!!p.online});
  if(!writable(res)){cleanup();return;}
  timer=setInterval(()=>{
    if(!write(res,': heartbeat\\n\\n')){cleanup();return;}
    if(side==='out'&&Date.now()-p.lastSeen>15000){cleanup();res.destroy();}
  },2000);
}
function closeEvents(p){
  if(p.closing)return;
  emit(p,'out',{type:'DISCONNECTED',screenId:p.id});
  p.closing=true;p.online=false;
  const streams=[p.in,p.out];p.in=p.out=null;
  p.inQueue.length=p.outQueue.length=0;
  p.inQueueSizes?.splice(0);p.outQueueSizes?.splice(0);
  p.inQueueBytes=p.outQueueBytes=0;
  for(const res of streams)if(writable(res))res.end();
}
module.exports={emit,events,closeEvents};
