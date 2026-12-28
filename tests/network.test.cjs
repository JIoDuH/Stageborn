const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {startServer}=require('../src/network/desktop-server.cjs');const network=require('../src/network/network.cjs');
test('local and LAN routes, persistent token, range and source preservation',async()=>{const root=path.resolve(__dirname,'..');const server=await startServer(root);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stageborn-test-'));const file=path.join(dir,'test.mp4');fs.writeFileSync(file,'0123456789');const base='http://127.0.0.1:8765',lan='http://127.0.0.1:8766';const post=(url,data)=>fetch(base+url,{method:'POST',headers:{'X-Stageborn-Network':'1','Content-Type':'application/json'},body:JSON.stringify(data)});try{for(const url of ['/','/controller.js','/controller.css','/theme.js','/local-audio.js','/network-client.js','/screen.html','/screen.js','/screen.css'])assert.equal((await fetch(base+url)).status,200,url);assert.equal((await fetch(base+'/src/main/main.cjs')).status,404);const token='abcdefghijklmnopqrstuvwx';const created=await post('/network/create',{id:'screen-1',token});assert.equal(created.status,200);const connection=await created.json();assert.equal(connection.token,token);const code=require('../src/network/screen-links.cjs').codeForToken(token),short=lan+'/'+code;const shortPage=await fetch(short.toLowerCase());assert.equal(shortPage.status,200);assert.equal(shortPage.redirected,false);assert.equal(shortPage.headers.get('cache-control'),'no-store');assert.match(await shortPage.text(),new RegExp('name="stageborn-network-token" content="'+token+'"'));assert.equal((await fetch(short,{method:'HEAD'})).status,200);assert.equal((await fetch(short,{method:'POST'})).status,405);assert.equal((await fetch(lan+'/2222222222')).status,404);const qr=await post('/network/qr',{url:short});assert.equal(qr.status,200);assert.match((await qr.json()).image,/^data:image\/png;base64,/);assert.equal((await post('/network/qr',{url:lan+'/s/'+token})).status,200);for(const url of ['/s/'+token,'/screen.js','/screen.css','/network-client.js'])assert.equal((await fetch(lan+url)).status,200,url);assert.equal((await fetch(lan+'/controller.js')).status,404);const source=await network.register(file,'video/mp4');const ref=await post('/network/reference?token='+token,{source:source.id});const {url}=await ref.json();const r=await fetch(lan+url,{headers:{Range:'bytes=2-5'}});assert.equal(r.status,206);assert.equal(await r.text(),'2345');assert.equal((await post('/network/close?token='+token,{})).status,200);assert.equal((await fetch(short)).status,404);assert.equal((await post('/network/create',{id:'screen-2',token})).status,200);assert.equal((await fetch(short)).status,200);assert.equal(fs.readFileSync(file,'utf8'),'0123456789');}finally{network.close();server.closeAllConnections();server.close();fs.rmSync(dir,{recursive:true,force:true});}});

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
