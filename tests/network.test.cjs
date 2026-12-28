const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {startServer}=require('../src/network/desktop-server.cjs');const network=require('../src/network/network.cjs');
test('local and LAN routes, persistent token, range and source preservation',async()=>{const root=path.resolve(__dirname,'..');const server=await startServer(root);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stageborn-test-'));const file=path.join(dir,'test.mp4');fs.writeFileSync(file,'0123456789');const base='http://127.0.0.1:8765',lan='http://127.0.0.1:8766';const post=(url,data)=>fetch(base+url,{method:'POST',headers:{'X-Stageborn-Network':'1','Content-Type':'application/json'},body:JSON.stringify(data)});try{for(const url of ['/','/controller.js','/controller.css','/theme.js','/local-audio.js','/network-client.js','/screen.html','/screen.js','/screen.css'])assert.equal((await fetch(base+url)).status,200,url);assert.equal((await fetch(base+'/src/main/main.cjs')).status,404);const token='abcdefghijklmnopqrstuvwx';const created=await post('/network/create',{id:'screen-1',token});assert.equal(created.status,200);const connection=await created.json();assert.equal(connection.token,token);assert.equal(connection.alias,'screen-1');const friendly=lan+'/s/screen-1';const waiting=await fetch(friendly);assert.equal(waiting.status,202);assert.ok(!(await waiting.text()).includes(token));const pendingCookie=waiting.headers.getSetCookie()[0].split(';')[0];const poll=()=>fetch(friendly+'?pair=1',{headers:{Cookie:pendingCookie}});assert.equal((await poll()).status,202);assert.equal((await fetch(friendly+'?pair=1')).status,403);const stream=await fetch(base+'/network/events?token='+token);const reader=stream.body.getReader();let received='',pairRequest;while(!pairRequest){const chunk=await reader.read();assert.ok(!chunk.done);received+=Buffer.from(chunk.value).toString();for(const line of received.split('\n'))if(line.startsWith('data: ')){try{const m=JSON.parse(line.slice(6));if(m.type==='NETWORK_PAIR_REQUEST')pairRequest=m;}catch{}}}await reader.cancel();assert.equal(pairRequest.alias,'screen-1');assert.equal((await post('/network/pair?token='+token,{requestId:pairRequest.requestId,approved:true})).status,200);const granted=await poll();assert.equal(granted.status,200);const grantCookie=granted.headers.getSetCookie()[0].split(';')[0];const paired=await fetch(friendly,{headers:{Cookie:grantCookie}});assert.equal(paired.status,200);assert.equal(paired.redirected,false);assert.match(await paired.text(),new RegExp('name="stageborn-network-token" content="'+token+'"'));assert.equal((await post('/network/qr',{url:friendly})).status,200);const code=require('../src/network/screen-links.cjs').codeForToken(token),short=lan+'/'+code;const shortPage=await fetch(short.toLowerCase());assert.equal(shortPage.status,200);assert.equal(shortPage.redirected,false);assert.equal(shortPage.headers.get('cache-control'),'no-store');assert.match(await shortPage.text(),new RegExp('name="stageborn-network-token" content="'+token+'"'));assert.equal((await fetch(short,{method:'HEAD'})).status,200);assert.equal((await fetch(short,{method:'POST'})).status,405);assert.equal((await fetch(lan+'/2222222222')).status,404);const qr=await post('/network/qr',{url:short});assert.equal(qr.status,200);assert.match((await qr.json()).image,/^data:image\/png;base64,/);assert.equal((await post('/network/qr',{url:lan+'/s/'+token})).status,200);for(const url of ['/s/'+token,'/screen.js','/screen.css','/network-client.js'])assert.equal((await fetch(lan+url)).status,200,url);assert.equal((await fetch(lan+'/controller.js')).status,404);const source=await network.register(file,'video/mp4');const ref=await post('/network/reference?token='+token,{source:source.id});const {url}=await ref.json();const r=await fetch(lan+url,{headers:{Range:'bytes=2-5'}});assert.equal(r.status,206);assert.equal(await r.text(),'2345');assert.equal((await post('/network/close?token='+token,{})).status,200);assert.equal((await fetch(short)).status,404);assert.equal((await fetch(friendly,{headers:{Cookie:grantCookie}})).status,404);assert.equal((await post('/network/create',{id:'screen-2',token})).status,200);assert.equal((await fetch(short)).status,200);assert.equal((await fetch(friendly,{headers:{Cookie:grantCookie}})).status,200);assert.equal(fs.readFileSync(file,'utf8'),'0123456789');}finally{network.close();server.closeAllConnections();server.close();fs.rmSync(dir,{recursive:true,force:true});}});

const {EventEmitter}=require('node:events');
const {emit,events,closeEvents}=require('../src/network/events.cjs');
function peer(){return {id:'screen-1',inQueue:[],outQueue:[]};}
function response(){
 const res=new EventEmitter();res.writable=true;res.writes=[];
 res.writeHead=()=>{};res.write=data=>{assert.equal(!!res.writableEnded,false,'write after end');res.writes.push(data);return true;};
 res.end=()=>{res.writableEnded=true;};res.destroy=()=>{res.destroyed=true;res.emit('close');};
 return res;
}
test('ended SSE response is never written to even before close',()=>{
 const p=peer(),res=response();p.in=res;res.end();emit(p,'in',{type:'test'});assert.equal(res.writes.length,0);assert.equal(p.inQueue.length,1);
});
test('replacement connection survives old finish and close',()=>{
 const p=peer(),a=response(),b=response();events(null,a,p,'out');events(null,b,p,'out');a.emit('finish');a.emit('close');assert.equal(p.out,b);assert.equal(p.online,true);closeEvents(p);b.emit('finish');
});
test('shutdown suppresses presence after both streams end',()=>{
 const p=peer(),a=response(),b=response();events(null,a,p,'in');events(null,b,p,'out');closeEvents(p);const count=a.writes.length;b.emit('close');a.emit('close');assert.equal(a.writes.length,count);assert.equal(p.in,null);assert.equal(p.out,null);assert.equal(p.inQueue.length,0);assert.match(b.writes.at(-1),/DISCONNECTED/);
});
test('SSE error cleans up connection without uncaught exception',()=>{
 const p=peer(),a=response();events(null,a,p,'out');a.emit('error',Error('socket closed'));assert.equal(p.out,null);assert.equal(p.online,false);assert.equal(a.destroyed,true);
});
test('heartbeat stops writing to ended stream',async()=>{
 const p=peer(),a=response();events(null,a,p,'in');a.end();const count=a.writes.length;try{await new Promise(resolve=>setTimeout(resolve,2100));assert.equal(a.writes.length,count);assert.equal(p.in,null);}finally{a.emit('close');}
});
test('rename preserves receiver token and live event stream, invalidates old links and rejects collisions',async()=>{
 const server=await startServer(path.resolve(__dirname,'..'));
 const base='http://127.0.0.1:8765',lan='http://127.0.0.1:8766';
 const headers={'X-Stageborn-Network':'1','Content-Type':'application/json'};
 const post=(url,data,authorized=true)=>fetch(base+url,{method:'POST',headers:authorized?headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 let reader;
 try{
  const first=await (await post('/network/create',{id:'screen-1',alias:'table'})).json();
  const second=await (await post('/network/create',{id:'screen-2',alias:'tv'})).json();
  const token=first.token,route='/network/alias?token='+token;
  assert.ok(token);assert.ok(second.token);
  const old=await fetch(lan+'/s/table');assert.equal(old.status,202);
  const cookie=old.headers.getSetCookie()[0].split(';')[0];
  const stream=await fetch(lan+'/remote/events?token='+token);
  reader=stream.body.getReader();
  assert.equal((await post(route,{alias:'tv'})).status,409);
  assert.equal((await post(route,{alias:'bad/path'})).status,400);
  assert.equal((await post(route,{alias:'cave'},false)).status,403);
  assert.equal((await post('/network/alias?token=unknown',{alias:'cave'})).status,404);
  const result=await post(route,{alias:'cave'});assert.equal(result.status,200);assert.equal((await result.json()).alias,'cave');
  assert.equal((await fetch(lan+'/s/table',{headers:{Cookie:cookie}})).status,404);
  assert.equal((await fetch(lan+'/s/cave?pair=1',{headers:{Cookie:cookie}})).status,403);
  assert.equal((await fetch(lan+'/s/cave')).status,202);
  assert.equal((await post('/network/qr',{url:lan+'/s/table'})).status,400);
  assert.equal((await post('/network/qr',{url:lan+'/s/cave'})).status,200);
  assert.equal((await post(route,{alias:'cave'})).status,200);
  assert.equal((await post('/network/send?token='+token,{type:'SHOW_IMAGE'})).status,200);
  let received='';
  while(!received.includes('SHOW_IMAGE')){
   const chunk=await reader.read();assert.equal(chunk.done,false);received+=Buffer.from(chunk.value).toString();
  }
  assert.match(received,/"screenId":"screen-1"/);
  assert.equal((await post('/network/alias?token='+second.token,{alias:'table'})).status,200);
  assert.equal((await fetch(lan+'/s/table?pair=1',{headers:{Cookie:cookie}})).status,403);
 }finally{await reader?.cancel();network.close();server.closeAllConnections();server.close();}
});
