const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../src/network/network.cjs'),'utf8');
async function request(route,payload,replace){
  const p={id:'screen-1',media:new Map()},peers=new Map([['token',p]]),sent=[];
  const ctx=vm.createContext({URL,peers,sources:new Map([['file',{original:true}]]),
    body:async()=>{if(replace)peers.set('token',{media:new Map()});return payload;},
    emit:(...args)=>sent.push(args),reply:(res,status)=>{res.status=status;}});
  vm.runInContext(source.slice(source.indexOf('async function local('),source.indexOf('module.exports=')),ctx);
  const res={};
  await ctx.local({url:route+'?token=token',method:'POST',headers:{'x-stageborn-network':'1'}},res,'.');
  return {res,p,sent};
}
test('stale command is rejected without emission',async()=>{
  const h=await request('/network/send',{type:'PLAY'},true);
  assert.equal(h.res.status,404);assert.equal(h.sent.length,0);
});
test('stale reference is rejected without retaining media',async()=>{
  const h=await request('/network/reference',{source:'file'},true);
  assert.equal(h.res.status,404);assert.equal(h.p.media.size,0);
});
test('current peer accepts command and reference',async()=>{
  const a=await request('/network/send',{type:'PLAY'},false);
  const b=await request('/network/reference',{source:'file'},false);
  assert.equal(a.res.status,200);assert.equal(a.sent.length,1);
  assert.equal(b.res.status,200);assert.equal(b.p.media.size,1);
});
