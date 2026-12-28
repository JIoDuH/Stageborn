// SPDX-License-Identifier: AGPL-3.0-only
window.stagebornNetwork=(()=>{
 const embeddedToken=typeof document!=='undefined'?document.querySelector('meta[name="stageborn-network-token"]')?.content:null;
 const token=embeddedToken||new URLSearchParams(location.search).get('token')||(/^\/s\/([A-Za-z0-9_-]{24,48})$/.exec(location.pathname)?.[1]||null),cache=new Map(),sources=new WeakMap();
 async function register(file){if(window.stagebornFiles){const id=await window.stagebornFiles.register(file);if(id)sources.set(file,id.id);return id;}return null;}
 async function request(url,data){const r=await fetch(url,{method:data===undefined?'GET':'POST',headers:{'X-Stageborn-Network':'1','Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});if(!r.ok)throw Error('Network HTTP '+r.status);return r.json();}
 const endpoint=(base,t)=>base+'?token='+encodeURIComponent(t);
 async function encode(m,t){
  if(m.file?.sourceId){
    const f=await request(endpoint('/network/reference',t),{source:m.file.sourceId});
    return {...m,file:{url:f.url,name:m.file.name}};
  }
  if(!(m.file instanceof Blob))return m;
  let entries=cache.get(t);
  if(!entries){entries=new WeakMap();cache.set(t,entries);}
  let pending=entries.get(m.file);
  if(!pending){
    if(sources.has(m.file)){
      pending=request(endpoint('/network/reference',t),{source:sources.get(m.file)})
        .catch(error=>{entries.delete(m.file);throw error;});
    }else{
      pending=fetch(endpoint('/network/upload',t),{
        method:'POST',
        headers:{'X-Stageborn-Network':'1','Content-Type':m.file.type||'application/octet-stream'},
        body:m.file
      }).then(response=>{
        if(!response.ok)throw Error('Upload HTTP '+response.status);
        return response.json();
      }).catch(error=>{entries.delete(m.file);throw error;});
    }
    entries.set(m.file,pending);
  }
  const f=await pending;
  return {...m,file:{url:f.url,name:m.file.name||'media'}};
 }
 function invalidate(t){if(typeof t==='string')cache.delete(t);}
 function poll(base,t,handler,onError,onOpen){const s=new EventSource(endpoint(base.replace('/poll','/events'),t));s.onmessage=e=>{try{handler(JSON.parse(e.data));}catch(err){console.warn(err);}};s.onerror=()=>onError?.(Error('Сетевое соединение потеряно, переподключение…'));s.onopen=()=>onOpen?.();return ()=>s.close();}
 function remote(){
  let streamOpen=false,announced=false,needsHandshake=false,terminal=false,reconnecting=false,heartbeatRequest=null,epoch=0;
  const localId=new URLSearchParams(location.search).get('id')||'screen-1';
  const channel={onmessage:null,postMessage(m){request(endpoint('/remote/send',token),m).catch(()=>{});}};
  const emit=(m)=>channel.onmessage?.({data:{...m,screenId:localId}});
  function disconnect(){
    if(terminal)return;
    terminal=true;needsHandshake=false;epoch++;emit({type:'DISCONNECTED'});
  }
  function interrupted(){
    if(terminal||reconnecting)return;
    reconnecting=true;emit({type:'NETWORK_RECONNECTING'});
  }
  function heartbeat(){
    if(heartbeatRequest)return heartbeatRequest;
    heartbeatRequest=(async()=>{
      try{
        const abort=typeof AbortController==='function'?new AbortController():null;
        const timeout=abort?setTimeout(()=>abort.abort(),5000):null;
        let r;
        try{r=await fetch(endpoint('/remote/ping',token),{cache:'no-store',...(abort?{signal:abort.signal}:{})});}
        finally{if(timeout!==null)clearTimeout(timeout);}
        if(r.status===403||r.status===404){disconnect();return;}
        if(!r.ok){if(!streamOpen)interrupted();return;}
        if(!streamOpen)return;
        if(terminal){terminal=false;needsHandshake=true;announced=false;}
        if(needsHandshake){
          const current=epoch;
          await request(endpoint('/remote/send',token),{type:announced?'NETWORK_RESUMED':'READY'});
          announced=true;
          if(current===epoch&&streamOpen){needsHandshake=false;reconnecting=false;}
        }
      }catch{if(!streamOpen)interrupted();}
    })().finally(()=>{heartbeatRequest=null;});
    return heartbeatRequest;
  }
  poll('/remote/poll',token,m=>{
    if(m.type==='DISCONNECTED')disconnect();
    else if(!terminal)emit(m);
  },()=>{
    streamOpen=false;epoch++;interrupted();heartbeat();
  },()=>{
    streamOpen=true;epoch++;needsHandshake=true;
    heartbeat();
  });
  setInterval(heartbeat,2000);
  return channel;
 }


 return {token,request,endpoint,encode,poll,remote,register,invalidate};
})();
