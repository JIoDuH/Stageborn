const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/network/network.cjs'),'utf8');
function setup(){
  const peers=new Map();
  let release;
  const startup=new Promise(resolve=>{release=resolve;});
  const ctx=vm.createContext({peers,URL,codeForToken:require('../src/network/screen-links.cjs').codeForToken,availableAlias:require('../src/network/screen-pairing.cjs').availableAlias,startLan:()=>startup,body:async req=>req.payload,
    reply:(res,status,data)=>{res.status=status;res.data=data;},
    require:()=>({addresses:()=>[]})});
  vm.runInContext(source.slice(source.indexOf('async function local('),source.indexOf('module.exports=')),ctx);
  const create=(id,token,alias)=>{const res={};return ctx.local({headers:{'x-stageborn-network':'1'},url:'/network/create',method:'POST',payload:{id,token,alias}},res,'.').then(()=>res);};
  return {peers,release,create};
}
test('concurrent creation cannot exceed eight peers',async()=>{
  const h=setup();
  const pending=Array.from({length:9},(_,i)=>h.create('screen-'+i,String(i).repeat(24)));
  await Promise.resolve();h.release();
  const results=await Promise.all(pending);
  assert.equal(h.peers.size,8);
  assert.equal(results.filter(r=>r.status===200).length,8);
  assert.equal(results.filter(r=>r.status===400).length,1);
});
test('concurrent requests cannot replace a peer with the same token',async()=>{
  const h=setup(),token='a'.repeat(24);
  const first=h.create('screen-1',token),second=h.create('screen-2',token);
  await Promise.resolve();h.release();
  const results=await Promise.all([first,second]);
  assert.deepEqual(results.map(r=>r.status),[200,400]);
  assert.equal(h.peers.get(token).id,'screen-1');
});

test('concurrent creation cannot take the same friendly address',async()=>{
 const h=setup();const a=h.create('screen-1','a'.repeat(24),'table'),b=h.create('screen-2','b'.repeat(24),'table');
 await Promise.resolve();h.release();const result=await Promise.all([a,b]);
 assert.deepEqual(result.map(r=>r.status),[200,409]);assert.equal(h.peers.size,1);
});
